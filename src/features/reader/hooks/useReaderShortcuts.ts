import { useEffect, type RefObject } from 'react';
import type { ViewMode } from '@/db/types';

interface UseReaderShortcutsOptions {
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  currentPage: number;
  pageCount: number;
  viewMode: ViewMode;
  lineFocusEnabled: boolean;
  hasActiveOverlay?: boolean;
  onGoToPage: (page: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onOpenSearch: () => void;
  onScrollBy: (deltaY: number) => void;
  onNextLine: () => void;
  onPrevLine: () => void;
  onFirstLine: () => void;
  onLastLine: () => void;
  onToggleLineFocus: () => void;
  onDisableLineFocus: () => void;
  onToggleSpeech?: () => void;
  onToggleCapture: () => void;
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
  viewMode,
  lineFocusEnabled,
  hasActiveOverlay = false,
  onGoToPage,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onOpenSearch,
  onScrollBy,
  onNextLine,
  onPrevLine,
  onFirstLine,
  onLastLine,
  onToggleLineFocus,
  onDisableLineFocus,
  onToggleSpeech,
  onToggleCapture,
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

      // Press V to toggle voice reading (auto-activates single-page line focus)
      if (!mod && !e.altKey && onToggleSpeech && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        onToggleSpeech();
        return;
      }

      // Press C to select a page region as an image
      if (!mod && !e.altKey && !e.repeat && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        onToggleCapture();
        return;
      }

      // Single-page mode: press L to toggle line-by-line focus guide
      if (
        !mod &&
        !e.altKey &&
        viewMode === 'single-page' &&
        e.key.toLowerCase() === 'l'
      ) {
        e.preventDefault();
        onToggleLineFocus();
        return;
      }

      // Exit line-by-line focus on Escape when no floating popover/search is open
      if (
        e.key === 'Escape' &&
        viewMode === 'single-page' &&
        lineFocusEnabled &&
        !hasActiveOverlay
      ) {
        e.preventDefault();
        onDisableLineFocus();
        return;
      }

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
          if (viewMode === 'single-page' && lineFocusEnabled) {
            onNextLine();
          } else {
            onScrollBy(120);
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (viewMode === 'single-page' && lineFocusEnabled) {
            onPrevLine();
          } else {
            onScrollBy(-120);
          }
          break;
        case 'Home':
          if (viewMode === 'single-page' && lineFocusEnabled) {
            e.preventDefault();
            onFirstLine();
          }
          break;
        case 'End':
          if (viewMode === 'single-page' && lineFocusEnabled) {
            e.preventDefault();
            onLastLine();
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentPage,
    pageCount,
    viewMode,
    lineFocusEnabled,
    hasActiveOverlay,
    onGoToPage,
    onZoomIn,
    onZoomOut,
    onResetZoom,
    onOpenSearch,
    onScrollBy,
    onNextLine,
    onPrevLine,
    onFirstLine,
    onLastLine,
    onToggleLineFocus,
    onDisableLineFocus,
    onToggleSpeech,
    onToggleCapture,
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
