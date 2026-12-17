import { useMemo, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  Crop,
  Highlighter,
  MessageSquareText,
  Pencil,
  Search,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import type {
  DocumentRecord,
  HighlightColor,
  HighlightRecord,
} from '@/db/types';
import {
  getHighlightColor,
  getHighlightLabel,
  HIGHLIGHT_COLORS,
} from '../constants';
import { useHighlightLabels } from '../hooks/useHighlightLabels';
import { isCapture } from '../utils/captureImages';
import { CaptureImage } from './CaptureImage';
import { LabelsEditor } from './LabelsEditor';
import { StudyNotesPanel } from './StudyNotesPanel';

type FilterMode = 'all' | 'notes' | 'captures' | HighlightColor;

interface AnnotationsSidebarProps {
  isOpen: boolean;
  pdf: PDFDocumentProxy | null;
  document: DocumentRecord | null;
  highlights: HighlightRecord[];
  focusedHighlightId?: string | null;
  onClose: () => void;
  onNavigateToHighlight: (highlight: HighlightRecord) => void;
  onUpdateHighlight: (
    id: string,
    updates: { color?: HighlightColor; note?: string },
  ) => Promise<void>;
  onDeleteHighlight: (id: string) => Promise<void>;
}

export function AnnotationsSidebar({
  isOpen,
  pdf,
  document,
  highlights,
  focusedHighlightId,
  onClose,
  onNavigateToHighlight,
  onUpdateHighlight,
  onDeleteHighlight,
}: AnnotationsSidebarProps) {
  const labels = useHighlightLabels();
  const [view, setView] = useState<'highlights' | 'study'>('highlights');
  const [editingLabels, setEditingLabels] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingNote, setEditingNote] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return highlights.filter((h) => {
      if (filter === 'notes' && !h.note) return false;
      if (filter === 'captures' && !isCapture(h)) return false;
      if (
        filter !== 'all' &&
        filter !== 'notes' &&
        filter !== 'captures' &&
        (isCapture(h) || h.color !== filter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        h.selectedText.toLowerCase().includes(q) ||
        (h.note?.toLowerCase().includes(q) ?? false) ||
        (isCapture(h) ? 'captura' : getHighlightLabel(labels, h.color).name)
          .toLowerCase()
          .includes(q) ||
        `página ${h.pageNumber}`.includes(q)
      );
    });
  }, [highlights, query, filter, labels]);

  if (!isOpen) return null;

  const startEditing = (h: HighlightRecord) => {
    setEditingId(h.id);
    setEditingNote(h.note ?? '');
  };

  const commitEditing = async (id: string) => {
    await onUpdateHighlight(id, { note: editingNote });
    setEditingId(null);
    toast.success('Nota guardada.');
  };

  return (
    <aside
      aria-label="Panel de subrayados y notas"
      className="flex h-full w-80 shrink-0 flex-col border-l bg-card text-card-foreground sm:w-96"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <Highlighter className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Anotaciones</h2>
          <Badge variant="secondary" className="text-[11px] tabular-nums">
            {highlights.length}
          </Badge>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant={editingLabels ? 'secondary' : 'ghost'}
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            aria-expanded={editingLabels}
            onClick={() => setEditingLabels((prev) => !prev)}
          >
            <Tags className="size-3.5" />
            Etiquetas
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onClose}
            aria-label="Cerrar panel de anotaciones"
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      {editingLabels && (
        <LabelsEditor labels={labels} onClose={() => setEditingLabels(false)} />
      )}

      <div className="flex border-b" role="tablist">
        {(
          [
            ['highlights', 'Subrayados'],
            ['study', 'Apuntes y resumen'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={`flex-1 border-b-2 px-3 py-2 text-xs font-medium cursor-pointer ${
              view === id
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === 'study' ? (
        document && (
          <StudyNotesPanel
            key={document.id}
            pdf={pdf}
            document={document}
            highlights={highlights}
            labels={labels}
            onNavigateToHighlight={onNavigateToHighlight}
          />
        )
      ) : (
        <>
          {/* Filters */}
          <div className="space-y-2.5 border-b px-3.5 py-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrar subrayados o notas..."
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant={filter === 'all' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-6 px-2 text-[11px]"
                onClick={() => setFilter('all')}
              >
                Todas
              </Button>
              <Button
                type="button"
                variant={filter === 'notes' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-6 gap-1 px-2 text-[11px]"
                onClick={() => setFilter('notes')}
              >
                <MessageSquareText className="size-3" />
                Con nota
              </Button>
              <Button
                type="button"
                variant={filter === 'captures' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-6 gap-1 px-2 text-[11px]"
                onClick={() => setFilter('captures')}
              >
                <Crop className="size-3" />
                Capturas
              </Button>

              <div className="ml-auto flex items-center gap-1">
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    title={`Filtrar por ${labels[c.id].name}`}
                    aria-label={`Filtrar por ${labels[c.id].name}`}
                    onClick={() =>
                      setFilter((prev) => (prev === c.id ? 'all' : c.id))
                    }
                    className={`size-4 rounded-full border transition-transform hover:scale-110 cursor-pointer ${c.swatchClass} ${c.borderClass} ${
                      filter === c.id ? 'ring-2 ring-foreground ring-offset-1' : ''
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Highlights list */}
          <ScrollArea className="flex-1 min-h-0">
            {highlights.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center text-muted-foreground">
                <Highlighter className="mb-3 size-8 opacity-35" />
                <p className="text-sm font-medium text-foreground">
                  Sin subrayados todavía
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  Seleccioná cualquier texto en el PDF y elegí una etiqueta para
                  subrayarlo o agregar notas vinculadas.
                </p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-muted-foreground">
                Ninguna anotación coincide con el filtro actual.
              </div>
            ) : (
              <div className="divide-y">
                {filtered.map((h) => {
                  const colorCfg = getHighlightColor(h.color);
                  const isEditing = editingId === h.id;
                  const isFocused = focusedHighlightId === h.id;

                  return (
                    <div
                      key={h.id}
                      onClick={() => {
                        if (!isEditing) {
                          onNavigateToHighlight(h);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (!isEditing && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          onNavigateToHighlight(h);
                        }
                      }}
                      className={`group relative flex flex-col gap-2 px-4 py-3.5 text-left transition-colors hover:bg-muted/50 cursor-pointer ${
                        isFocused ? 'bg-accent/60' : ''
                      }`}
                    >
                      {/* Top row: page badge + actions */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {isCapture(h) ? (
                            <Crop className="size-3 text-muted-foreground" />
                          ) : (
                            <span
                              className={`size-2.5 rounded-full border ${colorCfg.swatchClass} ${colorCfg.borderClass}`}
                            />
                          )}
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {isCapture(h)
                              ? 'Captura'
                              : getHighlightLabel(labels, h.color).name}{' '}
                            · Página {h.pageNumber}
                          </span>
                        </div>

                        <div
                          className="flex items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-6"
                            onClick={() => startEditing(h)}
                            aria-label="Editar nota"
                          >
                            <Pencil className="size-3" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-6 text-destructive hover:text-destructive"
                            onClick={() => void onDeleteHighlight(h.id)}
                            aria-label="Eliminar anotación"
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        </div>
                      </div>

                      {/* Captured image or quoted highlighted fragment */}
                      {isCapture(h) ? (
                        <CaptureImage
                          pdf={pdf}
                          capture={h}
                          className="max-h-48"
                        />
                      ) : (
                        <blockquote
                          className={`border-l-2 pl-2.5 text-xs leading-relaxed text-foreground/90 line-clamp-3 ${colorCfg.borderClass}`}
                        >
                          {h.selectedText}
                        </blockquote>
                      )}

                      {/* Note viewer or inline editor */}
                      {isEditing ? (
                        <div
                          className="space-y-2 pt-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Textarea
                            value={editingNote}
                            onChange={(e) => setEditingNote(e.target.value)}
                            onKeyDown={(e) => {
                              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                e.preventDefault();
                                void commitEditing(h.id);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                setEditingId(null);
                              }
                            }}
                            rows={3}
                            autoFocus
                            placeholder="Escribí tu comentario..."
                            className="resize-none text-xs"
                          />
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1">
                              {!isCapture(h) && HIGHLIGHT_COLORS.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() =>
                                    void onUpdateHighlight(h.id, { color: c.id })
                                  }
                                  className={`size-4 rounded-full border cursor-pointer ${c.swatchClass} ${c.borderClass} ${
                                    h.color === c.id
                                      ? 'ring-2 ring-foreground ring-offset-1'
                                      : ''
                                  }`}
                                  title={labels[c.id].name}
                                  aria-label={`Etiqueta ${labels[c.id].name}`}
                                />
                              ))}
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-[11px]"
                                onClick={() => setEditingId(null)}
                              >
                                Cancelar
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                className="h-6 px-2.5 text-[11px]"
                                onClick={() => void commitEditing(h.id)}
                              >
                                Guardar
                              </Button>
                            </div>
                          </div>
                        </div>
                      ) : h.note ? (
                        <div className="rounded-md bg-muted/60 px-2.5 py-2 text-xs leading-relaxed text-foreground">
                          {h.note}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </>
      )}
    </aside>
  );
}
