import { useEditorBack } from './useEditorBack';
import { useEffect, useRef, useState } from 'react';
import {
  FEED_TEXT_MAX,
  FeedPageSchema,
  FeedPostCreateSchema,
  FeedPublishResultSchema,
  type FeedPost,
} from '@bys/shared';
import { ShellIcon } from './shell-icons';
import { demoFeedPosts } from './developer-preview';

type Request = (path: string, body?: object) => Promise<{ status: number; data: any }>;
type Draft = { id: string; text: string };

function formatTime(value: string) {
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('month')}月${part('day')}日 ${part('hour')}:${part('minute')}`;
}

function mergePosts(current: FeedPost[] | null, incoming: FeedPost[]) {
  const posts = new Map((current ?? []).map((post) => [post.id, post]));
  for (const post of incoming) {
    if ((posts.get(post.id)?.version ?? 0) < post.version) posts.set(post.id, post);
  }
  return [...posts.values()].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id),
  );
}

export function FeedPage({
  request,
  composeOpen,
  onComposeOpenChange,
  developerPreview,
}: {
  request: Request;
  composeOpen: boolean;
  onComposeOpenChange: (open: boolean) => void;
  developerPreview: boolean;
}) {
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [initialError, setInitialError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [demoPosts] = useState(() => demoFeedPosts());

  async function fetchPage(cursor?: string) {
    const query = new URLSearchParams({ limit: '20' });
    if (cursor) query.set('cursor', cursor);
    const response = await request(`/feed?${query.toString()}`);
    if (response.status !== 200) throw new Error('动态加载失败。');
    return FeedPageSchema.parse(response.data);
  }

  const firstPageFailed = useRef(false);
  const pageGeneration = useRef(0);
  async function loadInitial() {
    const generation = ++pageGeneration.current;
    firstPageFailed.current = false;
    setInitialError('');
    setNextCursor(null);
    try {
      const page = await fetchPage();
      if (generation !== pageGeneration.current) return;
      setPosts((current) => mergePosts(current, page.posts));
      setNextCursor(page.nextCursor);
    } catch {
      if (generation !== pageGeneration.current) return;
      firstPageFailed.current = true;
      setInitialError('动态加载失败，请检查连接后重试。');
    }
  }

  useEffect(() => {
    if (!developerPreview) {
      setPosts(null);
      void loadInitial();
    }
    return () => {
      pageGeneration.current++;
    };
  }, [developerPreview]);

  useEffect(() => {
    if (composeOpen && !draft) setDraft({ id: crypto.randomUUID(), text: '' });
    if (!composeOpen) {
      setDiscardOpen(false);
      setPublishError('');
    }
  }, [composeOpen]);

  function closeCompose() {
    setDiscardOpen(false);
    setPublishError('');
    setDraft(null);
    onComposeOpenChange(false);
  }

  const { cancelNavigation, discardAndLeave } = useEditorBack(composeOpen, () => {
    if (discardOpen) {
      cancelNavigation();
      setDiscardOpen(false);
    } else requestClose();
  });

  function requestClose() {
    if (publishing) return;
    if (draft?.text) {
      setDiscardOpen(true);
      return;
    }
    closeCompose();
  }

  useEffect(() => {
    if (!composeOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (discardOpen) {
        cancelNavigation();
        setDiscardOpen(false);
      } else requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [composeOpen, discardOpen, publishing, draft]);

  useEffect(() => {
    if (composeOpen) {
      if (!returnFocus.current && document.activeElement instanceof HTMLElement)
        returnFocus.current = document.activeElement;
      const frame = requestAnimationFrame(() => {
        const target = discardOpen
          ? dialogRef.current?.querySelector<HTMLElement>('[role="dialog"]')
          : dialogRef.current?.querySelector<HTMLElement>('[role="dialog"] textarea');
        target?.focus();
      });
      return () => cancelAnimationFrame(frame);
    }
    returnFocus.current?.focus();
    returnFocus.current = null;
  }, [composeOpen, discardOpen]);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    const generation = pageGeneration.current;
    setLoadingMore(true);
    setMoreError('');
    try {
      const page = await fetchPage(nextCursor);
      if (generation !== pageGeneration.current) return;
      setPosts((current) => mergePosts(current, page.posts));
      setNextCursor(page.nextCursor);
    } catch {
      if (generation !== pageGeneration.current) return;
      setMoreError('加载更早动态失败，请重试。');
    } finally {
      setLoadingMore(false);
    }
  }

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    if (!draft || publishing) return;
    const parsed = FeedPostCreateSchema.safeParse(draft);
    if (!parsed.success) {
      setPublishError(`请输入 1—${FEED_TEXT_MAX} 字的动态。`);
      return;
    }
    setPublishing(true);
    setPublishError('');
    try {
      const response = await request('/feed', parsed.data);
      if (response.status !== 200) {
        setPublishError(
          response.status === 409
            ? '这条动态可能已发布，请关闭后刷新动态列表。'
            : response.status === 400
              ? '内容格式不正确，请检查后重试。'
              : '发布失败，内容已保留，请稍后重试。',
        );
        return;
      }
      const result = FeedPublishResultSchema.parse(response.data);
      setPosts((current) => mergePosts([result.post], current ?? []));
      if (firstPageFailed.current) void loadInitial();
      closeCompose();
    } catch {
      setPublishError('连接中断，内容已保留，请重试。');
    } finally {
      setPublishing(false);
    }
  }

  const visiblePosts = developerPreview ? demoPosts : posts;

  return (
    <>
      {developerPreview && (
        <div className="ou-feed-demo-banner" role="status">
          <strong>开发展示</strong>
          <span>以下内容仅用于界面预览，不会保存。</span>
        </div>
      )}
      {!developerPreview && !posts && !initialError && (
        <p className="ou-empty" role="status">
          正在加载动态…
        </p>
      )}
      {!developerPreview && initialError && (
        <section className="ou-feed-state" role="alert">
          <h2>暂时没能加载动态</h2>
          <p>{initialError}</p>
          <button onClick={() => void loadInitial()}>重试</button>
        </section>
      )}
      {!developerPreview && posts?.length === 0 && (
        <section className="ou-empty">
          <h2>还没有动态</h2>
          <p>想分享的时候，写下第一条。</p>
        </section>
      )}
      {visiblePosts && visiblePosts.length > 0 && (
        <div className="ou-feed-timeline" aria-label="共享动态时间线">
          {visiblePosts.map((post) => (
            <article
              key={post.id}
              className={`ou-feed-post${post.author === 'user' ? ' ou-own' : ''}`}
              data-post-id={post.id}
            >
              <header>
                <div className="ou-feed-avatar" aria-hidden="true">
                  {post.author === 'user' ? '你' : '言'}
                </div>
                <strong>{post.author === 'user' ? '你' : '李泽言'}</strong>
                <time dateTime={post.createdAt}>· {formatTime(post.createdAt)}</time>
                {post.author === 'user' && (
                  <button
                    className="ou-feed-action ou-feed-more"
                    disabled
                    aria-label="管理我的动态（暂未接入）"
                  >
                    <ShellIcon name="more" />
                  </button>
                )}
              </header>
              <p className="ou-feed-body">{post.text}</p>
              <div className="ou-feed-actions" aria-label="动态互动（后续接入）">
                <button disabled aria-label="表情回应（暂未接入）">
                  <ShellIcon name="heart" />
                </button>
                <button disabled aria-label="评论（暂未接入）">
                  <ShellIcon name="comment" />
                </button>
                <button disabled aria-label="分享到 Chat（暂未接入）">
                  <ShellIcon name="send" />
                </button>
              </div>
            </article>
          ))}
          {!developerPreview && (nextCursor || moreError) && (
            <div className="ou-feed-more-wrap">
              {moreError && (
                <p role="alert">
                  {moreError}{' '}
                  <button disabled={loadingMore} onClick={() => void loadMore()}>
                    重试
                  </button>
                </p>
              )}
              {!moreError && nextCursor && (
                <button disabled={loadingMore} onClick={() => void loadMore()}>
                  {loadingMore ? '正在加载…' : '加载更早动态'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {composeOpen && draft && (
        <div
          className="ou-plan-overlay"
          ref={dialogRef}
          onClick={(event) => {
            if (event.target !== event.currentTarget) return;
            if (discardOpen) {
              cancelNavigation();
              setDiscardOpen(false);
            } else requestClose();
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Tab') return;
            const panel = dialogRef.current?.querySelector<HTMLElement>('[role="dialog"]');
            const items = panel
              ? Array.from(
                  panel.querySelectorAll<HTMLElement>(
                    'button:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
                  ),
                ).filter((item) => item.getClientRects().length > 0)
              : [];
            const first = items[0];
            const last = items[items.length - 1];
            if (
              event.shiftKey &&
              (document.activeElement === first || document.activeElement === panel)
            ) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }}
        >
          {discardOpen ? (
            <section
              role="dialog"
              aria-modal="true"
              aria-label="放弃未保存内容？"
              tabIndex={-1}
              className="ou-plan-dialog"
            >
              <header className="ou-plan-panel-heading">
                <h3>放弃未保存内容？</h3>
                <button
                  className="ou-plan-close"
                  aria-label="关闭浮窗"
                  onClick={() => {
                    cancelNavigation();
                    setDiscardOpen(false);
                  }}
                >
                  关闭
                </button>
              </header>
              <footer className="ou-plan-actions">
                <button
                  onClick={() => {
                    cancelNavigation();
                    setDiscardOpen(false);
                  }}
                >
                  继续编辑
                </button>
                <button
                  className="ou-plan-solid"
                  onClick={() => {
                    discardAndLeave();
                    closeCompose();
                  }}
                >
                  放弃
                </button>
              </footer>
            </section>
          ) : (
            <section
              role="dialog"
              aria-modal="true"
              aria-label="写一条动态"
              tabIndex={-1}
              className="ou-plan-dialog ou-feed-compose"
            >
              <header className="ou-plan-panel-heading">
                <h3>写一条动态</h3>
                <button
                  type="button"
                  className="ou-plan-close"
                  aria-label="关闭浮窗"
                  disabled={publishing}
                  onClick={requestClose}
                >
                  关闭
                </button>
              </header>
              <form onSubmit={(event) => void publish(event)}>
                <label>
                  内容
                  <textarea
                    rows={4}
                    maxLength={FEED_TEXT_MAX}
                    value={draft.text}
                    disabled={publishing}
                    onChange={(event) => {
                      setDraft({ ...draft, text: event.target.value });
                      if (publishError) setPublishError('');
                    }}
                  />
                </label>
                {publishError && (
                  <p className="ou-plan-dialog-error" role="alert">
                    {publishError}
                  </p>
                )}
                <footer className="ou-plan-actions">
                  <small>发布后双方可见</small>
                  <button
                    className="ou-plan-solid"
                    type="submit"
                    disabled={publishing || !draft.text.trim()}
                  >
                    {publishing ? '发布中…' : '发布'}
                  </button>
                </footer>
              </form>
            </section>
          )}
        </div>
      )}
    </>
  );
}
