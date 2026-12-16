import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  BookmarkPlus,
  Copy,
  Languages,
  Loader2,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { settingsRepo } from '@/db/repositories/settings.repo';
import type { PopoverAnchor } from '@/features/annotations/utils/selectionGeometry';
import {
  getProviderLabel,
  translateText,
} from '../translationService';
import {
  SOURCE_LANGUAGE_OPTIONS,
  SUPPORTED_LANGUAGES,
  type TranslationResult,
} from '../types';

interface TranslationPopoverProps {
  text: string;
  anchor: PopoverAnchor;
  onClose: () => void;
  onSaveAsNote?: (translatedText: string) => Promise<void>;
  onOpenSettings?: () => void;
}

export function TranslationPopover({
  text,
  anchor,
  onClose,
  onSaveAsNote,
  onOpenSettings,
}: TranslationPopoverProps) {
  const [sourceLang, setSourceLang] = useState<string>('en');
  const [targetLang, setTargetLang] = useState<string>('es');
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const [result, setResult] = useState<TranslationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [retryTick, setRetryTick] = useState(0);
  const [isSavingNote, setIsSavingNote] = useState(false);

  // Load default languages from persisted settings
  useEffect(() => {
    let active = true;
    settingsRepo.get().then((settings) => {
      if (!active) return;
      setSourceLang(settings.translation.sourceLang);
      setTargetLang(settings.translation.targetLang);
      setSettingsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Perform translation whenever text, languages, or retry changes
  useEffect(() => {
    if (!settingsLoaded) return;

    const controller = new AbortController();
    let cancelled = false;

    async function run() {
      setIsLoading(true);
      setError(null);
      try {
        const res = await translateText({
          text,
          sourceLang,
          targetLang,
          signal: controller.signal,
        });
        if (!cancelled) {
          setResult(res);
          setIsLoading(false);
        }
      } catch (err) {
        if (
          cancelled ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        setResult(null);
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo completar la traducción.',
        );
        setIsLoading(false);
      }
    }

    void run();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [text, sourceLang, targetLang, settingsLoaded, retryTick]);

  // Close on Escape
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleSwapLanguages = useCallback(() => {
    if (sourceLang === 'auto') {
      const detected = result?.detectedSourceLang;
      const nextTarget =
        detected && SUPPORTED_LANGUAGES.some((l) => l.code === detected)
          ? detected
          : 'en';
      setSourceLang(targetLang);
      setTargetLang(nextTarget);
      return;
    }
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
  }, [sourceLang, targetLang, result?.detectedSourceLang]);

  const handleCopy = async () => {
    if (!result?.translatedText) return;
    try {
      await navigator.clipboard.writeText(result.translatedText);
      toast.success('Traducción copiada.');
    } catch {
      toast.error('No se pudo copiar la traducción.');
    }
  };

  const handleSaveNote = async () => {
    if (!result?.translatedText || !onSaveAsNote || isSavingNote) return;
    setIsSavingNote(true);
    try {
      await onSaveAsNote(result.translatedText);
      onClose();
    } finally {
      setIsSavingNote(false);
    }
  };

  const popoverWidth = 360;
  const clampedLeft = Math.min(
    window.innerWidth - popoverWidth / 2 - 12,
    Math.max(popoverWidth / 2 + 12, anchor.x),
  );
  const placeBelow = anchor.top < 290;
  const topPosition = placeBelow ? anchor.bottom + 10 : anchor.top - 10;

  return (
    <div
      data-annotation-popover
      role="dialog"
      aria-label="Traducción contextual"
      className="fixed z-50 flex flex-col overflow-hidden rounded-xl border bg-popover/98 text-popover-foreground shadow-xl backdrop-blur-md animate-in fade-in-0 zoom-in-95 duration-150"
      style={{
        left: `${clampedLeft}px`,
        top: `${topPosition}px`,
        transform: placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
        width: `min(${popoverWidth}px, calc(100vw - 24px))`,
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Header with quick language switcher */}
      <div className="flex items-center justify-between gap-1.5 border-b bg-muted/35 px-3 py-2">
        <div className="flex items-center gap-1">
          <Languages className="mr-0.5 size-3.5 text-primary shrink-0" />
          <Select value={sourceLang} onValueChange={setSourceLang}>
            <SelectTrigger className="h-7 w-[112px] px-2 text-[11px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="z-[60]">
              {SOURCE_LANGUAGE_OPTIONS.map((lang) => (
                <SelectItem
                  key={lang.code}
                  value={lang.code}
                  className="text-xs"
                >
                  {lang.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-6 shrink-0"
            onClick={handleSwapLanguages}
            aria-label="Intercambiar idiomas"
          >
            <ArrowLeftRight className="size-3" />
          </Button>

          <Select value={targetLang} onValueChange={setTargetLang}>
            <SelectTrigger className="h-7 w-[104px] px-2 text-[11px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="z-[60]">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <SelectItem
                  key={lang.code}
                  value={lang.code}
                  className="text-xs"
                >
                  {lang.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-6 shrink-0"
          onClick={onClose}
          aria-label="Cerrar traducción"
        >
          <X className="size-3.5" />
        </Button>
      </div>

      {/* Body */}
      <div className="max-h-72 space-y-3 overflow-y-auto p-3.5">
        <p className="line-clamp-3 rounded-md bg-muted/50 px-2.5 py-1.5 text-[11px] leading-relaxed text-muted-foreground">
          {text}
        </p>

        {isLoading ? (
          <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-primary" />
            <span>Traduciendo fragmento...</span>
          </div>
        ) : error ? (
          <div className="space-y-2.5 rounded-lg border border-destructive/30 bg-destructive/8 p-3 text-xs text-destructive">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <p className="leading-relaxed">{error}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2 text-[11px] text-foreground"
                onClick={() => setRetryTick((n) => n + 1)}
              >
                <RefreshCw className="size-3" />
                Reintentar
              </Button>
              {onOpenSettings && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 px-2 text-[11px] text-foreground"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                >
                  <Settings className="size-3" />
                  Configurar proveedor
                </Button>
              )}
            </div>
          </div>
        ) : result ? (
          <div className="text-sm leading-relaxed text-foreground select-text">
            {result.translatedText}
          </div>
        ) : null}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 border-t bg-muted/25 px-3 py-2">
        <div className="flex items-center gap-1.5">
          {result && (
            <Badge variant="secondary" className="text-[10px] font-normal">
              {getProviderLabel(result.provider)}
              {result.fromCache ? ' · caché' : ''}
            </Badge>
          )}
          {onOpenSettings && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  aria-label="Configuración de traducción"
                >
                  <Settings className="size-3" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">
                Cambiar proveedor o API Key de DeepL
              </TooltipContent>
            </Tooltip>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            disabled={!result?.translatedText}
            onClick={() => void handleCopy()}
          >
            <Copy className="size-3.5" />
            Copiar
          </Button>

          {onSaveAsNote && (
            <Button
              type="button"
              size="sm"
              className="h-7 gap-1 px-2.5 text-xs"
              disabled={!result?.translatedText || isSavingNote}
              onClick={() => void handleSaveNote()}
            >
              <BookmarkPlus className="size-3.5" />
              Guardar nota
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
