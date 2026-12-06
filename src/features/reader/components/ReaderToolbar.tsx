import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Moon,
  PanelRight,
  ScrollText,
  Search,
  Settings,
  Sun,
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
import type { FitMode } from '@/db/types';
import { DriveSyncButton } from '@/features/sync/components/DriveSyncButton';

interface ReaderToolbarProps {
  title: string;
  currentPage: number;
  pageCount: number;
  zoom: number;
  fitMode: FitMode;
  onBack: () => void;
  onGoToPage: (page: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onSetFitMode: (mode: FitMode) => void;
  onToggleSearch: () => void;
  onToggleSidebar?: () => void;
  sidebarOpen?: boolean;
  highlightCount?: number;
  onOpenSettings?: () => void;
  onOpenSyncSettings?: () => void;
}

export function ReaderToolbar({
  title,
  currentPage,
  pageCount,
  zoom,
  fitMode,
  onBack,
  onGoToPage,
  onZoomIn,
  onZoomOut,
  onSetFitMode,
  onToggleSearch,
  onToggleSidebar,
  sidebarOpen = false,
  highlightCount = 0,
  onOpenSettings,
  onOpenSyncSettings,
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

      {/* Center: Page navigation + Zoom */}
      <div className="flex items-center gap-1 sm:gap-1.5">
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
      </div>

      {/* Right: Search, Drive Sync, Theme, Sidebar, Settings */}
      <div className="flex flex-1 items-center justify-end gap-1">
        <DriveSyncButton compact onOpenSyncSettings={onOpenSyncSettings} />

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
