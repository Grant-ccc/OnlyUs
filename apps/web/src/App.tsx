import { SettingsPane } from './SettingsPane';
import { MemoryPanel } from './MemoryPanel';
import { transport } from './lan';
import { cached, cache, ChatCacheSchema } from './local-cache';
import { acknowledgeChatMessages } from './chat-notifications';
import { z } from 'zod';
import { JournalNav } from './JournalNav';
import { avatarSource, avatarPairs } from './reference-flow/AvatarPair';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  SendMessageSchema,
  type Conversation,
  type Message,
  type SendMessage,
  type ServiceHealth,
  type AiInfo,
  type ReplyResult,
} from '@bys/shared';
import {
  ApiRequestError,
  bootstrap,
  health,
  loadHistory,
  recentHistory,
  newMessages,
  sendMessage,
  aiInfo,
  generateReply,
  replyStatus,
} from './api';
import './development.css';
import './journal.css';
import { isAndroid, getConnection, configureConnection, forgetConnection } from './lan';
import { saveChatExport } from './chat-export';
import { useKeyboardVisible } from './useKeyboardVisible';
import { DailyCompanion } from './DailyCompanion';

type Page = 'home' | 'chat' | 'album' | 'settings' | 'memory' | 'trip';
type SettingsDetail = 'connection' | 'memory' | 'model' | 'history' | 'about';
const settingsTitles: Record<SettingsDetail, string> = {
  connection: '电脑连接',
  memory: '关于你的记忆',
  model: '文字模型',
  history: '聊天记录',
  about: '关于应用',
};
function settingsFromHash(): SettingsDetail | null {
  const key = location.hash.split('/')[1];
  if (key === 'pairing') return 'connection';
  return key && Object.hasOwn(settingsTitles, key) ? (key as SettingsDetail) : null;
}
type Tab = '日常记录' | '习惯打卡' | '备忘录';
const liZeyanCard =
  'https://assets.papegames.com/nikkiweb/papegame/evolcn/material/0z4alhmm/7f87410a5193ff1f6dcbbbc9445ab469-sz_621101.jpg';
const journalDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Shanghai',
  month: '2-digit',
  day: '2-digit',
});
type ReplacementStatus = Pick<ReplyResult, 'state' | 'error'> & { sourceId: string };
const paths: Record<string, ReactNode> = {
  home: <path d="m2 10 10-8 10 8M5 9v13h14V9M10 22v-8h5v8" />,
  chat: (
    <>
      <path d="M5 3h14a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H9l-5 3v-4a3 3 0 0 1-2-3V6a3 3 0 0 1 3-3Z" />
      <path d="M7 11h.1m4.9 0h.1m4.9 0h.1" />
    </>
  ),
  album: (
    <>
      <rect x="2" y="2" width="20" height="20" rx="4" />
      <path d="m3 18 6-7 5 5 4-7 4 5" />
      <circle cx="8" cy="7" r="1" />
    </>
  ),
  connection: (
    <>
      <path d="M3 8a14 14 0 0 1 18 0M6 12a9 9 0 0 1 12 0M9 16a4 4 0 0 1 6 0" />
      <circle cx="12" cy="20" r=".7" />
    </>
  ),
  computer: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 22h8M12 17v5" />
    </>
  ),
  history: (
    <>
      <rect x="5" y="2" width="14" height="20" rx="2" />
      <path d="M9 7h6M9 12h6M9 17h3" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7h.01" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3" />
    </>
  ),
  heart: <path d="M12 21 3 12C-3 5 7-2 12 5c5-7 15 0 9 7Z" />,
  back: <path d="m15 3-9 9 9 9" />,
  check: <path d="m3 12 6 6L22 3" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v7l5 3" />
    </>
  ),
};
function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {paths[name] || paths.heart}
    </svg>
  );
}
function Avatar({ you = false }: { you?: boolean }) {
  const cached = localStorage.getItem('bys:avatar-pair');
  const pair = avatarPairs.find((p) => p.id === cached) ?? avatarPairs[0]!;
  return (
    <span
      className={`avatar ${you ? 'you' : ''}`}
      role="img"
      aria-label={you ? '你的头像' : '李泽言的头像'}
    >
      <img className="paired-portrait" src={avatarSource(pair.id, you)} alt="" />
    </span>
  );
}
function Panel({
  title,
  children,
  right,
}: {
  title: string;
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panel-header">
        <span>{title}</span>
        {right}
      </div>
      {children}
    </section>
  );
}
function Plush() {
  return (
    <svg className="plush" viewBox="0 0 160 150" aria-hidden="true">
      <ellipse cx="80" cy="137" rx="54" ry="9" fill="#e9cbbd" />
      <circle cx="42" cy="39" r="19" fill="#c18570" />
      <circle cx="118" cy="39" r="19" fill="#c18570" />
      <circle cx="42" cy="39" r="11" fill="#f2cdb7" />
      <circle cx="118" cy="39" r="11" fill="#f2cdb7" />
      <rect x="45" y="89" width="70" height="49" rx="26" fill="#bf8270" />
      <ellipse cx="80" cy="65" rx="59" ry="48" fill="#e5b395" />
      <ellipse cx="80" cy="85" rx="23" ry="17" fill="#fff0db" />
      <circle cx="57" cy="66" r="4" fill="#634339" />
      <circle cx="103" cy="66" r="4" fill="#634339" />
      <ellipse cx="80" cy="79" rx="6" ry="4" fill="#634339" />
      <path d="M80 82v5m-7 0q7 8 14 0" fill="none" stroke="#634339" strokeWidth="2.3" />
      <ellipse cx="40" cy="80" rx="10" ry="5" fill="#d88e7d" />
      <ellipse cx="120" cy="80" rx="10" ry="5" fill="#d88e7d" />
      <path d="m58 102 22 10 22-10v17l-22-7-22 7Z" fill="#a33232" />
    </svg>
  );
}
function readOutbox(conversationId: string): SendMessage[] {
  try {
    const raw = JSON.parse(
      localStorage.getItem(`bys:outbox:${conversationId}`) ??
        sessionStorage.getItem(`bys:outbox:${conversationId}`) ??
        '[]',
    );
    const parsed = z
      .array(SendMessageSchema)
      .max(20)
      .safeParse(Array.isArray(raw) ? raw : raw ? [raw] : []);
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

function mergeReply(messages: Message[], reply: Message): Message[] {
  const existing = messages.find((m) => m.id === reply.id);
  if (!existing) return [...messages, reply].sort((a, b) => a.sequence - b.sequence);
  if ((existing.version ?? 0) >= (reply.version ?? 0)) return messages;
  return messages.map((m) => (m.id === reply.id ? reply : m));
}

function replacementCheckNeeded(sourceId: string): ReplacementStatus {
  return {
    sourceId,
    state: 'running',
    error: {
      code: 'CHECK_NEEDED',
      message: '重生成结果尚未确认，请先检查记录。',
      retryable: false,
    },
  };
}

export function App() {
  const keyboardVisible = useKeyboardVisible();
  const [initialCache] = useState(() => cached('chat', ChatCacheSchema));
  const [pairing, setPairing] = useState('');
  const [connectionAddress, setConnectionAddress] = useState('');
  const [pairingError, setPairingError] = useState('');
  const [pairingBusy, setPairingBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState('');
  useEffect(() => {
    if (isAndroid())
      void getConnection()
        .then((c) => setConnectionAddress(c.server))
        .catch(() => {});
  }, []);
  const [ai, setAi] = useState<AiInfo | null>(null);
  const [reply, setReply] = useState<ReplyResult | null>(null);
  const [replyPhase, setReplyPhase] = useState<'typing' | 'checking' | null>(null);
  const replying = replyPhase !== null;
  const [replyError, setReplyError] = useState('');
  const [replacement, setReplacement] = useState<ReplacementStatus | null>(null);
  const replyRef = useRef(false);
  const [page, setPage] = useState<Page>(() =>
      location.hash.startsWith('#settings') ? 'settings' : 'chat',
    ),
    [tab, setTab] = useState<Tab>('日常记录');
  const [settingsDetail, setSettingsDetail] = useState<SettingsDetail | null>(settingsFromHash);
  useEffect(() => {
    const onHash = () => {
      if (location.hash.startsWith('#settings')) {
        setPage('settings');
        setSettingsDetail(settingsFromHash());
      } else if (location.hash === '#chat') setPage('chat');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const openSettings = (detail: SettingsDetail | null) => {
    setSettingsDetail(detail);
    setPage('settings');
    location.hash = detail ? `settings/${detail}` : 'settings';
  };
  const [service, setService] = useState<ServiceHealth | null>(null),
    [conversations, setConversations] = useState<Conversation[]>(initialCache?.conversations ?? []),
    [conversationId, setConversationId] = useState(initialCache?.conversationId ?? '');
  const [receipts, setReceipts] = useState<Record<string, string>>(initialCache?.receipts ?? {});
  const [localReadIds, setLocalReadIds] = useState(
    () => new Set(cached('chat-read-ids', z.array(z.string())) ?? []),
  );
  const [messages, setMessages] = useState<Message[]>(initialCache?.messages ?? []),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState('');
  const [hasMore, setHasMore] = useState(initialCache?.hasMore ?? false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const olderBusy = useRef(false),
    prepend = useRef<number | null>(null),
    nearBottom = useRef(true);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  useEffect(() => {
    if (conversationId && conversations.length)
      cache('chat', {
        conversations,
        conversationId,
        messages: messages.slice(-10),
        receipts,
        hasMore: hasMore || messages.length > 10,
      });
  }, [conversationId, conversations, messages, receipts, hasMore]);
  const [draft, setDraft] = useState(''),
    [outboxes, setOutboxes] = useState<SendMessage[]>([]),
    [sending, setSending] = useState(false),
    [sendError, setSendError] = useState('');
  const outbox = outboxes[0] ?? null;
  const outboxQueue = useRef<SendMessage[]>([]);
  const publishOutbox = (id: string, queue: SendMessage[]) => {
    if (queue.length) localStorage.setItem(`bys:outbox:${id}`, JSON.stringify(queue));
    else localStorage.removeItem(`bys:outbox:${id}`);
    sessionStorage.removeItem(`bys:outbox:${id}`);
    outboxQueue.current = queue;
    setOutboxes(queue);
  };
  const [notice, setNotice] = useState(''),
    [habitCounts, setHabitCounts] = useState([0, 0, 0]);
  const historyRef = useRef<HTMLDivElement>(null),
    noticeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestEpoch = useRef(0),
    sendingRef = useRef(false);
  const notify = (text: string) => {
    setNotice(text);
    if (noticeRef.current) clearTimeout(noticeRef.current);
    noticeRef.current = setTimeout(() => setNotice(''), 3000);
  };
  const refresh = useCallback(async () => {
    const epoch = ++requestEpoch.current;
    setLoading(true);
    setLoadError('');
    try {
      const [status, list] = await Promise.all([health(), bootstrap()]);
      if (epoch !== requestEpoch.current) return;
      setService(status);
      if (status.database !== 'connected')
        throw new Error('数据库尚未就绪，暂时不能保存或读取聊天。');
      const selected = list[0];
      if (!selected) throw new Error('没有可用会话');
      const slice = await recentHistory(selected.id);
      const data = slice.messages;
      if (epoch !== requestEpoch.current) return;
      setConversations(list);
      setConversationId(selected.id);
      setMessages(data);
      setHasMore(slice.hasMore);
      setLoading(false);
      setReply(null);
      setReplyError('');
      setReplacement(null);
      // Read-only: refreshing must never start a paid generation.
      if (status.ai === 'configured') {
        const info = await aiInfo();
        if (epoch !== requestEpoch.current) return;
        setAi(info);
        const last = data.filter((m) => m.role === 'user').at(-1);
        if (last) {
          const existing = data.find((m) => m.replyToMessageId === last.id);
          if (!existing) {
            const state = await replyStatus(selected.id, last.id);
            if (epoch === requestEpoch.current) {
              setReply(state);
              const saved = state.message;
              if (saved) setMessages((old) => mergeReply(old, saved));
            }
          } else if (existing.version) {
            try {
              const state = await replyStatus(selected.id, last.id, true);
              if (epoch === requestEpoch.current) {
                setReplacement({ sourceId: last.id, state: state.state, error: state.error });
                const saved = state.message;
                if (saved) setMessages((old) => mergeReply(old, saved));
              }
            } catch {
              if (epoch === requestEpoch.current) setReplacement(replacementCheckNeeded(last.id));
            }
          }
        }
      } else setAi(null);
      const pending = readOutbox(selected.id).filter(
        (input) => !data.some((m) => m.clientRequestId === input.clientRequestId),
      );
      publishOutbox(selected.id, pending);
      setSendError(pending.length ? '上次发送结果待核对，请重试保存。' : '');
    } catch (error) {
      if (epoch === requestEpoch.current) {
        setLoadError(error instanceof Error ? error.message : '本地服务暂时不可用');
      }
    } finally {
      if (epoch === requestEpoch.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    return () => {
      requestEpoch.current++;
      if (noticeRef.current) clearTimeout(noticeRef.current);
    };
  }, [refresh]);
  useLayoutEffect(() => {
    const el = historyRef.current;
    if (page !== 'chat' || !el) return;
    if (prepend.current !== null) {
      el.scrollTop += el.scrollHeight - prepend.current;
      prepend.current = null;
      return;
    }
    if (nearBottom.current) el.scrollTo({ top: el.scrollHeight, behavior: 'instant' });
  }, [messages, outbox, page, keyboardVisible]);
  async function olderMessages() {
    if (!hasMore || olderBusy.current || !conversationId || !messagesRef.current.length) return;
    olderBusy.current = true;
    setLoadingOlder(true);
    try {
      const slice = await recentHistory(conversationId, messagesRef.current[0]!.sequence);
      if (historyRef.current) prepend.current = historyRef.current.scrollHeight;
      setMessages((old) => slice.messages.reduce(mergeReply, old));
      setHasMore(slice.hasMore);
    } catch {
      /* Keep the current page; pulling again retries this read. */
    } finally {
      olderBusy.current = false;
      setLoadingOlder(false);
    }
  }
  useEffect(() => {
    if (page !== 'chat' || !conversationId || service?.database !== 'connected') return;
    let alive = true,
      busy = false;
    async function poll() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const cursor = messagesRef.current.at(-1)?.sequence ?? 0;
        const [slice, overview] = await Promise.all([
          newMessages(conversationId, cursor),
          transport('/api/chat/overview'),
        ]);
        if (!alive) return;
        if (slice.messages.length) setMessages((old) => slice.messages.reduce(mergeReply, old));
        if (overview.status === 200) {
          setReceipts(overview.data.receipts);
          cache('chat-overview', overview.data);
          window.dispatchEvent(new Event('bys:chat-read'));
        }
        const last = messagesRef.current.filter((m) => m.role === 'user').at(-1);
        if (last && !messagesRef.current.some((m) => m.replyToMessageId === last.id))
          setReply(await replyStatus(conversationId, last.id));
      } catch {
        /* Cached history remains visible through a temporary outage. */
      } finally {
        busy = false;
      }
    }
    void poll();
    const timer = setInterval(() => void poll(), 1500);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [page, conversationId, service?.database]);
  useEffect(() => {
    if (page !== 'chat' || !conversationId) return;
    const root = historyRef.current;
    if (!root) return;
    const queued = new Set<string>(),
      visible = new Map<string, number>();
    const seen = new Set(cached('chat-read-ids', z.array(z.string())) ?? []);
    // Unacknowledged local reads are resent after re-entry, even while their badge is hidden.
    const acknowledged = new Set(Object.keys(receipts));
    for (const id of seen)
      if (!acknowledged.has(id) && messages.some((m) => m.id === id && m.role === 'assistant'))
        queued.add(id);
    let flushing = false;
    async function flush() {
      if (!queued.size || flushing) return;
      flushing = true;
      const ids = [...queued].slice(0, 100);
      try {
        const r = await transport(`/api/conversations/${conversationId}/read`, {
          method: 'POST',
          body: JSON.stringify({ ids }),
        });
        if (r.status === 200) {
          for (const id of ids) queued.delete(id);
          const now = new Date().toISOString();
          setReceipts((old) => ({ ...old, ...Object.fromEntries(ids.map((id) => [id, now])) }));
        }
      } catch {
        /* Retry receipts, never the model call. */
      } finally {
        flushing = false;
      }
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.messageId!;
          if (
            e.isIntersecting &&
            e.intersectionRect.height >=
              Math.min(
                e.boundingClientRect.height * 0.55,
                (e.rootBounds?.height ?? innerHeight) * 0.55,
              )
          ) {
            if (!visible.has(id)) visible.set(id, Date.now());
          } else visible.delete(id);
        }
      },
      { root, threshold: [0, 0.01, 0.1, 0.25, 0.55] },
    );
    const readNext = () => {
      if (document.hidden) return;
      const next = messages
        .filter(
          (m) =>
            m.role === 'assistant' &&
            !seen.has(m.id) &&
            visible.has(m.id) &&
            Date.now() - visible.get(m.id)! >= 1000,
        )
        .sort((a, b) => a.sequence - b.sequence)
        .slice(0, 2);
      if (!next.length) return;
      for (const m of next) {
        seen.add(m.id);
        queued.add(m.id);
      }
      cache('chat-read-ids', [...seen]);
      setLocalReadIds(new Set(seen));
      acknowledgeChatMessages(next);
      void flush();
    };
    const observe = () => {
      visible.clear();
      if (!document.hidden) {
        observer.disconnect();
        root.querySelectorAll('[data-message-id]').forEach((el) => observer.observe(el));
      }
    };
    observe();
    document.addEventListener('visibilitychange', observe);
    const timer = setInterval(() => {
      readNext();
      void flush();
    }, 1200);
    return () => {
      observer.disconnect();
      visible.clear();
      document.removeEventListener('visibilitychange', observe);
      clearInterval(timer);
    };
  }, [page, conversationId, messages.map((m) => m.id).join(',')]);
  async function askForReply(messageId: string, retry = false, checkOnly = false) {
    if (replyRef.current || !conversationId) return;
    replyRef.current = true;
    setReplyPhase(checkOnly ? 'checking' : 'typing');
    setReplyError('');
    try {
      const result = checkOnly
        ? await replyStatus(conversationId, messageId)
        : await generateReply(conversationId, messageId, retry);
      setReply(result);
      const saved = result.message;
      if (saved) setMessages((old) => mergeReply(old, saved));
      void aiInfo()
        .then(setAi)
        .catch(() => {});
    } catch (error) {
      setReplyError(error instanceof Error ? error.message : '回复结果尚未确认，请先检查记录。');
    } finally {
      replyRef.current = false;
      setReplyPhase(null);
    }
  }
  async function replaceLatest(sourceId: string, version?: number) {
    if (!connected || !conversationId || replyRef.current || sendingRef.current || outbox) return;
    replyRef.current = true;
    setReplyPhase(version === undefined ? 'checking' : 'typing');
    const epoch = requestEpoch.current;
    try {
      const result =
        version === undefined
          ? await replyStatus(conversationId, sourceId, true)
          : await generateReply(conversationId, sourceId, false, {
              version,
              requestId: crypto.randomUUID(),
            });
      if (epoch !== requestEpoch.current) return;
      setReplacement({ sourceId, state: result.state, error: result.error });
      const saved = result.message;
      if (saved) setMessages((old) => mergeReply(old, saved));
      void aiInfo()
        .then((info) => {
          if (epoch === requestEpoch.current) setAi(info);
        })
        .catch(() => {});
    } catch (error) {
      if (epoch !== requestEpoch.current) return;
      if (
        version !== undefined &&
        error instanceof ApiRequestError &&
        error.status < 500 &&
        !['AI_BUSY', 'AI_REPLY_CHANGED'].includes(error.code)
      ) {
        setReplacement({
          sourceId,
          state: 'failed',
          error: {
            code: error.code,
            message: error.message,
            retryable: error.code !== 'AI_NEWER_MESSAGE',
          },
        });
      } else {
        setReplacement(replacementCheckNeeded(sourceId));
      }
    } finally {
      replyRef.current = false;
      setReplyPhase(null);
    }
  }
  async function save(_retry?: SendMessage) {
    if (!conversationId || sendingRef.current) return;
    const epoch = requestEpoch.current;
    sendingRef.current = true;
    setSending(true);
    setSendError('');
    try {
      while (outboxQueue.current.length) {
        const input = outboxQueue.current[0]!;
        const saved = await sendMessage(conversationId, input);
        if (epoch !== requestEpoch.current) return;
        setMessages((old) => mergeReply(old, saved));
        publishOutbox(
          conversationId,
          outboxQueue.current.filter((item) => item.clientRequestId !== input.clientRequestId),
        );
        setReply(null);
        if (service?.ai === 'configured') void askForReply(saved.id);
      }
    } catch (error) {
      setSendError(error instanceof Error ? error.message : '发送结果尚未确认，请检查后重试。');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSend || !draft.trim()) return;
    const parsed = SendMessageSchema.safeParse({
      clientRequestId: crypto.randomUUID(),
      text: draft,
    });
    if (!parsed.success) {
      notify('请输入 1—2000 字的消息');
      return;
    }
    try {
      publishOutbox(conversationId, [...outboxQueue.current, parsed.data]);
    } catch {
      notify('本机暂时无法保存待发送消息，请稍后再试。');
      return;
    }
    setDraft('');
    if (!sendError) void save();
  }
  const connected = !loading && service?.database === 'connected' && !loadError;
  const canSend = connected && outboxes.length < 20 && !pairingBusy;
  const canExport =
    connected && !!conversationId && !sending && !replying && !exporting && !pairingBusy;
  const aiEnabled = service?.ai === 'configured';
  const modelStatus = !connected ? '服务待连接' : aiEnabled ? 'DeepSeek聊天' : 'AI 待配置';
  const lastUser = messages.filter((m) => m.role === 'user').at(-1);
  const lastReply = lastUser && messages.find((m) => m.replyToMessageId === lastUser.id);
  const needsReply = lastUser && !lastReply;
  const latestReplacement = replacement?.sourceId === lastUser?.id ? replacement : null;
  const statusText = loading
    ? '正在连接本地服务'
    : connected
      ? `MySQL 已连接 · ${aiEnabled ? 'DeepSeek已配置' : 'AI 待配置密钥'}`
      : service?.database === 'unavailable'
        ? '数据库尚未就绪'
        : isAndroid()
          ? connectionAddress
            ? '电脑连接需要检查'
            : '尚未连接电脑'
          : '本地服务连接需要检查';
  const go = (next: Page) => {
    if (next === 'home') {
      window.location.assign('/');
      return;
    }
    if (next === 'settings') openSettings(null);
    else {
      setPage(next);
      location.hash = next;
    }
  };
  async function exportChat() {
    if (!canExport) return;
    const epoch = requestEpoch.current;
    setExporting(true);
    setExportResult('');
    try {
      const history = await loadHistory(conversationId);
      if (epoch !== requestEpoch.current) return;
      const result = await saveChatExport(history);
      if (epoch !== requestEpoch.current) return;
      setExportResult(
        {
          empty: '还没有已保存的聊天消息。',
          saved: '聊天记录已保存。',
          cancelled: '已取消保存。',
          download: '已发起下载，请查看浏览器下载记录。',
        }[result],
      );
    } catch (error) {
      if (epoch === requestEpoch.current)
        setExportResult(
          error instanceof Error ? `导出失败。${error.message}` : '导出失败，请重试。',
        );
    } finally {
      setExporting(false);
    }
  }
  const header = (title: string, sub?: string) => (
    <header className="topbar">
      <button className="icon-button" onClick={() => go('home')} aria-label="返回日常">
        <Icon name="back" />
      </button>
      <div className="title-block">
        <h2>{title}</h2>
        {sub && <small>{sub}</small>}
      </div>
      {page !== 'chat' && (
        <button className="icon-button" onClick={() => go('settings')} aria-label="设置">
          <Icon name="gear" />
        </button>
      )}
      {page === 'chat' && <span className="chat-header-spacer" aria-hidden="true" />}
    </header>
  );
  async function connectPhone() {
    setPairingBusy(true);
    setPairingError('');
    try {
      const connection = await configureConnection(pairing);
      // Changing servers must not retain a previous server's messages or pending send.
      requestEpoch.current++;
      setMessages([]);
      setLocalReadIds(new Set());
      outboxQueue.current = [];
      setOutboxes([]);
      setConversationId('');
      setService(null);
      setLoading(false);
      setConnectionAddress(connection.server);
      setPairing('');
      await refresh();
    } catch (error) {
      setPairingError(error instanceof Error ? error.message : '连接配置无法保存。');
    } finally {
      setPairingBusy(false);
    }
  }
  function home() {
    return (
      <>
        <header className="topbar">
          <span className="icon-button" aria-hidden="true">
            <Icon name="home" />
          </span>
          <h2>在你身边</h2>
          <button className="icon-button" onClick={() => go('settings')} aria-label="设置">
            <Icon name="gear" />
          </button>
        </header>
        <div className="page-scroll">
          <section className="journal-intro">
            <div>
              <span>我们的手账</span>
              <h3>今天，也在一起</h3>
            </div>
            <span className="journal-date">{journalDate.format().replace('/', '·')}</span>
          </section>
          <section className="pair">
            <div className="pair-faces">
              <div className="person">
                <Avatar />
                <strong>李泽言</strong>
              </div>
              <span className="pair-heart">♥</span>
              <div className="person">
                <Avatar you />
                <strong>你</strong>
              </div>
            </div>
            <span className="journal-stamp">
              两人的
              <br />
              日常
            </span>
          </section>
          {!connected && (
            <div className="connection-strip">
              <span className="connection-dot" />
              <span>{statusText}</span>
              <button onClick={() => void refresh()} disabled={loading || sending}>
                重连
              </button>
            </div>
          )}
          <div className="tabs" role="tablist">
            {(['日常记录', '习惯打卡', '备忘录'] as Tab[]).map((t) => (
              <button
                key={t}
                className={tab === t ? 'active' : ''}
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </div>
          {tab === '日常记录' ? (
            <DailyCompanion />
          ) : tab === '习惯打卡' ? (
            <Panel title="习惯打卡" right={<small>迁移预览 · 当前会话内记录</small>}>
              {['喝水', '运动', '睡觉'].map((habit, i) => (
                <div className="habit" key={habit}>
                  <span className={`habit-icon ${habitCounts[i] ? 'done' : ''}`}>
                    <Icon name={habitCounts[i] ? 'check' : 'clock'} />
                  </span>
                  <div className="habit-body">
                    <h3>{habit}</h3>
                    <small>
                      {habitCounts[i]
                        ? `本次预览已记录 ${habitCounts[i]} 次`
                        : '按你的方式，慢慢来'}
                    </small>
                  </div>
                  <button
                    onClick={() => {
                      setHabitCounts((old) => old.map((n, j) => (i === j ? n + 1 : n)));
                      notify('已记录本次预览，正式习惯存储后续接入');
                    }}
                  >
                    记录 ＋
                  </button>
                </div>
              ))}
            </Panel>
          ) : (
            <Panel title="两人的备忘录">
              <div className="panel-content">
                <span className="pill">约定功能待接入</span>
                <h3>留一段共同的时间</h3>
                <p className="muted">
                  后续可以从聊天里确认约定，再写入日程。当前不会自动创建任何安排。
                </p>
                <button className="secondary full section-gap" onClick={() => go('chat')}>
                  先说说今天的事
                </button>
              </div>
            </Panel>
          )}
        </div>
      </>
    );
  }
  function chat() {
    return (
      <>
        {header('李泽言')}
        <div className="journal-chat-title">
          <strong>我们的便笺</strong>
          <span>{journalDate.format().replace('/', '·')}</span>
        </div>
        {(!connected || !aiEnabled) && !messages.length && (
          <div className="chat-banner" role="status">
            <strong>
              {loading ? '正在读取聊天…' : connected ? '暂时只能保存消息' : '暂时无法连接'}
            </strong>
            {!loading && (
              <small>
                {connected
                  ? '消息会保留。回复功能需要在电脑上配置。'
                  : loadError || '可以先写下想说的话，连接后再发送。'}
              </small>
            )}
            {!connected && !loading && (
              <button className="text-button" onClick={() => void refresh()}>
                重新连接 →
              </button>
            )}
          </div>
        )}
        <div
          className="chat-history"
          ref={historyRef}
          aria-live="polite"
          onScroll={() => {
            const el = historyRef.current;
            if (!el) return;
            nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            if (el.scrollTop < 30) void olderMessages();
          }}
        >
          {hasMore && (
            <button
              className="chat-older text-button"
              disabled={loadingOlder}
              onClick={() => void olderMessages()}
            >
              {loadingOlder ? '…' : '更早消息'}
            </button>
          )}
          {connected && !messages.length && !outbox && (
            <div className="first-message">
              <Plush />
              <h3>从一句日常开始</h3>
              <p>今天有什么事，想留在这里？</p>
            </div>
          )}
          {messages.map((m) => (
            <div
              className={`message ${m.role === 'user' ? 'you' : 'him'}`}
              key={m.id}
              data-message-id={m.role === 'assistant' ? m.id : undefined}
            >
              <Avatar you={m.role === 'user'} />
              <div className="message-body">
                <div className="bubble">{m.text}</div>
                <time className="message-state" dateTime={m.createdAt}>
                  {new Date(m.createdAt).toLocaleString('zh-CN', {
                    month: 'numeric',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  {m.role !== 'system' && (
                    <span
                      className="message-receipt"
                      data-read={
                        !!receipts[m.id] || (m.role === 'assistant' && localReadIds.has(m.id))
                      }
                      aria-label={`${m.role === 'assistant' ? '李泽言消息' : '你的消息'}${receipts[m.id] || (m.role === 'assistant' && localReadIds.has(m.id)) ? '已读' : '未读'}`}
                    >
                      {' '}
                      ·{' '}
                      {receipts[m.id] || (m.role === 'assistant' && localReadIds.has(m.id))
                        ? '已读'
                        : '未读'}
                    </span>
                  )}
                </time>
              </div>
            </div>
          ))}
          {aiEnabled && needsReply && !replying && (replyError || reply?.state === 'failed') && (
            <div className="reply-control">
              <p role="status">{replyError || reply?.error?.message || '这条消息尚未收到回复。'}</p>
              {(!reply || reply.state === 'idle') && !replyError && (
                <button className="pill" onClick={() => void askForReply(lastUser.id)}>
                  让他回复
                </button>
              )}
              {!!replyError && (
                <button className="pill" onClick={() => void askForReply(lastUser.id, false, true)}>
                  检查回复结果
                </button>
              )}
              {reply?.state === 'failed' && reply.error?.retryable && (
                <button className="pill" onClick={() => void askForReply(lastUser.id, true)}>
                  重新尝试回复
                </button>
              )}
            </div>
          )}
          {aiEnabled && lastUser && lastReply?.version && !lastReply.replyGroupId && !replying && (
            <div
              className={`reply-control${!latestReplacement?.error && latestReplacement?.state !== 'running' ? ' journal-regenerate' : ''}`}
            >
              {latestReplacement?.error && <p role="status">{latestReplacement.error.message}</p>}
              {latestReplacement?.state === 'running' ? (
                <button
                  className="pill"
                  disabled={!canSend || !!outbox || sending || replying}
                  onClick={() => void replaceLatest(lastUser.id)}
                >
                  检查重生成结果
                </button>
              ) : (
                (!latestReplacement?.error || latestReplacement.error.retryable) && (
                  <button
                    className="pill"
                    disabled={!canSend || !!outbox || sending || replying}
                    onClick={() => void replaceLatest(lastUser.id, lastReply.version)}
                  >
                    重生成最新回复
                  </button>
                )
              )}
            </div>
          )}
          {outboxes
            .filter((input) => !messages.some((m) => m.clientRequestId === input.clientRequestId))
            .map((input, index) => (
              <div className="message you" key={input.clientRequestId}>
                <Avatar you />
                <div className="message-body">
                  <div className="bubble">{input.text}</div>
                  <div className="message-state">
                    {index === 0 ? (sending ? '发送中…' : '待确认') : '待发送'}
                  </div>
                  {index === 0 && sendError && (
                    <div className="send-failure" role="alert">
                      <span>{sendError}</span>
                      <button className="pill" onClick={() => void save(input)} disabled={sending}>
                        重试保存
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
        </div>
        <form className="composer" onSubmit={submit}>
          <textarea
            aria-label="聊天消息"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              !connected
                ? '可以先写，连接后再发送…'
                : outboxes.length >= 20
                  ? '待发送较多，可以先继续写…'
                  : '想和他说点什么…'
            }
            maxLength={2000}
            rows={2}
          />
          <button className="primary" disabled={!canSend || !draft.trim()}>
            {!connected || aiEnabled ? '发送' : '保存消息'}
          </button>
        </form>
      </>
    );
  }
  const connectionTone = connected
    ? 'ready'
    : !loading && loadError && (!isAndroid() || connectionAddress)
      ? 'error'
      : 'neutral';
  const connectionLabel = loading
    ? '连接中'
    : connected
      ? '已连接'
      : connectionTone === 'error'
        ? '需检查'
        : '未连接';
  function settingsRow(detail: SettingsDetail, icon: string, value?: string, tone = 'neutral') {
    return (
      <button className="settings-row" onClick={() => openSettings(detail)}>
        <span className={`settings-row-icon settings-icon-${icon}`}>
          <Icon name={icon} />
        </span>
        <span className="settings-row-label">{settingsTitles[detail]}</span>
        {value && (
          <span className="settings-row-value" data-tone={tone}>
            <i aria-hidden="true" />
            {value}
          </span>
        )}
        <span className="settings-chevron" aria-hidden="true">
          ›
        </span>
      </button>
    );
  }
  function settings() {
    return (
      <>
        <header className="topbar settings-topbar">
          {settingsDetail && (
            <button
              className="icon-button settings-back"
              onClick={() => openSettings(null)}
              aria-label="返回设置"
            >
              <Icon name="back" />
            </button>
          )}
          <div className="title-block">
            <h2>{settingsDetail ? settingsTitles[settingsDetail] : '我们的设置'}</h2>
          </div>
        </header>
        <SettingsPane key={settingsDetail ?? 'index'} view={settingsDetail ?? 'index'}>
          {!settingsDetail && (
            <>
              <div className="settings-list" aria-label="连接设置">
                {settingsRow('connection', 'computer', connectionLabel, connectionTone)}
              </div>
              <div className="settings-list" aria-label="陪伴与聊天设置">
                {settingsRow('memory', 'heart')}
                {settingsRow(
                  'model',
                  'chat',
                  !connected ? '待连接' : aiEnabled ? '已配置' : '待配置',
                  connected && aiEnabled ? 'ready' : 'neutral',
                )}
                {settingsRow('history', 'history')}
              </div>
              <div className="settings-list" aria-label="应用信息">
                {settingsRow('about', 'info')}
              </div>
            </>
          )}
          {settingsDetail === 'memory' && <MemoryPanel embedded />}
          {settingsDetail === 'connection' && (
            <section className="settings-group">
              <h3 className="settings-connection-state" data-tone={connectionTone}>
                <i aria-hidden="true" />
                {connected
                  ? '电脑已连接'
                  : loading
                    ? '正在连接电脑'
                    : connectionTone === 'error'
                      ? '连接需要检查'
                      : '尚未连接电脑'}
              </h3>
              <p className="muted">
                {isAndroid()
                  ? '电脑开机并保持服务运行，就能继续查看和记录。跨网络时请同时开启 EasyTier。'
                  : '电脑服务运行后，就能继续查看和记录。'}
              </p>
              {loadError && (
                <p className="connection-error" role="alert">
                  {loadError}
                </p>
              )}
              <button
                className="primary full settings-action"
                disabled={loading || sending || replying || exporting}
                onClick={() => void refresh()}
              >
                重新连接与读取历史
              </button>
              <details data-reading-key="connection-info" className="settings-disclosure">
                <summary>连接详情</summary>
                <p className="muted">{statusText}</p>
                <p className="muted">
                  可以通过 EasyTier 跨网络连接，或使用同一
                  Wi-Fi。记录由电脑保存，连接中断时会保留已有内容。
                </p>
              </details>
            </section>
          )}
          {isAndroid() && settingsDetail === 'connection' && (
            <section className="settings-group settings-pairing-group">
              <details
                data-reading-key="pairing"
                className="settings-pairing"
                open={!connectionAddress || undefined}
              >
                <summary>{connectionAddress ? '修改连接配置' : '添加连接配置'}</summary>
                <p className="muted">把电脑生成的完整连接配置粘贴到下面，再保存即可。</p>
                {connectionAddress && (
                  <details data-reading-key="address" className="settings-disclosure">
                    <summary>当前连接地址</summary>
                    <p className="settings-address">{connectionAddress}</p>
                  </details>
                )}
                <label className="connection-label">
                  电脑连接配置
                  <textarea
                    aria-label="电脑连接配置"
                    value={pairing}
                    onChange={(e) => setPairing(e.target.value)}
                    maxLength={4096}
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="off"
                    placeholder="粘贴电脑生成的整段连接配置"
                    disabled={pairingBusy || sending || replying || exporting || !!outbox}
                  />
                </label>
                {pairingError && (
                  <p className="connection-error" role="alert">
                    {pairingError}
                  </p>
                )}
                {!!outbox && (
                  <p className="soft-note">请先在聊天页确认上一条消息的保存结果，再更换连接。</p>
                )}
                <button
                  className="primary full settings-action"
                  disabled={
                    !pairing.trim() || pairingBusy || sending || replying || exporting || !!outbox
                  }
                  onClick={() => void connectPhone()}
                >
                  {pairingBusy ? '正在连接…' : '保存并连接'}
                </button>
                {connectionAddress && (
                  <div className="settings-disconnect">
                    <p className="muted">只解除这台手机的连接，聊天记录仍保存在电脑。</p>
                    <button
                      className="text-button"
                      disabled={pairingBusy || sending || replying || exporting || !!outbox}
                      onClick={() => {
                        void forgetConnection()
                          .then(() => {
                            requestEpoch.current++;
                            setPairing('');
                            setConnectionAddress('');
                            setMessages([]);
                            setLocalReadIds(new Set());
                            outboxQueue.current = [];
                            setOutboxes([]);
                            setConversationId('');
                            setService(null);
                            setLoadError('连接已解除，请重新配置。');
                          })
                          .catch(() => setPairingError('无法解除连接，请重试。'));
                      }}
                    >
                      解除本机连接
                    </button>
                  </div>
                )}
              </details>
            </section>
          )}
          {settingsDetail === 'about' && (
            <section className="settings-group">
              <h3>在你身边</h3>
              <p className="muted">
                两个人的日常手账，记下平常的小事。
                <br />
                日常记录、习惯打卡、备忘录与聊天，慢慢积累在这里。
              </p>
              <p className="soft-note">
                记录保存在你的电脑上。连接暂时中断时，已保存的内容仍会保留。
              </p>
            </section>
          )}
          {settingsDetail === 'model' && (
            <section className="settings-group">
              <p className="settings-caption">DeepSeek</p>
              <p className="muted">
                {!connected
                  ? '连接电脑后，可以查看回复服务的状态。'
                  : aiEnabled
                    ? '回复服务已配置，可以继续和他说说话。'
                    : '回复服务还未配置，请在电脑上完成设置。'}
              </p>
              {ai?.budget && (
                <details data-reading-key="budget" className="settings-disclosure settings-budget">
                  <summary>
                    <span>本月用量</span>
                    <span>
                      约 ¥{ai.budget.spent.toFixed(2)} / ¥{ai.budget.limit.toFixed(2)}
                    </span>
                  </summary>
                  <p className="muted">
                    本月累计 ¥{ai.budget.spent.toFixed(4)}，进行中的回复预留 ¥
                    {ai.budget.reserved.toFixed(4)}
                    。费用按高峰无缓存价格保守估算，实际账单以 DeepSeek 为准；不含图片与服务器费用。
                  </p>
                </details>
              )}
              <details data-reading-key="model-info" className="settings-disclosure">
                <summary>模型与隐私说明</summary>
                <p className="muted">
                  DeepSeek Flash · 非思考模式。配置状态以电脑为准，实际可用性以回复结果为准。
                </p>
                <p className="muted">
                  生成回复时，必要的角色设定、对话、相关记忆和日常上下文会发送给
                  DeepSeek。密钥只保存在电脑上。
                </p>
              </details>
            </section>
          )}
          {settingsDetail === 'history' && (
            <section className="settings-group">
              <p className="settings-caption">当前会话</p>
              <p className="muted">
                {conversations[0]?.title || '连接电脑后查看聊天记录'}
                <br />
                聊天记录保存在电脑上，可以导出一份文字备份。
              </p>
              <button
                className="primary full settings-action"
                disabled={!canExport}
                onClick={() => void exportChat()}
              >
                {exporting ? '正在导出…' : '导出聊天记录（TXT）'}
              </button>
              <p className="muted">导出包含已保存的聊天正文和时间，请妥善保存文件。</p>
              {exportResult && <p role="status">{exportResult}</p>}
            </section>
          )}
        </SettingsPane>
      </>
    );
  }
  const placeholder = (
    title: string,
    subtitle: string,
    text: string,
    action: string,
    target: Page,
  ) => (
    <>
      {header(title, subtitle)}
      <div className="page-scroll">
        <div className="empty-state">
          <Plush />
          <h3>{title === '两人的相册' ? '第一段回忆，正在路上' : title}</h3>
          <p className="muted">{text}</p>
          <button className="primary" onClick={() => go(target)}>
            {action}
          </button>
        </div>
        <p className="soft-note">
          当前只迁移布局，尚未启用这个模块的正式数据或生成服务。完整交互参考仍保留在仓库的原型目录。
        </p>
      </div>
    </>
  );
  return (
    <div className={`app-shell${isAndroid() ? ' native-shell' : ''}`}>
      <aside className="studio">
        <div className="eyebrow">PRIVATE DAYS / DEVELOPMENT</div>
        <h1>
          在你身边
          <span>
            让平常的日子，
            <br />
            慢慢成为回忆。
          </span>
        </h1>
        <p>暖酒红 · React 开发版</p>
        <div className="studio-line" />
        <p className="description">
          先把一句话认真存好，
          <br />
          再让每一次回应接得上。
        </p>
        <div className={`service-card ${connected ? 'ready' : ''}`}>
          <span>{connected ? '消息存储可用' : '等待本地服务'}</span>
          <p>{statusText}</p>
          <button
            className="text-button"
            disabled={loading || sending || replying}
            onClick={() => void refresh()}
          >
            重新检查连接 →
          </button>
        </div>
        <p className="studio-note">
          {connected ? '真实消息存储' : '消息存储待连接'} · {modelStatus}
          <br />
          {!connected
            ? '连接成功后再读取模型配置状态。'
            : aiEnabled
              ? '生成回复按实际用量计费。'
              : '未配置密钥时不会发起付费调用。'}
        </p>
      </aside>
      <main
        className={`phone journal-theme journal-${page}${keyboardVisible ? ' keyboard-visible' : ''}`}
        aria-label="手机开发版"
      >
        <div id="screen">
          {page === 'home' ? (
            home()
          ) : page === 'chat' ? (
            chat()
          ) : page === 'settings' ? (
            settings()
          ) : page === 'album' ? (
            placeholder(
              '两人的相册',
              '把平常的日子，慢慢留下来',
              '照片、纪念物和共同经历会在这里慢慢积累。',
              '去和他说说话',
              'chat',
            )
          ) : page === 'memory' ? (
            <MemoryPanel />
          ) : (
            placeholder(
              '为他准备出行',
              '小物品，也会带来不同的见闻',
              '物品分支与角色日程将在后续里程碑接入。',
              '返回日常',
              'home',
            )
          )}
        </div>
        {!keyboardVisible && (
          <JournalNav
            active={page === 'settings' || page === 'memory' ? 'settings' : 'chat'}
            onSelect={(id) => {
              if (id === 'chat' || id === 'settings') {
                if (id === 'settings') openSettings(null);
                else {
                  setPage(id);
                  location.hash = id;
                }
              } else location.assign(`/#${id}`);
            }}
          />
        )}
        {!isAndroid() && <div className="home-indicator" />}
      </main>
      <div id="toast" className={notice ? 'show' : ''} role="status">
        {notice}
      </div>
    </div>
  );
}
