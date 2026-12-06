import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type ReactNode,
} from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ScanLine,
  X,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { PageBaseSize } from '../engine/pdfEngine';
import type { PdfSearchMatch } from '../hooks/usePdfSearch';
import type { PageLineBand } from '../utils/pageLines';
import { PdfPage, type PdfPageOverlayContext } from './PdfPage';
import type {
  ScrollSnapshot,
  VirtualizedPdfViewerHandle,
} from './VirtualizedPdfViewer';

export interface SinglePageLineFocusProps {
  enabled: boolean;
  activeLine: PageLineBand | null;
  activeLineIndex: number;
  lineCount: number;
  isFallback: boolean;
  onPrevLine: () => void;
  onNextLine: () => void;
  onDisable: () => void;
}

interface SinglePagePdfViewerProps {
  pdf: PDFDocumentProxy;
  currentPage: number;
  zoom: number;
  getPageSize: (pageNumber: number) => PageBaseSize;
  onReportPageSize: (pageNumber: number, size: PageBaseSize) => boolean;
  onProgressSnapshot: (snapshot: ScrollSnapshot, immediate?: boolean) => void;
  onGoToPage: (page: number) => void;
  searchQuery?: string;
  activeSearchMatch?: PdfSearchMatch | null;
  renderPageOverlay?: (ctx: PdfPageOverlayContext) => ReactNode;
  lineFocus?: SinglePageLineFocusProps;
}

export const SinglePagePdfViewer = forwardRef<
  VirtualizedPdfViewerHandle,
  SinglePagePdfViewerProps
>(function SinglePagePdfViewer(
  {
    pdf,
    currentPage,
    zoom,
    getPageSize,
    onReportPageSize,
    onProgressSnapshot,
    onGoToPage,
    searchQuery = '',
    activeSearchMatch = null,
    renderPageOverlay,
    lineFocus,
  },
  ref,
) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pendingScrollRatioRef = useRef<number | null>(null);

  const clampedPage = Math.min(pdf.numPages, Math.max(1, currentPage));

  const buildSnapshot = useCallback(
    (page: number): ScrollSnapshot => {
      const el = scrollContainerRef.current;
      let scrollOffsetRatio = 0;
      if (el) {
        const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
        if (maxScroll > 4) {
          scrollOffsetRatio = Math.min(
            1,
            Math.max(0, el.scrollTop / maxScroll),
          );
        }
      }
      const percentage =
        pdf.numPages <= 1
          ? 100
          : Math.min(
              100,
              Math.max(0, Math.round(((page - 1) / (pdf.numPages - 1)) * 100)),
            );

      return {
        currentPage: page,
        scrollOffsetRatio,
        percentage,
      };
    },
    [pdf.numPages],
  );

  const lastSnapshotRef = useRef<ScrollSnapshot>(buildSnapshot(clampedPage));
  const clampedPageRef = useRef(clampedPage);
  const buildSnapshotRef = useRef(buildSnapshot);
  const onProgressSnapshotRef = useRef(onProgressSnapshot);

  useEffect(() => {
    clampedPageRef.current = clampedPage;
    buildSnapshotRef.current = buildSnapshot;
    onProgressSnapshotRef.current = onProgressSnapshot;
  }, [clampedPage, buildSnapshot, onProgressSnapshot]);

  const applyScrollRatio = useCallback((offsetRatio: number) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    if (maxScroll <= 1) {
      el.scrollTop = 0;
      return;
    }
    const clampedRatio = Math.min(0.98, Math.max(0, offsetRatio));
    el.scrollTop = Math.round(maxScroll * clampedRatio);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      scrollToPage: (pageNumber: number, offsetRatio = 0) => {
        const target = Math.min(pdf.numPages, Math.max(1, pageNumber));
        if (target !== clampedPage) {
          pendingScrollRatioRef.current = offsetRatio;
          onGoToPage(target);
        } else {
          applyScrollRatio(offsetRatio);
        }
      },
      scrollBy: (deltaY: number) => {
        scrollContainerRef.current?.scrollBy({
          top: deltaY,
          behavior: 'smooth',
        });
      },
      getScrollElement: () => scrollContainerRef.current,
    }),
    [pdf.numPages, clampedPage, onGoToPage, applyScrollRatio],
  );

  // Sync scroll position and persist progress whenever page changes
  useEffect(() => {
    const targetRatio = pendingScrollRatioRef.current ?? 0;
    pendingScrollRatioRef.current = null;
    lastSnapshotRef.current = buildSnapshot(clampedPage);

    const frame = requestAnimationFrame(() => {
      applyScrollRatio(targetRatio);
      const snapshot = buildSnapshot(clampedPage);
      lastSnapshotRef.current = snapshot;
      onProgressSnapshot(snapshot, false);
    });

    return () => cancelAnimationFrame(frame);
  }, [clampedPage, applyScrollRatio, buildSnapshot, onProgressSnapshot]);

  // Keep active focused line comfortably in view when the page is zoomed in
  useEffect(() => {
    if (!lineFocus?.enabled || !lineFocus.activeLine) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    if (container.scrollHeight <= container.clientHeight + 4) return;

    const frame = requestAnimationFrame(() => {
      const lineEl = container.querySelector<HTMLElement>(
        '[data-active-reading-line="true"]',
      );
      if (!lineEl) return;

      const containerRect = container.getBoundingClientRect();
      const lineRect = lineEl.getBoundingClientRect();
      const marginTop = containerRect.height * 0.22;
      const marginBottom = containerRect.height * 0.22;

      const isAbove = lineRect.top < containerRect.top + marginTop;
      const isBelow = lineRect.bottom > containerRect.bottom - marginBottom;

      if (isAbove || isBelow) {
        const lineCenterRelative =
          lineRect.top -
          containerRect.top +
          container.scrollTop +
          lineRect.height / 2;
        const desiredTop = Math.max(
          0,
          lineCenterRelative - container.clientHeight / 2,
        );
        container.scrollTo({ top: desiredTop, behavior: 'smooth' });
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [
    lineFocus?.enabled,
    lineFocus?.activeLine,
    lineFocus?.activeLineIndex,
    clampedPage,
    zoom,
  ]);

  // Flush progress on page hide or unmount only (not on every page change)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        const snapshot = buildSnapshotRef.current(clampedPageRef.current);
        lastSnapshotRef.current = snapshot;
        onProgressSnapshotRef.current(snapshot, true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      onProgressSnapshotRef.current(lastSnapshotRef.current, true);
    };
  }, []);

  const activeMatchOnPage =
    activeSearchMatch && activeSearchMatch.pageNumber === clampedPage
      ? activeSearchMatch.matchIndexInPage
      : null;

  const canGoPrevPage = clampedPage > 1;
  const canGoNextPage = clampedPage < pdf.numPages;

  return (
    <div className="relative flex flex-1 min-w-0 overflow-hidden bg-reader-stage">
      {/* Scrollable centered single-page viewport */}
      <div
        ref={scrollContainerRef}
        className="relative flex-1 overflow-auto"
      >
        <div
          className="group flex min-h-full w-full items-center justify-center px-4 py-6 sm:px-14"
          style={{ minWidth: 'fit-content' }}
        >
          <PdfPage
            pdf={pdf}
            pageNumber={clampedPage}
            zoom={zoom}
            estimatedSize={getPageSize(clampedPage)}
            searchQuery={searchQuery}
            activeMatchIndexOnPage={activeMatchOnPage}
            onPageMeasured={onReportPageSize}
            renderOverlay={renderPageOverlay}
          />
        </div>
      </div>

      {/* Subtle side navigation arrows for turning pages */}
      {canGoPrevPage && (
        <div
          data-annotation-popover
          className="pointer-events-none absolute inset-y-0 left-2 z-10 hidden items-center sm:flex"
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="secondary"
                size="icon"
                className="pointer-events-auto size-9 rounded-full border bg-background/80 opacity-65 shadow-sm backdrop-blur-sm transition-opacity hover:bg-background hover:opacity-100"
                onClick={() => onGoToPage(clampedPage - 1)}
                aria-label="Página anterior"
              >
                <ChevronLeft className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Página anterior (←)</TooltipContent>
          </Tooltip>
        </div>
      )}

      {canGoNextPage && (
        <div
          data-annotation-popover
          className="pointer-events-none absolute inset-y-0 right-2 z-10 hidden items-center sm:flex"
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="secondary"
                size="icon"
                className="pointer-events-auto size-9 rounded-full border bg-background/80 opacity-65 shadow-sm backdrop-blur-sm transition-opacity hover:bg-background hover:opacity-100"
                onClick={() => onGoToPage(clampedPage + 1)}
                aria-label="Página siguiente"
              >
                <ChevronRight className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="left">Página siguiente (→)</TooltipContent>
          </Tooltip>
        </div>
      )}

      {/* Compact Line-by-Line Focus HUD */}
      {lineFocus?.enabled && (
        <div
          data-annotation-popover
          className="absolute right-4 bottom-4 z-20 flex items-center gap-1 rounded-full border bg-background/92 px-2.5 py-1 text-xs shadow-md backdrop-blur-md"
        >
          <ScanLine className="size-3.5 text-primary" />
          <span className="px-1 font-medium tabular-nums text-foreground">
            {lineFocus.lineCount > 0
              ? `Línea ${lineFocus.activeLineIndex + 1} / ${lineFocus.lineCount}`
              : 'Detectando líneas...'}
          </span>
          {lineFocus.isFallback && lineFocus.lineCount > 0 && (
            <span className="text-[10px] text-muted-foreground">(guía)</span>
          )}

          <div className="ml-0.5 flex items-center gap-0.5 border-l pl-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 rounded-full"
                  disabled={
                    lineFocus.lineCount === 0 ||
                    (lineFocus.activeLineIndex <= 0 && !canGoPrevPage)
                  }
                  onClick={lineFocus.onPrevLine}
                  aria-label="Línea anterior"
                >
                  <ChevronUp className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Línea anterior (↑)</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 rounded-full"
                  disabled={
                    lineFocus.lineCount === 0 ||
                    (lineFocus.activeLineIndex >= lineFocus.lineCount - 1 &&
                      !canGoNextPage)
                  }
                  onClick={lineFocus.onNextLine}
                  aria-label="Siguiente línea"
                >
                  <ChevronDown className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Siguiente línea (↓)</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 rounded-full text-muted-foreground hover:text-foreground"
                  onClick={lineFocus.onDisable}
                  aria-label="Salir del modo línea por línea"
                >
                  <X className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Desactivar guía (Esc / L)</TooltipContent>
            </Tooltip>
          </div>
        </div>
      )}
    </div>
  );
});
