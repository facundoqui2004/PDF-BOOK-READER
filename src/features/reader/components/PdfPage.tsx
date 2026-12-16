import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  RenderingCancelledException,
  TextLayer,
  type PDFDocumentProxy,
  type RenderTask,
} from 'pdfjs-dist';
import type { PageBaseSize } from '../engine/pdfEngine';

export interface PdfPageOverlayContext {
  pageNumber: number;
  width: number;
  height: number;
  zoom: number;
}

interface PdfPageProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  estimatedSize: PageBaseSize;
  searchQuery?: string;
  activeMatchIndexOnPage?: number | null;
  onPageMeasured?: (pageNumber: number, baseSize: PageBaseSize) => void;
  renderOverlay?: (ctx: PdfPageOverlayContext) => ReactNode;
}

function applySearchHighlights(
  container: HTMLElement,
  query: string,
  activeMatchIndexOnPage: number | null,
) {
  const spans = Array.from(container.querySelectorAll('span'));
  const needle = query.trim().toLowerCase();

  // Restore original text first
  for (const span of spans) {
    if (span.dataset.rawText !== undefined) {
      span.textContent = span.dataset.rawText;
    }
  }

  if (needle.length < 2) return;

  let matchCounter = 0;
  for (const span of spans) {
    const raw = span.dataset.rawText ?? span.textContent ?? '';
    if (!raw) continue;
    span.dataset.rawText = raw;

    const lower = raw.toLowerCase();
    if (!lower.includes(needle)) continue;

    const fragment = document.createDocumentFragment();
    let cursor = 0;
    let idx = lower.indexOf(needle, cursor);

    while (idx !== -1) {
      if (idx > cursor) {
        fragment.appendChild(document.createTextNode(raw.slice(cursor, idx)));
      }
      const mark = document.createElement('mark');
      const isActive =
        activeMatchIndexOnPage !== null &&
        matchCounter === activeMatchIndexOnPage;
      mark.className = isActive
        ? 'pdf-search-match-active'
        : 'pdf-search-match';
      mark.textContent = raw.slice(idx, idx + needle.length);
      fragment.appendChild(mark);

      if (isActive) {
        requestAnimationFrame(() => {
          mark.scrollIntoView({ block: 'center', behavior: 'smooth' });
        });
      }

      matchCounter += 1;
      cursor = idx + needle.length;
      idx = lower.indexOf(needle, cursor);
    }

    if (cursor < raw.length) {
      fragment.appendChild(document.createTextNode(raw.slice(cursor)));
    }

    span.textContent = '';
    span.appendChild(fragment);
  }
}

export const PdfPage = memo(function PdfPage({
  pdf,
  pageNumber,
  zoom,
  estimatedSize,
  searchQuery = '',
  activeMatchIndexOnPage = null,
  onPageMeasured,
  renderOverlay,
}: PdfPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [renderedSize, setRenderedSize] = useState<{
    width: number;
    height: number;
  }>({
    width: Math.round(estimatedSize.width * zoom),
    height: Math.round(estimatedSize.height * zoom),
  });
  const [textLayerReady, setTextLayerReady] = useState(false);

  // Keep layout dimensions synchronized immediately on zoom changes
  useEffect(() => {
    setRenderedSize({
      width: Math.round(estimatedSize.width * zoom),
      height: Math.round(estimatedSize.height * zoom),
    });
  }, [estimatedSize.width, estimatedSize.height, zoom]);

  useEffect(() => {
    let cancelled = false;
    let renderTask: RenderTask | null = null;
    let textLayerInstance: TextLayer | null = null;

    setTextLayerReady(false);

    async function renderPage() {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        onPageMeasured?.(pageNumber, {
          width: baseViewport.width,
          height: baseViewport.height,
        });

        const viewport = page.getViewport({ scale: zoom });
        const width = Math.round(viewport.width);
        const height = Math.round(viewport.height);
        setRenderedSize({ width, height });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;

        const transform =
          dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined;

        renderTask = page.render({
          canvas,
          viewport,
          transform,
        });

        await renderTask.promise;
        if (cancelled) return;

        // Render selectable text layer
        const textContainer = textLayerRef.current;
        if (textContainer && !cancelled) {
          textContainer.innerHTML = '';
          textContainer.style.setProperty(
            '--total-scale-factor',
            String(viewport.scale),
          );
          textContainer.style.width = `${width}px`;
          textContainer.style.height = `${height}px`;

          textLayerInstance = new TextLayer({
            textContentSource: page.streamTextContent(),
            container: textContainer,
            viewport,
          });

          await textLayerInstance.render();
          if (!cancelled) {
            setTextLayerReady(true);
          }
        }
      } catch (err) {
        if (
          cancelled ||
          err instanceof RenderingCancelledException ||
          (err instanceof Error && err.name === 'RenderingCancelledException')
        ) {
          return;
        }
        console.error(`Error renderizando página ${pageNumber}:`, err);
      }
    }

    void renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayerInstance?.cancel();
    };
  }, [pdf, pageNumber, zoom, onPageMeasured]);

  // Apply search highlights whenever text layer finishes or search query changes
  useEffect(() => {
    if (!textLayerReady || !textLayerRef.current) return;
    applySearchHighlights(
      textLayerRef.current,
      searchQuery,
      activeMatchIndexOnPage,
    );
  }, [textLayerReady, searchQuery, activeMatchIndexOnPage]);

  return (
    <div
      data-page-number={pageNumber}
      className="relative mx-auto bg-white shadow-md ring-1 ring-black/8 dark:ring-white/10"
      style={{
        width: `${renderedSize.width}px`,
        height: `${renderedSize.height}px`,
      }}
    >
      <canvas
        ref={canvasRef}
        className="pdf-page-canvas block select-none"
      />

      {/* Annotations / Highlights layer slot (z-1, below textLayer so selection stays native;
          above it while a capture layer needs the pointer) */}
      {renderOverlay && (
        <div className="pointer-events-none absolute inset-0 z-[1] has-[[data-capture-layer]]:z-[3]">
          {renderOverlay({
            pageNumber,
            width: renderedSize.width,
            height: renderedSize.height,
            zoom,
          })}
        </div>
      )}

      {/* PDF.js v6 selectable TextLayer */}
      <div ref={textLayerRef} className="textLayer" />

      {/* Subtle page badge */}
      <span className="pointer-events-none absolute right-2 bottom-2 z-[3] rounded bg-black/45 px-1.5 py-0.5 text-[10px] font-medium text-white/90 opacity-0 transition-opacity group-hover:opacity-100">
        {pageNumber}
      </span>
    </div>
  );
});
