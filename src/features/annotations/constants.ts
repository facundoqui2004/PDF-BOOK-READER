import type { HighlightColor } from '@/db/types';

export interface HighlightColorConfig {
  id: HighlightColor;
  label: string;
  swatchClass: string;
  borderClass: string;
  overlayBg: string;
  overlayActiveRing: string;
}

export const HIGHLIGHT_COLORS: HighlightColorConfig[] = [
  {
    id: 'yellow',
    label: 'Amarillo',
    swatchClass: 'bg-yellow-300',
    borderClass: 'border-yellow-400',
    overlayBg: 'rgba(253, 224, 71, 0.42)',
    overlayActiveRing: 'rgba(202, 138, 4, 0.9)',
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
    id: 'blue',
    label: 'Celeste',
    swatchClass: 'bg-sky-300',
    borderClass: 'border-sky-400',
    overlayBg: 'rgba(125, 211, 252, 0.44)',
    overlayActiveRing: 'rgba(2, 132, 199, 0.9)',
  },
  {
    id: 'red',
    label: 'Rojo',
    swatchClass: 'bg-rose-300',
    borderClass: 'border-rose-400',
    overlayBg: 'rgba(253, 164, 175, 0.45)',
    overlayActiveRing: 'rgba(225, 29, 72, 0.9)',
  },
];

export const HIGHLIGHT_COLOR_MAP: Record<HighlightColor, HighlightColorConfig> =
  {
    yellow: HIGHLIGHT_COLORS[0],
    green: HIGHLIGHT_COLORS[1],
    blue: HIGHLIGHT_COLORS[2],
    red: HIGHLIGHT_COLORS[3],
  };
