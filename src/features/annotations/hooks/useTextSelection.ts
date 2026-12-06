import { useCallback, useEffect, useState, type RefObject } from 'react';
import {
  capturePdfTextSelection,
  type CapturedSelection,
} from '../utils/selectionGeometry';

function isInsidePopover(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(target.closest('[data-annotation-popover]'))
  );
}

export function useTextSelection(
  containerRef: RefObject<HTMLDivElement | null>,
) {
  const [selection, setSelection] = useState<CapturedSelection | null>(null);

  const clearSelection = useCallback(() => {
    setSelection(null);
    window.getSelection()?.removeAllRanges();
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let timer: number | null = null;

    const evaluateSelection = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const captured = capturePdfTextSelection(containerRef.current);
        setSelection(captured);
      }, 15);
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (isInsidePopover(e.target)) return;
      if (!container.contains(e.target as Node)) {
        setSelection(null);
        return;
      }
      evaluateSelection();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelection(null);
        return;
      }
      if (e.shiftKey && e.key.startsWith('Arrow')) {
        evaluateSelection();
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (isInsidePopover(e.target)) return;
      setSelection(null);
    };

    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keyup', handleKeyUp);

    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keyup', handleKeyUp);
    };
  }, [containerRef]);

  return {
    selection,
    clearSelection,
  };
}
