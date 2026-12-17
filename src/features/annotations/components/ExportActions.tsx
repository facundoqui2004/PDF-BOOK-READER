import { useState } from 'react';
import {
  ClipboardCopy,
  Copy,
  Download,
  ExternalLink,
  LoaderCircle,
  MoreHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useGoogleDriveSync } from '@/features/sync/GoogleDriveSyncProvider';
import { copyText } from '../utils/clipboard';
import { buildExportHtml, markdownToHtml } from '../utils/notesHtml';
import { downloadMarkdown } from '../utils/studyNotes';

interface ExportActionsProps {
  /** Markdown to export; null when it could not be built (already notified). */
  resolveMarkdown: () => Promise<string | null>;
  /** File name without extension, e.g. "Subrayados - Título". */
  fileName: string;
  /** Title of the Google Doc, e.g. "Apuntes - Título". */
  docTitle: string;
  disabled?: boolean;
}

async function copyMarkdown(
  source: Promise<string | null>,
  message = 'Markdown copiado.',
) {
  const markdown = await source;
  if (markdown === null) return;
  if (await copyText(markdown)) toast.success(message);
}

/** Export actions shared by the highlights and the summary. */
export function ExportActions({
  resolveMarkdown,
  fileName,
  docTitle,
  disabled = false,
}: ExportActionsProps) {
  const { isConfigured, exportToGoogleDocs } = useGoogleDriveSync();
  const [exporting, setExporting] = useState(false);

  // Runs inside the click: Safari needs the ClipboardItem built during the gesture
  const copyWithFormat = () => {
    const markdown = resolveMarkdown();
    const canWriteRich =
      typeof ClipboardItem !== 'undefined' &&
      Boolean(navigator.clipboard?.write);
    if (!canWriteRich) {
      void copyMarkdown(
        markdown,
        'Tu navegador no copia con formato: se copió el Markdown.',
      );
      return;
    }
    const item = new ClipboardItem({
      'text/html': markdown.then((md) => {
        if (md === null) throw new Error('Sin contenido');
        return new Blob([markdownToHtml(md)], { type: 'text/html' });
      }),
      'text/plain': markdown.then((md) => {
        if (md === null) throw new Error('Sin contenido');
        return new Blob([md], { type: 'text/plain' });
      }),
    });
    navigator.clipboard.write([item]).then(
      () => toast.success('Copiado con formato. Pegalo en Docs o Word.'),
      () =>
        void copyMarkdown(
          markdown,
          'No se pudo copiar con formato: se copió el Markdown.',
        ),
    );
  };

  const downloadFile = () => {
    void resolveMarkdown().then((markdown) => {
      if (markdown !== null) downloadMarkdown(markdown, fileName);
    });
  };

  const openInDocs = async () => {
    setExporting(true);
    try {
      const markdown = await resolveMarkdown();
      if (markdown === null) return;
      const url = await exportToGoogleDocs({
        title: docTitle,
        html: buildExportHtml(docTitle, markdownToHtml(markdown)),
      });
      // No window.open here: the browser blocks popups after a long wait
      if (!url) return;
      toast.success('Documento creado en tu Drive.', {
        action: {
          label: 'Abrir',
          onClick: () => window.open(url, '_blank', 'noopener'),
        },
        duration: 15000,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        size="sm"
        className="h-8 w-full gap-1.5 text-xs"
        disabled={disabled}
        onClick={copyWithFormat}
      >
        <ClipboardCopy className="size-3.5" />
        Copiar con formato
      </Button>
      <div className="flex items-center gap-2">
        {isConfigured && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 min-w-0 flex-1 gap-1.5 text-xs"
            disabled={disabled || exporting}
            onClick={() => void openInDocs()}
          >
            {exporting ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <ExternalLink className="size-3.5" />
            )}
            Abrir en Google Docs
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="ml-auto size-8 shrink-0"
              disabled={disabled}
              aria-label="Más formatos de exportación"
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={downloadFile}>
              <Download className="size-3.5" />
              Descargar .md
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => void copyMarkdown(resolveMarkdown())}
            >
              <Copy className="size-3.5" />
              Copiar .md
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
