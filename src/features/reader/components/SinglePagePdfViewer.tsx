import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pause,
  Play,
  ScanLine,
  Volume2,
  X,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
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

export interface SinglePageSpeechProps {
  isSupported: boolean;
  isSpeaking: boolean;
  rate: number;
  voiceURI: string;
  activeVoiceName: string;
  detectedLanguage: 'es' | 'en' | null;
  voices: SpeechSynthesisVoice[];
  onTogglePlay: () => void;
  onCycleRate: () => void;
  onSelectVoice: (voiceURI: string) => void;
  onRefreshVoices: () => void;
}

export interface SinglePageLineFocusProps {
  enabled: boolean;
  activeLine: PageLineBand | null;
  activeLineIndex: number;
  lineCount: number;
  isFallback: boolean;
  onPrevLine: () => void;
  onNextLine: () => void;
  onDisable: () => void;
  speech?: SinglePageSpeechProps;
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
  const [voiceLangFilter, setVoiceLangFilter] = useState<'all' | 'es' | 'en'>(
    'all',
  );

  const filteredVoices = useMemo(() => {
    const all = lineFocus?.speech?.voices ?? [];
    if (voiceLangFilter === 'all') return all;
    return all.filter((v) =>
      v.lang.toLowerCase().startsWith(voiceLangFilter),
    );
  }, [lineFocus?.speech?.voices, voiceLangFilter]);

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

      {/* Compact Line-by-Line Focus & Voice HUD */}
      {lineFocus?.enabled && (
        <div
          data-annotation-popover
          className="absolute right-4 bottom-4 z-20 flex items-center gap-1 rounded-full border bg-background/92 px-2.5 py-1 text-xs shadow-md backdrop-blur-md"
        >
          {lineFocus.speech?.isSupported && (
            <div className="mr-0.5 flex items-center gap-0.5 border-r pr-1.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant={lineFocus.speech.isSpeaking ? 'default' : 'ghost'}
                    size="icon"
                    className="size-6 rounded-full"
                    disabled={lineFocus.lineCount === 0 || lineFocus.isFallback}
                    onClick={lineFocus.speech.onTogglePlay}
                    aria-label={
                      lineFocus.speech.isSpeaking
                        ? 'Pausar lectura en voz alta'
                        : 'Leer en voz alta'
                    }
                    aria-pressed={lineFocus.speech.isSpeaking}
                  >
                    {lineFocus.speech.isSpeaking ? (
                      <Pause className="size-3" />
                    ) : (
                      <Play className="size-3 translate-x-[0.5px]" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {lineFocus.isFallback
                    ? 'Esta página no tiene texto seleccionable'
                    : lineFocus.speech.isSpeaking
                      ? 'Pausar dictado de voz (V)'
                      : 'Leer en voz alta desde esta línea (V)'}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 rounded-full px-1.5 text-[11px] font-medium tabular-nums"
                    onClick={lineFocus.speech.onCycleRate}
                    aria-label={`Velocidad de voz: ${lineFocus.speech.rate}x`}
                  >
                    {lineFocus.speech.rate}x
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Cambiar velocidad de voz</TooltipContent>
              </Tooltip>

              <Popover
                onOpenChange={(open) => {
                  if (open) {
                    lineFocus.speech?.onRefreshVoices();
                  }
                }}
              >
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 gap-1 rounded-full px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                    title={
                      lineFocus.speech.activeVoiceName
                        ? `Voz actual: ${lineFocus.speech.activeVoiceName} (clic para cambiar)`
                        : 'Elegir voz'
                    }
                    aria-label="Seleccionar voz"
                  >
                    <Volume2 className="size-3.5 shrink-0" />
                    <span className="hidden sm:inline">Voz</span>
                  </Button>
                </PopoverTrigger>

                <PopoverContent
                  data-annotation-popover
                  side="top"
                  align="end"
                  className="w-80 p-2"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
                    <span className="text-xs font-medium text-foreground">
                      Elegir voz
                    </span>
                    <div className="flex items-center gap-0.5 rounded-md border bg-muted/40 p-0.5 text-[10px]">
                      {(
                        [
                          ['all', 'Todas'],
                          ['es', 'ES'],
                          ['en', 'EN'],
                        ] as const
                      ).map(([code, label]) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setVoiceLangFilter(code)}
                          className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                            voiceLangFilter === code
                              ? 'bg-background text-foreground shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="max-h-60 overflow-y-auto">
                    <button
                      type="button"
                      onClick={() => lineFocus.speech?.onSelectVoice('')}
                      className={`mb-1 flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent ${
                        lineFocus.speech.voiceURI === ''
                          ? 'bg-accent/70 font-medium'
                          : ''
                      }`}
                    >
                      <Check
                        className={`size-3.5 shrink-0 text-primary ${
                          lineFocus.speech.voiceURI === ''
                            ? 'opacity-100'
                            : 'opacity-0'
                        }`}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        Automático (según idioma del PDF
                        {lineFocus.speech.detectedLanguage
                          ? `: ${lineFocus.speech.detectedLanguage.toUpperCase()}`
                          : ''}
                        )
                      </span>
                    </button>

                    {filteredVoices.length === 0 ? (
                      <p className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                        {lineFocus.speech.voices.length === 0
                          ? 'No se detectaron voces del navegador todavía.'
                          : 'No hay voces para ese idioma en este navegador.'}
                      </p>
                    ) : (
                      filteredVoices.map((voice) => {
                        const selected =
                          voice.voiceURI === lineFocus.speech?.voiceURI;
                        const isNatural =
                          /natural|neural|google|wavenet|online|enhanced|premium/i.test(
                            voice.name,
                          );
                        return (
                          <button
                            key={voice.voiceURI}
                            type="button"
                            onClick={() =>
                              lineFocus.speech?.onSelectVoice(voice.voiceURI)
                            }
                            className={`flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent ${
                              selected ? 'bg-accent/70 font-medium' : ''
                            }`}
                          >
                            <Check
                              className={`size-3.5 shrink-0 text-primary ${
                                selected ? 'opacity-100' : 'opacity-0'
                              }`}
                            />
                            <span className="min-w-0 flex-1 truncate">
                              {voice.name}
                            </span>
                            {isNatural && (
                              <span className="shrink-0 rounded bg-primary/12 px-1 py-0.5 text-[9px] font-medium text-primary">
                                Natural
                              </span>
                            )}
                            <span className="shrink-0 text-[10px] text-muted-foreground uppercase">
                              {voice.lang}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>

                  <p className="mt-1.5 border-t px-1 pt-1.5 text-[10px] leading-relaxed text-muted-foreground">
                    Tip: en Microsoft Edge tenés voces <strong>Natural</strong>{' '}
                    en inglés y español gratis y mucho menos robóticas.
                  </p>
                </PopoverContent>
              </Popover>
            </div>
          )}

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
