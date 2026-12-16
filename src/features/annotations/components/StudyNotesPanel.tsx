import { useMemo, useState } from 'react';
import { Copy, Download, Sparkles } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { documentsRepo } from '@/db/repositories/documents.repo';
import type {
  DocumentRecord,
  HighlightLabels,
  HighlightRecord,
} from '@/db/types';
import { getCaptureImages } from '../utils/captureImages';
import {
  buildSummaryPrompt,
  downloadMarkdown,
  highlightsToMarkdown,
  type SummaryLength,
} from '../utils/studyNotes';

interface StudyNotesPanelProps {
  pdf: PDFDocumentProxy | null;
  document: DocumentRecord;
  highlights: HighlightRecord[];
  labels: HighlightLabels;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    toast.error('No se pudo copiar el texto.');
    return false;
  }
}

/** Markdown export of the highlights plus the Claude summary workflow. */
export function StudyNotesPanel({
  pdf,
  document,
  highlights,
  labels,
}: StudyNotesPanelProps) {
  const [length, setLength] = useState<SummaryLength>('medium');
  const [summary, setSummary] = useState(document.summary ?? '');
  const isEmpty = highlights.length === 0;

  // The preview leaves the images out: embedded, they are very long
  const preview = useMemo(
    () => highlightsToMarkdown(document.title, highlights, labels),
    [document.title, highlights, labels],
  );

  const exportMarkdown = async (
    deliver: (markdown: string) => void | Promise<void>,
  ) => {
    if (!pdf) return;
    let markdown: string;
    try {
      const images = await getCaptureImages(pdf, highlights);
      markdown = highlightsToMarkdown(
        document.title,
        highlights,
        labels,
        images,
      );
    } catch {
      toast.error('No se pudieron generar las capturas.');
      return;
    }
    await deliver(markdown);
  };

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

  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
      <section className="space-y-2">
        <h3 className="text-xs font-semibold">Subrayados en Markdown</h3>
        {isEmpty ? (
          <p className="text-xs text-muted-foreground">
            Subrayá texto o capturá una zona del PDF y acá va a aparecer en
            Markdown.
          </p>
        ) : (
          <pre
            data-testid="markdown-preview"
            className="max-h-56 overflow-y-auto rounded-md border bg-muted/40 p-2.5 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap"
          >
            {preview}
          </pre>
        )}
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            className="h-8 flex-1 gap-1.5 text-xs"
            disabled={isEmpty || !pdf}
            onClick={() =>
              void exportMarkdown((markdown) =>
                downloadMarkdown(markdown, `Subrayados - ${document.title}`),
              )
            }
          >
            <Download className="size-3.5" />
            Descargar .md
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={isEmpty || !pdf}
            onClick={() =>
              void exportMarkdown(async (markdown) => {
                if (await copyText(markdown)) {
                  toast.success('Markdown copiado.');
                }
              })
            }
          >
            <Copy className="size-3.5" />
            Copiar .md
          </Button>
        </div>
      </section>

      <section className="space-y-2 border-t pt-4">
        <h3 className="text-xs font-semibold">Resumen con Claude</h3>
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
        <Textarea
          value={summary}
          onChange={(e) => handleSummaryChange(e.target.value)}
          aria-label="Resumen"
          placeholder="Pegá acá la respuesta de Claude. Se guarda junto al PDF."
          rows={10}
          className="resize-y font-mono text-xs"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 w-full gap-1.5 text-xs"
          disabled={!summary.trim()}
          onClick={() =>
            downloadMarkdown(summary, `Resumen - ${document.title}`)
          }
        >
          <Download className="size-3.5" />
          Descargar resumen (.md)
        </Button>
      </section>
    </div>
  );
}
