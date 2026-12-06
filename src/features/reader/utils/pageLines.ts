import { Util, type PDFDocumentProxy } from 'pdfjs-dist';

export interface PageLineBand {
  index: number;
  /** Normalized top offset (0..1) relative to page height */
  y: number;
  /** Normalized height (0..1) relative to page height */
  height: number;
  /** Normalized horizontal bounds (0..1) of the text on this line */
  x: number;
  width: number;
  /** Reconstructed readable text for this visual line */
  text: string;
  /** True when generated as a uniform reading guide for image-only/scanned pages */
  isFallback?: boolean;
}

interface RawTextBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
  baselineY: number;
  fontHeight: number;
  str: string;
}

interface LineSegment {
  left: number;
  right: number;
  fontHeight: number;
  str: string;
}

interface LineCluster {
  left: number;
  right: number;
  top: number;
  bottom: number;
  baselineSum: number;
  fontHeightSum: number;
  count: number;
  segments: LineSegment[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function joinLineSegments(segments: LineSegment[]): string {
  if (segments.length === 0) return '';
  const ordered = [...segments].sort((a, b) => a.left - b.left);

  let result = '';
  for (let i = 0; i < ordered.length; i++) {
    const seg = ordered[i];
    const clean = seg.str.replace(/\u00ad/g, '');
    if (!clean) continue;

    if (!result) {
      result = clean;
      continue;
    }

    const prev = ordered[i - 1];
    const gap = seg.left - prev.right;
    const minFont = Math.max(6, Math.min(prev.fontHeight, seg.fontHeight));
    const alreadySpaced = /\s$/.test(result) || /^\s/.test(clean);
    const needsSpace = !alreadySpaced && gap > minFont * 0.14;

    result += needsSpace ? ` ${clean}` : clean;
  }

  return result.replace(/\s+/g, ' ').trim();
}

function buildFallbackLines(count = 24): PageLineBand[] {
  const startY = 0.06;
  const endY = 0.94;
  const step = (endY - startY) / count;
  return Array.from({ length: count }, (_, index) => ({
    index,
    y: startY + index * step,
    height: step,
    x: 0.06,
    width: 0.88,
    text: '',
    isFallback: true,
  }));
}

/**
 * Extracts normalized visual reading lines from a PDF page using its text layer coordinates.
 * Falls back to uniform guide strips on image-only / scanned pages so line-by-line reading
 * always works reliably.
 */
export async function extractPageLines(
  pdf: PDFDocumentProxy,
  pageNumber: number,
): Promise<PageLineBand[]> {
  try {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const pageWidth = Math.max(1, viewport.width);
    const pageHeight = Math.max(1, viewport.height);

    const textContent = await page.getTextContent();
    const boxes: RawTextBox[] = [];

    for (const item of textContent.items) {
      if (!('str' in item)) continue;
      if (!item.str || !item.str.trim()) continue;

      const tx = Util.transform(viewport.transform, item.transform);
      const scaleX = Math.hypot(tx[0], tx[1]);
      const scaleY = Math.hypot(tx[2], tx[3]);
      const fontHeight = scaleY || scaleX || item.height || 12;

      // Skip strongly vertical/sideways margin text when building horizontal reading lines
      const angle = Math.atan2(tx[1], tx[0]);
      if (Math.abs(Math.sin(angle)) > 0.45) continue;

      const baselineY = tx[5];
      const rawLeft = tx[4];
      const itemWidth = Math.max(0, item.width);
      const left = clamp(Math.min(rawLeft, rawLeft + itemWidth), 0, pageWidth);
      const right = clamp(
        Math.max(rawLeft, rawLeft + itemWidth),
        0,
        pageWidth,
      );

      const top = clamp(baselineY - fontHeight * 0.88, 0, pageHeight);
      const bottom = clamp(baselineY + fontHeight * 0.24, 0, pageHeight);

      if (bottom - top < 0.8) continue;

      boxes.push({
        left,
        right: Math.max(right, left + 1),
        top,
        bottom,
        baselineY,
        fontHeight,
        str: item.str,
      });
    }

    if (boxes.length === 0) {
      return buildFallbackLines();
    }

    // Sort top-to-bottom, left-to-right
    boxes.sort((a, b) => a.baselineY - b.baselineY || a.left - b.left);

    const clusters: LineCluster[] = [];

    for (const box of boxes) {
      let target: LineCluster | null = null;

      // Check recent clusters (usually the last 1-3) for a same-line match
      for (let i = clusters.length - 1; i >= Math.max(0, clusters.length - 4); i--) {
        const cluster = clusters[i];
        const clusterBaseline = cluster.baselineSum / cluster.count;
        const clusterFontHeight = cluster.fontHeightSum / cluster.count;
        const minFont = Math.min(box.fontHeight, clusterFontHeight);
        const maxFont = Math.max(box.fontHeight, clusterFontHeight);
        const fontRatio = maxFont / Math.max(1, minFont);

        const baselineDelta = Math.abs(box.baselineY - clusterBaseline);
        const baselineTolerance = Math.max(3, minFont * 0.52);

        const overlapTop = Math.max(box.top, cluster.top);
        const overlapBottom = Math.min(box.bottom, cluster.bottom);
        const overlapHeight = Math.max(0, overlapBottom - overlapTop);
        const minBoxHeight = Math.min(
          box.bottom - box.top,
          cluster.bottom - cluster.top,
        );
        const overlapRatio =
          minBoxHeight > 0 ? overlapHeight / minBoxHeight : 0;

        const matchesBaseline = baselineDelta <= baselineTolerance;
        const matchesOverlap = fontRatio <= 1.7 && overlapRatio >= 0.55;

        if (matchesBaseline || matchesOverlap) {
          target = cluster;
          break;
        }
      }

      const segment: LineSegment = {
        left: box.left,
        right: box.right,
        fontHeight: box.fontHeight,
        str: box.str,
      };

      if (target) {
        target.left = Math.min(target.left, box.left);
        target.right = Math.max(target.right, box.right);
        target.top = Math.min(target.top, box.top);
        target.bottom = Math.max(target.bottom, box.bottom);
        target.baselineSum += box.baselineY;
        target.fontHeightSum += box.fontHeight;
        target.count += 1;
        target.segments.push(segment);
      } else {
        clusters.push({
          left: box.left,
          right: box.right,
          top: box.top,
          bottom: box.bottom,
          baselineSum: box.baselineY,
          fontHeightSum: box.fontHeight,
          count: 1,
          segments: [segment],
        });
      }
    }

    // Order clusters strictly top-to-bottom
    clusters.sort((a, b) => a.top - b.top);

    return clusters.map((cluster, index) => {
      const rawHeight = Math.max(4, cluster.bottom - cluster.top);
      const padY = Math.min(3.5, Math.max(1.5, rawHeight * 0.16));
      const y = clamp((cluster.top - padY) / pageHeight, 0, 0.99);
      const bottom = clamp((cluster.bottom + padY) / pageHeight, y + 0.008, 1);
      const x = clamp(cluster.left / pageWidth, 0, 0.98);
      const width = clamp((cluster.right - cluster.left) / pageWidth, 0.02, 1 - x);

      return {
        index,
        y,
        height: bottom - y,
        x,
        width,
        text: joinLineSegments(cluster.segments),
      };
    });
  } catch (err) {
    console.warn(`No se pudieron extraer líneas de la página ${pageNumber}:`, err);
    return buildFallbackLines();
  }
}

/**
 * Finds the line index whose vertical center is closest to a normalized Y (0..1) coordinate.
 */
export function findClosestLineIndex(
  lines: PageLineBand[],
  normalizedY: number,
): number {
  if (lines.length === 0) return 0;

  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (normalizedY >= line.y && normalizedY <= line.y + line.height) {
      return i;
    }
    const center = line.y + line.height / 2;
    const distance = Math.abs(normalizedY - center);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = i;
    }
  }

  return bestIndex;
}
