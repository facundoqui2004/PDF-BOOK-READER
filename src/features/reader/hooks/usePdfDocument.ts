import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { documentsRepo } from '@/db/repositories/documents.repo';
import type { DocumentRecord } from '@/db/types';
import {
  getDefaultPageSize,
  loadPdfDocument,
  type LoadedPdfHandle,
  type PageBaseSize,
} from '../engine/pdfEngine';

export interface LoadedPdfState {
  record: DocumentRecord | null;
  pdf: PDFDocumentProxy | null;
  defaultPageSize: PageBaseSize;
  isLoading: boolean;
  error: string | null;
  getPageSize: (pageNumber: number) => PageBaseSize;
  reportPageSize: (pageNumber: number, size: PageBaseSize) => boolean;
}

const FALLBACK_PAGE_SIZE: PageBaseSize = { width: 612, height: 792 };

export function usePdfDocument(documentId: string): LoadedPdfState {
  const [record, setRecord] = useState<DocumentRecord | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [defaultPageSize, setDefaultPageSize] =
    useState<PageBaseSize>(FALLBACK_PAGE_SIZE);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const pageSizesRef = useRef<Map<number, PageBaseSize>>(new Map());
  const defaultSizeRef = useRef<PageBaseSize>(FALLBACK_PAGE_SIZE);

  useEffect(() => {
    let cancelled = false;
    let loadedHandle: LoadedPdfHandle | null = null;

    pageSizesRef.current.clear();

    async function load() {
      try {
        const [docRecord, fileBlob] = await Promise.all([
          documentsRepo.getById(documentId),
          documentsRepo.getFileBlob(documentId),
        ]);

        if (cancelled) return;

        if (!docRecord || !fileBlob) {
          setError('No se encontró el documento PDF en la base de datos local.');
          setIsLoading(false);
          return;
        }

        setRecord(docRecord);
        void documentsRepo.touchLastOpened(documentId);

        const handle = await loadPdfDocument(fileBlob);
        if (cancelled) {
          await handle.destroy();
          return;
        }
        loadedHandle = handle;

        const baseSize = await getDefaultPageSize(handle.pdf);
        if (cancelled) {
          await handle.destroy();
          return;
        }

        defaultSizeRef.current = baseSize;
        pageSizesRef.current.set(1, baseSize);
        setDefaultPageSize(baseSize);
        setPdf(handle.pdf);
        setIsLoading(false);
      } catch (err) {
        if (cancelled) return;
        console.error('Error cargando PDF:', err);
        setError('Error al abrir el archivo PDF. Puede estar dañado o cifrado.');
        setIsLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
      if (loadedHandle) {
        void loadedHandle.destroy();
      }
    };
  }, [documentId]);

  const getPageSize = useCallback((pageNumber: number): PageBaseSize => {
    return pageSizesRef.current.get(pageNumber) ?? defaultSizeRef.current;
  }, []);

  const reportPageSize = useCallback(
    (pageNumber: number, size: PageBaseSize): boolean => {
      const existing = pageSizesRef.current.get(pageNumber);
      if (
        existing &&
        Math.abs(existing.width - size.width) < 1 &&
        Math.abs(existing.height - size.height) < 1
      ) {
        return false;
      }
      pageSizesRef.current.set(pageNumber, size);
      return true;
    },
    [],
  );

  return {
    record,
    pdf,
    defaultPageSize,
    isLoading,
    error,
    getPageSize,
    reportPageSize,
  };
}
