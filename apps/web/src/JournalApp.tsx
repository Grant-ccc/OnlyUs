import { JournalNav } from './JournalNav';
import { useLiveJournal, projectJournal, reactionIds } from './live-journal';
import { DEFAULT_DAILY_SCHEDULE, DAILY_SLOTS } from '@bys/shared';
import { isAndroid } from './lan';
import { useKeyboardVisible } from './useKeyboardVisible';
import { Avatar, AvatarPairContext, avatarPairs, avatarSource } from './reference-flow/AvatarPair';
import { ItemSticker, ReactionSticker, JournalVignette } from './reference-flow/StickerArt';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

type Page = 'home' | 'moments' | 'activity' | 'album' | 'photo' | 'chat';
type HomeTab = '日常记录' | '习惯打卡' | '备忘录';
type Overlay =
  | 'items'
  | 'mood'
  | 'share'
  | 'habit'
  | 'manage'
  | 'memo'
  | 'memo-add'
  | 'schedule'
  | 'avatars'
  | null;
type Activity = {
  id: string;
  time: string;
  text: string;
  icon: string;
  owner?: 'you';
  reaction?: string;
};
type Moment = {
  id: string;
  date: string;
  owner: 'him' | 'you';
  text: string;
  mood?: number;
  replies: { owner: 'him' | 'you'; text: string }[];
  unread?: boolean;
  replyStatus?: 'queued' | 'running' | 'succeeded' | 'failed' | 'uncertain';
};
function canReply(moment?: Moment) {
  return moment?.owner === 'him' && !moment.replies.some((reply) => reply.owner === 'you');
}
const habitIcons = [
  ['water', '喝水'],
  ['sport', '运动'],
  ['moon', '睡眠'],
  ['book', '阅读'],
  ['meal', '用餐'],
  ['study', '学习'],
  ['walk', '散步'],
  ['music', '音乐'],
  ['leaf', '照料'],
  ['heart', '关怀'],
] as const;
const moods = [
  '开心',
  '酷',
  '幸运',
  '平静',
  '忙碌',
  '悠闲',
  '累',
  '生气',
  '难过',
  '幸福',
  '想你',
  '爱你',
];
const moodColors = [
  '#f6d66d',
  '#f1c566',
  '#b5d880',
  '#96cfb2',
  '#efab86',
  '#b2d898',
  '#bcc0d7',
  '#ec9caa',
  '#acd3df',
  '#f1c692',
  '#edb0bd',
  '#f1b3a3',
];
const items = [
  {
    id: 'umbrella',
    name: '折叠伞',
    note: '放进包里，为沿途的天气留一点余地。',
    color: '#d9b5a0',
  },
  {
    id: 'book',
    name: '一本书',
    note: '等候的空隙，可以接着读上次折角的那一页。',
    color: '#e8cc9c',
  },
  {
    id: 'camera',
    name: '相机',
    note: '沿途遇到喜欢的画面，就停下来留个影。',
    color: '#d8b8ad',
  },
  { id: 'pen', name: '钢笔', note: '偶尔想到什么，随手写在纸上。', color: '#bf8b7b' },
  {
    id: 'earphones',
    name: '耳机',
    note: '挑一段喜欢的旋律，陪他走一小段路。',
    color: '#d5c1b4',
  },
  {
    id: 'bag',
    name: '折叠袋',
    note: '顺路带回来的小东西，都有地方放。',
    color: '#bec6a6',
  },
  {
    id: 'wipes',
    name: '湿巾',
    note: '放在随手能拿到的地方，出门时用得上。',
    color: '#e9b7b0',
  },
  { id: 'scarf', name: '围巾', note: '风起的时候，把领口也照顾好。', color: '#bb8279' },
];
const photos: { title: string; date: string; location: string; art: string; owner: string }[] = [];

function Icon({
  kind,
}: {
  kind:
    | 'notebook'
    | 'habit-nav'
    | 'memo-nav'
    | 'back'
    | 'chat'
    | 'edit'
    | 'filter'
    | 'album'
    | 'gear'
    | 'help'
    | 'check'
    | 'book'
    | 'meal'
    | 'study'
    | 'walk'
    | 'music'
    | 'leaf'
    | 'heart'
    | 'water'
    | 'sport'
    | 'moon'
    | 'comment'
    | 'pin'
    | 'device'
    | 'charge'
    | 'plus';
}) {
  const paths: Record<string, ReactNode> = {
    notebook: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2.5" />
        <path d="M9 3v18M12 8h4" />
      </>
    ),
    'habit-nav': (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m7.5 12 3 3 6-6" />
      </>
    ),
    'memo-nav': (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2.5" />
        <path d="M9 8h6M9 12h6M9 16h3" />
      </>
    ),
    back: <path d="M14.5 5.5c-2 1.8-4.5 4-6 6.5 1.5 2.5 4 4.7 6 6.5" />,
    chat: (
      <>
        <rect x="3" y="2" width="18" height="20" rx="3" />
        <path d="M8 5h8M10 19h4" />
      </>
    ),
    edit: (
      <>
        <rect x="4" y="5" width="15" height="16" rx="4" />
        <path d="m10 14 .7-3.5L18 3.2q1-1 2.5.5t.5 2.5l-7.3 7.3Z" />
      </>
    ),
    filter: (
      <>
        <path d="M5 6h14M7 12h10M10 18h4" />
        <circle cx="9" cy="6" r="2" fill="currentColor" stroke="none" />
        <circle cx="15" cy="12" r="2" fill="currentColor" stroke="none" />
      </>
    ),
    help: (
      <>
        <path d="M8.5 8a3.5 3.5 0 0 1 7 .5c0 2-3.5 2.5-3.5 5" />
        <circle cx="12" cy="18" r="1.2" fill="currentColor" stroke="none" />
      </>
    ),
    check: <path d="m6.5 12 3.7 4 7.3-8" />,
    book: (
      <>
        <path d="M3 5q5-2 9 1 4-3 9-1v15q-5-2-9 0-4-2-9 0ZM12 6v14" />
      </>
    ),
    meal: (
      <>
        <path d="M4 3v6q0 3 4 3V3M6 12v9M18 3q-5 4-3 10h3V3v18" />
      </>
    ),
    study: (
      <>
        <path d="m4 16 12-12 4 4L8 20H4ZM14 6l4 4M3 23h18" />
      </>
    ),
    walk: (
      <>
        <path d="m7 9 4-2 4 5 4 1M11 7l-2 7-4 6m4-6 5 2 1 5" />
        <circle cx="13" cy="3" r="2" />
      </>
    ),
    music: (
      <>
        <path d="M9 18V5l11-2v13M9 8l11-2" />
        <ellipse cx="6" cy="18" rx="3" ry="2" />
        <ellipse cx="17" cy="16" rx="3" ry="2" />
      </>
    ),
    leaf: (
      <>
        <path d="M5 18Q1 5 21 3q1 17-14 16M4 21 16 9" />
      </>
    ),
    heart: <path d="M12 21C-5 10 4-3 12 6c8-9 17 4 0 15Z" />,
    water: (
      <>
        <path d="M6 7h12l-1.2 12q-.2 2-2.3 2h-5q-2 0-2.3-2Z" />
        <path d="M7 12q3-2 5 0t5 0M10 3h4" />
      </>
    ),
    sport: (
      <>
        <path d="M6 10v4m12-4v4M3.5 8v8m17-8v8M6 12h12" />
      </>
    ),
    moon: <path d="M17 4a8.5 8.5 0 1 0 3 12 7.5 7.5 0 0 1-9-11q3-2 6-1Z" />,
    comment: (
      <>
        <path d="M7 4h10q4 0 4 4v7q0 4-4 4h-6l-5 3v-4q-3-.5-3-4V8q0-4 4-4Z" />
        <path d="M8 9h8M8 13h5" />
      </>
    ),
    pin: (
      <>
        <path d="M18 10c0 4-6 10-6 10S6 14 6 10a6 6 0 1 1 12 0Z" />
        <circle cx="12" cy="10" r="2" />
      </>
    ),
    device: (
      <>
        <rect x="4" y="5" width="16" height="14" rx="4" />
        <path d="M8 10h8m-6 5h4" />
      </>
    ),
    charge: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="4" />
        <path d="m13 7-4 6h6l-4 5M10 2h4" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    album: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="3" />
        <path d="m4 17 6-7 5 5 3-4 3 4M7 1h12" />
      </>
    ),
    gear: (
      <>
        <circle cx="12" cy="12" r="7" />
        <circle cx="12" cy="12" r="2" />
        <path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[kind]}
    </svg>
  );
}
function MoodToken({ index }: { index: number }) {
  return (
    <svg className="rf-mood-token" viewBox="0 0 100 90" aria-hidden="true">
      <path
        d="M15 44Q8 12 47 13Q88 8 87 47Q94 80 50 80Q9 83 15 44Z"
        fill={moodColors[index]}
        stroke="#97634a"
        strokeOpacity=".2"
        strokeWidth="1.5"
      />
      <ellipse cx="29" cy="53" rx="8" ry="4" fill="#e99c84" opacity=".6" />
      <ellipse cx="72" cy="53" rx="8" ry="4" fill="#e99c84" opacity=".6" />
      {index === 1 ? (
        <>
          <path d="M27 37h23l-3 12H30ZM52 37h23l-3 12H55Z" fill="#745349" />
          <path d="M46 40h10" stroke="#745349" />
        </>
      ) : index === 8 || index === 6 ? (
        <>
          <path d="m30 40 9 4m26-4-9 4" stroke="#745349" strokeWidth="3" strokeLinecap="round" />
          <path d="M70 51q-9 10 0 13 9-3 0-13" fill="#f8f3e8" />
        </>
      ) : index === 7 ? (
        <path d="m29 38 10 5m31-5-10 5" stroke="#745349" strokeWidth="3" strokeLinecap="round" />
      ) : (
        <>
          <path
            d="M31 43q4-6 8 0m21 0q4-6 8 0"
            stroke="#745349"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </>
      )}
      {index === 7 ? (
        <path d="M44 59q7-6 14 0" fill="none" stroke="#745349" strokeWidth="2.5" />
      ) : (
        <path
          d="M44 54q7 8 14 0"
          fill="none"
          stroke="#745349"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      )}
      {index === 10 || index === 11 ? (
        <path d="M79 8c-8-8-17 1 0 13 17-12 8-21 0-13" fill="#bd6064" />
      ) : index === 2 ? (
        <path d="m79 6 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#fff8d7" />
      ) : null}
    </svg>
  );
}
function Panel({
  title,
  right,
  children,
  onClick,
}: {
  title: string;
  right?: ReactNode;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <section className="rf-panel">
      {onClick ? (
        <button className="rf-panel-open" onClick={onClick} aria-label={`打开${title}`}>
          <span className="rf-panel-heading">
            <span>◆ {title}</span>
            {right}
          </span>
          {children}
        </button>
      ) : (
        <>
          <div className="rf-panel-heading">
            <span>◆ {title}</span>
            {right}
          </div>
          {children}
        </>
      )}
    </section>
  );
}
function PhotoArt({ art }: { art: string }) {
  return (
    <div className={`rf-photo-art rf-photo-art-${art}`}>
      {art === 'pudding' ? (
        <img src="/app-icon.png" alt="布丁插画示例" />
      ) : art === 'cups' ? (
        <svg viewBox="0 0 120 90" aria-hidden="true">
          <path
            d="M17 33h31v28q0 12-15 12T17 61Z M66 29h31v28q0 12-15 12T66 57Z"
            fill="#fff5e3"
            stroke="#a97560"
            strokeWidth="2"
          />
          <path
            d="M48 38q20-1 2 17M97 34q20-1 2 17M28 19q-6-7 1-12m47 11q-6-7 1-12"
            fill="none"
            stroke="#a97560"
            strokeWidth="2"
          />
        </svg>
      ) : (
        <span aria-hidden="true">
          {({ window: '✧', book: '▤', ticket: '▱', moon: '☾' } as Record<string, string>)[art]}
        </span>
      )}
      <small>插画占位</small>
    </div>
  );
}

export function JournalApp() {
  const [page, setPage] = useState<Page>('home');
  const live = useLiveJournal();
  const { day, dateLabel, moments, activity, habits, moodPublished } = projectJournal(live.data);
  const avatarPair = avatarPairs.find((p) => p.id === live.data?.state.avatar) ?? avatarPairs[0]!;
  const carried = live.data?.daily.settings.nextItem ?? null;
  const keyboardVisible = useKeyboardVisible();
  const [tab, setTab] = useState<HomeTab>(() =>
    location.hash === '#habits' ? '习惯打卡' : location.hash === '#memos' ? '备忘录' : '日常记录',
  );
  const [memoText, setMemoText] = useState('');
  const [memoId, setMemoId] = useState<string | null>(null);
  const memos = live.data?.state.memos ?? [];
  const memo = memos.find((m) => m.id === memoId);
  const [dueDate, setDueDate] = useState('');
  const [hasDeadline, setHasDeadline] = useState(false);
  const [reflection, setReflection] = useState('');
  const [habitIcon, setHabitIcon] = useState<(typeof habitIcons)[number][0]>('water');
  const [memoPage, setMemoPage] = useState(0);
  const [pageSize, setPageSize] = useState(2);
  useEffect(() => {
    if (page === 'home' && tab === '备忘录') setMemoPage(0);
  }, [page, tab]);
  const memoArea = useRef<HTMLDivElement>(null);
  // Freeze placement for this visit, while rendering the latest saved status and reflection.
  const memoVisit = useRef<{ active: boolean; ids: string[] }>({ active: false, ids: [] });
  const isMemoVisit = page === 'home' && tab === '备忘录';
  if (!isMemoVisit) memoVisit.current.active = false;
  const byTime = [...memos].sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      (a.done
        ? (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt)
        : b.createdAt.localeCompare(a.createdAt)),
  );
  if (isMemoVisit && live.data && !memoVisit.current.active)
    memoVisit.current = { active: true, ids: byTime.map((m) => m.id) };
  const newMemos = byTime.filter((m) => !memoVisit.current.ids.includes(m.id));
  if (isMemoVisit && newMemos.length) memoVisit.current.ids.unshift(...newMemos.map((m) => m.id));
  const sortedMemos = memoVisit.current.ids.flatMap((id) => {
    const m = memos.find((m) => m.id === id);
    return m ? [m] : [];
  });
  const pageCount = Math.max(1, Math.ceil(memos.length / pageSize));
  const currentMemoPage = Math.min(memoPage, pageCount - 1);
  useEffect(() => {
    if (!memoArea.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setPageSize(Math.max(1, Math.floor((entry!.contentRect.height + 12) / 154))),
    );
    observer.observe(memoArea.current);
    return () => observer.disconnect();
  }, [tab, page]);
  const schedule = live.data?.daily.settings.schedule ?? DEFAULT_DAILY_SCHEDULE;

  const [overlay, setOverlay] = useState<Overlay>(null);
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  const [selectedMood, setSelectedMood] = useState(0);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [reactingTo, setReactingTo] = useState<string | null>(null);
  const [pickerAbove, setPickerAbove] = useState(false);
  const [writingMenu, setWritingMenu] = useState(false);
  const [filter, setFilter] = useState<'all' | 'you' | 'him'>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [shareText, setShareText] = useState('');
  const [habitName, setHabitName] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState(0);
  const [albumOrigin, setAlbumOrigin] = useState<Page>('moments');
  const [notice, setNotice] = useState('');
  const [scheduleDraft, setScheduleDraft] = useState(schedule);
  const mainScroll = useRef<HTMLDivElement>(null);
  const scrollPositions = useRef<Partial<Record<Page, number>>>({});
  const dialog = useRef<HTMLDialogElement>(null);
  const item = items.find((i) => i.id === selectedItem);
  const packing = items.find((i) => i.id === carried);
  const latestMoments = moments.slice(0, 2);

  useEffect(() => {
    if (document.hidden || overlay) return;
    const timers = new Map<Element, ReturnType<typeof setTimeout>>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const element = entry.target as HTMLElement;
          const replyId = element.dataset.momentReplyId;
          const id = replyId ?? element.dataset.momentId!;
          const read = replyId
            ? live.data?.replyReadIds.includes(id)
            : live.data?.readIds.includes(id);
          if (
            entry.isIntersecting &&
            entry.intersectionRect.height >=
              Math.min(
                entry.boundingClientRect.height * 0.55,
                (entry.rootBounds?.height ?? innerHeight) * 0.55,
              ) &&
            !read
          ) {
            if (!timers.has(entry.target))
              timers.set(
                entry.target,
                setTimeout(() => {
                  if (!document.hidden) {
                    if (replyId) live.markRepliesRead([id]);
                    else live.markRead([id]);
                  }
                  timers.delete(entry.target);
                }, 350),
              );
          } else {
            clearTimeout(timers.get(entry.target));
            timers.delete(entry.target);
          }
        }
      },
      { threshold: [0, 0.01, 0.1, 0.25, 0.55], rootMargin: '0px 0px -65px 0px' },
    );
    const observe = () => {
      if (!document.hidden) {
        observer.disconnect();
        document
          .querySelectorAll('[data-moment-id],[data-moment-reply-id]')
          .forEach((e) => observer.observe(e));
      }
    };
    observe();
    document.addEventListener('visibilitychange', observe);
    return () => {
      observer.disconnect();
      timers.forEach(clearTimeout);
      document.removeEventListener('visibilitychange', observe);
    };
  }, [
    page,
    tab,
    overlay,
    moments.map((m) => m.id + ':' + (m.replyReadId ?? '')).join(','),
    live.data?.readIds.join(','),
    live.data?.replyReadIds.join(','),
    live.markRead,
    live.markRepliesRead,
  ]);
  const activityScroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (page === 'activity' && live.data && activityScroll.current)
      activityScroll.current.scrollTop = activityScroll.current.scrollHeight;
  }, [page, !!live.data]);
  const replyMoment = moments.find((m) => m.id === replyingTo);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const element = dialog.current;
    if (!overlay || !element) return;
    const previous = document.activeElement as HTMLElement | null;
    element.showModal();
    return () => {
      element.close();
      previous?.focus();
    };
  }, [overlay]);
  useEffect(() => {
    const element = mainScroll.current;
    if (element)
      element.scrollTop =
        scrollPositions.current[page] ?? (page === 'activity' ? element.scrollHeight : 0);
  }, [page]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || overlay) return;
      setReplyingTo(null);
      setReactingTo(null);
      setWritingMenu(false);
      setFilterOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [overlay]);
  useEffect(() => {
    if (!writingMenu && !filterOpen) return;
    const dismiss = (event: PointerEvent) => {
      if ((event.target as Element).closest('.rf-floating-menu, .rf-menu-trigger')) return;
      setWritingMenu(false);
      setFilterOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [writingMenu, filterOpen]);
  function navigate(next: Page) {
    if (next === 'chat') {
      window.location.assign('/legacy.html#chat');
      return;
    }
    if (mainScroll.current) scrollPositions.current[page] = mainScroll.current.scrollTop;
    setPage(next);
    setReplyingTo(null);
    setReactingTo(null);
    setWritingMenu(false);
    setFilterOpen(false);
  }
  function chooseItem() {
    setSelectedItem(carried);
    setOverlay('items');
  }
  async function sendReply(text = replyText) {
    if (!replyingTo || !text.trim() || !canReply(moments.find((m) => m.id === replyingTo))) return;
    if (live.busy || live.pending) return;
    const result = live.mutate({ type: 'reply', eventId: replyingTo, text: text.trim() });
    setReplyingTo(null);
    setReplyText('');
    await result;
  }
  async function postMood() {
    if (moodPublished) return;
    const text = `今天${selectedMood === 10 ? '有点想你' : selectedMood === 11 ? '也很爱你' : `很${moods[selectedMood]}`}`;
    if (await live.mutate({ type: 'post', text, mood: selectedMood })) {
      setFilter('all');
      setOverlay(null);
      setNotice('心情已保存');
      if (mainScroll.current) mainScroll.current.scrollTop = 0;
    }
  }
  async function checkHabit(id: string) {
    if (await live.mutate({ type: 'habit-check', id })) setNotice('打卡已保存，可在最新动态查看');
  }
  function openAlbum() {
    setAlbumOrigin(page);
    navigate('album');
  }
  async function retrySave() {
    const action = live.pending?.action;
    if (await live.retry()) {
      setOverlay(null);
      setReplyingTo(null);
      if (action?.type === 'post') setShareText('');
      if (action?.type === 'memo-add') setMemoText('');
      if (action?.type === 'habit-add') setHabitName('');
      setNotice('已确认保存');
    }
  }
  const toolbar = (title?: string) => (
    <header className="rf-toolbar">
      <div>
        <button
          aria-label={page === 'home' ? '进入聊天' : '返回'}
          className="rf-icon-button"
          onClick={() =>
            navigate(
              page === 'home'
                ? 'chat'
                : page === 'photo'
                  ? 'album'
                  : page === 'album'
                    ? albumOrigin
                    : 'home',
            )
          }
        >
          <Icon kind={page === 'home' ? 'chat' : 'back'} />
        </button>
        {page !== 'home' && (
          <button
            className="rf-icon-button"
            aria-label="连接与设置"
            onClick={() => window.location.assign('/legacy.html#settings')}
          >
            <Icon kind="gear" />
          </button>
        )}
      </div>
      {title && <span className="rf-toolbar-title">{title}</span>}
      {page === 'home' ? (
        <span className="rf-stamp">在你身边 · 日常</span>
      ) : page === 'moments' ? (
        <div>
          <button
            className={`rf-icon-button rf-dark rf-menu-trigger ${filterOpen ? 'active' : ''}`}
            aria-label="筛选此时此刻"
            aria-expanded={filterOpen}
            onClick={() => {
              setFilterOpen((v) => !v);
              setWritingMenu(false);
            }}
          >
            <Icon kind="filter" />
          </button>
          <button
            className={`rf-icon-button rf-dark rf-menu-trigger ${writingMenu ? 'active' : ''}`}
            aria-label="发布此时此刻"
            aria-expanded={writingMenu}
            onClick={() => {
              setWritingMenu((v) => !v);
              setFilterOpen(false);
            }}
          >
            <Icon kind="edit" />
          </button>
        </div>
      ) : null}
      {page === 'moments' && (
        <>
          {filterOpen && (
            <div className="rf-filter rf-floating-menu" role="group" aria-label="内容筛选">
              {(
                [
                  ['all', '全部'],
                  ['him', '他发布的'],
                  ['you', '我发布的'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  aria-pressed={filter === value}
                  onClick={() => {
                    setFilter(value);
                    setFilterOpen(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {writingMenu && (
            <div className="rf-writing-menu rf-floating-menu">
              <button
                disabled={moodPublished || live.busy || !live.data}
                onClick={() => {
                  setWritingMenu(false);
                  setOverlay('mood');
                }}
              >
                {moodPublished ? '今天已记录心情' : '记录心情'}
              </button>
              <button
                onClick={() => {
                  setWritingMenu(false);
                  setShareText('');
                  setOverlay('share');
                }}
              >
                分享见闻
              </button>
            </div>
          )}
        </>
      )}
    </header>
  );
  const outing = live.data?.daily.events.filter((e) => e.kind === 'outing').at(-1);
  const tripCards = () => (
    <div className="rf-trips">
      <div className="rf-trip">
        <span>本次外出</span>
        <div>
          <small>{outing ? `已记录 · ${outing.day.slice(5)}` : '今天尚无出行记录'}</small>
          {outing?.item && (
            <span className="rf-packed-item">
              <ItemSticker id={outing.item} />
            </span>
          )}
        </div>
      </div>
      <button className="rf-trip" onClick={chooseItem} aria-label="选择下次外出物品">
        <span>下次外出</span>
        <div>
          <small>{live.data?.daily.nextOutingDay ?? '待连接'}</small>
          <span className={`rf-packed-item ${packing ? '' : 'empty'}`}>
            {packing ? <ItemSticker id={packing.id} /> : <Icon kind="plus" />}
            <small>{packing?.name ?? '选择物品'}</small>
          </span>
        </div>
      </button>
    </div>
  );

  return (
    <AvatarPairContext.Provider value={avatarPair}>
      <main className="rf-stage">
        <aside className="rf-review">
          <span className="rf-eyebrow">在你身边 / JOURNAL</span>
          <h1>我们的日常</h1>
          <p>日常随北京时间推进。心情、见闻、打卡与约定保存在电脑上的手账中。</p>
          <p>{live.error || '电脑服务需保持运行，手机需与电脑连通。'}</p>
          <button disabled={live.busy} onClick={() => void live.refresh()}>
            重新读取手账
          </button>
          <a href="/legacy.html#settings">连接与设置</a>
          <a href="/legacy.html#chat">打开聊天</a>
        </aside>
        <section
          className={`rf-phone${isAndroid() ? ' rf-native' : ''}${keyboardVisible ? ' rf-keyboard' : ''}`}
          aria-label="日常手账"
        >
          <div className="rf-preview-ribbon">
            {live.loading ? '正在读取手账' : live.error ? '连接需要检查' : '我们的日常'}
          </div>
          {toolbar(
            page === 'album' || page === 'photo'
              ? '共享相册'
              : page === 'chat'
                ? '李泽言'
                : page === 'home' && tab !== '日常记录'
                  ? tab
                  : undefined,
          )}
          {!overlay &&
            live.error &&
            live.pending?.action.type !== 'reply' &&
            !live.failedReply &&
            !live.busy && (
              <div className="rf-connection-note" role="status">
                <p>{live.error || '上次保存结果尚未确认。'}</p>
                <button
                  disabled={live.busy}
                  onClick={() => void (live.pending ? retrySave() : live.refresh())}
                >
                  {live.pending ? '重试上次保存' : '重新读取'}
                </button>
                <a href="/legacy.html#settings">连接设置</a>
              </div>
            )}
          <div
            className={`rf-main rf-main-${page} ${page === 'home' && tab !== '日常记录' ? 'rf-main-notebook' : ''}`}
            ref={mainScroll}
          >
            {page === 'home' ? (
              <>
                {tab === '日常记录' && (
                  <>
                    {' '}
                    <div className="rf-home-identity">
                      <div className="rf-journal-heading">
                        <small>我们的手账</small>
                        <h2>今天，也在一起</h2>
                        <time>{dateLabel.replace('.', '·')}</time>
                      </div>
                      <section className="rf-couple">
                        <div>
                          <Avatar you />
                          <span>你</span>
                        </div>
                        <span className="rf-between">♡</span>
                        <div>
                          <Avatar />
                          <span>李泽言</span>
                        </div>
                        <button
                          className="rf-daily-button"
                          onClick={() => {
                            setScheduleDraft(schedule);
                            setOverlay('schedule');
                          }}
                        >
                          两人的
                          <br />
                          日常<small>查看作息</small>
                        </button>
                      </section>
                      <button className="rf-pair-switch" onClick={() => setOverlay('avatars')}>
                        换一对头像 <span aria-hidden="true">↗</span>
                      </button>
                    </div>
                  </>
                )}
                <div className="rf-home-sheet">
                  {tab === '日常记录' ? (
                    <>
                      <Panel title="此时此刻" onClick={() => navigate('moments')}>
                        {latestMoments.length ? (
                          latestMoments.map((moment) => (
                            <div
                              className="rf-moment-summary"
                              key={moment.id}
                              data-moment-id={moment.owner === 'him' ? moment.id : undefined}
                            >
                              <time>{moment.date}</time>
                              <span>
                                {moment.text}
                                {moment.replyReadId &&
                                  !live.data?.replyReadIds.includes(moment.replyReadId) && (
                                    <small className="rf-new-reply">
                                      李泽言回复了你 <i className="journal-unread" />
                                    </small>
                                  )}
                              </span>
                            </div>
                          ))
                        ) : (
                          <p className="rf-empty-note">记录今天的一点心情吧。</p>
                        )}
                      </Panel>
                      <Panel
                        title="最新动态"
                        right={<small>{live.data?.daily.current.label ?? '待连接'}</small>}
                        onClick={() => navigate('activity')}
                      >
                        <div className="rf-latest">
                          {activity.slice(-4).map((a) => (
                            <div key={a.id}>
                              <time>{a.time}</time>
                              <span className="rf-event-glyph">
                                <Icon
                                  kind={
                                    a.icon === '⌖'
                                      ? 'pin'
                                      : a.icon === '↯'
                                        ? 'charge'
                                        : a.icon === '✓'
                                          ? 'check'
                                          : 'device'
                                  }
                                />
                              </span>
                              <span>{a.text}</span>
                            </div>
                          ))}
                        </div>
                      </Panel>
                      {tripCards()}
                    </>
                  ) : tab === '习惯打卡' ? (
                    <section className="rf-notebook rf-habit-notebook" aria-label="习惯手账页">
                      <header className="rf-page-heading">
                        <span className="rf-paper-tag">DAILY NOTES</span>
                        <time>{dateLabel.replace('.', ' / ')}</time>
                        <h3 className="rf-title-action">
                          日常小习惯
                          <button aria-label="编辑习惯" onClick={() => setOverlay('manage')}>
                            <Icon kind="edit" />
                          </button>
                        </h3>
                        <p>今天的打卡，盖在这一页。</p>
                      </header>
                      <div className="rf-habit-summary">
                        <span>今日留痕</span>
                        <strong>
                          {habits.filter((h) => h.done).length}
                          <small> / {habits.length}</small>
                        </strong>
                        <span>项已完成</span>
                      </div>
                      <div className="rf-habit-content">
                        <div className="rf-habits">
                          {habits.map((h) => (
                            <button
                              className={`rf-habit ${h.done ? 'done' : ''}`}
                              key={h.id}
                              onClick={() => checkHabit(h.id)}
                              aria-pressed={h.done}
                            >
                              <span>
                                <Icon
                                  kind={
                                    h.done
                                      ? 'check'
                                      : (h.icon ??
                                        (h.name === '运动'
                                          ? 'sport'
                                          : h.name === '睡觉'
                                            ? 'moon'
                                            : h.name === '吃饭'
                                              ? 'meal'
                                              : 'water'))
                                  }
                                />
                              </span>
                              <strong>{h.name}</strong>
                              <small>{h.done ? '今天已完成' : '点一下打卡'}</small>
                            </button>
                          ))}
                          <button
                            className="rf-habit rf-add"
                            onClick={() => {
                              setHabitName('');
                              setOverlay('habit');
                            }}
                          >
                            <span>
                              <Icon kind="plus" />
                            </span>
                            <strong>添加习惯</strong>
                          </button>
                        </div>
                      </div>
                      <footer className="rf-notebook-foot">
                        <div className="rf-page-seal">
                          <small>在你身边</small>
                          <strong>日常留印</strong>
                        </div>
                        <JournalVignette />
                        <span className="rf-page-number">— 01 —</span>
                      </footer>
                    </section>
                  ) : (
                    <section className="rf-notebook rf-memo-notebook" aria-label="两人备忘手账页">
                      <header className="rf-page-heading">
                        <span className="rf-paper-tag">OUR LITTLE PLANS</span>
                        <time>{dateLabel.replace('.', ' / ')}</time>
                        <h3 className="rf-title-action">
                          留给我们的小事
                          <button
                            aria-label="添加备忘录"
                            onClick={() => {
                              setMemoText('');
                              setHasDeadline(false);
                              setDueDate('');
                              setOverlay('memo-add');
                            }}
                          >
                            <Icon kind="plus" />
                          </button>
                        </h3>
                        <p>有些事，想和你一起做。</p>
                      </header>
                      <div className="rf-memo-caption">
                        <span>两人的约定</span>
                        <span>{memos.filter((m) => !m.done).length} 件待完成</span>
                      </div>
                      <div className="rf-memo-pages" ref={memoArea}>
                        {sortedMemos
                          .slice(currentMemoPage * pageSize, (currentMemoPage + 1) * pageSize)
                          .map((m) => (
                            <article key={m.id} className={`rf-memo-note ${m.done ? 'done' : ''}`}>
                              <span className="rf-note-tape" aria-hidden="true" />
                              <div className="rf-note-top">
                                <span>
                                  {m.done ? '已完成' : '待完成'}
                                  {m.dueDate
                                    ? ` · 截止 ${m.dueDate.slice(5).replace('-', '/')}`
                                    : ''}
                                </span>
                                <button
                                  className="rf-memo-check"
                                  aria-label={`${m.done ? '设为待完成' : '完成'}：${m.text}`}
                                  aria-pressed={m.done}
                                  disabled={live.busy || !live.data}
                                  onClick={() =>
                                    void live.mutate({
                                      type: 'memo-check',
                                      id: m.id,
                                      done: !m.done,
                                    })
                                  }
                                >
                                  <Icon kind={m.done ? 'check' : 'plus'} />
                                </button>
                              </div>
                              <strong>{m.text}</strong>
                              {m.done && m.reflection && (
                                <p className="rf-note-reflection">{m.reflection}</p>
                              )}
                              <div className="rf-note-bottom">
                                <span>
                                  {m.done
                                    ? `完成于 ${new Date(m.completedAt ?? m.createdAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })}`
                                    : '和李泽言一起'}
                                </span>
                                <button
                                  onClick={() => {
                                    setMemoId(m.id);
                                    setReflection(m.reflection ?? '');
                                    setOverlay('memo');
                                  }}
                                >
                                  {m.done
                                    ? m.reflection
                                      ? '查看心得 ↗'
                                      : '写下心得 ↗'
                                    : '查看便签 ↗'}
                                </button>
                              </div>
                            </article>
                          ))}
                        {!memos.length && (
                          <p className="rf-empty-note">还没有约定，点标题旁的加号记下小事。</p>
                        )}
                      </div>
                      <nav className="rf-pagination" aria-label="备忘录翻页">
                        <button
                          aria-label="上一页"
                          disabled={currentMemoPage === 0}
                          onClick={() => setMemoPage(currentMemoPage - 1)}
                        >
                          <span aria-hidden="true">←</span>
                        </button>
                        <span>
                          {currentMemoPage + 1} / {pageCount}
                        </span>
                        <button
                          aria-label="下一页"
                          disabled={currentMemoPage + 1 >= pageCount}
                          onClick={() => setMemoPage(currentMemoPage + 1)}
                        >
                          <span aria-hidden="true">→</span>
                        </button>
                      </nav>
                      <footer className="rf-notebook-foot">
                        <div className="rf-page-seal">
                          <small>在你身边</small>
                          <strong>日常留印</strong>
                        </div>
                        <JournalVignette />
                        <span className="rf-page-number">
                          — {String(currentMemoPage + 1).padStart(2, '0')} —
                        </span>
                      </footer>
                    </section>
                  )}
                </div>
              </>
            ) : null}
            {page === 'activity' ? (
              <>
                <div className="rf-activity-fixed">
                  <Panel
                    title="李泽言"
                    right={<small>{live.data?.daily.current.label ?? '待连接'}</small>}
                  >
                    <div className="rf-activity-scroll" ref={activityScroll}>
                      <ol className="rf-activity-list">
                        {activity.map((a) => (
                          <li key={a.id} className={reactingTo === a.id ? 'is-reacting' : ''}>
                            <time>
                              {a.day.slice(5).replace('-', '.')} {a.time}
                            </time>
                            <div>
                              <span className="rf-event-glyph">
                                <Icon
                                  kind={
                                    a.icon === '⌖'
                                      ? 'pin'
                                      : a.icon === '↯'
                                        ? 'charge'
                                        : a.icon === '✓'
                                          ? 'check'
                                          : 'device'
                                  }
                                />
                              </span>
                              <p>{a.text}</p>
                              {a.owner === 'you' ? (
                                a.reaction ? (
                                  <span aria-label={`李泽言回应：${a.reaction}`}>
                                    <ReactionSticker name={a.reaction} />
                                  </span>
                                ) : (
                                  <small>已打卡</small>
                                )
                              ) : (
                                <button
                                  className={`rf-respond ${a.reaction ? 'responded' : ''}`}
                                  disabled={live.busy || a.owner === 'you'}
                                  aria-label={`回应：${a.text}${a.reaction ? `，已回应${a.reaction}` : ''}`}
                                  title={a.reaction ? `${a.reaction} · 点击更改或收回` : '点此回应'}
                                  onClick={(event) => {
                                    const row = event.currentTarget
                                      .closest('li')!
                                      .getBoundingClientRect();
                                    const viewport = mainScroll.current!.getBoundingClientRect();
                                    setPickerAbove(row.top - viewport.top > 95);
                                    setReactingTo(reactingTo === a.id ? null : a.id);
                                  }}
                                >
                                  {a.reaction ? <ReactionSticker name={a.reaction} /> : '点此回应'}
                                </button>
                              )}
                            </div>
                            {reactingTo === a.id && (
                              <div
                                className={`rf-reaction-picker ${pickerAbove ? 'above' : 'below'}`}
                                role="group"
                                aria-label={`给${a.text}选择回应`}
                              >
                                {['比心', '赞', '击掌', '加油', 'NICE', 'WOW', '抱抱'].map((r) => (
                                  <button
                                    aria-label={r}
                                    key={r}
                                    onClick={() => {
                                      void live.react(a.id, reactionIds[r] ?? null).then((ok) => {
                                        if (ok) setReactingTo(null);
                                      });
                                    }}
                                  >
                                    <ReactionSticker name={r} />
                                    <small>{r}</small>
                                  </button>
                                ))}
                                {a.reaction && (
                                  <button
                                    aria-label="收回回应"
                                    onClick={() => {
                                      void live.react(a.id, null).then((ok) => {
                                        if (ok) setReactingTo(null);
                                      });
                                    }}
                                  >
                                    ↶
                                  </button>
                                )}
                              </div>
                            )}
                            {live.reactionPending[a.id] !== undefined && (
                              <small className="rf-reaction-saving" role="status">
                                {live.reactionError[a.id] ? '回应待同步' : '正在同步'}
                              </small>
                            )}
                            {live.reactionError[a.id] && (
                              <button
                                className="rf-reaction-retry"
                                onClick={() => void live.flushReactions()}
                              >
                                重试回应
                              </button>
                            )}
                          </li>
                        ))}
                      </ol>
                    </div>
                  </Panel>
                </div>
                <div className="rf-trip-dock">{tripCards()}</div>
              </>
            ) : null}
            {page === 'moments' ? (
              <>
                <h2 className="rf-section-title">♡ 此时此刻</h2>
                <div className="rf-moments">
                  {moments
                    .filter((m) => filter === 'all' || m.owner === filter)
                    .map((m, index, visible) => (
                      <div key={m.id} className="rf-moment-group">
                        {(index === 0 || visible[index - 1]!.date !== m.date) && (
                          <div className="rf-date-divider">◆ {m.date}</div>
                        )}
                        <article
                          className="rf-moment"
                          data-moment-id={m.owner === 'him' ? m.id : undefined}
                        >
                          <div className="rf-moment-post">
                            <Avatar you={m.owner === 'you'} />
                            {m.mood !== undefined && <MoodToken index={m.mood} />}
                            <p>{m.text}</p>
                          </div>
                          {m.replies.map((reply, i) => (
                            <div
                              className={`rf-thread-reply ${reply.owner === 'him' ? 'rf-character-reply' : ''}`}
                              key={i}
                              data-moment-reply-id={
                                reply.owner === 'him' ? m.replyReadId : undefined
                              }
                            >
                              <p>{reply.text}</p>
                              <Avatar you={reply.owner === 'you'} />
                            </div>
                          ))}
                          {live.pending?.action.type === 'reply' &&
                            live.pending.action.eventId === m.id &&
                            live.error &&
                            !live.busy && (
                              <p className="rf-reply-failure" role="status">
                                暂未确认保存 <button onClick={() => void live.retry()}>重试</button>
                              </p>
                            )}
                          {m.owner === 'you' && m.replyStatus && m.replyStatus !== 'succeeded' && (
                            <p className="rf-ai-reply-state">
                              {m.replyStatus === 'queued' || m.replyStatus === 'running'
                                ? '等他留句话…'
                                : '这条回复暂时没能送达'}
                            </p>
                          )}
                          {live.failedReply?.action.type === 'reply' &&
                            live.failedReply.action.eventId === m.id && (
                              <p className="rf-reply-failure" role="status">
                                未发送：{live.failedReply.action.text}{' '}
                                <button disabled={live.busy} onClick={() => void live.retry()}>
                                  重试
                                </button>
                              </p>
                            )}
                          {canReply(m) && (
                            <button
                              className="rf-comment-button"
                              aria-label={`回复：${m.text}`}
                              onClick={() => {
                                setReplyingTo(m.id);
                                setReplyText('');
                              }}
                            >
                              <Icon kind="comment" />
                            </button>
                          )}
                        </article>
                      </div>
                    ))}
                </div>
                <button className="rf-album-link" onClick={openAlbum}>
                  <Icon kind="album" />
                  共享相册
                </button>
              </>
            ) : null}
            {page === 'album' ? (
              <div className="rf-photo-grid">
                {photos.length === 0 && (
                  <p className="rf-empty-note">还没有共同照片。照片生成与上传尚未接入。</p>
                )}
                {photos.map((photo, index) => (
                  <button
                    className="rf-photo-card"
                    key={photo.title}
                    onClick={() => {
                      setSelectedPhoto(index);
                      navigate('photo');
                    }}
                  >
                    <PhotoArt art={photo.art} />
                    <strong>{photo.title}</strong>
                    <small>▦ {photo.date}</small>
                    <small>⌖ {photo.location}</small>
                    <span className="rf-photo-owner">
                      <Avatar you={photo.owner === 'you'} />
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
            {page === 'photo' ? (
              <article className="rf-photo-detail">
                <PhotoArt art={photos[selectedPhoto]!.art} />
                <h2>{photos[selectedPhoto]!.title}</h2>
                <p>
                  {photos[selectedPhoto]!.date} · {photos[selectedPhoto]!.location}
                </p>
                <small>这一轮核对相册动线，图片为插画占位；没有生成或上传照片。</small>
                <button onClick={() => navigate('album')}>返回共享相册</button>
              </article>
            ) : null}
          </div>
          {!keyboardVisible && (
            <JournalNav
              active={
                page === 'home'
                  ? tab === '习惯打卡'
                    ? 'habits'
                    : tab === '备忘录'
                      ? 'memos'
                      : 'home'
                  : ''
              }
              onSelect={(id) => {
                if (id === 'chat' || id === 'settings') {
                  window.location.assign(`/legacy.html#${id}`);
                  return;
                }
                navigate('home');
                setTab(id === 'habits' ? '习惯打卡' : id === 'memos' ? '备忘录' : '日常记录');
              }}
            />
          )}
          {replyingTo && replyMoment && canReply(replyMoment) && (
            <div className="rf-reply-sheet" role="region" aria-label="回复此时此刻">
              <button
                className="rf-sheet-close"
                aria-label="关闭回复"
                onClick={() => setReplyingTo(null)}
              >
                ×
              </button>
              <small>回复这条内容</small>
              <p className="rf-reply-context">{replyMoment.text}</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendReply();
                }}
              >
                <input
                  autoFocus
                  aria-label="回复内容"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="写一句回复……"
                  maxLength={200}
                />
                <button disabled={!replyText.trim() || live.busy || !live.data}>发送</button>
              </form>
            </div>
          )}
          {notice && (
            <div className="rf-toast" role="status">
              {notice}
            </div>
          )}
          {overlay && (
            <dialog
              ref={dialog}
              className={`rf-dialog rf-dialog-${overlay}`}
              aria-labelledby="rf-dialog-title"
              onCancel={(e) => {
                e.preventDefault();
                setOverlay(null);
              }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setOverlay(null);
              }}
            >
              <header>
                <h2 id="rf-dialog-title">
                  {
                    (
                      {
                        items: '下次出行物品',
                        mood: '记录心情',
                        share: '分享见闻',
                        habit: '添加习惯',
                        manage: '管理习惯',
                        memo: '共同约定',
                        'memo-add': '记下小事',
                        schedule: '日常作息',
                        avatars: '选一对头像',
                      } as const
                    )[overlay]
                  }
                </h2>
                <button aria-label="关闭弹窗" onClick={() => setOverlay(null)}>
                  ×
                </button>
              </header>
              <div className="rf-dialog-body">
                {live.error && (
                  <div className="rf-connection-note" role="status">
                    <p>{live.error}</p>
                    {live.pending && (
                      <button disabled={live.busy} onClick={() => void retrySave()}>
                        重试上次保存
                      </button>
                    )}
                  </div>
                )}
                {overlay === 'avatars' && (
                  <>
                    <p className="rf-pair-note">你和李泽言，一起换。</p>
                    <div className="rf-pair-options">
                      {avatarPairs.map((pair) => (
                        <button
                          key={pair.id}
                          aria-label={`使用${pair.label}头像`}
                          aria-pressed={avatarPair.id === pair.id}
                          onClick={async () => {
                            if (await live.mutate({ type: 'avatar', theme: pair.id as 'forest' }))
                              setOverlay(null);
                          }}
                        >
                          <span>
                            {[true, false].map((you) => (
                              <img key={String(you)} src={avatarSource(pair.id, you)} alt="" />
                            ))}
                          </span>
                          <strong>{pair.label}</strong>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {overlay === 'items' ? (
                  <>
                    <div className="rf-item-grid" role="group" aria-label="下次携带的物品">
                      {items.map((i) => (
                        <button
                          className={selectedItem === i.id ? 'selected' : ''}
                          aria-label={i.name}
                          aria-pressed={selectedItem === i.id}
                          key={i.id}
                          onClick={() => setSelectedItem(i.id)}
                        >
                          <span style={{ backgroundColor: `${i.color}35` }}>
                            <ItemSticker id={i.id} />
                          </span>
                          <small>{i.name}</small>
                        </button>
                      ))}
                    </div>
                    <div className="rf-item-description">
                      <strong>{item?.name ?? '请选择一件物品'}</strong>
                      <p>{item?.note ?? '点击物品后查看说明，确认后才会放进下次出行。'}</p>
                    </div>
                    <footer>
                      <button className="rf-secondary" onClick={() => setNotice('商城尚未接入。')}>
                        物品收藏 · 待接入
                      </button>
                      <button
                        className="rf-primary"
                        disabled={!selectedItem || live.busy || !live.data}
                        onClick={() => {
                          if (selectedItem && live.data)
                            void live
                              .configure({
                                ...live.data.daily.settings,
                                nextItem: selectedItem as 'umbrella',
                              })
                              .then((ok) => {
                                if (ok) {
                                  setOverlay(null);
                                  setNotice('下次携带已保存');
                                }
                              });
                        }}
                      >
                        确认携带
                      </button>
                    </footer>
                  </>
                ) : null}
                {overlay === 'mood' ? (
                  <>
                    <div className="rf-mood-grid" role="group" aria-label="选择今天的心情">
                      {moods.map((name, i) => (
                        <button
                          key={name}
                          aria-label={name}
                          className={selectedMood === i ? 'selected' : ''}
                          aria-pressed={selectedMood === i}
                          onClick={() => setSelectedMood(i)}
                        >
                          <MoodToken index={i} />
                          <small>{name}</small>
                        </button>
                      ))}
                    </div>
                    <p className="rf-once-note">每天记录一次 · 按北京时间</p>
                    <button
                      className="rf-primary rf-full"
                      disabled={moodPublished || live.busy || !live.data}
                      onClick={postMood}
                    >
                      发布心情
                    </button>
                  </>
                ) : null}
                {overlay === 'share' ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!shareText.trim()) return;
                      void live.mutate({ type: 'post', text: shareText.trim() }).then((ok) => {
                        if (ok) {
                          setFilter('all');
                          setShareText('');
                          setOverlay(null);
                          setNotice('见闻已保存');
                        }
                      });
                    }}
                  >
                    <label className="rf-field">
                      今天的小事
                      <textarea
                        maxLength={300}
                        value={shareText}
                        onChange={(e) => setShareText(e.target.value)}
                        placeholder="想把哪一刻留在这里？"
                      />
                    </label>
                    <button
                      className="rf-primary rf-full"
                      disabled={!shareText.trim() || live.busy || !live.data}
                    >
                      发布见闻
                    </button>
                  </form>
                ) : null}
                {overlay === 'habit' ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!habitName.trim()) return;
                      void live
                        .mutate({ type: 'habit-add', name: habitName.trim(), icon: habitIcon })
                        .then((ok) => {
                          if (ok) setOverlay(null);
                        });
                    }}
                  >
                    <label className="rf-field">
                      习惯名称
                      <input
                        maxLength={12}
                        value={habitName}
                        onChange={(e) => setHabitName(e.target.value)}
                        placeholder="按你自己的方式设置"
                      />
                    </label>
                    <fieldset className="rf-habit-icon-picker">
                      <legend>选择图标</legend>
                      {habitIcons.map(([id, name]) => (
                        <button
                          type="button"
                          key={id}
                          aria-label={`${name}图标`}
                          aria-pressed={habitIcon === id}
                          onClick={() => setHabitIcon(id)}
                        >
                          <Icon kind={id} />
                          <small>{name}</small>
                        </button>
                      ))}
                    </fieldset>
                    <button
                      className="rf-primary rf-full"
                      disabled={!habitName.trim() || live.busy || !live.data}
                    >
                      添加
                    </button>
                  </form>
                ) : null}
                {overlay === 'manage' ? (
                  <div className="rf-management">
                    {habits.map((h) => (
                      <div key={h.id}>
                        <span>{h.name}</span>
                        <button
                          aria-label={`删除习惯${h.name}`}
                          onClick={() => void live.mutate({ type: 'habit-remove', id: h.id })}
                        >
                          移除
                        </button>
                      </div>
                    ))}
                    <p className="rf-empty-note">移除习惯不会删除已有的打卡记录。</p>
                  </div>
                ) : null}
                {overlay === 'memo-add' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (memoText.trim())
                        void live
                          .mutate({
                            type: 'memo-add',
                            text: memoText.trim(),
                            ...(hasDeadline ? { dueDate } : {}),
                          })
                          .then((ok) => {
                            if (ok) {
                              setOverlay(null);
                              setMemoPage(0);
                            }
                          });
                    }}
                  >
                    <label className="rf-field">
                      事件
                      <textarea
                        maxLength={300}
                        value={memoText}
                        onChange={(e) => setMemoText(e.target.value)}
                        required
                        placeholder="想一起做的事"
                      />
                    </label>
                    <label className="rf-deadline-toggle">
                      <input
                        type="checkbox"
                        checked={hasDeadline}
                        onChange={(e) => setHasDeadline(e.target.checked)}
                      />
                      有截止日期
                    </label>
                    {hasDeadline && (
                      <label className="rf-field">
                        截止日期
                        <input
                          type="date"
                          required
                          value={dueDate}
                          onChange={(e) => setDueDate(e.target.value)}
                        />
                      </label>
                    )}
                    <button
                      className="rf-primary rf-full"
                      disabled={
                        live.busy || !live.data || !memoText.trim() || (hasDeadline && !dueDate)
                      }
                    >
                      记下来
                    </button>
                  </form>
                )}
                {overlay === 'memo' && memo && (
                  <>
                    <p className="rf-memo-title">{memo.text}</p>
                    <p>{memo.dueDate ? `截止日期：${memo.dueDate}` : '没有截止日期'}</p>
                    {memo.done ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void live
                            .mutate({ type: 'memo-reflection', id: memo.id, reflection })
                            .then((ok) => {
                              if (ok) setOverlay(null);
                            });
                        }}
                      >
                        <label className="rf-field">
                          完成后的心得
                          <textarea
                            maxLength={300}
                            value={reflection}
                            onChange={(e) => setReflection(e.target.value)}
                            placeholder="留下一点感受，也可以以后再写。"
                          />
                        </label>
                        <button className="rf-primary rf-full" disabled={live.busy || !live.data}>
                          保存心得
                        </button>
                      </form>
                    ) : (
                      <p className="rf-empty-note">在便签右上角勾选完成后，可以写下心得。</p>
                    )}
                  </>
                )}
                {overlay === 'schedule' ? (
                  <form
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault();
                      if (live.data)
                        void live
                          .configure({ ...live.data.daily.settings, schedule: scheduleDraft })
                          .then((ok) => {
                            if (ok) {
                              setOverlay(null);
                              setNotice('作息已保存，明天生效');
                            }
                          });
                    }}
                  >
                    <p className="rf-empty-note">作息放在独立入口，不占据此时此刻的内容位置。</p>
                    <div className="rf-schedule-fields">
                      {DAILY_SLOTS.map(([key, name]) => (
                        <label key={key}>
                          {name}
                          <input
                            type="time"
                            value={scheduleDraft[key]}
                            onChange={(e) =>
                              setScheduleDraft((old) => ({ ...old, [key]: e.target.value }))
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <button className="rf-primary rf-full">保存作息</button>
                  </form>
                ) : null}
              </div>
            </dialog>
          )}
        </section>
      </main>
    </AvatarPairContext.Provider>
  );
}
