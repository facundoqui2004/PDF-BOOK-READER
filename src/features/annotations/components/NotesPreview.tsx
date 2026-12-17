import { useEffect, useMemo, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { HighlightLabels, HighlightRecord } from '@/db/types';
import { getCaptureImages, isCapture } from '../utils/captureImages';
import { markdownToHtml } from '../utils/notesHtml';
import { buildNoteBlocks } from '../utils/studyNotes';

// Own prose styles: document headings stay smaller than the app's headings
const PROSE_CLASSES = [
  'break-words text-sm leading-relaxed text-foreground',
  '[&_p]:my-2',
  '[&>:first-child]:mt-0 [&>:last-child]:mb-0',
  '[&_h1]:mt-3 [&_h1]:text-base [&_h1]:font-semibold',
  '[&_h2]:mt-3 [&_h2]:text-sm [&_h2]:font-semibold',
  '[&_h3]:mt-2 [&_h3]:text-sm [&_h3]:font-medium',
  '[&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-primary/50 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground',
  '[&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5',
  '[&_img]:my-2 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-md [&_img]:border [&_img]:bg-white',
  '[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2',
  '[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-xs',
  '[&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-2',
  '[&_table]:my-2 [&_table]:block [&_table]:overflow-x-auto [&_table]:text-xs',
  '[&_th]:border [&_th]:px-2 [&_th]:py-1 [&_th]:text-left',
  '[&_td]:border [&_td]:px-2 [&_td]:py-1',
].join(' ');

/** Sanitized Markdown rendered with the document prose styles. */
export function MarkdownView({
  markdown,
  className = '',
}: {
  markdown: string;
  className?: string;
}) {
  const html = useMemo(() => markdownToHtml(markdown), [markdown]);
  return (
    <div
      className={`${PROSE_CLASSES} ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

interface NotesPreviewProps {
  pdf: PDFDocumentProxy | null;
  title: string;
  highlights: HighlightRecord[];
  labels: HighlightLabels;
  onNavigate: (highlight: HighlightRecord) => void;
}

/** Document-like preview of the highlights, with real captures from the PDF. */
export function NotesPreview({
  pdf,
  title,
  highlights,
  labels,
  onNavigate,
}: NotesPreviewProps) {
  const hasCaptures = useMemo(() => highlights.some(isCapture), [highlights]);
  // Cached per PDF by getCaptureImage, so re-opening the preview is instant
  const [images, setImages] = useState<Map<string, string> | null>(null);
  const [imagesFailed, setImagesFailed] = useState(false);

  useEffect(() => {
    if (!pdf || !hasCaptures) return;
    let cancelled = false;
    getCaptureImages(pdf, highlights).then(
      (result) => {
        if (cancelled) return;
        setImages(result);
        setImagesFailed(false);
      },
      () => {
        if (!cancelled) setImagesFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [pdf, highlights, hasCaptures]);

  const loadingCaptures = hasCaptures && images === null && !imagesFailed;

  const blocks = useMemo(
    () => buildNoteBlocks(highlights, labels, images ?? undefined),
    [highlights, labels, images],
  );
  const byId = useMemo(
    () => new Map(highlights.map((h) => [h.id, h])),
    [highlights],
  );

  return (
    <div className="space-y-4">
      <p className="text-xs font-medium text-muted-foreground">
        Subrayados de {title}
      </p>
      {imagesFailed && (
        <p className="text-xs text-destructive">
          No se pudieron cargar las capturas.
        </p>
      )}
      {loadingCaptures ? (
        <p className="text-xs text-muted-foreground">Cargando capturas...</p>
      ) : (
        blocks.map((block) => {
          const highlight = byId.get(block.id);
          if (!highlight) return null;
          return (
            <div key={block.id} className="flex items-start gap-2">
              <MarkdownView markdown={block.markdown} className="min-w-0 flex-1" />
              <button
                type="button"
                onClick={() => onNavigate(highlight)}
                aria-label={`Ir a la página ${block.pageNumber} del PDF`}
                className="mt-0.5 h-6 shrink-0 cursor-pointer rounded-md border bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                p. {block.pageNumber}
              </button>
            </div>
          );
        })
      )}
    </div>
  );
}
