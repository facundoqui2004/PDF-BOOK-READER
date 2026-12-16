import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { documentsRepo } from '@/db/repositories/documents.repo';
import { settingsRepo } from '@/db/repositories/settings.repo';
import type { DocumentRecord } from '@/db/types';
import { extractPdfMetadataAndCover } from '@/features/reader/engine/pdfEngine';

export interface ImportStatus {
  isImporting: boolean;
  currentFileName?: string;
  processed: number;
  total: number;
}

export function useDocumentImport() {
  const [status, setStatus] = useState<ImportStatus>({
    isImporting: false,
    processed: 0,
    total: 0,
  });

  const importFiles = useCallback(
    async (
      fileList: FileList | File[],
      options?: {
        folderId?: string;
        /** Archivos que llegaron desde Google Drive (Picker): guarda driveFileId y fromDrive. */
        driveFileIds?: Map<File, string>;
      },
    ): Promise<DocumentRecord[]> => {
      const files = Array.from(fileList).filter(
        (f) =>
          f.type === 'application/pdf' ||
          f.name.toLowerCase().endsWith('.pdf'),
      );

      if (files.length === 0) {
        toast.error('Solo se admiten archivos PDF (.pdf).');
        return [];
      }

      const settings = await settingsRepo.get();
      const imported: DocumentRecord[] = [];

      setStatus({
        isImporting: true,
        currentFileName: files[0].name,
        processed: 0,
        total: files.length,
      });

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setStatus({
          isImporting: true,
          currentFileName: file.name,
          processed: i,
          total: files.length,
        });

        try {
          const meta = await extractPdfMetadataAndCover(file);
          const driveFileId = options?.driveFileIds?.get(file);
          const doc = await documentsRepo.create({
            title: meta.title,
            fileName: file.name,
            fileSize: file.size,
            pageCount: meta.pageCount,
            folderId: options?.folderId,
            coverBlob: meta.coverBlob,
            blob: file,
            ...(driveFileId ? { driveFileId, fromDrive: true } : {}),
            initialProgress: {
              zoom: settings.defaultZoom,
              fitMode:
                settings.defaultViewMode === 'single-page'
                  ? 'page-fit'
                  : settings.defaultFitMode,
              viewMode: settings.defaultViewMode,
            },
          });
          imported.push(doc);
        } catch (error) {
          console.error('Error importando PDF:', file.name, error);
          toast.error(`No se pudo importar "${file.name}". ¿Es un PDF válido?`);
        }
      }

      setStatus({
        isImporting: false,
        processed: files.length,
        total: files.length,
      });

      if (imported.length === 1) {
        toast.success(`"${imported[0].title}" agregado a tu biblioteca.`);
      } else if (imported.length > 1) {
        toast.success(`${imported.length} documentos agregados a tu biblioteca.`);
      }

      return imported;
    },
    [],
  );

  return { importFiles, status };
}
