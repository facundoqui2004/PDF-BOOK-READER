import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { HighlightRecord } from '@/db/types';
import { renderPageRegion } from '@/features/reader/engine/pdfEngine';

const cache = new WeakMap<PDFDocumentProxy, Map<string, Promise<string>>>();

export function isCapture(highlight: HighlightRecord): boolean {
  return highlight.kind === 'capture';
}

/**
 * Image (data URL) of a capture. Only the region is stored, so the picture is
 * drawn again from the PDF; its region never changes, so it is cached by id.
 */
export function getCaptureImage(
  pdf: PDFDocumentProxy,
  capture: HighlightRecord,
): Promise<string> {
  let images = cache.get(pdf);
  if (!images) {
    images = new Map();
    cache.set(pdf, images);
  }
  const cached = images.get(capture.id);
  if (cached) return cached;

  const image = renderPageRegion(pdf, capture.pageNumber, capture.rects[0]);
  images.set(capture.id, image);
  image.catch(() => images.delete(capture.id));
  return image;
}

export async function getCaptureImages(
  pdf: PDFDocumentProxy,
  highlights: HighlightRecord[],
): Promise<Map<string, string>> {
  const images = new Map<string, string>();
  for (const capture of highlights.filter(isCapture)) {
    images.set(capture.id, await getCaptureImage(pdf, capture));
  }
  return images;
}
