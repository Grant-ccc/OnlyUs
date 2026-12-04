import { useCallback, useEffect, useRef, useState } from 'react';
import {
  JournalSnapshotSchema,
  JournalCommandSchema,
  type JournalSnapshot,
  type JournalAction,
  type JournalCommand,
  type DailyReaction,
  DailyReactionSchema,
  type DailySettings,
} from '@bys/shared';
import { transport } from './lan';
import { cache, cached } from './local-cache';
import { z } from 'zod';
import { ApiRequestError, configureDaily, reactDaily } from './api';

const pendingKey = 'bys:journal-pending';
async function api(input?: JournalCommand) {
  const result = await transport(
    '/api/journal',
    input ? { method: 'POST', body: JSON.stringify(input) } : undefined,
  );
  if (result.status < 200 || result.status >= 300)
    throw new ApiRequestError(
      result.data.error?.message || '手账暂时无法保存。',
      result.data.error?.code || 'UNAVAILABLE',
      result.status,
    );
  return JournalSnapshotSchema.parse(result.data);
}
function pendingRead(): JournalCommand | null {
  try {
    const parsed = JournalCommandSchema.safeParse(
      JSON.parse(localStorage.getItem(pendingKey) || 'null'),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
export function useLiveJournal() {
  const [data, setData] = useState<JournalSnapshot | null>(() =>
      cached('journal', JournalSnapshotSchema),
    ),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(!data),
    [pending, setPending] = useState<JournalCommand | null>(pendingRead);
  const [failedReply, setFailedReply] = useState<JournalCommand | null>(() =>
    cached('failed-reply', JournalCommandSchema),
  );
  const acting = useRef(false),
    mounted = useRef(true),
    current = useRef(data);
  const readQueue = useRef(new Set(cached('journal-read-queue', z.array(z.uuid())) ?? []));
  const replyReadQueue = useRef(
    new Set(cached('journal-reply-read-queue', z.array(z.uuid())) ?? []),
  );
  const reactionSchema = z.record(z.uuid(), DailyReactionSchema);
  const [reactionPending, setReactionPending] = useState<Record<string, DailyReaction>>(
    () => cached('reaction-pending', reactionSchema) ?? {},
  );
  const [reactionError, setReactionError] = useState<Record<string, string>>({});
  const reactionQueue = useRef(reactionPending),
    reactionFlight = useRef(false);
  const reactionConfirmed = useRef<Record<string, { value: DailyReaction; at: string }>>({});
  const publishReactionQueue = useCallback(() => {
    cache('reaction-pending', reactionQueue.current);
    if (mounted.current) setReactionPending({ ...reactionQueue.current });
  }, []);
  const flushReactions = useCallback(async () => {
    if (reactionFlight.current) return;
    reactionFlight.current = true;
    try {
      while (mounted.current) {
        const entry = Object.entries(reactionQueue.current)[0];
        if (!entry) break;
        const [id, value] = entry;
        try {
          const snapshot = await reactDaily(id, value);
          if (!mounted.current) return;
          const confirmed = snapshot.events.find((event) => event.id === id);
          if (!confirmed) throw new Error('回应尚未确认');
          reactionConfirmed.current[id] = { value: confirmed.reaction, at: snapshot.serverTime };
          setData((old) => {
            if (!old) return old;
            const next = {
              ...old,
              daily: {
                ...old.daily,
                events: old.daily.events.map((event) =>
                  event.id === id ? { ...event, reaction: confirmed.reaction } : event,
                ),
              },
            };
            cache('journal', next);
            return next;
          });
          if (reactionQueue.current[id] === value) delete reactionQueue.current[id];
          setReactionError((old) => {
            const next = { ...old };
            delete next[id];
            return next;
          });
          publishReactionQueue();
        } catch (error) {
          if (error instanceof ApiRequestError && error.status >= 400 && error.status < 500) {
            // A rejected write rolls back its optimistic sticker, without losing other rows.
            delete reactionQueue.current[id];
            publishReactionQueue();
            setError(error.message);
          } else setReactionError((old) => ({ ...old, [id]: '暂未确认保存' }));
          break;
        }
      }
    } finally {
      reactionFlight.current = false;
    }
  }, [publishReactionQueue]);
  const terminal = useRef(false);
  current.current = data;
  const accept = useCallback((snapshot: JournalSnapshot) => {
    if (!mounted.current) return;
    setData((old) => {
      const base = old && old.version > snapshot.version ? old : snapshot;
      const next = {
        ...base,
        daily: {
          ...base.daily,
          events: base.daily.events.map((event) => {
            const confirmed = reactionConfirmed.current[event.id];
            return confirmed && snapshot.daily.serverTime < confirmed.at
              ? { ...event, reaction: confirmed.value }
              : event;
          }),
        },
        readIds: [...new Set([...snapshot.readIds, ...(old?.readIds ?? []), ...readQueue.current])],
        replyReadIds: [
          ...new Set([
            ...snapshot.replyReadIds,
            ...(old?.replyReadIds ?? []),
            ...replyReadQueue.current,
          ]),
        ],
      };
      cache('journal', next);
      localStorage.setItem('bys:avatar-pair', next.state.avatar);
      return next;
    });
  }, []);
  const markRead = useCallback((ids: string[]) => {
    for (const id of ids) readQueue.current.add(id);
    cache('journal-read-queue', [...readQueue.current]);
    setData((old) => {
      if (!old) return old;
      const next = { ...old, readIds: [...new Set([...old.readIds, ...ids])] };
      cache('journal', next);
      return next;
    });
  }, []);
  const markRepliesRead = useCallback((ids: string[]) => {
    for (const id of ids) replyReadQueue.current.add(id);
    cache('journal-reply-read-queue', [...replyReadQueue.current]);
    setData((old) => {
      if (!old) return old;
      const next = { ...old, replyReadIds: [...new Set([...old.replyReadIds, ...ids])] };
      cache('journal', next);
      return next;
    });
  }, []);
  const flushReads = useCallback(async () => {
    if (!readQueue.current.size && !replyReadQueue.current.size) return;
    const ids = [...readQueue.current].slice(0, 200),
      replyIds = [...replyReadQueue.current].slice(0, 200);
    try {
      const response = await transport('/api/journal/read', {
        method: 'POST',
        body: JSON.stringify({ ids, replyIds }),
      });
      if (response.status !== 200) return;
      for (const id of ids) readQueue.current.delete(id);
      for (const id of replyIds) replyReadQueue.current.delete(id);
      cache('journal-reply-read-queue', [...replyReadQueue.current]);
      cache('journal-read-queue', [...readQueue.current]);
    } catch {
      /* Local receipts survive temporary offline use. */
    }
  }, []);
  const send = useCallback(
    async (command: JournalCommand) => {
      if (acting.current) return false;
      acting.current = true;
      setBusy(true);
      setError('');
      try {
        localStorage.setItem(pendingKey, JSON.stringify(command));
        setPending(command);
        let snapshot: JournalSnapshot;
        try {
          snapshot = await api(command);
        } catch (e) {
          if (!(e instanceof ApiRequestError) || e.code !== 'REQUEST_CONFLICT') throw e;
          // The receipt lookup on the server precedes its version check. A 409 means
          // this ID was not accepted, so refresh and rebase that same operation.
          const fresh = await api();
          const a = command.action;
          if (a.type === 'reply' && fresh.state.replies[a.eventId]?.text === a.text)
            snapshot = fresh;
          else {
            command = { ...command, version: fresh.version };
            localStorage.setItem(pendingKey, JSON.stringify(command));
            setPending(command);
            snapshot = await api(command);
          }
        }
        accept(snapshot);
        localStorage.removeItem(pendingKey);
        setPending(null);
        if (command.action.type === 'reply') {
          setFailedReply(null);
          cache('failed-reply', null);
        }
        terminal.current = false;
        return true;
      } catch (e) {
        terminal.current = e instanceof ApiRequestError && e.status >= 400 && e.status < 500;
        if (terminal.current) {
          if (command.action.type === 'reply') {
            setFailedReply(command);
            cache('failed-reply', command);
          }
          localStorage.removeItem(pendingKey);
          setPending(null);
          try {
            accept(await api());
          } catch {
            /* Preserve last confirmed data. */
          }
        }
        if (mounted.current)
          setError(
            e instanceof Error && /[\u3400-\u9fff]/.test(e.message)
              ? e.message
              : '暂未确认保存，连接恢复后会自动核对。',
          );
        return false;
      } finally {
        acting.current = false;
        if (mounted.current) setBusy(false);
      }
    },
    [accept],
  );
  const refresh = useCallback(async () => {
    if (acting.current) return;
    const old = pendingRead();
    if (old && !terminal.current) await send(old);
    if (acting.current) return;
    try {
      accept(await api());
      if (!pendingRead()) setError('');
    } catch (e) {
      if (mounted.current && !current.current)
        setError(e instanceof Error ? e.message : '暂时无法连接电脑。');
    } finally {
      if (mounted.current) setLoading(false);
    }
    void flushReads();
    void flushReactions();
  }, [accept, send, flushReads, flushReactions]);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    const tick = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 10000);
    const receiptTick = setInterval(() => {
      if (!document.hidden) void flushReads();
    }, 1500);
    const focus = () => {
      if (!document.hidden) void refresh();
    };
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', focus);
    return () => {
      mounted.current = false;
      clearInterval(tick);
      clearInterval(receiptTick);
      window.removeEventListener('focus', focus);
      document.removeEventListener('visibilitychange', focus);
    };
  }, [refresh, flushReads]);
  const mutate = async (action: JournalAction, retry = false) => {
    if (acting.current) return false;
    const old = pendingRead();
    if (old && !retry) {
      setError('上一条内容仍在核对，请稍后再试。');
      return false;
    }
    if (!current.current) {
      setError('请先连接电脑并读取手账。');
      return false;
    }
    if (action.type === 'reply') markRead([action.eventId]);
    return send(
      retry && old
        ? old
        : { requestId: crypto.randomUUID(), version: current.current.version, action },
    );
  };
  const dailyWrite = async (action: () => Promise<unknown>) => {
    if (acting.current || !data) return false;
    acting.current = true;
    setBusy(true);
    try {
      await action();
      accept(await api());
      setError('');
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作没有确认保存，请刷新核对。');
      return false;
    } finally {
      acting.current = false;
      setBusy(false);
    }
  };
  // Only the reply is optimistic; the persisted command retains its stable request ID.
  const action = pending?.action;
  const visible =
    data && action?.type === 'reply' && !data.state.replies[action.eventId]
      ? {
          ...data,
          state: {
            ...data.state,
            replies: {
              ...data.state.replies,
              [action.eventId]: { text: action.text, createdAt: new Date().toISOString() },
            },
          },
        }
      : data;
  return {
    data:
      visible && Object.keys(reactionPending).length
        ? {
            ...visible,
            daily: {
              ...visible.daily,
              events: visible.daily.events.map((event) =>
                Object.hasOwn(reactionPending, event.id)
                  ? { ...event, reaction: reactionPending[event.id]! }
                  : event,
              ),
            },
          }
        : visible,
    reactionPending,
    reactionError,
    flushReactions,
    error,
    busy,
    loading,
    pending,
    failedReply,
    markRead,
    markRepliesRead,
    refresh,
    mutate,
    retry: () =>
      pending
        ? mutate(pending.action, true)
        : failedReply
          ? send(failedReply)
          : Promise.resolve(false),
    react: async (id: string, value: DailyReaction) => {
      if (!current.current?.daily.events.some((event) => event.id === id)) return false;
      reactionQueue.current[id] = value;
      publishReactionQueue();
      setReactionError((old) => {
        const next = { ...old };
        delete next[id];
        return next;
      });
      void flushReactions();
      return true;
    },
    configure: (settings: DailySettings) => dailyWrite(() => configureDaily(settings)),
  };
}

const reactionNames: Record<string, string> = {
  heart: '比心',
  like: '赞',
  highfive: '击掌',
  cheer: '加油',
  wave: '加油',
  nice: 'NICE',
  wow: 'WOW',
  hug: '抱抱',
};
export const reactionIds: Record<string, DailyReaction> = {
  比心: 'heart',
  赞: 'like',
  击掌: 'highfive',
  加油: 'cheer',
  NICE: 'nice',
  WOW: 'wow',
  抱抱: 'hug',
};
export function projectJournal(data: JournalSnapshot | null) {
  const day =
    data?.daily.today ??
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
  const short = (value: string) => value.slice(5).replace('-', '.');
  const time = (value: string) =>
    new Date(value).toLocaleTimeString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  const moments = [
    ...(data?.state.posts ?? []).map((p) => ({
      ...p,
      date: short(p.day),
      owner: 'you' as const,
      replyReadId: p.characterReply ? p.id : undefined,
      interactionAt: p.characterReply?.createdAt ?? p.createdAt,
      replies: p.characterReply ? [{ owner: 'him' as const, text: p.characterReply.text }] : [],
    })),
    ...(data?.published ?? []).map((p) => ({
      ...p,
      date: short(p.day),
      owner: 'him' as const,
      replyReadId: undefined,
      interactionAt: p.createdAt,
      mood: undefined,
      replies: data?.state.replies[p.id]
        ? [{ owner: 'you' as const, text: data.state.replies[p.id]!.text }]
        : [],
    })),
  ].sort((a, b) => b.interactionAt.localeCompare(a.interactionAt));
  const activity = [
    ...(data?.daily.events ?? []).map((e) => ({
      id: e.id,
      time: time(e.occurredAt),
      day: e.day,
      text: `李泽言 · ${e.title}`,
      icon: e.kind === 'outing' ? '⌖' : '♨',
      reaction: e.reaction ? reactionNames[e.reaction] : undefined,
      owner: undefined as 'you' | undefined,
      createdAt: e.occurredAt,
    })),
    ...(data?.state.checks ?? [])
      .filter((c) => c.day === day)
      .map((c) => ({
        id: c.id,
        time: time(c.createdAt),
        day: c.day,
        text: `我的${c.name}打卡已完成`,
        icon: '✓',
        owner: 'you' as const,
        reaction: c.characterReaction ? reactionNames[c.characterReaction] : undefined,
        createdAt: c.createdAt,
      })),
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return {
    day,
    dateLabel: short(day),
    moments,
    activity,
    habits: (data?.state.habits ?? []).map((h) => ({
      ...h,
      done: data!.state.checks.some((c) => c.habitId === h.id && c.day === day),
    })),
    moodPublished: data?.state.posts.some((p) => p.day === day && p.mood !== undefined) ?? false,
  };
}
