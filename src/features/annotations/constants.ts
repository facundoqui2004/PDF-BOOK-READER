import {
  DEFAULT_HIGHLIGHT_LABELS,
  type HighlightColor,
  type HighlightLabel,
  type HighlightLabels,
  type HighlightRole,
} from '@/db/types';

export interface HighlightColorConfig {
  id: HighlightColor;
  label: string;
  swatchClass: string;
  borderClass: string;
  overlayBg: string;
  overlayActiveRing: string;
}

/** Display order; it also defines the 1-6 keyboard shortcuts. */
export const HIGHLIGHT_COLORS: HighlightColorConfig[] = [
  {
    id: 'red',
    label: 'Rojo',
    swatchClass: 'bg-rose-300',
    borderClass: 'border-rose-400',
    overlayBg: 'rgba(253, 164, 175, 0.45)',
    overlayActiveRing: 'rgba(225, 29, 72, 0.9)',
  },
  {
    id: 'orange',
    label: 'Naranja',
    swatchClass: 'bg-orange-400',
    borderClass: 'border-orange-500',
    overlayBg: 'rgba(251, 146, 60, 0.45)',
    overlayActiveRing: 'rgba(234, 88, 12, 0.9)',
  },
  {
    id: 'green',
    label: 'Verde',
    swatchClass: 'bg-emerald-300',
    borderClass: 'border-emerald-400',
    overlayBg: 'rgba(110, 231, 183, 0.42)',
    overlayActiveRing: 'rgba(5, 150, 105, 0.9)',
  },
  {
    id: 'yellow',
    label: 'Amarillo',
    swatchClass: 'bg-yellow-300',
    borderClass: 'border-yellow-400',
    overlayBg: 'rgba(253, 224, 71, 0.42)',
    overlayActiveRing: 'rgba(202, 138, 4, 0.9)',
  },
  {
    id: 'blue',
    label: 'Celeste',
    swatchClass: 'bg-sky-300',
    borderClass: 'border-sky-400',
    overlayBg: 'rgba(125, 211, 252, 0.44)',
    overlayActiveRing: 'rgba(2, 132, 199, 0.9)',
  },
  {
    id: 'purple',
    label: 'Violeta',
    swatchClass: 'bg-violet-400',
    borderClass: 'border-violet-500',
    overlayBg: 'rgba(167, 139, 250, 0.42)',
    overlayActiveRing: 'rgba(124, 58, 237, 0.9)',
  },
];

export const HIGHLIGHT_ROLES: { id: HighlightRole; label: string }[] = [
  { id: 'heading1', label: 'Título' },
  { id: 'heading2', label: 'Subtítulo' },
  { id: 'text', label: 'Texto' },
  { id: 'example', label: 'Ejemplo' },
  { id: 'key', label: 'Dato clave' },
];

const FALLBACK_COLOR: HighlightColor = 'yellow';

/** Tolerates unknown colors, e.g. synced from a newer version of the app. */
export function getHighlightColor(color: HighlightColor): HighlightColorConfig {
  return (
    HIGHLIGHT_COLORS.find((c) => c.id === color) ??
    HIGHLIGHT_COLORS.find((c) => c.id === FALLBACK_COLOR)!
  );
}

export function getHighlightLabel(
  labels: HighlightLabels,
  color: HighlightColor,
): HighlightLabel {
  return labels[color] ?? DEFAULT_HIGHLIGHT_LABELS[FALLBACK_COLOR];
}

/** Color for a 1-6 key press, or null when it is any other key. */
export function colorFromShortcut(e: KeyboardEvent): HighlightColor | null {
  if (e.ctrlKey || e.metaKey || e.altKey || !/^[1-9]$/.test(e.key)) return null;
  if (
    e.target instanceof Element &&
    e.target.closest('input, textarea, select, [contenteditable="true"]')
  ) {
    return null;
  }
  return HIGHLIGHT_COLORS[Number(e.key) - 1]?.id ?? null;
}
