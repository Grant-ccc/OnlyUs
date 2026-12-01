import { useCallback, useEffect, useRef, useState } from 'react';
import {
  JournalSnapshotSchema,
  JournalCommandSchema,
  type JournalSnapshot,
  type JournalAction,
  type JournalCommand,
  type DailyReaction,
  type DailySettings,
} from '@bys/shared';
import { transport } from './lan';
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
  const [data, setData] = useState<JournalSnapshot | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [pending, setPending] = useState<JournalCommand | null>(pendingRead);
  const epoch = useRef(0);
  const acting = useRef(false),
    mounted = useRef(true),
    current = useRef(data);
  current.current = data;
  const accept = useCallback((snapshot: JournalSnapshot) => {
    if (!mounted.current) return;
    setData((old) => (old && old.version > snapshot.version ? old : snapshot));
    localStorage.setItem('bys:avatar-pair', snapshot.state.avatar);
    setError('');
  }, []);
  const refresh = useCallback(async () => {
    if (acting.current) return;
    const request = ++epoch.current;
    try {
      const next = await api();
      if (request === epoch.current) accept(next);
    } catch (e) {
      if (mounted.current)
        setError(
          e instanceof Error && /[\u3400-\u9fff]/.test(e.message)
            ? e.message
            : '暂时无法连接电脑，请检查两端组网和电脑服务，或在设置里核对连接。',
        );
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [accept]);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    const tick = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 10000);
    const focus = () => {
      if (!document.hidden) void refresh();
    };
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', focus);
    return () => {
      mounted.current = false;
      clearInterval(tick);
      window.removeEventListener('focus', focus);
      document.removeEventListener('visibilitychange', focus);
    };
  }, [refresh]);
  const mutate = async (action: JournalAction, retry = false) => {
    if (acting.current) return false;
    const old = pendingRead();
    if (old && !retry) {
      setError('上次保存结果尚未确认，请先点“重试上次保存”。');
      return false;
    }
    if (!current.current) {
      setError('请先连接电脑并读取手账。');
      return false;
    }
    const command =
      retry && old
        ? old
        : { requestId: crypto.randomUUID(), version: current.current.version, action };
    epoch.current++;
    acting.current = true;
    setBusy(true);
    // Persist before sending so a response lost during navigation can be retried with the same ID.
    try {
      localStorage.setItem(pendingKey, JSON.stringify(command));
      setPending(command);
      accept(await api(command));
      localStorage.removeItem(pendingKey);
      setPending(null);
      return true;
    } catch (e) {
      if (e instanceof ApiRequestError && e.status >= 400 && e.status < 500) {
        localStorage.removeItem(pendingKey);
        setPending(null);
      }
      setError(
        e instanceof Error && /[\u3400-\u9fff]/.test(e.message)
          ? e.message
          : '保存结果尚未确认，请重试上次保存。',
      );
      return false;
    } finally {
      acting.current = false;
      setBusy(false);
    }
  };
  const dailyWrite = async (action: () => Promise<unknown>) => {
    if (acting.current || !data) return false;
    epoch.current++;
    acting.current = true;
    setBusy(true);
    try {
      await action();
      accept(await api());
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作没有确认保存，请刷新核对。');
      return false;
    } finally {
      acting.current = false;
      setBusy(false);
    }
  };
  return {
    data,
    error,
    busy,
    loading,
    pending,
    refresh,
    mutate,
    retry: () => (pending ? mutate(pending.action, true) : Promise.resolve(false)),
    react: (id: string, value: DailyReaction) => dailyWrite(() => reactDaily(id, value)),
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
      replies: p.characterReply ? [{ owner: 'him' as const, text: p.characterReply.text }] : [],
    })),
    ...(data?.published ?? []).map((p) => ({
      ...p,
      date: short(p.day),
      owner: 'him' as const,
      mood: undefined,
      replies: data?.state.replies[p.id]
        ? [{ owner: 'you' as const, text: data.state.replies[p.id]!.text }]
        : [],
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
