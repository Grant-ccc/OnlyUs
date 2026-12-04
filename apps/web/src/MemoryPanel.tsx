import { useEffect, useState, type FormEvent } from 'react';
import { JournalSnapshotSchema, type Memory, type MemoryInput } from '@bys/shared';
import { listMemories, createMemory, editMemory, removeMemory } from './api';
import { transport } from './lan';
import './memory.css';
const names = { preference: '偏好', ongoing: '最近的事', promise: '共同约定' };
const dayAfterWeek = () =>
  new Date(Date.now() + 7 * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
export function MemoryPanel({ embedded = false }: { embedded?: boolean }) {
  const [items, setItems] = useState<Memory[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<MemoryInput['kind']>('preference'),
    [text, setText] = useState(''),
    [date, setDate] = useState(''),
    [editing, setEditing] = useState<Memory | null>(null),
    [deleting, setDeleting] = useState<string | null>(null);
  const [source, setSource] = useState<MemoryInput['sourceLabel']>('手动记录');
  const [sources, setSources] = useState<
    | { id: string; text: string; label: MemoryInput['sourceLabel']; kind: MemoryInput['kind'] }[]
    | null
  >(null);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const refresh = async () => setItems((await listMemories()).memories);
  useEffect(() => {
    let alive = true;
    listMemories()
      .then((r) => {
        if (alive) setItems(r.memories);
      })
      .catch(() => {
        if (alive) setError('记忆暂时没有取回来，请重试。');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  function reset() {
    setEditing(null);
    setText('');
    setKind('preference');
    setDate('');
    setSource('手动记录');
    setRequestId(crypto.randomUUID());
  }
  function select(item: Memory) {
    setEditing(item);
    setKind(item.kind);
    setText(item.text);
    setSource('手动记录');
    setDate(
      item.kind === 'preference'
        ? ''
        : item.expiresAt
          ? new Date(item.expiresAt).toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' })
          : '',
    );
    setError('');
  }
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : '暂时没有保存，请重试。');
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await run(async () => {
      const expiresAt = date ? new Date(`${date}T23:59:59+08:00`).toISOString() : null;
      if (editing)
        await editMemory(editing.id, {
          version: editing.version,
          kind,
          text: text.trim(),
          expiresAt,
          state: 'active',
        });
      else
        await createMemory({ requestId, kind, text: text.trim(), expiresAt, sourceLabel: source });
      reset();
    });
  }
  async function loadSources() {
    await run(async () => {
      const r = await transport('/api/journal');
      if (r.status !== 200) throw new Error('手账暂时无法读取。');
      const { state, published } = JournalSnapshotSchema.parse(r.data);
      setSources([
        ...state.memos
          .filter((m) => m.done && m.reflection?.trim())
          .slice(-8)
          .reverse()
          .map((m) => ({
            id: `reflection:${m.id}`,
            text: `已完成约定「${m.text.slice(0, 60)}」${m.completedAt ? `（${new Date(m.completedAt).toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' })}）` : ''}。我的心得：${m.reflection!.slice(0, 200)}`,
            label: '约定心得' as const,
            kind: 'ongoing' as const,
          })),
        ...state.memos
          .filter((m) => !m.done)
          .slice(0, 8)
          .map((m) => ({
            id: m.id,
            text: m.text,
            label: '共同约定' as const,
            kind: 'promise' as const,
          })),
        ...state.posts.slice(0, 5).map((p) => ({
          id: p.id,
          text: p.text,
          label: '手账留言' as const,
          kind: 'ongoing' as const,
        })),
        ...Object.entries(state.replies)
          .slice(-5)
          .reverse()
          .map(([id, r]) => ({
            id,
            text: published.some((p) => p.id === id)
              ? `关于动态「${published.find((p) => p.id === id)!.text.slice(0, 60)}」，我的留言：${r.text}`
              : `我的动态留言：${r.text}`,
            label: '手账留言' as const,
            kind: 'ongoing' as const,
          })),
        ...state.checks
          .slice(-5)
          .reverse()
          .map((c) => ({
            id: c.id,
            text: `${c.day}完成了${c.name}打卡。`,
            label: '我的打卡' as const,
            kind: 'ongoing' as const,
          })),
      ]);
    });
  }
  return (
    <section className="memory-page" aria-label="关于你的记忆">
      <header className="memory-heading">
        {!embedded && <small>OUR LITTLE NOTES</small>}
        {!embedded && <h1>关于你的记忆</h1>}
        <p>你确认的，才认真记下。</p>
      </header>
      <p className="memory-intro">
        只在话题相关时参考。最近的事默认保留七天；偏好和约定可长期保留。你随时可以纠正或删除。
      </p>
      <form className="memory-note" onSubmit={submit}>
        <h2>{editing?.state === 'pending' ? '确认这件事' : editing ? '修改记忆' : '记下一件事'}</h2>
        <fieldset disabled={busy}>
          <label>
            分类
            <select
              aria-label="记忆分类"
              value={kind}
              onChange={(e) => {
                const k = e.target.value as MemoryInput['kind'];
                setKind(k);
                setDate(k === 'ongoing' ? dayAfterWeek() : '');
                setRequestId(crypto.randomUUID());
              }}
            >
              {Object.entries(names).map(([id, n]) => (
                <option key={id} value={id}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            要记住的内容
            <textarea
              aria-label="记忆内容"
              maxLength={300}
              rows={3}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setRequestId(crypto.randomUUID());
              }}
              placeholder="例如：我不吃香菜。"
              required
            />
          </label>
          <label>
            记到哪一天
            <input
              aria-label="记忆到期日期"
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setRequestId(crypto.randomUUID());
              }}
            />
          </label>
          <small>
            {kind === 'ongoing' && !date ? '未指定时按七天处理。' : '留空表示长期保留。'}
          </small>
          <div className="memory-controls">
            <button type="submit" className="primary" disabled={!text.trim()}>
              {busy ? '保存中…' : editing?.state === 'pending' ? '确认记住' : '保存记忆'}
            </button>
            {editing && (
              <button type="button" className="secondary" onClick={reset}>
                取消修改
              </button>
            )}
          </div>
        </fieldset>
        <button
          type="button"
          className="memory-link"
          disabled={busy}
          onClick={() => void loadSources()}
        >
          从手账选一件事 ↗
        </button>
        {sources && (
          <div className="memory-sources">
            <p>先选取并核对内容，再点保存。</p>
            {sources.length ? (
              sources.map((s) => (
                <button
                  type="button"
                  key={s.id + s.label}
                  disabled={busy}
                  onClick={() => {
                    reset();
                    setText(s.text.slice(0, 300));
                    setKind(s.kind);
                    setDate(s.kind === 'ongoing' ? dayAfterWeek() : '');
                    setSource(s.label);
                    setSources(null);
                  }}
                >
                  <small>{s.label}</small>
                  {s.text}
                </button>
              ))
            ) : (
              <p>暂时没有可选内容，也可以直接手写。</p>
            )}
            <button type="button" onClick={() => setSources(null)}>
              收起
            </button>
          </div>
        )}
      </form>
      {error && (
        <p className="memory-error" role="alert">
          {error}
          <button type="button" disabled={busy} onClick={() => void run(refresh)}>
            刷新记忆
          </button>
        </p>
      )}
      {loading ? (
        <p role="status">正在翻开记忆…</p>
      ) : (
        <>
          {!items.length && (
            <p className="memory-empty">
              这里还没有记下的事。也可以在聊天中说“记住：……”，再来这里确认。
            </p>
          )}
          {(['pending', 'active', 'resolved'] as const).map((state) => {
            const entries = items.filter((m) => m.state === state);
            if (!entries.length) return null;
            return (
              <section
                key={state}
                aria-label={
                  state === 'pending' ? '待你确认' : state === 'active' ? '已经记下' : '已完成'
                }
              >
                <h2 className="memory-group-title">
                  {state === 'pending' ? '待你确认' : state === 'active' ? '已经记下' : '已完成'}
                </h2>
                {entries.map((m) => {
                  const expired = !!m.expiresAt && Date.parse(m.expiresAt) <= Date.now();
                  return (
                    <article
                      className={`memory-note ${expired || state === 'resolved' ? 'memory-muted' : ''}`}
                      key={m.id}
                    >
                      <small>
                        {names[m.kind]} · {m.sourceLabel} {expired ? '· 已到期' : ''}
                      </small>
                      <p className="memory-text">{m.text}</p>
                      <small>
                        {m.expiresAt
                          ? `记至 ${new Date(m.expiresAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })}`
                          : '长期保留'}
                        {state === 'pending' ? ' · 尚未用于回复' : ''}
                      </small>
                      <div className="memory-controls">
                        <button
                          type="button"
                          className="memory-link"
                          disabled={busy}
                          onClick={() => {
                            select(m);
                            window.scrollTo({ top: 0, behavior: 'instant' });
                          }}
                        >
                          {state === 'pending' ? '核对并确认' : '修改'}
                        </button>
                        {state === 'active' && m.kind !== 'preference' && (
                          <button
                            type="button"
                            className="memory-link"
                            disabled={busy}
                            onClick={() =>
                              void run(() =>
                                editMemory(m.id, {
                                  version: m.version,
                                  kind: m.kind,
                                  text: m.text,
                                  expiresAt: m.expiresAt,
                                  state: 'resolved',
                                }),
                              )
                            }
                          >
                            这件事已结束
                          </button>
                        )}
                        <button
                          type="button"
                          className="memory-link"
                          disabled={busy}
                          onClick={() => setDeleting(m.id)}
                        >
                          删除
                        </button>
                      </div>
                      {deleting === m.id && (
                        <div className="memory-delete" role="group" aria-label="确认删除记忆">
                          <span>删除后不再作为记忆引用，原聊天和手账仍保留。</span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void run(async () => {
                                await removeMemory(m.id, m.version);
                                if (editing?.id === m.id) reset();
                                setDeleting(null);
                              })
                            }
                          >
                            确认删除
                          </button>
                          <button type="button" disabled={busy} onClick={() => setDeleting(null)}>
                            取消
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </section>
            );
          })}
        </>
      )}
    </section>
  );
}
