import { useEffect, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { HighlightRecord } from '@/db/types';
import { getCaptureImage } from '../utils/captureImages';

interface CaptureImageProps {
  pdf: PDFDocumentProxy | null;
  capture: HighlightRecord;
  className?: string;
}

export function CaptureImage({
  pdf,
  capture,
  className = '',
}: CaptureImageProps) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    getCaptureImage(pdf, capture).then(
      (image) => {
        if (cancelled) return;
        setSrc(image);
        setFailed(false);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [pdf, capture]);

  if (!src) {
    return (
      <p className="rounded-md bg-muted/60 px-2 py-4 text-center text-[11px] text-muted-foreground">
        {failed ? 'No se pudo mostrar la captura.' : 'Cargando captura...'}
      </p>
    );
  }

  return (
    <img
      src={src}
      alt={`Captura de la página ${capture.pageNumber}`}
      className={`w-full rounded-md border bg-white object-contain ${className}`}
    />
  );
}
