import { Avatar, AvatarPairContext, avatarPairs, avatarSource } from './AvatarPair';
import { ItemSticker, ReactionSticker, NavigationSticker, JournalVignette } from './StickerArt';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

type Page = 'home' | 'moments' | 'activity' | 'album' | 'photo' | 'chat';
type HomeTab = '日常记录' | '习惯打卡' | '备忘录';
type Overlay =
  'items' | 'mood' | 'share' | 'habit' | 'manage' | 'memo' | 'schedule' | 'avatars' | null;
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
};
function canReply(moment?: Moment) {
  return moment?.owner === 'him' && !moment.replies.some((reply) => reply.owner === 'you');
}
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
const initialActivity: Activity[] = [
  { id: 'a1', time: '18:35', icon: '⌖', text: '李泽言回到了家中' },
  { id: 'a2', time: '18:42', icon: '⌖', text: '李泽言正在厨房' },
  { id: 'a3', time: '18:46', icon: '♨', text: '李泽言开始使用烤箱' },
  { id: 'a4', time: '19:10', icon: '⌖', text: '李泽言正在餐厅' },
  { id: 'a5', time: '19:24', icon: '↯', text: '李泽言的手机开始充电 · 电量 32%' },
  { id: 'a6', time: '19:48', icon: '♨', text: '李泽言正在使用洗碗机' },
  { id: 'a7', time: '20:16', icon: '⌖', text: '李泽言正在客厅' },
  { id: 'a8', time: '20:38', icon: '✓', text: '李泽言完成了晚间运动' },
  { id: 'a9', time: '21:05', icon: '↯', text: '李泽言的手机充电结束 · 电量 90%' },
  { id: 'a10', time: '21:20', icon: '⌖', text: '李泽言正在休息' },
];
const initialMoments: Moment[] = [
  {
    id: 'm1',
    date: '11.29',
    owner: 'him',
    text: '烤箱里的布丁要再冷藏一会儿。先给你留了一份。',
    replies: [],
    unread: true,
  },
  {
    id: 'm2',
    date: '11.28',
    owner: 'you',
    text: '今天很悠闲',
    mood: 5,
    replies: [{ owner: 'him', text: '难得有一段空下来的时间。今晚慢慢过。' }],
  },
  {
    id: 'm3',
    date: '11.28',
    owner: 'him',
    text: '路过花店，带了一小束白色的花。放在窗边正好。',
    mood: 3,
    replies: [{ owner: 'you', text: '我也想看看，等你拍给我。' }],
  },
];
const photos = [
  { title: '两份布丁', date: '11.29', location: '家中', art: 'pudding', owner: 'him' },
  { title: '沿途的光', date: '11.27', location: '街角', art: 'window', owner: 'him' },
  { title: '两只杯子', date: '11.25', location: '咖啡店', art: 'cups', owner: 'you' },
  { title: '留一页给你', date: '11.23', location: '书店', art: 'book', owner: 'him' },
  { title: '下次一起', date: '11.20', location: '电影院', art: 'ticket', owner: 'you' },
  { title: '把晚安留下', date: '11.18', location: '家中', art: 'moon', owner: 'him' },
];

function Icon({
  kind,
}: {
  kind:
    | 'back'
    | 'chat'
    | 'edit'
    | 'filter'
    | 'album'
    | 'gear'
    | 'help'
    | 'check'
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

export function ReferenceFlow() {
  const [page, setPage] = useState<Page>('home');
  const [avatarPair, setAvatarPair] = useState(avatarPairs[0]!);
  const [tab, setTab] = useState<HomeTab>('日常记录');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [moments, setMoments] = useState(initialMoments);
  const [activity, setActivity] = useState(initialActivity);
  const [carried, setCarried] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  const [selectedMood, setSelectedMood] = useState(0);
  const [moodPublished, setMoodPublished] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [reactingTo, setReactingTo] = useState<string | null>(null);
  const [pickerAbove, setPickerAbove] = useState(false);
  const [writingMenu, setWritingMenu] = useState(false);
  const [filter, setFilter] = useState<'all' | 'you' | 'him'>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [shareText, setShareText] = useState('');
  const [habitName, setHabitName] = useState('');
  const [habits, setHabits] = useState([
    { id: 'water', name: '喝水', done: false },
    { id: 'sport', name: '运动', done: false },
    { id: 'sleep', name: '睡觉', done: false },
  ]);
  const [memoDone, setMemoDone] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState(0);
  const [albumOrigin, setAlbumOrigin] = useState<Page>('moments');
  const [notice, setNotice] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [chatLines, setChatLines] = useState<string[]>([]);
  const [schedule, setSchedule] = useState({
    wake: '07:30',
    work: '09:00',
    lunch: '12:15',
    rest: '21:30',
  });
  const [scheduleDraft, setScheduleDraft] = useState(schedule);
  const mainScroll = useRef<HTMLDivElement>(null);
  const scrollPositions = useRef<Partial<Record<Page, number>>>({});
  const dialog = useRef<HTMLDialogElement>(null);
  const item = items.find((i) => i.id === selectedItem);
  const packing = items.find((i) => i.id === carried);
  const latestMoment = moments[0]!;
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
    if (mainScroll.current) scrollPositions.current[page] = mainScroll.current.scrollTop;
    setPage(next);
    setReplyingTo(null);
    setReactingTo(null);
    setWritingMenu(false);
    setFilterOpen(false);
    if (next === 'moments') setMoments((old) => old.map((m) => ({ ...m, unread: false })));
  }
  function chooseItem() {
    setSelectedItem(carried);
    setOverlay('items');
  }
  function sendReply(text = replyText) {
    if (!replyingTo || !text.trim() || !canReply(moments.find((m) => m.id === replyingTo))) return;
    setMoments((old) =>
      old.map((m) =>
        m.id === replyingTo && canReply(m)
          ? { ...m, replies: [...m.replies, { owner: 'you', text: text.trim() }] }
          : m,
      ),
    );
    setReplyingTo(null);
    setReplyText('');
    setNotice('回复已留在这条内容下方 · 仅预览');
  }
  function postMood() {
    if (moodPublished) return;
    setMoments((old) => [
      {
        id: `mood-${Date.now()}`,
        date: '11.29',
        owner: 'you',
        text: `今天${selectedMood === 10 ? '有点想你' : selectedMood === 11 ? '也很爱你' : `很${moods[selectedMood]}`}`,
        mood: selectedMood,
        replies: [],
      },
      ...old,
    ]);
    setMoodPublished(true);
    setFilter('all');
    if (mainScroll.current) mainScroll.current.scrollTop = 0;
    setOverlay(null);
    setNotice('今天的心情已发布 · 仅预览');
  }
  function checkHabit(id: string) {
    const habit = habits.find((h) => h.id === id)!;
    if (habit.done) {
      setNotice('今天已经记录过这项习惯');
      return;
    }
    setHabits((old) => old.map((h) => (h.id === id ? { ...h, done: true } : h)));
    setActivity((old) => [
      ...old,
      {
        id: `habit-${id}`,
        time: '23:03',
        text: `我的${habit.name}打卡已完成`,
        icon: '✓',
        owner: 'you',
      },
    ]);
    setNotice(`${habit.name}已打卡，可在最新动态查看 · 仅预览`);
  }
  function openAlbum() {
    setAlbumOrigin(page);
    navigate('album');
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
        <button
          className="rf-icon-button"
          aria-label="预览说明"
          onClick={() => setNotice('这是参考动线的交互预览，全部使用示例数据，不写入真实记录。')}
        >
          <Icon kind="help" />
        </button>
      </div>
      {title && <span className="rf-toolbar-title">{title}</span>}
      {page === 'home' ? (
        <span className="rf-stamp">两人的日常</span>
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
                disabled={moodPublished}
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
  const tripCards = () => (
    <div className="rf-trips">
      <div className="rf-trip">
        <span>本次外出</span>
        <div>
          <small>已经回家</small>
          <span className="rf-packed-item" aria-label="本次携带折叠伞">
            <ItemSticker id="umbrella" />
            <small>已回家</small>
          </span>
        </div>
      </div>
      <button className="rf-trip" onClick={chooseItem} aria-label="选择下次外出物品">
        <span>下次外出</span>
        <div>
          <small>给下一次留点准备</small>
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
          <span className="rf-eyebrow">在你身边 / FLOW REVIEW</span>
          <h1>日常交互预览</h1>
          <p>按这次录屏重排入口、页面和弹层。酒红色与双人手账保留。</p>
          <ol>
            <li>首页点「此时此刻」进入内容与回复</li>
            <li>首页点「最新动态」进入状态流水</li>
            <li>点下一次外出，选物品、看说明、确认携带</li>
            <li>在此时此刻发布心情，或进入共享相册</li>
            <li>切换习惯打卡，完成后回动态查看</li>
          </ol>
          <strong>独立交互预览</strong>
          <p>
            示例数据仅留在本次页面中；刷新会重置。此页不连接电脑后端，不调用 AI，不写入真实记录。
          </p>
          <button
            onClick={() => {
              window.location.reload();
            }}
          >
            重置预览
          </button>
          <a href="/">返回现有应用</a>
        </aside>
        <section className="rf-phone" aria-label="日常动线交互预览">
          <div className="rf-preview-ribbon">交互预览 · 示例数据</div>
          {toolbar(
            page === 'album' || page === 'photo'
              ? '共享相册'
              : page === 'chat'
                ? '李泽言'
                : page === 'home' && tab !== '日常记录'
                  ? tab
                  : undefined,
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
                    <div className="rf-journal-heading">
                      <small>我们的手账</small>
                      <h2>今天，也在一起</h2>
                      <time>11·29</time>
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
                  </>
                )}
                <div className="rf-home-sheet">
                  {tab === '日常记录' ? (
                    <>
                      <Panel
                        title="此时此刻"
                        right={
                          latestMoment.unread ? (
                            <i className="rf-unread" aria-label="有未读内容" />
                          ) : null
                        }
                        onClick={() => navigate('moments')}
                      >
                        <div className="rf-moment-summary">
                          <time>{latestMoment.date}</time>
                          {latestMoment.mood !== undefined && (
                            <MoodToken index={latestMoment.mood} />
                          )}
                          <span>{latestMoment.text}</span>
                        </div>
                      </Panel>
                      <Panel
                        title="最新动态"
                        right={<small>休息中</small>}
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
                        <time>11 / 29</time>
                        <h3>日常小习惯</h3>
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
                                    : h.name === '运动'
                                      ? 'sport'
                                      : h.name === '睡觉'
                                        ? 'moon'
                                        : 'water'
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
                      <button
                        className="rf-manage"
                        aria-label="管理习惯"
                        onClick={() => setOverlay('manage')}
                      >
                        ☷
                      </button>
                      <footer className="rf-notebook-foot">
                        <div className="rf-page-seal">
                          日常
                          <br />
                          印记
                        </div>
                        <JournalVignette />
                        <span className="rf-page-number">— 01 —</span>
                      </footer>
                    </section>
                  ) : (
                    <section className="rf-notebook rf-memo-notebook" aria-label="两人备忘手账页">
                      <header className="rf-page-heading">
                        <span className="rf-paper-tag">OUR LITTLE PLANS</span>
                        <time>11 / 29</time>
                        <h3>留给我们的小事</h3>
                        <p>{memoDone ? '这一件，已经一起完成。' : '有些事，想和你一起做。'}</p>
                      </header>
                      <div className="rf-memo-caption">
                        <span>{memoDone ? '已完成' : '待完成'}</span>
                        <span>01 件小事</span>
                      </div>
                      <button
                        className={`rf-memo-note ${memoDone ? 'done' : ''}`}
                        aria-label="查看约定：一起试试新菜谱"
                        onClick={() => setOverlay('memo')}
                      >
                        <span className="rf-note-tape" aria-hidden="true" />
                        <span className="rf-note-author">
                          <Avatar />
                          <span>和李泽言一起</span>
                        </span>
                        <strong>
                          找一个晚上，
                          <br />
                          一起试试新菜谱
                        </strong>
                        <span className="rf-note-bottom">
                          <span>{memoDone ? '已经完成' : '尚未约定日期'}</span>
                          <span>
                            翻开便签 <span aria-hidden="true">↗</span>
                          </span>
                        </span>
                        {memoDone && (
                          <span className="rf-note-done" aria-hidden="true">
                            已完成
                          </span>
                        )}
                      </button>
                      <footer className="rf-notebook-foot">
                        <span className="rf-margin-note">两杯热饮，一页约定。</span>
                        <JournalVignette />
                        <span className="rf-page-number">— 02 —</span>
                      </footer>
                    </section>
                  )}
                </div>
              </>
            ) : null}
            {page === 'activity' ? (
              <>
                <Panel title="李泽言" right={<small>应用内日常</small>}>
                  <ol className="rf-activity-list">
                    {activity.map((a) => (
                      <li key={a.id} className={reactingTo === a.id ? 'is-reacting' : ''}>
                        <time>11.29 {a.time}</time>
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
                          <button
                            className={`rf-respond ${a.reaction ? 'responded' : ''}`}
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
                                  setActivity((old) =>
                                    old.map((e) => (e.id === a.id ? { ...e, reaction: r } : e)),
                                  );
                                  setReactingTo(null);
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
                                  setActivity((old) =>
                                    old.map((e) =>
                                      e.id === a.id ? { ...e, reaction: undefined } : e,
                                    ),
                                  );
                                  setReactingTo(null);
                                }}
                              >
                                ↶
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                </Panel>
                <Panel title="出行准备">{tripCards()}</Panel>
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
                        <article className="rf-moment">
                          <div className="rf-moment-post">
                            <Avatar you={m.owner === 'you'} />
                            {m.mood !== undefined && <MoodToken index={m.mood} />}
                            <p>{m.text}</p>
                          </div>
                          {m.replies.map((reply, i) => (
                            <div className="rf-thread-reply" key={i}>
                              <p>{reply.text}</p>
                              <Avatar you={reply.owner === 'you'} />
                            </div>
                          ))}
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
            {page === 'chat' ? (
              <div className="rf-chat-preview">
                <p className="rf-empty-note">独立聊天入口 · 本页只演示动线</p>
                <div className="rf-chat-bubble">忙完了。今晚想说点什么？</div>
                {chatLines.map((line, i) => (
                  <div className="rf-chat-bubble you" key={i}>
                    {line}
                  </div>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (chatDraft.trim()) {
                      setChatLines((old) => [...old, chatDraft.trim()]);
                      setChatDraft('');
                    }
                  }}
                >
                  <input
                    aria-label="预览聊天消息"
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder="交互预览，不会调用 AI"
                  />
                  <button>发送</button>
                </form>
              </div>
            ) : null}
          </div>
          {page === 'home' && (
            <div className="rf-home-tabs" role="tablist" aria-label="日常分类">
              {(['日常记录', '习惯打卡', '备忘录'] as HomeTab[]).map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-label={t}
                  title={t}
                  aria-selected={tab === t}
                  className={tab === t ? 'active' : ''}
                  onClick={() => {
                    setTab(t);
                    if (mainScroll.current) mainScroll.current.scrollTop = 0;
                  }}
                >
                  <NavigationSticker section={t} />
                  <span className="rf-nav-dot" aria-hidden="true" />
                </button>
              ))}
            </div>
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
                <button disabled={!replyText.trim()}>发送</button>
              </form>
              {['好，给我留着。', '等你忙完，一起吃。'].map((text) => (
                <button className="rf-quick-reply" key={text} onClick={() => sendReply(text)}>
                  {text}
                </button>
              ))}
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
                {overlay === 'avatars' && (
                  <>
                    <p className="rf-pair-note">你和李泽言，一起换。</p>
                    <div className="rf-pair-options">
                      {avatarPairs.map((pair) => (
                        <button
                          key={pair.id}
                          aria-label={`使用${pair.label}头像`}
                          aria-pressed={avatarPair.id === pair.id}
                          onClick={() => {
                            setAvatarPair(pair);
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
                      <button
                        className="rf-secondary"
                        onClick={() => setNotice('本轮核对选物品动线，商城暂未接入。')}
                      >
                        物品收藏 · 待接入
                      </button>
                      <button
                        className="rf-primary"
                        disabled={!selectedItem}
                        onClick={() => {
                          if (selectedItem) setCarried(selectedItem);
                          setOverlay(null);
                          setNotice('已确认下次携带 · 仅预览');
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
                    <p className="rf-once-note">每天记录一次 · 预览刷新后重置</p>
                    <button
                      className="rf-primary rf-full"
                      disabled={moodPublished}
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
                      setMoments((old) => [
                        {
                          id: `share-${Date.now()}`,
                          date: '11.29',
                          owner: 'you',
                          text: shareText.trim(),
                          replies: [],
                        },
                        ...old,
                      ]);
                      setFilter('all');
                      setShareText('');
                      if (mainScroll.current) mainScroll.current.scrollTop = 0;
                      setOverlay(null);
                      setNotice('见闻已发布 · 仅预览');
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
                    <button className="rf-primary rf-full" disabled={!shareText.trim()}>
                      发布见闻
                    </button>
                  </form>
                ) : null}
                {overlay === 'habit' ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!habitName.trim()) return;
                      setHabits((old) => [
                        ...old,
                        { id: `habit-${Date.now()}`, name: habitName.trim(), done: false },
                      ]);
                      setOverlay(null);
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
                    <button className="rf-primary rf-full" disabled={!habitName.trim()}>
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
                          onClick={() => setHabits((old) => old.filter((v) => v.id !== h.id))}
                        >
                          移除
                        </button>
                      </div>
                    ))}
                    <p className="rf-empty-note">
                      习惯管理的入口保留在页内；具体编辑能力待后续核对。
                    </p>
                  </div>
                ) : null}
                {overlay === 'memo' ? (
                  <>
                    <p className="rf-memo-title">找一个晚上，一起试试新菜谱</p>
                    <p className="rf-empty-note">这是约定详情示例，尚未安排真实日期或创建提醒。</p>
                    <button
                      className="rf-primary rf-full"
                      onClick={() => {
                        setMemoDone((v) => !v);
                        setOverlay(null);
                      }}
                    >
                      {memoDone ? '设为待完成' : '记为已完成'}
                    </button>
                  </>
                ) : null}
                {overlay === 'schedule' ? (
                  <form
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault();
                      setSchedule(scheduleDraft);
                      setOverlay(null);
                      setNotice('作息调整动线已演示 · 不修改真实安排');
                    }}
                  >
                    <p className="rf-empty-note">作息放在独立入口，不占据此时此刻的内容位置。</p>
                    <div className="rf-schedule-fields">
                      {(
                        [
                          ['wake', '起床'],
                          ['work', '工作'],
                          ['lunch', '午餐'],
                          ['rest', '休息'],
                        ] as const
                      ).map(([key, name]) => (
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
                    <button className="rf-primary rf-full">保存预览安排</button>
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
