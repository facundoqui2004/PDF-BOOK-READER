import { useCallback, useMemo, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Maximize2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { HighlightLabels, HighlightRecord } from '@/db/types';
import { getCaptureImages } from '../utils/captureImages';
import { highlightsToMarkdown } from '../utils/studyNotes';
import { ExportActions } from './ExportActions';
import { NotesPreview } from './NotesPreview';
import { SegmentedToggle } from './SegmentedToggle';

type HighlightsView = 'preview' | 'markdown';

const VIEW_OPTIONS = [
  { value: 'preview', label: 'Vista previa' },
  { value: 'markdown', label: 'Markdown' },
] as const;

interface HighlightsNotesProps {
  pdf: PDFDocumentProxy | null;
  title: string;
  highlights: HighlightRecord[];
  labels: HighlightLabels;
  onNavigate: (highlight: HighlightRecord) => void;
}

/** Highlights section: preview, raw Markdown and the enlarged view. */
export function HighlightsNotes({
  pdf,
  title,
  highlights,
  labels,
  onNavigate,
}: HighlightsNotesProps) {
  const [view, setView] = useState<HighlightsView>('preview');
  const [expanded, setExpanded] = useState(false);
  const isEmpty = highlights.length === 0;

  // The Markdown tab leaves the images out: embedded, they are very long
  const markdownPreview = useMemo(
    () => highlightsToMarkdown(title, highlights, labels),
    [title, highlights, labels],
  );

  const resolveMarkdown = useCallback(async (): Promise<string | null> => {
    if (!pdf) return null;
    try {
      const images = await getCaptureImages(pdf, highlights);
      return highlightsToMarkdown(title, highlights, labels, images);
    } catch {
      toast.error('No se pudieron generar las capturas.');
      return null;
    }
  }, [pdf, highlights, title, labels]);

  const navigateFromDialog = (highlight: HighlightRecord) => {
    setExpanded(false);
    onNavigate(highlight);
  };

  const exportActions = (
    <ExportActions
      disabled={isEmpty || !pdf}
      resolveMarkdown={resolveMarkdown}
      fileName={`Subrayados - ${title}`}
      docTitle={`Apuntes - ${title}`}
    />
  );

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold">Subrayados</h3>
        {!isEmpty && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 gap-1 px-2 text-[11px]"
            onClick={() => setExpanded(true)}
          >
            <Maximize2 className="size-3" />
            Ampliar
          </Button>
        )}
      </div>

      {isEmpty ? (
        <p className="text-xs text-muted-foreground">
          Subrayá texto o capturá una zona del PDF y acá va a aparecer.
        </p>
      ) : (
        <>
          <SegmentedToggle
            label="Formato de los subrayados"
            options={VIEW_OPTIONS}
            value={view}
            onChange={setView}
          />
          {view === 'preview' ? (
            <div className="max-h-96 overflow-y-auto rounded-md border p-3">
              <NotesPreview
                pdf={pdf}
                title={title}
                highlights={highlights}
                labels={labels}
                onNavigate={onNavigate}
              />
            </div>
          ) : (
            <pre
              data-testid="markdown-preview"
              className="max-h-56 overflow-y-auto rounded-md border bg-muted/40 p-2.5 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap"
            >
              {markdownPreview}
            </pre>
          )}
          {exportActions}

          <Dialog open={expanded} onOpenChange={setExpanded}>
            <DialogContent className="flex h-[90dvh] max-h-[90dvh] w-[calc(100%-1.5rem)] flex-col sm:max-w-4xl gap-3 p-4 sm:p-6">
              <DialogHeader className="pr-8">
                <DialogTitle className="text-sm">
                  Subrayados de {title}
                </DialogTitle>
                <DialogDescription className="sr-only">
                  Vista ampliada de los subrayados y sus capturas
                </DialogDescription>
              </DialogHeader>
              {exportActions}
              <div className="min-h-0 flex-1 overflow-y-auto rounded-md border p-4">
                <NotesPreview
                  pdf={pdf}
                  title={title}
                  highlights={highlights}
                  labels={labels}
                  onNavigate={navigateFromDialog}
                />
              </div>
            </DialogContent>
          </Dialog>
        </>
      )}
    </section>
  );
}
