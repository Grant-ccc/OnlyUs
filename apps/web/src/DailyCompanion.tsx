import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  DAILY_ITEMS,
  DAILY_SLOTS,
  DailyScheduleSchema,
  type DailySettings,
  type DailySnapshot,
  type DailyReaction,
  type DailyItem,
} from '@bys/shared';
import { configureDaily, loadDaily, reactDaily } from './api';
import './daily.css';

const clock = (date: string) =>
  new Date(date).toLocaleTimeString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
const reactions: [Exclude<DailyReaction, null>, string, string][] = [
  ['heart', '♡', '收到啦'],
  ['wave', '〰', '挥挥手'],
  ['hug', '♥', '抱一下'],
];
function ItemDrawing({ kind }: { kind: DailyItem }) {
  return (
    <svg
      viewBox="0 0 64 52"
      aria-hidden="true"
      className="daily-item-drawing"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === 'umbrella' ? (
        <>
          <path d="M8 28a24 23 0 0 1 48 0q-6-5-12 0-6-5-12 0-6-5-12 0-6-5-12 0Z" fill="#f1b9a0" />
          <path d="M32 5v36q0 9 8 7 5-1 4-7M20 28q0-18 12-23 12 5 12 23" />
          <path d="M32 2v3" />
        </>
      ) : kind === 'book' ? (
        <>
          <path d="M6 10q13-4 26 2 13-6 26-2v34q-13-4-26 2-13-6-26-2Z" fill="#f5d4a8" />
          <path d="M32 12v34M13 19l10 1m-10 6 10 1m-10 6 10 1M44 10v20l4-3 4 3V9" />
          <path d="M39 37h12" />
        </>
      ) : (
        <>
          <rect x="6" y="14" width="52" height="32" rx="7" fill="#e9c4af" />
          <path d="m19 14 4-7h18l4 7M11 12h7" />
          <circle cx="33" cy="30" r="12" fill="#fff0d8" />
          <circle cx="33" cy="30" r="7" />
          <circle cx="50" cy="21" r="2" />
          <path d="m28 25 3-1" />
        </>
      )}
    </svg>
  );
}
export function DailyCompanion() {
  const [data, setData] = useState<DailySnapshot | null>(null);
  const [day, setDay] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState('');
  const [form, setForm] = useState<DailySettings | null>(null);
  const epoch = useRef(0),
    acting = useRef(false);
  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setReceipt(''), 5000);
    return () => clearTimeout(timer);
  }, [receipt]);
  const read = useCallback(async () => {
    if (acting.current) return;
    const request = ++epoch.current;
    setLoading(true);
    try {
      const result = await loadDaily(day);
      if (request === epoch.current) {
        setData(result);
        setError('');
      }
    } catch {
      if (request === epoch.current) setError('暂时没连上，日常还没能更新。连接恢复后再来看看。');
    } finally {
      if (request === epoch.current) setLoading(false);
    }
  }, [day]);
  useEffect(() => {
    void read();
    const refresh = () => {
      if (!document.hidden) void read();
    };
    const timer = setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      epoch.current++;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [read]);
  async function act(operation: () => Promise<DailySnapshot>, text: string) {
    if (acting.current) return;
    acting.current = true;
    const request = ++epoch.current;
    setBusy(true);
    setError('');
    setReceipt('');
    try {
      const result = await operation();
      if (request === epoch.current) {
        setData(result);
        setReceipt(text);
        setForm(null);
        // Settings responses return today's record; reactions retain their original day.
        if (day && result.day !== day) setDay(undefined);
      }
    } catch (error) {
      if (request === epoch.current)
        setError(
          error instanceof Error
            ? `${error.message} 请重新读取，核对是否已保存。`
            : '暂时没能保存，请重新读取后再试。',
        );
    } finally {
      acting.current = false;
      if (request === epoch.current) {
        setBusy(false);
        setLoading(false);
      }
    }
  }
  function saveSchedule(event: FormEvent) {
    event.preventDefault();
    if (!form || !data) return;
    const valid = DailyScheduleSchema.safeParse(form.schedule);
    if (!valid.success) {
      setError('请按一天中的先后顺序填写作息时间。');
      return;
    }
    void act(() => configureDaily(form), '明天起，按新的作息安排。');
  }
  return (
    <section className="daily-companion" aria-label="陪伴日常" aria-busy={loading || busy}>
      {error && (
        <div className="daily-error" role="alert">
          <p>{error}</p>
          {data && <small>现在显示的是上次读到的记录。</small>}
          <button className="text-button" disabled={busy || loading} onClick={() => void read()}>
            重新读取日常
          </button>
        </div>
      )}
      {!data ? (
        <div className="daily-empty">
          <span aria-hidden="true">♡</span>
          <h3>{loading ? '翻开今天的手账…' : '日常，慢慢写在这里'}</h3>
          <p>连接电脑后，就能看看他的一天。</p>
        </div>
      ) : (
        <>
          <section className="daily-now" aria-label="此时此刻">
            <div className="daily-now-heading">
              <span>{error ? '上次看到他' : '此时此刻'}</span>
              <small>{clock(data.serverTime)} · 北京时间</small>
            </div>
            <div className="daily-now-body">
              <div>
                <h3>{data.current.label}</h3>
                <p>{clock(data.current.since)} 起</p>
              </div>
              <span className={`daily-seal daily-seal-${data.current.kind}`} aria-hidden="true">
                {data.current.kind === 'sleep'
                  ? '晚安'
                  : ['lunch', 'dinner'].includes(data.current.kind)
                    ? '食光'
                    : data.current.kind === 'outing'
                      ? '沿途'
                      : '日常'}
              </span>
            </div>
            <details
              className="daily-arrange"
              onToggle={(event) => {
                if (event.currentTarget.open && !form) setForm(structuredClone(data.settings));
              }}
            >
              <summary>
                看看他的作息 <span aria-hidden="true">＋</span>
              </summary>
              <p className="daily-caption">今天已经写好的安排会保留；调整从明天开始。</p>
              <form onSubmit={saveSchedule}>
                <div className="daily-times">
                  {DAILY_SLOTS.map(([key, label]) => (
                    <label key={key}>
                      {label}
                      <input
                        type="time"
                        required
                        value={form?.schedule[key] ?? data.settings.schedule[key]}
                        disabled={busy}
                        onChange={(event) =>
                          setForm((old) => ({
                            ...(old ?? data.settings),
                            schedule: {
                              ...(old ?? data.settings).schedule,
                              [key]: event.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                  ))}
                </div>
                <button className="secondary full" disabled={busy || !form}>
                  保存明天的作息
                </button>
              </form>
            </details>
          </section>
          <section className="daily-feed" aria-label="日常动态">
            <header className="daily-section-title">
              <h3>日常剪贴</h3>
              <label>
                <span className="sr-only">查看哪一天的日常</span>
                <select
                  aria-label="查看哪一天的日常"
                  value={data.day}
                  disabled={busy}
                  onChange={(event) => {
                    setDay(event.target.value);
                    setReceipt('');
                  }}
                >
                  {data.days.map((value) => (
                    <option key={value} value={value}>
                      {value === data.today ? '今天' : value.slice(5).replace('-', '月') + '日'}
                    </option>
                  ))}
                </select>
              </label>
            </header>
            {!data.events.length && (
              <p className="daily-caption daily-waiting">
                今天的第一条还没写下。等他醒来，再看看吧。
              </p>
            )}
            <ol className="daily-entries">
              {[...data.events].reverse().map((event) => (
                <li className="daily-entry" key={event.id}>
                  <time dateTime={event.occurredAt}>{clock(event.occurredAt)}</time>
                  <article>
                    <h4>{event.title}</h4>
                    <p>{event.text}</p>
                    {event.item && (
                      <span className="daily-item-tag">
                        随身带着 · {DAILY_ITEMS.find((i) => i.id === event.item)?.name}
                      </span>
                    )}
                    <div className="daily-reactions" role="group" aria-label={`回应${event.title}`}>
                      {reactions.map(([value, icon, label]) => (
                        <button
                          key={value}
                          aria-pressed={event.reaction === value}
                          disabled={busy}
                          onClick={() =>
                            void act(
                              () => reactDaily(event.id, event.reaction === value ? null : value),
                              event.reaction === value
                                ? '回应已收回。'
                                : '这份回应留在这条日常旁边了。',
                            )
                          }
                        >
                          <span aria-hidden="true">{icon}</span>
                          {label}
                        </button>
                      ))}
                    </div>
                  </article>
                </li>
              ))}
            </ol>
          </section>
          <section className="daily-packing" aria-label="出门带什么">
            <div className="daily-section-title">
              <h3>出门，带上这一件</h3>
              <small>{data.nextOutingDay === data.today ? '今天' : '明天'}外出</small>
            </div>
            <p className="daily-caption">替他选一件，看看沿途会留下什么。</p>
            <div className="daily-items" role="group" aria-label="选择随身物品">
              {DAILY_ITEMS.map((item) => (
                <button
                  key={item.id}
                  aria-pressed={data.settings.nextItem === item.id}
                  disabled={busy}
                  onClick={() =>
                    void act(
                      () => configureDaily({ ...data.settings, nextItem: item.id }),
                      `已选好${item.name}，下次外出会带上。`,
                    )
                  }
                >
                  <ItemDrawing kind={item.id} />
                  <strong>{item.name}</strong>
                  <small>{data.settings.nextItem === item.id ? '已经放好 ♡' : item.note}</small>
                </button>
              ))}
            </div>
            <small className="daily-caption">
              选择会保留到你下次更换。已经发生的见闻不会改变。
            </small>
          </section>
          <div className="daily-receipt" role="status">
            {receipt}
          </div>
        </>
      )}
    </section>
  );
}
