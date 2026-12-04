import { useLayoutEffect, useRef, type ReactNode } from 'react';

type ReadingPosition = { top: number; expanded: string[] };
const storageKey = 'bys:settings-reading:';

// Store only display state in this tab; never form values or private content.
export function SettingsPane({ view, children }: { view: string; children: ReactNode }) {
  const pane = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = pane.current!;
    const content = element.firstElementChild!;
    const disclosures = () => [...element.querySelectorAll('details')];
    const keyOf = (details: HTMLDetailsElement) => details.dataset.readingKey ?? '';
    let position: ReadingPosition = {
      top: 0,
      expanded: disclosures()
        .filter((details) => details.open)
        .map(keyOf),
    };
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey + view) || 'null');
      if (saved && Number.isFinite(saved.top) && saved.top >= 0 && Array.isArray(saved.expanded)) {
        position = {
          top: saved.top,
          expanded: saved.expanded.filter((key: unknown) => typeof key === 'string'),
        };
      }
    } catch {
      /* Storage can be unavailable without blocking navigation. */
    }
    let restoring = true;
    const observer = new ResizeObserver(() => {
      if (restoring) restore();
    });
    function restore() {
      const current = disclosures();
      for (const details of current) details.open = position.expanded.includes(keyOf(details));
      element.scrollTop = position.top;
      if (
        element.scrollHeight - element.clientHeight >= position.top &&
        position.expanded.every((key) => current.some((details) => keyOf(details) === key))
      ) {
        restoring = false;
        observer.disconnect();
      }
    }
    const stopRestoring = () => {
      restoring = false;
      observer.disconnect();
    };
    const recordScroll = () => {
      if (!restoring) position.top = element.scrollTop;
    };
    const recordExpanded = () => {
      if (!restoring)
        position.expanded = disclosures()
          .filter((details) => details.open)
          .map(keyOf);
    };
    const save = () => {
      recordExpanded();
      try {
        sessionStorage.setItem(storageKey + view, JSON.stringify(position));
      } catch {
        /* Optional display state. */
      }
    };
    const onVisibility = () => {
      if (document.hidden) save();
    };
    if (restoring) observer.observe(content);
    restore();
    element.addEventListener('scroll', recordScroll, { passive: true });
    element.addEventListener('wheel', stopRestoring, { passive: true });
    element.addEventListener('touchstart', stopRestoring, { passive: true });
    element.addEventListener('pointerdown', stopRestoring, { passive: true });
    element.addEventListener('keydown', stopRestoring);
    element.addEventListener('toggle', recordExpanded, true);
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      // The last scroll event was recorded while the element was still attached.
      // Detached DOM scrollTop may already have reset to zero.
      save();
      observer.disconnect();
      element.removeEventListener('scroll', recordScroll);
      element.removeEventListener('wheel', stopRestoring);
      element.removeEventListener('touchstart', stopRestoring);
      element.removeEventListener('pointerdown', stopRestoring);
      element.removeEventListener('keydown', stopRestoring);
      element.removeEventListener('toggle', recordExpanded, true);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [view]);
  return (
    <div
      ref={pane}
      className={`page-scroll ${view === 'index' ? 'settings-index' : 'settings-detail'}`}
    >
      <div className="settings-content">{children}</div>
    </div>
  );
}
