import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  DocumentRecord,
  HighlightLabels,
  HighlightRecord,
} from '@/db/types';
import { HighlightsNotes } from './HighlightsNotes';
import { SummaryNotes } from './SummaryNotes';

interface StudyNotesPanelProps {
  pdf: PDFDocumentProxy | null;
  document: DocumentRecord;
  highlights: HighlightRecord[];
  labels: HighlightLabels;
  onNavigateToHighlight: (highlight: HighlightRecord) => void;
}

/** Markdown export of the highlights plus the Claude summary workflow. */
export function StudyNotesPanel({
  pdf,
  document,
  highlights,
  labels,
  onNavigateToHighlight,
}: StudyNotesPanelProps) {
  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
      <HighlightsNotes
        pdf={pdf}
        title={document.title}
        highlights={highlights}
        labels={labels}
        onNavigate={onNavigateToHighlight}
      />
      <SummaryNotes
        document={document}
        highlights={highlights}
        labels={labels}
      />
    </div>
  );
}
