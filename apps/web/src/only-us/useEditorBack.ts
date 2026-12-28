import { useLayoutEffect, useRef } from 'react';

// Reserve one same-route history entry while the editor is mounted. Browser
// back consumes it before the hash router can unmount the draft.
export function useEditorBack(open: boolean, dismiss: () => void) {
  const latest = useRef(dismiss);
  const leaving = useRef(false);
  const pending = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    latest.current = dismiss;
  });
  useLayoutEffect(() => {
    if (!open) return;
    const url = location.href;
    const marker = crypto.randomUUID();
    const hasPrevious = history.length > 1;
    const arm = () => history.pushState({ editor: marker }, '', url);
    arm();

    function back() {
      if (history.state?.editor === marker) return;
      arm();
      pending.current = hasPrevious ? () => history.go(-2) : null;
      latest.current();
    }
    function follow(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!link || link.href === url) return;
      event.preventDefault();
      pending.current = () => location.replace(link.href);
      latest.current();
    }
    window.addEventListener('popstate', back);
    document.addEventListener('click', follow, true);
    return () => {
      window.removeEventListener('popstate', back);
      document.removeEventListener('click', follow, true);
      pending.current = null;
      if (!leaving.current && history.state?.editor === marker) history.back();
      leaving.current = false;
    };
  }, [open]);

  function cancelNavigation() {
    pending.current = null;
  }
  function discardAndLeave() {
    const leave = pending.current;
    cancelNavigation();
    if (leave) {
      leaving.current = true;
      leave();
    }
  }
  return { cancelNavigation, discardAndLeave };
}
