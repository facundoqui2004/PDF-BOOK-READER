import type { NormalizedRect } from '@/db/types';

export interface PopoverAnchor {
  x: number;
  top: number;
  bottom: number;
}

export interface CapturedSelection {
  pageNumber: number;
  selectedText: string;
  rects: NormalizedRect[];
  textOrder?: number;
  anchor: PopoverAnchor;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function findPageElement(node: Node | null): HTMLElement | null {
  let current: Node | null = node;
  while (current) {
    if (
      current instanceof HTMLElement &&
      current.dataset.pageNumber !== undefined
    ) {
      return current;
    }
    current = current.parentNode;
  }
  return null;
}

/** Joins lines, words split with a hyphen and typographic ligatures. */
export function cleanSelectedText(text: string): string {
  return text
    .replace(/[\uFB00-\uFB06]/g, (c) => c.normalize('NFKC'))
    .replace(/\u00AD\s*/g, '')
    .replace(/(\p{L})[-\u2010][^\S\n]*\n\s*(\p{Ll})/gu, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Character offset of a DOM position within the text layer of its page. */
function getTextOrder(
  pageEl: HTMLElement,
  node: Node,
  offset: number,
): number | undefined {
  const textLayer = pageEl.querySelector('.textLayer');
  if (!textLayer?.contains(node)) return undefined;
  const before = document.createRange();
  before.setStart(textLayer, 0);
  before.setEnd(node, offset);
  return before.toString().length;
}

/** Same offset, for a line located by its normalized position on the page. */
export function getTextOrderAt(
  pageEl: HTMLElement,
  rect: NormalizedRect,
): number | undefined {
  const textLayer = pageEl.querySelector('.textLayer');
  if (!textLayer) return undefined;
  const page = pageEl.getBoundingClientRect();
  const walker = document.createTreeWalker(textLayer, NodeFilter.SHOW_TEXT);
  let order = 0;
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent ?? '';
    const box = walker.currentNode.parentElement?.getBoundingClientRect();
    if (text.trim() && box) {
      const centerY = (box.top + box.height / 2 - page.top) / page.height;
      if (centerY >= rect.y && centerY <= rect.y + rect.height) return order;
    }
    order += text.length;
  }
  return undefined;
}

/**
 * Reading position of a captured region: right after the closest text above it
 * in the same column, or before the first text below. The half step keeps it
 * between the text fragments on either side.
 */
export function getCaptureTextOrder(
  pageEl: HTMLElement,
  rect: NormalizedRect,
): number | undefined {
  const textLayer = pageEl.querySelector('.textLayer');
  if (!textLayer) return undefined;
  const page = pageEl.getBoundingClientRect();
  const left = page.left + rect.x * page.width;
  const right = left + rect.width * page.width;
  const top = page.top + rect.y * page.height;

  const walker = document.createTreeWalker(textLayer, NodeFilter.SHOW_TEXT);
  let order = 0;
  let above: { y: number; order: number } | null = null;
  let below: { y: number; order: number } | null = null;
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent ?? '';
    const box = walker.currentNode.parentElement?.getBoundingClientRect();
    if (text.trim() && box && box.left < right && box.right > left) {
      const y = box.top + box.height / 2;
      if (y < top) {
        if (!above || y >= above.y - 1) {
          above = { y, order: order + text.length };
        }
      } else if (!below || y < below.y - 1) {
        below = { y, order };
      }
    }
    order += text.length;
  }
  const nearest = above ?? below;
  return nearest ? nearest.order - 0.5 : undefined;
}

/**
 * Merges fragmented PDF.js span rects that belong to the same visual line
 * into smooth, continuous bounding boxes.
 */
function mergeSameLineRects(rects: NormalizedRect[]): NormalizedRect[] {
  if (rects.length <= 1) return rects;

  const sorted = [...rects].sort((a, b) => {
    const verticalDiff = a.y - b.y;
    if (Math.abs(verticalDiff) > Math.min(a.height, b.height) * 0.5) {
      return verticalDiff;
    }
    return a.x - b.x;
  });

  const merged: NormalizedRect[] = [];
  for (const rect of sorted) {
    const prev = merged[merged.length - 1];
    if (!prev) {
      merged.push({ ...rect });
      continue;
    }

    const prevCenterY = prev.y + prev.height / 2;
    const rectCenterY = rect.y + rect.height / 2;
    const sameLine =
      Math.abs(prevCenterY - rectCenterY) <=
      Math.max(prev.height, rect.height) * 0.55;
    const horizontalGap = rect.x - (prev.x + prev.width);

    if (sameLine && horizontalGap <= 0.015) {
      const nextRight = Math.max(prev.x + prev.width, rect.x + rect.width);
      const nextBottom = Math.max(prev.y + prev.height, rect.y + rect.height);
      const nextX = Math.min(prev.x, rect.x);
      const nextY = Math.min(prev.y, rect.y);
      prev.x = nextX;
      prev.y = nextY;
      prev.width = nextRight - nextX;
      prev.height = nextBottom - nextY;
    } else {
      merged.push({ ...rect });
    }
  }

  return merged;
}

/**
 * Captures the active browser text selection inside a PDF page's TextLayer
 * and converts DOMRects into zoom-independent normalized [0..1] coordinates.
 */
export function capturePdfTextSelection(
  containerRoot: HTMLElement | null,
): CapturedSelection | null {
  if (!containerRoot) return null;

  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }

  const selectedText = cleanSelectedText(selection.toString());
  if (!selectedText) return null;

  const range = selection.getRangeAt(0);
  if (!containerRoot.contains(range.commonAncestorContainer)) {
    return null;
  }

  // Ensure selection starts inside a PDF page element
  const startPageEl = findPageElement(range.startContainer);
  if (!startPageEl || !containerRoot.contains(startPageEl)) {
    return null;
  }

  const pageNumber = Number.parseInt(startPageEl.dataset.pageNumber ?? '', 10);
  if (Number.isNaN(pageNumber)) return null;

  const pageRect = startPageEl.getBoundingClientRect();
  if (pageRect.width <= 0 || pageRect.height <= 0) return null;

  const rawClientRects = Array.from(range.getClientRects()).filter((r) => {
    if (r.width < 1.5 || r.height < 1.5) return false;
    // Ignore spurious full-container rects
    if (r.width > pageRect.width * 0.99 && r.height > pageRect.height * 0.5) {
      return false;
    }
    // Keep only rects intersecting this page
    return (
      r.right >= pageRect.left &&
      r.left <= pageRect.right &&
      r.bottom >= pageRect.top &&
      r.top <= pageRect.bottom
    );
  });

  if (rawClientRects.length === 0) return null;

  const normalized: NormalizedRect[] = rawClientRects.map((r) => {
    const left = Math.max(pageRect.left, r.left);
    const top = Math.max(pageRect.top, r.top);
    const right = Math.min(pageRect.right, r.right);
    const bottom = Math.min(pageRect.bottom, r.bottom);

    const x = clamp01((left - pageRect.left) / pageRect.width);
    const y = clamp01((top - pageRect.top) / pageRect.height);
    const width = clamp01((right - left) / pageRect.width);
    const height = clamp01((bottom - top) / pageRect.height);

    return {
      x: Number(x.toFixed(5)),
      y: Number(y.toFixed(5)),
      width: Number(width.toFixed(5)),
      height: Number(height.toFixed(5)),
    };
  });

  const rects = mergeSameLineRects(
    normalized.filter((r) => r.width > 0.001 && r.height > 0.001),
  );
  if (rects.length === 0) return null;

  // Compute screen-space anchor from the union of client rects
  let minLeft = Infinity;
  let maxRight = -Infinity;
  let minTop = Infinity;
  let maxBottom = -Infinity;

  for (const r of rawClientRects) {
    if (r.left < minLeft) minLeft = r.left;
    if (r.right > maxRight) maxRight = r.right;
    if (r.top < minTop) minTop = r.top;
    if (r.bottom > maxBottom) maxBottom = r.bottom;
  }

  return {
    pageNumber,
    selectedText,
    rects,
    textOrder: getTextOrder(
      startPageEl,
      range.startContainer,
      range.startOffset,
    ),
    anchor: {
      x: (minLeft + maxRight) / 2,
      top: minTop,
      bottom: maxBottom,
    },
  };
}

/**
 * Checks if a normalized (nx, ny) click falls inside any rect of a highlight.
 */
export function pointHitsNormalizedRects(
  nx: number,
  ny: number,
  rects: NormalizedRect[],
  padding = 0.003,
): boolean {
  return rects.some(
    (r) =>
      nx >= r.x - padding &&
      nx <= r.x + r.width + padding &&
      ny >= r.y - padding &&
      ny <= r.y + r.height + padding,
  );
}
