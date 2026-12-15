import { useEffect, useState } from 'react';
import { Check, Copy, Languages, MessageSquarePlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { HighlightColor } from '@/db/types';
import { colorFromShortcut, HIGHLIGHT_COLORS } from '../constants';
import { useHighlightLabels } from '../hooks/useHighlightLabels';
import type { CapturedSelection, PopoverAnchor } from '../utils/selectionGeometry';

interface SelectionPopoverProps {
  selection: CapturedSelection;
  onHighlight: (color: HighlightColor, note?: string) => Promise<void>;
  onTranslate?: (text: string, anchor: PopoverAnchor) => void;
  onClose: () => void;
}

export function SelectionPopover({
  selection,
  onHighlight,
  onTranslate,
  onClose,
}: SelectionPopoverProps) {
  const [isNoteMode, setIsNoteMode] = useState(false);
  const [noteColor, setNoteColor] = useState<HighlightColor>('green');
  const [noteText, setNoteText] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const labels = useHighlightLabels();

  const popoverWidth = 300;
  const clampedLeft = Math.min(
    window.innerWidth - popoverWidth / 2 - 12,
    Math.max(popoverWidth / 2 + 12, selection.anchor.x),
  );

  // Place above selection if enough space, otherwise below
  const placeBelow = selection.anchor.top < (isNoteMode ? 330 : 170);
  const topPosition = placeBelow
    ? selection.anchor.bottom + 10
    : selection.anchor.top - 10;

  const handleQuickHighlight = async (color: HighlightColor) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await onHighlight(color);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  // Keys 1-6 apply the label with that number
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const color = colorFromShortcut(e);
      if (!color) return;
      e.preventDefault();
      if (isNoteMode) setNoteColor(color);
      else void handleQuickHighlight(color);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  });

  const handleSaveNote = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await onHighlight(noteColor, noteText.trim() || undefined);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selection.selectedText);
      toast.success('Texto copiado al portapapeles.');
      onClose();
    } catch {
      toast.error('No se pudo copiar el texto.');
    }
  };

  return (
    <div
      data-annotation-popover
      role="dialog"
      aria-label="Acciones de selección"
      className="fixed z-50 rounded-xl border bg-popover/98 text-popover-foreground shadow-xl backdrop-blur-md animate-in fade-in-0 zoom-in-95 duration-120"
      style={{
        left: `${clampedLeft}px`,
        top: `${topPosition}px`,
        transform: placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
        width: `${popoverWidth}px`,
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Labels: one per highlight color */}
      <div
        className="grid grid-cols-2 gap-1 p-1.5"
        role="group"
        aria-label="Etiquetas de subrayado"
      >
        {HIGHLIGHT_COLORS.map((c, index) => {
          const selected = isNoteMode && noteColor === c.id;
          return (
            <button
              key={c.id}
              type="button"
              disabled={isSaving}
              aria-pressed={isNoteMode ? selected : undefined}
              onClick={() => {
                if (isNoteMode) {
                  setNoteColor(c.id);
                } else {
                  void handleQuickHighlight(c.id);
                }
              }}
              className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none cursor-pointer ${
                selected ? 'bg-accent font-medium' : ''
              }`}
            >
              <span
                className={`flex size-4 shrink-0 items-center justify-center rounded-full border ${c.swatchClass} ${c.borderClass}`}
              >
                {selected && <Check className="size-3 text-zinc-900" />}
              </span>
              <span className="min-w-0 flex-1 truncate">
                {labels[c.id].name}
              </span>
              <kbd className="text-[10px] text-muted-foreground">
                {index + 1}
              </kbd>
            </button>
          );
        })}
      </div>

      {/* Compact toolbar row */}
      <div className="flex items-center justify-center gap-1 border-t px-2 py-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant={isNoteMode ? 'secondary' : 'ghost'}
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
              onClick={() => setIsNoteMode((prev) => !prev)}
            >
              <MessageSquarePlus className="size-3.5" />
              <span>Nota</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">Agregar comentario al subrayado</TooltipContent>
        </Tooltip>

        {onTranslate && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                onClick={() =>
                  onTranslate(selection.selectedText, selection.anchor)
                }
              >
                <Languages className="size-3.5" />
                <span>Traducir</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">Traducir selección</TooltipContent>
          </Tooltip>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              onClick={handleCopy}
              aria-label="Copiar texto"
            >
              <Copy className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">Copiar</TooltipContent>
        </Tooltip>
      </div>

      {/* Expandable note composer */}
      {isNoteMode && (
        <div className="space-y-2.5 border-t p-2.5">
          <p className="line-clamp-2 rounded-md bg-muted/60 px-2 py-1 text-[11px] italic text-muted-foreground">
            "{selection.selectedText}"
          </p>
          <Textarea
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleSaveNote();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Escribe una nota o comentario..."
            rows={3}
            autoFocus
            className="resize-none text-xs"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-muted-foreground">
              Ctrl + Enter para guardar
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={onClose}
              >
                <X className="mr-1 size-3" />
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 px-2.5 text-xs"
                disabled={isSaving}
                onClick={handleSaveNote}
              >
                Guardar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
