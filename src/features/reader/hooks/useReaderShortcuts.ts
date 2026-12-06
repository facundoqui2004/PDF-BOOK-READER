import { useEffect, type RefObject } from 'react';

interface UseReaderShortcutsOptions {
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  currentPage: number;
  pageCount: number;
  onGoToPage: (page: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onOpenSearch: () => void;
  onScrollBy: (deltaY: number) => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function useReaderShortcuts({
  scrollContainerRef,
  currentPage,
  pageCount,
  onGoToPage,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onOpenSearch,
  onScrollBy,
}: UseReaderShortcutsOptions) {
  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;

      // Ctrl/Cmd + F -> In-PDF search (even if focus is inside reader)
      if (mod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        onOpenSearch();
        return;
      }

      // Ctrl/Cmd + Zoom shortcuts
      if (mod && (e.key === '+' || e.key === '=')) {
        e.preventDefault();
        onZoomIn();
        return;
      }
      if (mod && e.key === '-') {
        e.preventDefault();
        onZoomOut();
        return;
      }
      if (mod && e.key === '0') {
        e.preventDefault();
        onResetZoom();
        return;
      }

      if (isEditableTarget(e.target)) return;

      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
          e.preventDefault();
          if (currentPage < pageCount) {
            onGoToPage(currentPage + 1);
          }
          break;
        case 'ArrowLeft':
        case 'PageUp':
          e.preventDefault();
          if (currentPage > 1) {
            onGoToPage(currentPage - 1);
          }
          break;
        case 'ArrowDown':
          e.preventDefault();
          onScrollBy(120);
          break;
        case 'ArrowUp':
          e.preventDefault();
          onScrollBy(-120);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentPage,
    pageCount,
    onGoToPage,
    onZoomIn,
    onZoomOut,
    onResetZoom,
    onOpenSearch,
    onScrollBy,
  ]);

  // Ctrl/Cmd + Wheel zoom inside PDF viewport
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (e.deltaY < 0) {
        onZoomIn();
      } else if (e.deltaY > 0) {
        onZoomOut();
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [scrollContainerRef, onZoomIn, onZoomOut]);
}
