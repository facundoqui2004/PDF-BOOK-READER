import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { documentsRepo } from '@/db/repositories/documents.repo';
import {
  DEFAULT_READING_PROGRESS,
  type FitMode,
  type HighlightColor,
  type HighlightRecord,
  type NormalizedRect,
  type ReadingProgress,
  type ViewMode,
} from '@/db/types';
import type { SettingsTabId } from '@/features/settings/SettingsDialog';
import { AnnotationsSidebar } from '@/features/annotations/components/AnnotationsSidebar';
import { CaptureLayer } from '@/features/annotations/components/CaptureLayer';
import { HighlightEditPopover } from '@/features/annotations/components/HighlightEditPopover';
import { HighlightOverlay } from '@/features/annotations/components/HighlightOverlay';
import { SelectionPopover } from '@/features/annotations/components/SelectionPopover';
import { colorFromShortcut } from '@/features/annotations/constants';
import { useDocumentHighlights } from '@/features/annotations/hooks/useDocumentHighlights';
import { useTextSelection } from '@/features/annotations/hooks/useTextSelection';
import { isCapture } from '@/features/annotations/utils/captureImages';
import {
  cleanSelectedText,
  getCaptureTextOrder,
  getTextOrderAt,
  pointHitsNormalizedRects,
  type CapturedSelection,
  type PopoverAnchor,
} from '@/features/annotations/utils/selectionGeometry';
import { TranslationPopover } from '@/features/translation/components/TranslationPopover';
import { LineFocusOverlay } from './components/LineFocusOverlay';
import type { PdfPageOverlayContext } from './components/PdfPage';
import { ReaderToolbar } from './components/ReaderToolbar';
import { SearchBar } from './components/SearchBar';
import { SinglePagePdfViewer } from './components/SinglePagePdfViewer';
import {
  VirtualizedPdfViewer,
  type ScrollSnapshot,
  type VirtualizedPdfViewerHandle,
} from './components/VirtualizedPdfViewer';
import type { PageBaseSize } from './engine/pdfEngine';
import { useLineByLineReader } from './hooks/useLineByLineReader';
import { usePdfDocument } from './hooks/usePdfDocument';
import { usePdfSearch } from './hooks/usePdfSearch';
import { useReaderShortcuts } from './hooks/useReaderShortcuts';
import { useSpeechReader } from './hooks/useSpeechReader';

const MIN_ZOOM = 0.5;
const MIN_FIT_ZOOM = 0.3;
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
  const [viewModeOverride, setViewModeOverride] = useState<ViewMode | null>(
    null,
  );
  const [pageSizeVersion, setPageSizeVersion] = useState(0);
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
  const [isCapturing, setIsCapturing] = useState(false);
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

  // Live record: usePdfDocument only loads it once, when the PDF opens
  const liveDocument = useLiveQuery(
    () => documentsRepo.getById(documentId),
    [documentId],
  );

  const { selection, clearSelection } = useTextSelection(stageWrapperRef);

  const currentPage =
    currentPageOverride ?? record?.progress.currentPage ?? 1;
  const viewMode: ViewMode =
    viewModeOverride ?? record?.progress.viewMode ?? 'continuous';
  const fitMode: FitMode =
    fitModeOverride ??
    record?.progress.fitMode ??
    (viewMode === 'single-page' ? 'page-fit' : 'page-width');

  const handleReportPageSize = useCallback(
    (pageNumber: number, size: PageBaseSize) => {
      const changed = reportPageSize(pageNumber, size);
      if (changed && pageNumber === currentPage) {
        setPageSizeVersion((prev) => prev + 1);
      }
      return changed;
    },
    [reportPageSize, currentPage],
  );

  const effectiveZoom = useMemo(() => {
    void pageSizeVersion;
    const savedZoom = customZoom ?? record?.progress.zoom ?? 1.15;
    if (containerRect.width === 0 || !pdf) return savedZoom;

    const targetPageSize =
      viewMode === 'single-page' ? getPageSize(currentPage) : defaultPageSize;

    if (fitMode === 'page-width') {
      const horizontalPad =
        viewMode === 'single-page' && containerRect.width >= 640 ? 112 : 64;
      const availableWidth = Math.max(
        280,
        containerRect.width - horizontalPad,
      );
      const next = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, availableWidth / targetPageSize.width),
      );
      return Number(next.toFixed(3));
    }

    if (fitMode === 'page-fit') {
      const horizontalPad =
        viewMode === 'single-page' && containerRect.width >= 640 ? 112 : 48;
      const availableWidth = Math.max(
        260,
        containerRect.width - horizontalPad,
      );
      const availableHeight = Math.max(260, containerRect.height - 48);
      const next = Math.min(
        MAX_ZOOM,
        Math.max(
          MIN_FIT_ZOOM,
          Math.min(
            availableWidth / targetPageSize.width,
            availableHeight / targetPageSize.height,
          ),
        ),
      );
      return Number(next.toFixed(3));
    }

    return savedZoom;
  }, [
    pageSizeVersion,
    customZoom,
    record?.progress.zoom,
    containerRect,
    pdf,
    fitMode,
    viewMode,
    currentPage,
    getPageSize,
    defaultPageSize,
  ]);

  const saveTimerRef = useRef<number | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const zoomRef = useRef(effectiveZoom);
  const fitModeRef = useRef(fitMode);
  const viewModeRef = useRef<ViewMode>(viewMode);
  const previousContinuousFitModeRef = useRef<FitMode>('page-width');

  useEffect(() => {
    zoomRef.current = effectiveZoom;
    fitModeRef.current = fitMode;
    viewModeRef.current = viewMode;
    if (viewMode === 'continuous') {
      previousContinuousFitModeRef.current = fitMode;
    }
  }, [effectiveZoom, fitMode, viewMode]);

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
        viewMode: viewModeRef.current,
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

  const handleGoToPage = useCallback(
    (page: number) => {
      const total = pdf?.numPages ?? record?.pageCount ?? 1;
      const clamped = Math.min(total, Math.max(1, page));
      if (viewModeRef.current === 'continuous') {
        viewerRef.current?.scrollToPage(clamped, 0);
      }
      setCurrentPageOverride(clamped);
    },
    [pdf?.numPages, record?.pageCount],
  );

  const lineReader = useLineByLineReader({
    pdf,
    currentPage,
    pageCount: pdf?.numPages ?? record?.pageCount ?? 1,
    isSinglePageMode: viewMode === 'single-page',
    onGoToPage: handleGoToPage,
  });

  const speechReader = useSpeechReader({
    enabled: lineReader.enabled,
    isExtracting: lineReader.isExtracting,
    lines: lineReader.lines,
    activeLineIndex: lineReader.activeLineIndex,
    currentPage,
    pageCount: pdf?.numPages ?? record?.pageCount ?? 1,
    onNextLine: lineReader.nextLine,
  });

  const handleNavigateToHighlight = useCallback(
    (highlight: HighlightRecord) => {
      const firstY = highlight.rects[0]?.y ?? 0;
      const targetRatio = Math.max(0, firstY - 0.14);
      if (lineReader.enabled) {
        if (highlight.pageNumber === currentPage) {
          lineReader.focusLineAtY(firstY);
        } else {
          lineReader.setPendingLanding({ normalizedY: firstY });
        }
      }
      viewerRef.current?.scrollToPage(highlight.pageNumber, targetRatio);
      setCurrentPageOverride(highlight.pageNumber);
      setFocusedHighlightId(highlight.id);

      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
      focusTimerRef.current = window.setTimeout(() => {
        setFocusedHighlightId(null);
      }, 2400);
    },
    [lineReader, currentPage],
  );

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
        textOrder: selection.textOrder,
      });
      clearSelection();
    },
    [selection, createHighlight, documentId, clearSelection],
  );

  const handleToggleCapture = useCallback(() => {
    clearSelection();
    setActiveHighlightEdit(null);
    setActiveTranslation(null);
    setIsCapturing((prev) => !prev);
  }, [clearSelection]);

  useEffect(() => {
    if (!isCapturing) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCapturing(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isCapturing]);

  const handleCapture = useCallback(
    async (
      pageNumber: number,
      rect: NormalizedRect,
      release: { x: number; y: number },
    ) => {
      const pageEl = stageWrapperRef.current?.querySelector<HTMLElement>(
        `[data-page-number="${pageNumber}"]`,
      );
      try {
        const created = await createHighlight({
          documentId,
          pageNumber,
          kind: 'capture',
          color: 'green',
          selectedText: '',
          rects: [rect],
          textOrder: pageEl ? getCaptureTextOrder(pageEl, rect) : undefined,
        });
        setIsCapturing(false);
        // Open it right away so a note can be added
        setActiveHighlightEdit({
          id: created.id,
          anchor: { x: release.x, top: release.y, bottom: release.y },
        });
      } catch {
        toast.error('No se pudo guardar la captura.');
      }
    },
    [createHighlight, documentId],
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
          textOrder: src.textOrder,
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

      const pageRect = pageEl.getBoundingClientRect();
      if (pageRect.width <= 0 || pageRect.height <= 0) return;

      const nx = (e.clientX - pageRect.left) / pageRect.width;
      const ny = (e.clientY - pageRect.top) / pageRect.height;

      const pageHighlights = highlightsByPage.get(pageNumber);
      const hits = (pageHighlights ?? [])
        .filter((h) => pointHitsNormalizedRects(nx, ny, h.rects))
        .reverse();
      // Highlights inside a captured region must stay clickable
      const hit = hits.find((h) => !isCapture(h)) ?? hits[0];

      if (!hit) {
        if (lineReader.enabled && pageNumber === currentPage) {
          lineReader.focusLineAtY(ny);
        }
        return;
      }

      // Captures can be tall: anchor their popover to the click instead
      const firstRect = isCapture(hit) ? undefined : hit.rects[0];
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
    [highlightsByPage, lineReader, currentPage],
  );

  const renderPageOverlay = useCallback(
    (ctx: PdfPageOverlayContext) => {
      const pageHighlights = highlightsByPage.get(ctx.pageNumber);
      const showLineFocus =
        lineReader.enabled &&
        lineReader.activeLine !== null &&
        ctx.pageNumber === currentPage;

      if (!pageHighlights?.length && !showLineFocus && !isCapturing) {
        return null;
      }

      return (
        <>
          {pageHighlights && pageHighlights.length > 0 && (
            <HighlightOverlay
              highlights={pageHighlights}
              focusedHighlightId={focusedHighlightId}
            />
          )}
          {showLineFocus && lineReader.activeLine && (
            <LineFocusOverlay line={lineReader.activeLine} />
          )}
          {isCapturing && (
            <CaptureLayer
              pageNumber={ctx.pageNumber}
              onCapture={handleCapture}
            />
          )}
        </>
      );
    },
    [
      highlightsByPage,
      focusedHighlightId,
      lineReader.enabled,
      lineReader.activeLine,
      currentPage,
      isCapturing,
      handleCapture,
    ],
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
    fitModeRef.current = 'custom';
    setFitModeOverride('custom');
    setCustomZoom(next);
    saveZoomChange(next, 'custom');
  }, [saveZoomChange]);

  const handleZoomOut = useCallback(() => {
    const next = Math.max(
      MIN_ZOOM,
      Number((zoomRef.current - ZOOM_STEP).toFixed(2)),
    );
    fitModeRef.current = 'custom';
    setFitModeOverride('custom');
    setCustomZoom(next);
    saveZoomChange(next, 'custom');
  }, [saveZoomChange]);

  const handleSetFitMode = useCallback(
    (mode: FitMode) => {
      fitModeRef.current = mode;
      setFitModeOverride(mode);
      saveZoomChange(zoomRef.current, mode);
    },
    [saveZoomChange],
  );

  const handleSetViewMode = useCallback(
    (nextMode: ViewMode) => {
      if (nextMode === viewModeRef.current) return;

      const nextFitMode: FitMode =
        nextMode === 'single-page'
          ? 'page-fit'
          : previousContinuousFitModeRef.current || 'page-width';

      if (nextMode === 'single-page') {
        previousContinuousFitModeRef.current = fitModeRef.current;
      } else {
        speechReader.stop();
        lineReader.disable();
      }

      viewModeRef.current = nextMode;
      fitModeRef.current = nextFitMode;
      setViewModeOverride(nextMode);
      setFitModeOverride(nextFitMode);

      void documentsRepo.updateProgress(documentId, {
        viewMode: nextMode,
        fitMode: nextFitMode,
        currentPage,
      });
    },
    [documentId, currentPage, lineReader, speechReader],
  );

  const handleResetZoom = useCallback(() => {
    handleSetFitMode(
      viewModeRef.current === 'single-page' ? 'page-fit' : 'page-width',
    );
  }, [handleSetFitMode]);

  const handleDisableLineFocus = useCallback(() => {
    speechReader.stop();
    lineReader.disable();
  }, [speechReader, lineReader]);

  const handleToggleLineFocus = useCallback(() => {
    if (viewModeRef.current !== 'single-page') {
      handleSetViewMode('single-page');
      lineReader.enable();
      return;
    }
    if (lineReader.enabled) {
      speechReader.stop();
    }
    lineReader.toggle();
  }, [handleSetViewMode, lineReader, speechReader]);

  const handleToggleSpeech = useCallback(() => {
    if (speechReader.isSpeaking) {
      speechReader.stop();
      return;
    }
    if (viewModeRef.current !== 'single-page') {
      handleSetViewMode('single-page');
    }
    if (!lineReader.enabled) {
      lineReader.enable();
    }
    speechReader.play();
  }, [speechReader, handleSetViewMode, lineReader]);

  const search = usePdfSearch(pdf, handleGoToPage);

  // In line-by-line mode, keys 1-6 label the active line
  const activeLine = lineReader.enabled ? lineReader.activeLine : null;
  useEffect(() => {
    if (!activeLine || activeLine.isFallback || selection) return;
    if (activeHighlightEdit || activeTranslation) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const color = colorFromShortcut(e);
      const selectedText = cleanSelectedText(activeLine.text);
      if (!color || !selectedText) return;
      e.preventDefault();

      const existing = highlightsByPage
        .get(currentPage)
        ?.find(
          (h) =>
            h.selectedText === selectedText &&
            Math.abs((h.rects[0]?.y ?? 0) - activeLine.y) < 0.01,
        );
      if (existing) {
        void updateHighlight(existing.id, { color });
        return;
      }

      const { x, y, width, height } = activeLine;
      const rect = { x, y, width, height };
      const pageEl = stageWrapperRef.current?.querySelector<HTMLElement>(
        `[data-page-number="${currentPage}"]`,
      );
      void createHighlight({
        documentId,
        pageNumber: currentPage,
        color,
        selectedText,
        rects: [rect],
        textOrder: pageEl ? getTextOrderAt(pageEl, rect) : undefined,
      });
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    activeLine,
    selection,
    activeHighlightEdit,
    activeTranslation,
    highlightsByPage,
    currentPage,
    documentId,
    createHighlight,
    updateHighlight,
  ]);

  useReaderShortcuts({
    scrollContainerRef: stageWrapperRef,
    currentPage,
    pageCount: pdf?.numPages ?? 1,
    viewMode,
    lineFocusEnabled: lineReader.enabled,
    hasActiveOverlay: Boolean(
      activeHighlightEdit ||
        activeTranslation ||
        selection ||
        isCapturing ||
        search.isOpen,
    ),
    onGoToPage: handleGoToPage,
    onZoomIn: handleZoomIn,
    onZoomOut: handleZoomOut,
    onResetZoom: handleResetZoom,
    onOpenSearch: search.openSearch,
    onScrollBy: (deltaY) => viewerRef.current?.scrollBy(deltaY),
    onNextLine: lineReader.nextLine,
    onPrevLine: lineReader.prevLine,
    onFirstLine: lineReader.firstLine,
    onLastLine: lineReader.lastLine,
    onToggleLineFocus: handleToggleLineFocus,
    onDisableLineFocus: handleDisableLineFocus,
    onToggleSpeech: speechReader.isSupported ? handleToggleSpeech : undefined,
    onToggleCapture: handleToggleCapture,
  });

  const viewerInitialProgress = useMemo<ReadingProgress>(() => {
    const base = record?.progress ?? DEFAULT_READING_PROGRESS;
    return {
      ...base,
      currentPage,
      scrollOffsetRatio:
        currentPageOverride !== null ? 0 : base.scrollOffsetRatio,
      zoom: effectiveZoom,
      fitMode,
      viewMode,
    };
  }, [
    record?.progress,
    currentPage,
    currentPageOverride,
    effectiveZoom,
    fitMode,
    viewMode,
  ]);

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
        viewMode={viewMode}
        lineFocusEnabled={lineReader.enabled}
        isSpeaking={speechReader.isSpeaking}
        speechSupported={speechReader.isSupported}
        onBack={onBack}
        onGoToPage={handleGoToPage}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onSetFitMode={handleSetFitMode}
        onSetViewMode={handleSetViewMode}
        onToggleLineFocus={handleToggleLineFocus}
        onToggleSpeech={handleToggleSpeech}
        isCapturing={isCapturing}
        onToggleCapture={handleToggleCapture}
        onToggleSearch={() =>
          search.isOpen ? search.closeSearch() : search.openSearch()
        }
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        sidebarOpen={sidebarOpen}
        highlightCount={highlights.length}
        onOpenSettings={
          onOpenSettings ? () => onOpenSettings('reading') : undefined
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
          ) : viewMode === 'single-page' ? (
            <SinglePagePdfViewer
              ref={viewerRef}
              pdf={pdf}
              currentPage={currentPage}
              zoom={effectiveZoom}
              getPageSize={getPageSize}
              onReportPageSize={handleReportPageSize}
              onProgressSnapshot={handleProgressSnapshot}
              onGoToPage={handleGoToPage}
              searchQuery={search.isOpen ? search.query : ''}
              activeSearchMatch={search.isOpen ? search.activeMatch : null}
              renderPageOverlay={renderPageOverlay}
              lineFocus={{
                enabled: lineReader.enabled,
                activeLine: lineReader.activeLine,
                activeLineIndex: lineReader.activeLineIndex,
                lineCount: lineReader.lines.length,
                isFallback: Boolean(lineReader.lines[0]?.isFallback),
                onPrevLine: lineReader.prevLine,
                onNextLine: lineReader.nextLine,
                onDisable: handleDisableLineFocus,
                speech: {
                  isSupported: speechReader.isSupported,
                  isSpeaking: speechReader.isSpeaking,
                  rate: speechReader.rate,
                  voiceURI: speechReader.voiceURI,
                  activeVoiceName: speechReader.activeVoiceName,
                  detectedLanguage: speechReader.detectedLanguage,
                  voices: speechReader.voices,
                  onTogglePlay: speechReader.toggle,
                  onCycleRate: speechReader.cycleRate,
                  onSelectVoice: speechReader.setVoiceURI,
                  onRefreshVoices: speechReader.refreshVoices,
                },
              }}
            />
          ) : (
            <VirtualizedPdfViewer
              ref={viewerRef}
              pdf={pdf}
              zoom={effectiveZoom}
              initialProgress={viewerInitialProgress}
              getPageSize={getPageSize}
              onReportPageSize={handleReportPageSize}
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
              pdf={pdf}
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
          pdf={pdf}
          document={liveDocument ?? null}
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
