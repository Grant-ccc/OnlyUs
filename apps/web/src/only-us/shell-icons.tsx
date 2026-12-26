// Static SVG paths copied from the approved Only Us prototype.
const paths = {
  feed: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18m-13 5 3 3 5-5"/>',
  chat: '<path d="M21 11a9 9 0 0 1-9 9H3l1-6a9 9 0 1 1 17-3Z"/><path d="M8 8h8M8 12h6"/>',
  settings:
    '<path d="m9 3-.6 2.4-2.1 1.2L4 6l-1.5 2.6 1.7 1.8v2.4L2.5 14.6 4 17.2l2.3-.6 2.1 1.2L9 20.2h3l.6-2.4 2.1-1.2 2.3.6 1.5-2.6-1.7-1.8v-2.4l1.7-1.8L17 6l-2.3.6-2.1-1.2L12 3Z" transform="translate(1.5 .4)"/><circle cx="12" cy="12" r="3"/>',
  personalization: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  memory:
    '<path d="M12 5.5C9 3.5 5 3.5 2 5v15c3-1.5 7-1.5 10 .5 3-2 7-2 10-.5V5c-3-1.5-7-1.5-10 .5Zm0 0v15M5 8h4M5 11h4m6-3h4m-4 3h4"/>',
  model: '<path d="M4 5h6m4 0h6M4 12h2m4 0h10M4 19h10m4 0h2M10 2v6M6 9v6m8 1v6"/>',
  code: '<path d="m8 9-4 3 4 3M16 9l4 3-4 3M14 5l-4 14"/>',
  about:
    '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7" r=".8" fill="currentColor" stroke="none"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  history: '<path d="M3 10a9 9 0 1 1 1.9 8M3 4v6h6M12 7v5l3 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4Z"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  edit: '<path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15Z"/>',
  trash: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  heart:
    '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  comment: '<path d="M21 11a9 9 0 0 1-9 9H3l1-6a9 9 0 1 1 17-3Z"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z M11 13 22 2"/>',
  more:
    '<circle cx="5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none"/>',
  check: '<path d="m6 12 4 4 8-8"/>',
  up: '<path d="M12 20V4m-6 6 6-6 6 6"/>',
} as const;
export type ShellIconName = keyof typeof paths;
export function ShellIcon({ name }: { name: ShellIconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: paths[name] }}
    />
  );
}
