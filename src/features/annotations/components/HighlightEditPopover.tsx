import { useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Check, Copy, Crop, Languages, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { HighlightColor, HighlightRecord } from '@/db/types';
import { HIGHLIGHT_COLORS } from '../constants';
import { useHighlightLabels } from '../hooks/useHighlightLabels';
import { isCapture } from '../utils/captureImages';
import type { PopoverAnchor } from '../utils/selectionGeometry';
import { CaptureImage } from './CaptureImage';

interface HighlightEditPopoverProps {
  pdf: PDFDocumentProxy | null;
  highlight: HighlightRecord;
  anchor: PopoverAnchor;
  onUpdate: (
    id: string,
    updates: { color?: HighlightColor; note?: string },
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onTranslate?: (text: string, anchor: PopoverAnchor) => void;
  onClose: () => void;
}

export function HighlightEditPopover({
  pdf,
  highlight,
  anchor,
  onUpdate,
  onDelete,
  onTranslate,
  onClose,
}: HighlightEditPopoverProps) {
  const [note, setNote] = useState(highlight.note ?? '');
  const [isSaving, setIsSaving] = useState(false);

  const labels = useHighlightLabels();
  const capture = isCapture(highlight);

  const popoverWidth = 330;
  const clampedLeft = Math.min(
    window.innerWidth - popoverWidth / 2 - 12,
    Math.max(popoverWidth / 2 + 12, anchor.x),
  );
  const placeBelow = anchor.top < (capture ? 340 : 240);
  const topPosition = placeBelow ? anchor.bottom + 10 : anchor.top - 10;

  const handleColorChange = async (color: HighlightColor) => {
    await onUpdate(highlight.id, { color });
  };

  const handleSaveNote = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await onUpdate(highlight.id, { note });
      toast.success('Nota actualizada.');
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    await onDelete(highlight.id);
    onClose();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(highlight.selectedText);
      toast.success('Fragmento copiado.');
    } catch {
      toast.error('No se pudo copiar.');
    }
  };

  return (
    <div
      data-annotation-popover
      role="dialog"
      aria-label={capture ? 'Editar captura' : 'Editar subrayado'}
      className="fixed z-50 rounded-xl border bg-popover/98 text-popover-foreground shadow-xl backdrop-blur-md animate-in fade-in-0 zoom-in-95 duration-120"
      style={{
        left: `${clampedLeft}px`,
        top: `${topPosition}px`,
        transform: placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
        width: `${popoverWidth}px`,
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Top action bar */}
      <div className="flex items-center justify-between border-b px-2.5 py-2">
        <div className="flex items-center gap-1.5">
          {capture && (
            <span className="flex items-center gap-1.5 text-xs font-medium">
              <Crop className="size-3.5" />
              Captura
            </span>
          )}
          {!capture && HIGHLIGHT_COLORS.map((c) => {
            const isActive = highlight.color === c.id;
            return (
              <Tooltip key={c.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => void handleColorChange(c.id)}
                    aria-label={`Cambiar etiqueta a ${labels[c.id].name}`}
                    className={`flex size-5 items-center justify-center rounded-full border transition-transform hover:scale-110 cursor-pointer ${c.swatchClass} ${c.borderClass} ${
                      isActive ? 'ring-2 ring-foreground ring-offset-1' : ''
                    }`}
                  >
                    {isActive && <Check className="size-3 text-zinc-900" />}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">{labels[c.id].name}</TooltipContent>
              </Tooltip>
            );
          })}
        </div>

        <div className="flex items-center gap-0.5">
          {!capture && onTranslate && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={() => onTranslate(highlight.selectedText, anchor)}
                  aria-label="Traducir fragmento"
                >
                  <Languages className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">Traducir</TooltipContent>
            </Tooltip>
          )}

          {!capture && (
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
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 text-destructive hover:text-destructive"
                onClick={() => void handleDelete()}
                aria-label={capture ? 'Eliminar captura' : 'Eliminar subrayado'}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">
              {capture ? 'Eliminar captura' : 'Eliminar subrayado'}
            </TooltipContent>
          </Tooltip>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onClose}
            aria-label="Cerrar"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* Quote + Note editor */}
      <div className="space-y-2.5 p-2.5">
        {capture ? (
          <CaptureImage pdf={pdf} capture={highlight} className="max-h-28" />
        ) : (
          <p className="line-clamp-3 rounded-md bg-muted/60 px-2 py-1.5 text-[11px] italic text-muted-foreground">
            "{highlight.selectedText}"
          </p>
        )}

        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleSaveNote();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
          placeholder="Agregá o editá tu nota sobre este fragmento..."
          rows={3}
          className="resize-none text-xs"
        />

        <div className="flex items-center justify-between">
          <span className="text-[10px] text-muted-foreground">
            Pág. {highlight.pageNumber}
          </span>
          <Button
            type="button"
            size="sm"
            className="h-7 px-3 text-xs"
            disabled={isSaving || note.trim() === (highlight.note ?? '').trim()}
            onClick={() => void handleSaveNote()}
          >
            Guardar nota
          </Button>
        </div>
      </div>
    </div>
  );
}
