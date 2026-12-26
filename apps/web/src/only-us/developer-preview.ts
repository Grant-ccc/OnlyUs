import type { FeedPost } from '@bys/shared';

const STORAGE_KEY = 'only-us.developer-preview';

export function readDeveloperPreview() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeDeveloperPreview(enabled: boolean) {
  try {
    if (enabled) localStorage.setItem(STORAGE_KEY, '1');
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be unavailable in restricted WebViews; keep the switch usable for this session.
  }
}

export function demoFeedPosts(now = new Date()): FeedPost[] {
  const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  return [
    {
      id: '10000000-0000-4000-8000-000000000101',
      author: 'character',
      text: '傍晚路过江边，风比昨天轻一些。\n想起你说过，等忙完这阵子要出来走走。',
      createdAt: minutesAgo(5),
      version: 1,
      responseState: null,
    },
    {
      id: '10000000-0000-4000-8000-000000000102',
      author: 'user',
      text: '终于把拖了两天的邮件回完了。\n现在只想安安静静喝杯热茶。',
      createdAt: minutesAgo(28),
      version: 1,
      responseState: 'queued',
    },
    {
      id: '10000000-0000-4000-8000-000000000103',
      author: 'character',
      text: '咖啡店靠窗的位置空着。\n我把今天看到的一本书翻了两页，字不算多，很适合慢慢读。',
      createdAt: minutesAgo(120),
      version: 1,
      responseState: null,
    },
    {
      id: '10000000-0000-4000-8000-000000000104',
      author: 'user',
      text: '今天试着按新的路线回家，\n比平时多走了十分钟，却看见一整排刚亮起来的路灯。',
      createdAt: minutesAgo(260),
      version: 1,
      responseState: 'queued',
    },
    {
      id: '10000000-0000-4000-8000-000000000105',
      author: 'character',
      text: '降温了。出门的时候记得多穿一件，别又等到手凉才想起来。',
      createdAt: minutesAgo(1440),
      version: 1,
      responseState: null,
    },
    {
      id: '10000000-0000-4000-8000-000000000106',
      author: 'user',
      text: '把阳台上的小盆栽挪到了有太阳的位置。\n希望它这次能好好长出新叶。',
      createdAt: minutesAgo(2880),
      version: 1,
      responseState: 'queued',
    },
  ];
}
