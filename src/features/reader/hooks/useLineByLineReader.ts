import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  extractPageLines,
  findClosestLineIndex,
  type PageLineBand,
} from '../utils/pageLines';

export type LineLandingTarget = 'first' | 'last' | { normalizedY: number };

interface UseLineByLineReaderOptions {
  pdf: PDFDocumentProxy | null;
  currentPage: number;
  pageCount: number;
  isSinglePageMode: boolean;
  onGoToPage: (page: number) => void;
}

export interface LineByLineReaderState {
  enabled: boolean;
  lines: PageLineBand[];
  activeLineIndex: number;
  activeLine: PageLineBand | null;
  isExtracting: boolean;
  toggle: () => void;
  enable: () => void;
  disable: () => void;
  nextLine: () => void;
  prevLine: () => void;
  firstLine: () => void;
  lastLine: () => void;
  focusLineAtY: (normalizedY: number) => void;
  setPendingLanding: (target: LineLandingTarget) => void;
}

const EMPTY_LINES: PageLineBand[] = [];

function resolveLandingIndex(
  lines: PageLineBand[],
  target: LineLandingTarget,
): number {
  if (lines.length === 0) return 0;
  if (target === 'first') return 0;
  if (target === 'last') return lines.length - 1;
  return findClosestLineIndex(lines, target.normalizedY);
}

export function useLineByLineReader({
  pdf,
  currentPage,
  pageCount,
  isSinglePageMode,
  onGoToPage,
}: UseLineByLineReaderOptions): LineByLineReaderState {
  const [enabledForPdf, setEnabledForPdf] = useState<PDFDocumentProxy | null>(
    null,
  );
  const [pageLinesState, setPageLinesState] = useState<{
    pdf: PDFDocumentProxy | null;
    pageNumber: number;
    lines: PageLineBand[];
  }>({ pdf: null, pageNumber: 0, lines: EMPTY_LINES });
  const [activeLineIndex, setActiveLineIndex] = useState(0);

  const cacheByPdfRef = useRef<
    WeakMap<PDFDocumentProxy, Map<number, PageLineBand[]>>
  >(new WeakMap());
  const pendingLandingRef = useRef<LineLandingTarget>('first');

  const enabled = isSinglePageMode && pdf !== null && enabledForPdf === pdf;

  const getPdfCache = useCallback((targetPdf: PDFDocumentProxy) => {
    let map = cacheByPdfRef.current.get(targetPdf);
    if (!map) {
      map = new Map<number, PageLineBand[]>();
      cacheByPdfRef.current.set(targetPdf, map);
    }
    return map;
  }, []);

  // Extract lines for the current page whenever active in single-page mode
  useEffect(() => {
    if (!pdf || !enabled) return;

    let cancelled = false;
    const pdfCache = getPdfCache(pdf);

    const applyLines = (extracted: PageLineBand[]) => {
      if (cancelled) return;
      const target = pendingLandingRef.current;
      pendingLandingRef.current = 'first';
      setPageLinesState({ pdf, pageNumber: currentPage, lines: extracted });
      setActiveLineIndex(resolveLandingIndex(extracted, target));

      // Warm cache for the next page in background so page transitions feel instant
      if (currentPage < pageCount && !pdfCache.has(currentPage + 1)) {
        void extractPageLines(pdf, currentPage + 1).then((nextLines) => {
          pdfCache.set(currentPage + 1, nextLines);
        });
      }
    };

    const cached = pdfCache.get(currentPage);
    if (cached) {
      queueMicrotask(() => applyLines(cached));
      return () => {
        cancelled = true;
      };
    }

    void extractPageLines(pdf, currentPage).then((extracted) => {
      pdfCache.set(currentPage, extracted);
      applyLines(extracted);
    });

    return () => {
      cancelled = true;
    };
  }, [pdf, currentPage, pageCount, enabled, getPdfCache]);

  const hasCurrentPageLines =
    pageLinesState.pdf === pdf && pageLinesState.pageNumber === currentPage;

  const lines = useMemo(
    () => (hasCurrentPageLines ? pageLinesState.lines : EMPTY_LINES),
    [hasCurrentPageLines, pageLinesState.lines],
  );

  const isExtracting = enabled && !hasCurrentPageLines;

  const clampedLineIndex =
    lines.length > 0
      ? Math.min(lines.length - 1, Math.max(0, activeLineIndex))
      : 0;

  const activeLine =
    enabled && lines.length > 0 ? (lines[clampedLineIndex] ?? null) : null;

  const setPendingLanding = useCallback((target: LineLandingTarget) => {
    pendingLandingRef.current = target;
  }, []);

  const enable = useCallback(() => {
    if (!isSinglePageMode || !pdf) return;
    pendingLandingRef.current = 'first';
    setEnabledForPdf(pdf);
  }, [isSinglePageMode, pdf]);

  const disable = useCallback(() => {
    setEnabledForPdf(null);
  }, []);

  const toggle = useCallback(() => {
    if (!isSinglePageMode || !pdf) return;
    setEnabledForPdf((prev) => {
      if (prev !== pdf) {
        pendingLandingRef.current = 'first';
        return pdf;
      }
      return null;
    });
  }, [isSinglePageMode, pdf]);

  const nextLine = useCallback(() => {
    if (!enabled || lines.length === 0) return;

    if (clampedLineIndex < lines.length - 1) {
      setActiveLineIndex(Math.min(lines.length - 1, clampedLineIndex + 1));
    } else if (currentPage < pageCount) {
      pendingLandingRef.current = 'first';
      onGoToPage(currentPage + 1);
    }
  }, [enabled, lines.length, clampedLineIndex, currentPage, pageCount, onGoToPage]);

  const prevLine = useCallback(() => {
    if (!enabled || lines.length === 0) return;

    if (clampedLineIndex > 0) {
      setActiveLineIndex(Math.max(0, clampedLineIndex - 1));
    } else if (currentPage > 1) {
      pendingLandingRef.current = 'last';
      onGoToPage(currentPage - 1);
    }
  }, [enabled, lines.length, clampedLineIndex, currentPage, onGoToPage]);

  const firstLine = useCallback(() => {
    if (!enabled || lines.length === 0) return;
    setActiveLineIndex(0);
  }, [enabled, lines.length]);

  const lastLine = useCallback(() => {
    if (!enabled || lines.length === 0) return;
    setActiveLineIndex(lines.length - 1);
  }, [enabled, lines.length]);

  const focusLineAtY = useCallback(
    (normalizedY: number) => {
      if (!enabled) return;
      if (lines.length === 0) {
        pendingLandingRef.current = { normalizedY };
        return;
      }
      setActiveLineIndex(findClosestLineIndex(lines, normalizedY));
    },
    [enabled, lines],
  );

  return {
    enabled,
    lines,
    activeLineIndex: clampedLineIndex,
    activeLine,
    isExtracting,
    toggle,
    enable,
    disable,
    nextLine,
    prevLine,
    firstLine,
    lastLine,
    focusLineAtY,
    setPendingLanding,
  };
}
