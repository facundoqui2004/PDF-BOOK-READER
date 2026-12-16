import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Crop,
  FileText,
  GalleryVertical,
  Maximize2,
  Minimize2,
  Moon,
  PanelRight,
  Pause,
  ScanLine,
  ScrollText,
  Search,
  Settings,
  Sun,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useTheme } from '@/app/ThemeProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { FitMode, ViewMode } from '@/db/types';
import { GoogleAccountButton } from '@/features/sync/components/GoogleAccountButton';

interface ReaderToolbarProps {
  title: string;
  currentPage: number;
  pageCount: number;
  zoom: number;
  fitMode: FitMode;
  viewMode: ViewMode;
  lineFocusEnabled: boolean;
  isSpeaking?: boolean;
  speechSupported?: boolean;
  onBack: () => void;
  onGoToPage: (page: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onSetFitMode: (mode: FitMode) => void;
  onSetViewMode: (mode: ViewMode) => void;
  onToggleLineFocus: () => void;
  onToggleSpeech?: () => void;
  isCapturing: boolean;
  onToggleCapture: () => void;
  onToggleSearch: () => void;
  onToggleSidebar?: () => void;
  sidebarOpen?: boolean;
  highlightCount?: number;
  onOpenSettings?: () => void;
}

export function ReaderToolbar({
  title,
  currentPage,
  pageCount,
  zoom,
  fitMode,
  viewMode,
  lineFocusEnabled,
  isSpeaking = false,
  speechSupported = false,
  onBack,
  onGoToPage,
  onZoomIn,
  onZoomOut,
  onSetFitMode,
  onSetViewMode,
  onToggleLineFocus,
  onToggleSpeech,
  isCapturing,
  onToggleCapture,
  onToggleSearch,
  onToggleSidebar,
  sidebarOpen = false,
  highlightCount = 0,
  onOpenSettings,
}: ReaderToolbarProps) {
  const { theme, cycleTheme } = useTheme();
  const [pageInput, setPageInput] = useState(String(currentPage));

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  const commitPageInput = () => {
    const parsed = Number.parseInt(pageInput, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= pageCount) {
      onGoToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const ThemeIcon =
    theme === 'dark' ? Moon : theme === 'sepia' ? ScrollText : Sun;
  const themeLabel =
    theme === 'dark'
      ? 'Modo Oscuro'
      : theme === 'sepia'
        ? 'Modo Sepia'
        : 'Modo Claro';

  return (
    <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background/95 px-3 backdrop-blur-md">
      {/* Left: Back & Document title */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 shrink-0"
              onClick={onBack}
              aria-label="Volver a la biblioteca"
            >
              <ArrowLeft className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Volver a la biblioteca</TooltipContent>
        </Tooltip>

        <h1
          className="truncate text-sm font-medium tracking-tight"
          title={title}
        >
          {title}
        </h1>
      </div>

      {/* Center: Page navigation + Zoom + View Mode */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          disabled={currentPage <= 1}
          onClick={() => onGoToPage(currentPage - 1)}
          aria-label="Página anterior"
        >
          <ChevronLeft className="size-4" />
        </Button>

        <div className="flex items-center gap-1 text-xs">
          <Input
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, ''))}
            onBlur={commitPageInput}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitPageInput();
                (e.target as HTMLInputElement).blur();
              }
            }}
            aria-label="Número de página actual"
            className="h-7 w-12 px-1.5 text-center text-xs tabular-nums"
          />
          <span className="text-muted-foreground tabular-nums">
            / {pageCount}
          </span>
        </div>

        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          disabled={currentPage >= pageCount}
          onClick={() => onGoToPage(currentPage + 1)}
          aria-label="Página siguiente"
        >
          <ChevronRight className="size-4" />
        </Button>

        <Separator orientation="vertical" className="mx-1 hidden h-5 sm:block" />

        {/* Zoom controls */}
        <div className="hidden items-center gap-1 sm:flex">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={onZoomOut}
                aria-label="Alejar"
              >
                <ZoomOut className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Alejar (Ctrl -)</TooltipContent>
          </Tooltip>

          <span className="min-w-[46px] text-center text-xs font-medium tabular-nums">
            {Math.round(zoom * 100)}%
          </span>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={onZoomIn}
                aria-label="Acercar"
              >
                <ZoomIn className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Acercar (Ctrl +)</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={fitMode === 'page-width' ? 'secondary' : 'ghost'}
                size="icon"
                className="size-8"
                onClick={() =>
                  onSetFitMode(
                    fitMode === 'page-width' ? 'page-fit' : 'page-width',
                  )
                }
                aria-label={
                  fitMode === 'page-width'
                    ? 'Ajustar página completa'
                    : 'Ajustar al ancho'
                }
              >
                {fitMode === 'page-width' ? (
                  <Minimize2 className="size-4" />
                ) : (
                  <Maximize2 className="size-4" />
                )}
              </Button>
            </TooltipTrigger>
              <TooltipContent>
              {fitMode === 'page-width'
                ? 'Ajustar página completa'
                : 'Ajustar al ancho'}
            </TooltipContent>
          </Tooltip>
        </div>

        <Separator orientation="vertical" className="mx-1 h-5" />

        {/* View mode switch: Continuous vs Single Page */}
        <div
          className="flex items-center rounded-md border bg-muted/45 p-0.5"
          role="group"
          aria-label="Modo de vista"
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className={`h-7 gap-1.5 rounded-[5px] px-2 text-xs ${
                  viewMode === 'continuous'
                    ? 'bg-background text-foreground shadow-xs hover:bg-background'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                onClick={() => onSetViewMode('continuous')}
                aria-label="Vista continua"
                aria-pressed={viewMode === 'continuous'}
              >
                <GalleryVertical className="size-3.5 shrink-0" />
                <span className="hidden lg:inline">Continuo</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Vista continua (desplazamiento)</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className={`h-7 gap-1.5 rounded-[5px] px-2 text-xs ${
                  viewMode === 'single-page'
                    ? 'bg-background text-foreground shadow-xs hover:bg-background'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                onClick={() => onSetViewMode('single-page')}
                aria-label="Vista de una página"
                aria-pressed={viewMode === 'single-page'}
              >
                <FileText className="size-3.5 shrink-0" />
                <span className="hidden lg:inline">Una página</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Una página completa (← / →)</TooltipContent>
          </Tooltip>
        </div>

        {/* Line-by-line focus toggle (switches to single-page automatically if needed) */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant={lineFocusEnabled ? 'default' : 'outline'}
              size="sm"
              className="h-8 gap-1.5 px-2.5 text-xs"
              onClick={onToggleLineFocus}
              aria-label="Lectura línea por línea"
              aria-pressed={lineFocusEnabled}
            >
              <ScanLine className="size-3.5 shrink-0" />
              <span className="hidden lg:inline">Línea a línea</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {lineFocusEnabled
              ? 'Desactivar guía línea por línea (L / Esc)'
              : 'Lectura línea por línea con ↑ / ↓ (activa modo Una página)'}
          </TooltipContent>
        </Tooltip>

        {/* Read aloud (Web Speech API) synced with line-by-line focus */}
        {speechSupported && onToggleSpeech && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={isSpeaking ? 'default' : 'outline'}
                size="sm"
                className="h-8 gap-1.5 px-2.5 text-xs"
                onClick={onToggleSpeech}
                aria-label={
                  isSpeaking ? 'Pausar lectura en voz alta' : 'Leer en voz alta'
                }
                aria-pressed={isSpeaking}
              >
                {isSpeaking ? (
                  <Pause className="size-3.5 shrink-0" />
                ) : (
                  <Volume2 className="size-3.5 shrink-0" />
                )}
                <span className="hidden xl:inline">
                  {isSpeaking ? 'Pausar' : 'Voz'}
                </span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {isSpeaking
                ? 'Pausar lectura en voz alta (tecla V)'
                : 'Leer en voz alta siguiendo línea por línea (tecla V)'}
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* Right: Google Account, Search, Theme, Sidebar, Settings */}
      <div className="flex shrink-0 items-center justify-end gap-1 xl:flex-1">
        <GoogleAccountButton compact />

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant={isCapturing ? 'default' : 'ghost'}
              size="icon"
              className="size-8"
              onClick={onToggleCapture}
              aria-label="Capturar una zona de la página"
              aria-pressed={isCapturing}
            >
              <Crop className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {isCapturing
              ? 'Cancelar captura (Esc)'
              : 'Capturar imagen para el Markdown (C)'}
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              onClick={onToggleSearch}
              aria-label="Buscar en el PDF"
            >
              <Search className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Buscar texto (Ctrl + F)</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              onClick={cycleTheme}
              aria-label={`Cambiar tema (${themeLabel})`}
            >
              <ThemeIcon className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{themeLabel}</TooltipContent>
        </Tooltip>

        {onToggleSidebar && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={sidebarOpen ? 'secondary' : 'ghost'}
                size="sm"
                className="h-8 gap-1.5 px-2.5"
                onClick={onToggleSidebar}
                aria-label="Panel de anotaciones"
              >
                <PanelRight className="size-4" />
                {highlightCount > 0 && (
                  <span className="text-xs tabular-nums">{highlightCount}</span>
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>Subrayados y notas</TooltipContent>
          </Tooltip>
        )}

        {onOpenSettings && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={onOpenSettings}
                aria-label="Configuración"
              >
                <Settings className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Configuración</TooltipContent>
          </Tooltip>
        )}
      </div>
    </header>
  );
}
