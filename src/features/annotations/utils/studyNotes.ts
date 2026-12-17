import type {
  HighlightColor,
  HighlightLabels,
  HighlightRecord,
  HighlightRole,
} from '@/db/types';
import { getHighlightLabel } from '../constants';
import { isCapture } from './captureImages';

export type SummaryLength = 'short' | 'medium' | 'long';

function escapeMarkdown(text: string): string {
  return text.replace(/[\\`*_[\]<>#|]/g, '\\$&');
}

function formatNote(note: string): string {
  const lines = note.trim().split('\n').map(escapeMarkdown);
  return `> **Nota:** ${lines.join('\n> ')}`;
}

export interface NoteBlock {
  /** Id of the highlight the block comes from. */
  id: string;
  pageNumber: number;
  markdown: string;
}

/**
 * One Markdown block per highlight, in reading order. Each label's role decides
 * the output: headings, plain text, quoted examples or key points. Captures are
 * embedded from `images` (data URLs by highlight id); without it they show a
 * short placeholder.
 */
export function buildNoteBlocks(
  highlights: HighlightRecord[],
  labels: HighlightLabels,
  images?: Map<string, string>,
): NoteBlock[] {
  return highlights.map((h) => {
    if (isCapture(h)) {
      const src = images?.get(h.id) ?? 'imagen-incluida-al-exportar';
      const image = `![Captura de la página ${h.pageNumber}](${src})\n\n*(p. ${h.pageNumber})*`;
      const markdown = h.note ? `${image}\n\n${formatNote(h.note)}` : image;
      return { id: h.id, pageNumber: h.pageNumber, markdown };
    }
    const { name, role } = getHighlightLabel(labels, h.color);
    const text = escapeMarkdown(h.selectedText);
    const label = escapeMarkdown(name);
    const page = `*(p. ${h.pageNumber})*`;

    const formatted: Record<HighlightRole, string> = {
      heading1: `# ${text}`,
      heading2: `## ${text}`,
      text: `${text} ${page}`,
      example: `> **${label}:** ${text} ${page}`,
      key: `**${label}:** ${text} ${page}`,
    };
    const block = formatted[role];
    const markdown = h.note ? `${block}\n\n${formatNote(h.note)}` : block;
    return { id: h.id, pageNumber: h.pageNumber, markdown };
  });
}

/** Full Markdown document of the highlights (see `buildNoteBlocks`). */
export function highlightsToMarkdown(
  title: string,
  highlights: HighlightRecord[],
  labels: HighlightLabels,
  images?: Map<string, string>,
): string {
  const blocks = buildNoteBlocks(highlights, labels, images).map(
    (block) => block.markdown,
  );
  return `${[`*Subrayados de ${escapeMarkdown(title)}*`, ...blocks].join('\n\n')}\n`;
}

const ROLE_HINTS: Record<HighlightRole, string> = {
  heading1: 'título principal: abre una sección del resumen',
  heading2: 'subtítulo: abre una subsección',
  text: 'contenido a explicar',
  example: 'ejemplo: usalo para ilustrar la idea más cercana',
  key: 'dato clave: no puede faltar en el resumen',
};

const LENGTH_HINTS: Record<SummaryLength, string> = {
  short: 'Resumí solo las ideas centrales, en media página como máximo.',
  medium: 'Extensión media: todas las ideas subrayadas, sin repetir.',
  long: 'Hacé un resumen detallado: desarrollá cada idea subrayada y explicá cómo se relacionan.',
};

/** Prompt ready to paste into a Claude chat. */
export function buildSummaryPrompt(
  title: string,
  highlights: HighlightRecord[],
  labels: HighlightLabels,
  length: SummaryLength,
): string {
  const usedColors = [
    ...new Set<HighlightColor>(
      highlights.filter((h) => !isCapture(h)).map((h) => h.color),
    ),
  ];
  const legend = usedColors.map((color) => {
    const { name, role } = getHighlightLabel(labels, color);
    return `- ${name}: ${ROLE_HINTS[role]}`;
  });
  if (highlights.some(isCapture)) {
    legend.push(
      '- Captura: imagen del PDF que no se incluye aquí; usá solo lo que diga mi nota',
    );
  }
  const items = highlights.map((h) => {
    const note = h.note ? ` [Mi nota: ${h.note.replace(/\s+/g, ' ')}]` : '';
    if (isCapture(h)) return `[p. ${h.pageNumber}] [Captura]${note}`;
    const { name } = getHighlightLabel(labels, h.color);
    return `[p. ${h.pageNumber}] [${name}] ${h.selectedText}${note}`;
  });

  return `Escribí un resumen de estudio a partir de lo que subrayé en el PDF "${title}".

Cada subrayado tiene una etiqueta que indica su papel:
${legend.join('\n')}

Reglas:
- Basate solo en los subrayados y en mis notas. Si algo queda incompleto o ambiguo, decilo en lugar de inventarlo.
- Organizá el resumen con los encabezados subrayados, en el orden del documento.
- Indicá la página de cada idea, por ejemplo (p. 3).
- ${LENGTH_HINTS[length]}
- Escribí en el idioma de los subrayados. Respondé solo con el resumen, en Markdown.

<subrayados>
${items.join('\n')}
</subrayados>`;
}

export function downloadMarkdown(content: string, fileName: string): void {
  const safeName = fileName.replace(/[\\/:*?"<>|]+/g, '-').trim();
  const url = URL.createObjectURL(
    new Blob([content], { type: 'text/markdown;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.md`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
