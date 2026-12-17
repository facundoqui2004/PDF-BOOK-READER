import { useCallback, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { documentsRepo } from '@/db/repositories/documents.repo';
import type {
  DocumentRecord,
  HighlightLabels,
  HighlightRecord,
} from '@/db/types';
import { copyText } from '../utils/clipboard';
import {
  buildSummaryPrompt,
  type SummaryLength,
} from '../utils/studyNotes';
import { ExportActions } from './ExportActions';
import { MarkdownView } from './NotesPreview';
import { SegmentedToggle } from './SegmentedToggle';

type SummaryMode = 'edit' | 'preview';

const MODE_OPTIONS = [
  { value: 'edit', label: 'Editar' },
  { value: 'preview', label: 'Vista previa' },
] as const;

interface SummaryNotesProps {
  document: DocumentRecord;
  highlights: HighlightRecord[];
  labels: HighlightLabels;
}

/** Summary section: the Claude prompt, and the pasted answer with its exports. */
export function SummaryNotes({
  document,
  highlights,
  labels,
}: SummaryNotesProps) {
  const [length, setLength] = useState<SummaryLength>('medium');
  const [summary, setSummary] = useState(document.summary ?? '');
  // Chosen once on mount: the tab must not change while the person writes
  const [mode, setMode] = useState<SummaryMode>(() =>
    (document.summary ?? '').trim() ? 'preview' : 'edit',
  );
  const isEmpty = highlights.length === 0;
  const hasSummary = summary.trim().length > 0;

  const copyForClaude = async () => {
    const prompt = buildSummaryPrompt(
      document.title,
      highlights,
      labels,
      length,
    );
    if (await copyText(prompt)) {
      toast.success('Copiado. Pegalo en tu chat de Claude.', {
        action: {
          label: 'Abrir Claude',
          onClick: () =>
            window.open('https://claude.ai/new', '_blank', 'noopener'),
        },
      });
    }
  };

  const handleSummaryChange = (value: string) => {
    setSummary(value);
    documentsRepo.updateSummary(document.id, value).catch(() => {
      toast.error('No se pudo guardar el resumen.');
    });
  };

  const resolveSummary = useCallback(
    async (): Promise<string | null> => summary,
    [summary],
  );

  return (
    <section className="space-y-2 border-t pt-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold">Resumen con Claude</h3>
        <SegmentedToggle
          label="Modo del resumen"
          options={MODE_OPTIONS}
          value={mode}
          onChange={setMode}
        />
      </div>

      <div className="flex gap-2">
        <select
          value={length}
          onChange={(e) => setLength(e.target.value as SummaryLength)}
          aria-label="Extensión del resumen"
          className="h-8 rounded-md border bg-background px-2 text-xs"
        >
          <option value="short">Breve</option>
          <option value="medium">Normal</option>
          <option value="long">Detallado</option>
        </select>
        <Button
          type="button"
          size="sm"
          className="h-8 flex-1 gap-1.5 text-xs"
          disabled={isEmpty}
          onClick={() => void copyForClaude()}
        >
          <Sparkles className="size-3.5" />
          Copiar para Claude
        </Button>
      </div>

      {mode === 'edit' ? (
        <Textarea
          value={summary}
          onChange={(e) => handleSummaryChange(e.target.value)}
          aria-label="Resumen"
          placeholder="Pegá acá la respuesta de Claude. Se guarda junto al PDF."
          rows={10}
          className="resize-y font-mono text-xs"
        />
      ) : hasSummary ? (
        <div className="max-h-96 overflow-y-auto rounded-md border p-3">
          <MarkdownView markdown={summary} />
        </div>
      ) : (
        <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
          Todavía no hay resumen. Editalo para pegar la respuesta de Claude.
        </p>
      )}

      <ExportActions
        disabled={!hasSummary}
        resolveMarkdown={resolveSummary}
        fileName={`Resumen - ${document.title}`}
        docTitle={`Resumen - ${document.title}`}
      />
    </section>
  );
}
