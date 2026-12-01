import './journal-nav.css';
import { useEffect, useState } from 'react';
import { transport } from './lan';
import { cached, cache } from './local-cache';
import { z } from 'zod';
const OverviewSchema = z.object({
  unread: z.number(),
  unreadIds: z.array(z.string()).optional(),
  receipts: z.record(z.string(), z.string()),
});
export function JournalNav({
  active,
  onSelect,
}: {
  active: string;
  onSelect?: (id: string) => void;
}) {
  const hasUnread = (r: z.infer<typeof OverviewSchema> | null) => {
    const reads = new Set(cached('chat-read-ids', z.array(z.string())) ?? []);
    return r?.unreadIds ? r.unreadIds.some((id) => !reads.has(id)) : (r?.unread ?? 0) > 0;
  };
  const [unread, setUnread] = useState(() => hasUnread(cached('chat-overview', OverviewSchema)));
  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const r = await transport('/api/chat/overview');
        if (alive && r.status === 200) {
          cache('chat-overview', r.data);
          setUnread(hasUnread(r.data));
        }
      } catch {
        /* Keep the last confirmed badge. */
      }
    };
    void check();
    const update = () => setUnread(hasUnread(cached('chat-overview', OverviewSchema)));
    window.addEventListener('bys:chat-read', update);
    const timer = setInterval(() => {
      if (!document.hidden) void check();
    }, 10000);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('bys:chat-read', update);
    };
  }, []);
  const entries = [
    ['home', '日常记录', 'M5 3h14v18H5zM9 3v18M12 8h4'],
    ['habits', '习惯打卡', 'M8 12l3 3 6-7M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0'],
    ['memos', '备忘录', 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3'],
    ['chat', '聊天', 'M4 4h16v13H9l-5 4zM8 9h8M8 13h5'],
    [
      'settings',
      '设置',
      'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
    ],
  ];
  return (
    <nav className="journal-nav" aria-label="底部导航">
      {entries.map(([id, label, path]) => (
        <button
          key={id}
          aria-label={label}
          title={label}
          aria-current={active === id ? 'page' : undefined}
          onClick={() =>
            onSelect
              ? onSelect(id!)
              : location.assign(
                  id === 'chat' || id === 'settings' ? `/legacy.html#${id}` : `/#${id}`,
                )
          }
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={path} />
          </svg>
          {id === 'chat' && unread && active !== 'chat' && <i className="journal-unread" />}
        </button>
      ))}
    </nav>
  );
}
