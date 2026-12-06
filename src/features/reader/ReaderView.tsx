import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { documentsRepo } from '@/db/repositories/documents.repo';
import type { FitMode, HighlightColor, HighlightRecord } from '@/db/types';
import type { SettingsTabId } from '@/features/settings/SettingsDialog';
import { AnnotationsSidebar } from '@/features/annotations/components/AnnotationsSidebar';
import { HighlightEditPopover } from '@/features/annotations/components/HighlightEditPopover';
import { HighlightOverlay } from '@/features/annotations/components/HighlightOverlay';
import { SelectionPopover } from '@/features/annotations/components/SelectionPopover';
import { useDocumentHighlights } from '@/features/annotations/hooks/useDocumentHighlights';
import { useTextSelection } from '@/features/annotations/hooks/useTextSelection';
import {
  pointHitsNormalizedRects,
  type CapturedSelection,
  type PopoverAnchor,
} from '@/features/annotations/utils/selectionGeometry';
import { TranslationPopover } from '@/features/translation/components/TranslationPopover';
import type { PdfPageOverlayContext } from './components/PdfPage';
import { ReaderToolbar } from './components/ReaderToolbar';
import { SearchBar } from './components/SearchBar';
import {
  VirtualizedPdfViewer,
  type ScrollSnapshot,
  type VirtualizedPdfViewerHandle,
} from './components/VirtualizedPdfViewer';
import { usePdfDocument } from './hooks/usePdfDocument';
import { usePdfSearch } from './hooks/usePdfSearch';
import { useReaderShortcuts } from './hooks/useReaderShortcuts';

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3.0;
const ZOOM_STEP = 0.15;

interface ActiveTranslation {
  text: string;
  anchor: PopoverAnchor;
  sourceSelection?: CapturedSelection;
  existingHighlightId?: string;
}

interface ReaderViewProps {
  documentId: string;
  onBack: () => void;
  onOpenSettings?: (tab?: SettingsTabId) => void;
}

function isFloatingOverlayTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      '[data-annotation-popover], [data-radix-popper-content-wrapper], [role="listbox"], [data-slot="select-content"]',
    ),
  );
}

export function ReaderView({
  documentId,
  onBack,
  onOpenSettings,
}: ReaderViewProps) {
  const {
    record,
    pdf,
    defaultPageSize,
    isLoading,
    error,
    getPageSize,
    reportPageSize,
  } = usePdfDocument(documentId);

  const stageWrapperRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<VirtualizedPdfViewerHandle>(null);

  const [currentPageOverride, setCurrentPageOverride] = useState<number | null>(
    null,
  );
  const [customZoom, setCustomZoom] = useState<number | null>(null);
  const [fitModeOverride, setFitModeOverride] = useState<FitMode | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [focusedHighlightId, setFocusedHighlightId] = useState<string | null>(
    null,
  );
  const [activeHighlightEdit, setActiveHighlightEdit] = useState<{
    id: string;
    anchor: PopoverAnchor;
  } | null>(null);
  const [activeTranslation, setActiveTranslation] =
    useState<ActiveTranslation | null>(null);
  const [containerRect, setContainerRect] = useState<{
    width: number;
    height: number;
  }>({ width: 0, height: 0 });

  const {
    highlights,
    highlightsByPage,
    createHighlight,
    updateHighlight,
    deleteHighlight,
  } = useDocumentHighlights(documentId);

  const { selection, clearSelection } = useTextSelection(stageWrapperRef);

  const currentPage =
    currentPageOverride ?? record?.progress.currentPage ?? 1;
  const fitMode: FitMode =
    fitModeOverride ?? record?.progress.fitMode ?? 'page-width';

  const effectiveZoom = useMemo(() => {
    const savedZoom = customZoom ?? record?.progress.zoom ?? 1.15;
    if (containerRect.width === 0 || !pdf) return savedZoom;

    if (fitMode === 'page-width') {
      const availableWidth = Math.max(320, containerRect.width - 64);
      const next = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, availableWidth / defaultPageSize.width),
      );
      return Number(next.toFixed(3));
    }

    if (fitMode === 'page-fit') {
      const availableWidth = Math.max(320, containerRect.width - 64);
      const availableHeight = Math.max(320, containerRect.height - 56);
      const next = Math.min(
        MAX_ZOOM,
        Math.max(
          MIN_ZOOM,
          Math.min(
            availableWidth / defaultPageSize.width,
            availableHeight / defaultPageSize.height,
          ),
        ),
      );
      return Number(next.toFixed(3));
    }

    return savedZoom;
  }, [
    customZoom,
    record?.progress.zoom,
    containerRect,
    pdf,
    fitMode,
    defaultPageSize,
  ]);

  const saveTimerRef = useRef<number | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const zoomRef = useRef(effectiveZoom);
  const fitModeRef = useRef(fitMode);

  useEffect(() => {
    zoomRef.current = effectiveZoom;
    fitModeRef.current = fitMode;
  }, [effectiveZoom, fitMode]);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  // Measure reader stage for page-width / page-fit calculation
  useEffect(() => {
    const el = stageWrapperRef.current;
    if (!el) return;

    const updateSize = () => {
      setContainerRect({
        width: el.clientWidth,
        height: el.clientHeight,
      });
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [pdf]);

  // Dismiss edit/translation popovers on Escape or outside mousedown
  useEffect(() => {
    if (!activeHighlightEdit && !activeTranslation) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveHighlightEdit(null);
        setActiveTranslation(null);
      }
    };
    const handleDown = (e: MouseEvent) => {
      if (isFloatingOverlayTarget(e.target)) return;
      setActiveHighlightEdit(null);
      setActiveTranslation(null);
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleDown);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleDown);
    };
  }, [activeHighlightEdit, activeTranslation]);

  const persistProgress = useCallback(
    (snapshot: ScrollSnapshot) => {
      void documentsRepo.updateProgress(documentId, {
        currentPage: snapshot.currentPage,
        scrollOffsetRatio: snapshot.scrollOffsetRatio,
        percentage: snapshot.percentage,
        zoom: zoomRef.current,
        fitMode: fitModeRef.current,
      });
    },
    [documentId],
  );

  const handleProgressSnapshot = useCallback(
    (snapshot: ScrollSnapshot, immediate = false) => {
      setCurrentPageOverride(snapshot.currentPage);

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      if (immediate) {
        persistProgress(snapshot);
      } else {
        saveTimerRef.current = window.setTimeout(() => {
          persistProgress(snapshot);
          saveTimerRef.current = null;
        }, 350);
      }
    },
    [persistProgress],
  );

  const saveZoomChange = useCallback(
    (nextZoom: number, nextFitMode: FitMode) => {
      void documentsRepo.updateProgress(documentId, {
        zoom: nextZoom,
        fitMode: nextFitMode,
      });
    },
    [documentId],
  );

  const handleGoToPage = useCallback((page: number) => {
    viewerRef.current?.scrollToPage(page, 0);
    setCurrentPageOverride(page);
  }, []);

  const handleNavigateToHighlight = useCallback((highlight: HighlightRecord) => {
    const firstY = highlight.rects[0]?.y ?? 0;
    const targetRatio = Math.max(0, firstY - 0.14);
    viewerRef.current?.scrollToPage(highlight.pageNumber, targetRatio);
    setCurrentPageOverride(highlight.pageNumber);
    setFocusedHighlightId(highlight.id);

    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = window.setTimeout(() => {
      setFocusedHighlightId(null);
    }, 2400);
  }, []);

  const handleCreateHighlight = useCallback(
    async (color: HighlightColor, note?: string) => {
      if (!selection) return;
      await createHighlight({
        documentId,
        pageNumber: selection.pageNumber,
        color,
        selectedText: selection.selectedText,
        note,
        rects: selection.rects,
      });
      clearSelection();
    },
    [selection, createHighlight, documentId, clearSelection],
  );

  const handleTranslateSelection = useCallback(
    (text: string, anchor: PopoverAnchor) => {
      const captured = selection ?? undefined;
      clearSelection();
      setActiveHighlightEdit(null);
      setActiveTranslation({
        text,
        anchor,
        sourceSelection: captured,
      });
    },
    [selection, clearSelection],
  );

  const handleTranslateExistingHighlight = useCallback(
    (highlightId: string, text: string, anchor: PopoverAnchor) => {
      setActiveHighlightEdit(null);
      setActiveTranslation({
        text,
        anchor,
        existingHighlightId: highlightId,
      });
    },
    [],
  );

  const handleSaveTranslationAsNote = useCallback(
    async (translatedText: string) => {
      if (!activeTranslation) return;

      if (activeTranslation.sourceSelection) {
        const src = activeTranslation.sourceSelection;
        await createHighlight({
          documentId,
          pageNumber: src.pageNumber,
          color: 'blue',
          selectedText: src.selectedText,
          note: `Traducción: ${translatedText}`,
          rects: src.rects,
        });
        return;
      }

      if (activeTranslation.existingHighlightId) {
        const existing = highlights.find(
          (h) => h.id === activeTranslation.existingHighlightId,
        );
        const nextNote = existing?.note
          ? `${existing.note}\n\nTraducción: ${translatedText}`
          : `Traducción: ${translatedText}`;
        await updateHighlight(activeTranslation.existingHighlightId, {
          note: nextNote,
        });
        toast.success('Traducción guardada en la nota del subrayado.');
      }
    },
    [activeTranslation, createHighlight, documentId, highlights, updateHighlight],
  );

  // Detect clicks directly on an existing highlight when no text is being dragged/selected
  const handleStageClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const browserSelection = window.getSelection();
      if (browserSelection && !browserSelection.isCollapsed) return;

      const target = e.target as Element | null;
      if (!target || isFloatingOverlayTarget(target)) return;

      const pageEl = target.closest('[data-page-number]') as HTMLElement | null;
      if (!pageEl) return;

      const pageNumber = Number.parseInt(pageEl.dataset.pageNumber ?? '', 10);
      if (Number.isNaN(pageNumber)) return;

      const pageHighlights = highlightsByPage.get(pageNumber);
      if (!pageHighlights || pageHighlights.length === 0) return;

      const pageRect = pageEl.getBoundingClientRect();
      if (pageRect.width <= 0 || pageRect.height <= 0) return;

      const nx = (e.clientX - pageRect.left) / pageRect.width;
      const ny = (e.clientY - pageRect.top) / pageRect.height;

      const hit = [...pageHighlights]
        .reverse()
        .find((h) => pointHitsNormalizedRects(nx, ny, h.rects));

      if (!hit) return;

      const firstRect = hit.rects[0];
      const anchorTop = firstRect
        ? pageRect.top + firstRect.y * pageRect.height
        : e.clientY - 10;
      const anchorBottom = firstRect
        ? pageRect.top + (firstRect.y + firstRect.height) * pageRect.height
        : e.clientY + 10;

      setActiveTranslation(null);
      setActiveHighlightEdit({
        id: hit.id,
        anchor: {
          x: e.clientX,
          top: anchorTop,
          bottom: anchorBottom,
        },
      });
    },
    [highlightsByPage],
  );

  const renderPageOverlay = useCallback(
    (ctx: PdfPageOverlayContext) => {
      const pageHighlights = highlightsByPage.get(ctx.pageNumber);
      if (!pageHighlights || pageHighlights.length === 0) return null;
      return (
        <HighlightOverlay
          highlights={pageHighlights}
          focusedHighlightId={focusedHighlightId}
        />
      );
    },
    [highlightsByPage, focusedHighlightId],
  );

  const editingHighlight = useMemo(() => {
    if (!activeHighlightEdit) return null;
    return highlights.find((h) => h.id === activeHighlightEdit.id) ?? null;
  }, [activeHighlightEdit, highlights]);

  const handleZoomIn = useCallback(() => {
    const next = Math.min(
      MAX_ZOOM,
      Number((zoomRef.current + ZOOM_STEP).toFixed(2)),
    );
    setFitModeOverride('custom');
    setCustomZoom(next);
    saveZoomChange(next, 'custom');
  }, [saveZoomChange]);

  const handleZoomOut = useCallback(() => {
    const next = Math.max(
      MIN_ZOOM,
      Number((zoomRef.current - ZOOM_STEP).toFixed(2)),
    );
    setFitModeOverride('custom');
    setCustomZoom(next);
    saveZoomChange(next, 'custom');
  }, [saveZoomChange]);

  const handleSetFitMode = useCallback(
    (mode: FitMode) => {
      setFitModeOverride(mode);
      saveZoomChange(zoomRef.current, mode);
    },
    [saveZoomChange],
  );

  const handleResetZoom = useCallback(() => {
    handleSetFitMode('page-width');
  }, [handleSetFitMode]);

  const search = usePdfSearch(pdf, handleGoToPage);

  useReaderShortcuts({
    scrollContainerRef: stageWrapperRef,
    currentPage,
    pageCount: pdf?.numPages ?? 1,
    onGoToPage: handleGoToPage,
    onZoomIn: handleZoomIn,
    onZoomOut: handleZoomOut,
    onResetZoom: handleResetZoom,
    onOpenSearch: search.openSearch,
    onScrollBy: (deltaY) => viewerRef.current?.scrollBy(deltaY),
  });

  if (error) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center">
        <AlertCircle className="size-10 text-destructive" />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">No se pudo abrir el PDF</h2>
          <p className="max-w-md text-sm text-muted-foreground">{error}</p>
        </div>
        <Button onClick={onBack} variant="outline" className="gap-2">
          <ArrowLeft className="size-4" />
          Volver a la biblioteca
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      <ReaderToolbar
        title={record?.title ?? 'Cargando documento...'}
        currentPage={currentPage}
        pageCount={pdf?.numPages ?? record?.pageCount ?? 1}
        zoom={effectiveZoom}
        fitMode={fitMode}
        onBack={onBack}
        onGoToPage={handleGoToPage}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onSetFitMode={handleSetFitMode}
        onToggleSearch={() =>
          search.isOpen ? search.closeSearch() : search.openSearch()
        }
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        sidebarOpen={sidebarOpen}
        highlightCount={highlights.length}
        onOpenSettings={
          onOpenSettings ? () => onOpenSettings('reading') : undefined
        }
        onOpenSyncSettings={
          onOpenSettings ? () => onOpenSettings('sync') : undefined
        }
      />

      <SearchBar search={search} />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div
          ref={stageWrapperRef}
          onClick={handleStageClick}
          className="relative flex flex-1 min-w-0 overflow-hidden"
        >
          {isLoading || !pdf || !record ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-reader-stage text-muted-foreground">
              <Loader2 className="size-6 animate-spin text-primary" />
              <span className="text-sm">Preparando documento...</span>
            </div>
          ) : (
            <VirtualizedPdfViewer
              ref={viewerRef}
              pdf={pdf}
              zoom={effectiveZoom}
              initialProgress={record.progress}
              getPageSize={getPageSize}
              onReportPageSize={reportPageSize}
              onProgressSnapshot={handleProgressSnapshot}
              searchQuery={search.isOpen ? search.query : ''}
              activeSearchMatch={search.isOpen ? search.activeMatch : null}
              renderPageOverlay={renderPageOverlay}
            />
          )}

          {/* Acrobat-style floating popover for new text selections */}
          {selection && (
            <SelectionPopover
              selection={selection}
              onHighlight={handleCreateHighlight}
              onTranslate={handleTranslateSelection}
              onClose={clearSelection}
            />
          )}

          {/* Floating popover for editing an existing highlight */}
          {editingHighlight && activeHighlightEdit && !selection && (
            <HighlightEditPopover
              key={editingHighlight.id}
              highlight={editingHighlight}
              anchor={activeHighlightEdit.anchor}
              onUpdate={updateHighlight}
              onDelete={deleteHighlight}
              onTranslate={(text, anchor) =>
                handleTranslateExistingHighlight(
                  editingHighlight.id,
                  text,
                  anchor,
                )
              }
              onClose={() => setActiveHighlightEdit(null)}
            />
          )}

          {/* Contextual translation popover */}
          {activeTranslation && (
            <TranslationPopover
              text={activeTranslation.text}
              anchor={activeTranslation.anchor}
              onClose={() => setActiveTranslation(null)}
              onSaveAsNote={
                activeTranslation.sourceSelection ||
                activeTranslation.existingHighlightId
                  ? handleSaveTranslationAsNote
                  : undefined
              }
              onOpenSettings={
                onOpenSettings ? () => onOpenSettings('translation') : undefined
              }
            />
          )}
        </div>

        {/* Collapsible right sidebar listing all document highlights & notes */}
        <AnnotationsSidebar
          isOpen={sidebarOpen}
          highlights={highlights}
          focusedHighlightId={focusedHighlightId}
          onClose={() => setSidebarOpen(false)}
          onNavigateToHighlight={handleNavigateToHighlight}
          onUpdateHighlight={updateHighlight}
          onDeleteHighlight={deleteHighlight}
        />
      </div>
    </div>
  );
}

export default ReaderView;
