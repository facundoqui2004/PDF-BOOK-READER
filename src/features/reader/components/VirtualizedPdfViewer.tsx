import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type ReactNode,
} from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { ReadingProgress } from '@/db/types';
import type { PageBaseSize } from '../engine/pdfEngine';
import type { PdfSearchMatch } from '../hooks/usePdfSearch';
import { PdfPage, type PdfPageOverlayContext } from './PdfPage';

const PAGE_GAP = 20;
const VERTICAL_PADDING = 28;

export interface ScrollSnapshot {
  currentPage: number;
  scrollOffsetRatio: number;
  percentage: number;
}

export interface VirtualizedPdfViewerHandle {
  scrollToPage: (pageNumber: number, offsetRatio?: number) => void;
  scrollBy: (deltaY: number) => void;
  getScrollElement: () => HTMLDivElement | null;
}

interface VirtualizedPdfViewerProps {
  pdf: PDFDocumentProxy;
  zoom: number;
  initialProgress: ReadingProgress;
  getPageSize: (pageNumber: number) => PageBaseSize;
  onReportPageSize: (pageNumber: number, size: PageBaseSize) => boolean;
  onProgressSnapshot: (snapshot: ScrollSnapshot, immediate?: boolean) => void;
  searchQuery?: string;
  activeSearchMatch?: PdfSearchMatch | null;
  renderPageOverlay?: (ctx: PdfPageOverlayContext) => ReactNode;
}

export const VirtualizedPdfViewer = forwardRef<
  VirtualizedPdfViewerHandle,
  VirtualizedPdfViewerProps
>(function VirtualizedPdfViewer(
  {
    pdf,
    zoom,
    initialProgress,
    getPageSize,
    onReportPageSize,
    onProgressSnapshot,
    searchQuery = '',
    activeSearchMatch = null,
    renderPageOverlay,
  },
  ref,
) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const restoredForPdfRef = useRef<PDFDocumentProxy | null>(null);
  const lastZoomRef = useRef<number>(zoom);
  const lastSnapshotRef = useRef<ScrollSnapshot>({
    currentPage: initialProgress.currentPage,
    scrollOffsetRatio: initialProgress.scrollOffsetRatio,
    percentage: initialProgress.percentage,
  });

  const virtualizer = useVirtualizer({
    count: pdf.numPages,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: (index) => {
      const size = getPageSize(index + 1);
      return Math.round(size.height * zoom) + PAGE_GAP;
    },
    overscan: 2,
    paddingStart: VERTICAL_PADDING,
    paddingEnd: VERTICAL_PADDING,
  });

  const scrollToPageAndRatio = useCallback(
    (pageNumber: number, offsetRatio = 0) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const clampedPage = Math.min(pdf.numPages, Math.max(1, pageNumber));
      const offsetInfo = virtualizer.getOffsetForIndex(clampedPage - 1, 'start');
      if (!offsetInfo) {
        virtualizer.scrollToIndex(clampedPage - 1, { align: 'start' });
        return;
      }
      const pageHeight = getPageSize(clampedPage).height * zoom;
      const clampedRatio = Math.min(0.98, Math.max(0, offsetRatio));
      el.scrollTop = Math.max(0, offsetInfo[0] + pageHeight * clampedRatio);
    },
    [pdf.numPages, virtualizer, getPageSize, zoom],
  );

  useImperativeHandle(
    ref,
    () => ({
      scrollToPage: scrollToPageAndRatio,
      scrollBy: (deltaY: number) => {
        scrollContainerRef.current?.scrollBy({
          top: deltaY,
          behavior: 'smooth',
        });
      },
      getScrollElement: () => scrollContainerRef.current,
    }),
    [scrollToPageAndRatio],
  );

  // Compute current page, relative offset inside that page, and overall reading percentage
  const computeSnapshot = useCallback((): ScrollSnapshot => {
    const el = scrollContainerRef.current;
    if (!el) return lastSnapshotRef.current;

    const virtualItems = virtualizer.getVirtualItems();
    if (virtualItems.length === 0) return lastSnapshotRef.current;

    const anchorY = el.scrollTop + Math.min(120, el.clientHeight * 0.2);

    let activeItem = virtualItems[0];
    for (const item of virtualItems) {
      if (item.start <= anchorY) {
        activeItem = item;
      } else {
        break;
      }
    }

    const currentPage = activeItem.index + 1;
    const pageContentHeight = Math.max(1, activeItem.size - PAGE_GAP);
    const scrollOffsetRatio = Math.min(
      1,
      Math.max(0, (el.scrollTop - activeItem.start) / pageContentHeight),
    );

    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    let percentage: number;
    if (pdf.numPages <= 1) {
      percentage =
        maxScroll <= 1
          ? 100
          : Math.min(100, Math.round((el.scrollTop / maxScroll) * 100));
    } else if (maxScroll > 0 && el.scrollTop >= maxScroll - 8) {
      percentage = 100;
    } else {
      percentage = Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((currentPage - 1 + scrollOffsetRatio) / (pdf.numPages - 1)) * 100,
          ),
        ),
      );
    }

    const snapshot: ScrollSnapshot = {
      currentPage,
      scrollOffsetRatio,
      percentage,
    };
    lastSnapshotRef.current = snapshot;
    return snapshot;
  }, [pdf.numPages, virtualizer]);

  // Restore exact saved page + scroll offset on initial document load
  useEffect(() => {
    if (restoredForPdfRef.current === pdf) return;
    restoredForPdfRef.current = pdf;

    lastSnapshotRef.current = {
      currentPage: initialProgress.currentPage,
      scrollOffsetRatio: initialProgress.scrollOffsetRatio,
      percentage: initialProgress.percentage,
    };

    const frame = requestAnimationFrame(() => {
      virtualizer.measure();
      scrollToPageAndRatio(
        initialProgress.currentPage,
        initialProgress.scrollOffsetRatio,
      );
    });

    return () => cancelAnimationFrame(frame);
  }, [pdf, initialProgress, virtualizer, scrollToPageAndRatio]);

  // Preserve exact reading spot whenever zoom changes
  useEffect(() => {
    if (Math.abs(lastZoomRef.current - zoom) < 0.001) return;
    lastZoomRef.current = zoom;

    const anchor = lastSnapshotRef.current;
    virtualizer.measure();

    const frame = requestAnimationFrame(() => {
      scrollToPageAndRatio(anchor.currentPage, anchor.scrollOffsetRatio);
    });
    return () => cancelAnimationFrame(frame);
  }, [zoom, virtualizer, scrollToPageAndRatio]);

  // Track scroll & flush exact position on unmount/page hide
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const handleScroll = () => {
      const snapshot = computeSnapshot();
      onProgressSnapshot(snapshot, false);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        onProgressSnapshot(computeSnapshot(), true);
      }
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      el.removeEventListener('scroll', handleScroll);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      onProgressSnapshot(lastSnapshotRef.current, true);
    };
  }, [computeSnapshot, onProgressSnapshot]);

  const handlePageMeasured = useCallback(
    (pageNumber: number, baseSize: PageBaseSize) => {
      const changed = onReportPageSize(pageNumber, baseSize);
      if (changed) {
        virtualizer.measure();
      }
    },
    [onReportPageSize, virtualizer],
  );

  const virtualItems = virtualizer.getVirtualItems();

  return (
    <div
      ref={scrollContainerRef}
      className="relative flex-1 overflow-auto bg-reader-stage"
    >
      <div
        className="relative mx-auto w-full"
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          minWidth: 'fit-content',
        }}
      >
        {virtualItems.map((virtualItem) => {
          const pageNumber = virtualItem.index + 1;
          const activeMatchOnPage =
            activeSearchMatch && activeSearchMatch.pageNumber === pageNumber
              ? activeSearchMatch.matchIndexInPage
              : null;

          return (
            <div
              key={virtualItem.key}
              data-index={virtualItem.index}
              className="group absolute left-0 right-0 flex justify-center px-4"
              style={{
                top: 0,
                transform: `translateY(${virtualItem.start}px)`,
                height: `${virtualItem.size}px`,
              }}
            >
              <PdfPage
                pdf={pdf}
                pageNumber={pageNumber}
                zoom={zoom}
                estimatedSize={getPageSize(pageNumber)}
                searchQuery={searchQuery}
                activeMatchIndexOnPage={activeMatchOnPage}
                onPageMeasured={handlePageMeasured}
                renderOverlay={renderPageOverlay}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
});
