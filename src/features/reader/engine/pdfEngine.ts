import {
  GlobalWorkerOptions,
  getDocument,
  type PDFDocumentProxy,
} from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PageBaseSize {
  width: number;
  height: number;
}

export interface ImportedPdfInfo {
  title: string;
  pageCount: number;
  coverBlob?: Blob;
}

export interface LoadedPdfHandle {
  pdf: PDFDocumentProxy;
  destroy: () => Promise<void>;
}

export async function loadPdfDocument(blob: Blob): Promise<LoadedPdfHandle> {
  const buffer = await blob.arrayBuffer();
  const loadingTask = getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  });
  const pdf = await loadingTask.promise;
  return {
    pdf,
    destroy: () => loadingTask.destroy(),
  };
}

function cleanFileNameToTitle(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function renderCoverThumbnail(
  pdf: PDFDocumentProxy,
  targetWidth = 360,
): Promise<Blob | undefined> {
  try {
    const page = await pdf.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = targetWidth / baseViewport.width;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    await page.render({ canvas, viewport }).promise;
    page.cleanup();

    return await new Promise<Blob | undefined>((resolve) => {
      canvas.toBlob(
        (result) => resolve(result ?? undefined),
        'image/webp',
        0.82,
      );
    });
  } catch {
    return undefined;
  }
}

export async function extractPdfMetadataAndCover(
  file: File,
): Promise<ImportedPdfInfo> {
  const handle = await loadPdfDocument(file);
  try {
    let title = cleanFileNameToTitle(file.name);
    try {
      const metadata = await handle.pdf.getMetadata();
      const info = metadata.info as Record<string, unknown> | undefined;
      const metaTitle =
        typeof info?.Title === 'string' ? info.Title.trim() : '';
      if (metaTitle.length >= 2) {
        title = metaTitle;
      }
    } catch {
      // Fall back to cleaned file name
    }

    const coverBlob = await renderCoverThumbnail(handle.pdf);
    return {
      title: title || file.name,
      pageCount: handle.pdf.numPages,
      coverBlob,
    };
  } finally {
    await handle.destroy();
  }
}

export async function getDefaultPageSize(
  pdf: PDFDocumentProxy,
): Promise<PageBaseSize> {
  const firstPage = await pdf.getPage(1);
  const viewport = firstPage.getViewport({ scale: 1 });
  firstPage.cleanup();
  return {
    width: viewport.width,
    height: viewport.height,
  };
}
