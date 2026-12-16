import { db } from '../db';
import {
  DEFAULT_READING_PROGRESS,
  type DocumentRecord,
  type ReadingProgress,
} from '../types';

export interface CreateDocumentInput {
  title: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  folderId?: string;
  coverBlob?: Blob;
  blob: Blob;
  initialProgress?: Partial<ReadingProgress>;
  driveFileId?: string;
  fromDrive?: boolean;
}

function notifyLocalChange() {
  window.dispatchEvent(new CustomEvent('folio:local-change'));
}

export const documentsRepo = {
  async list(): Promise<DocumentRecord[]> {
    return db.documents.orderBy('lastOpenedAt').reverse().toArray();
  },

  async getById(id: string): Promise<DocumentRecord | undefined> {
    return db.documents.get(id);
  },

  async getFileBlob(id: string): Promise<Blob | undefined> {
    const fileRecord = await db.documentFiles.get(id);
    return fileRecord?.blob;
  },

  /** Documento ya importado desde este archivo de Drive, si existe. */
  async findByDriveFileId(
    driveFileId: string,
  ): Promise<DocumentRecord | undefined> {
    return db.documents.where('driveFileId').equals(driveFileId).first();
  },

  async create(input: CreateDocumentInput): Promise<DocumentRecord> {
    const now = Date.now();
    const id = crypto.randomUUID();
    const record: DocumentRecord = {
      id,
      title: input.title,
      fileName: input.fileName,
      fileSize: input.fileSize,
      pageCount: input.pageCount,
      folderId: input.folderId,
      coverBlob: input.coverBlob,
      progress: {
        ...DEFAULT_READING_PROGRESS,
        ...input.initialProgress,
      },
      createdAt: now,
      lastOpenedAt: now,
      ...(input.driveFileId ? { driveFileId: input.driveFileId } : {}),
      ...(input.fromDrive ? { fromDrive: true } : {}),
    };

    await db.transaction(
      'rw',
      db.documents,
      db.documentFiles,
      db.syncTombstones,
      async () => {
        await db.syncTombstones.delete(id);
        await db.documents.add(record);
        await db.documentFiles.add({ id, blob: input.blob });
      },
    );

    notifyLocalChange();
    return record;
  },

  async updateProgress(
    id: string,
    progressUpdate: Partial<ReadingProgress>,
  ): Promise<void> {
    const existing = await db.documents.get(id);
    if (!existing) return;

    const mergedProgress: ReadingProgress = {
      ...existing.progress,
      ...progressUpdate,
    };

    await db.documents.update(id, {
      progress: mergedProgress,
      lastOpenedAt: Date.now(),
    });
    notifyLocalChange();
  },

  async updateSummary(id: string, summary: string): Promise<void> {
    await db.documents.update(id, { summary, summaryUpdatedAt: Date.now() });
    notifyLocalChange();
  },

  async touchLastOpened(id: string): Promise<void> {
    await db.documents.update(id, { lastOpenedAt: Date.now() });
  },

  async rename(id: string, title: string): Promise<void> {
    const trimmed = title.trim();
    if (!trimmed) return;
    await db.documents.update(id, {
      title: trimmed,
      lastOpenedAt: Date.now(),
    });
    notifyLocalChange();
  },

  async setFolder(id: string, folderId: string | undefined): Promise<void> {
    await db.documents.update(id, {
      folderId,
      lastOpenedAt: Date.now(),
    });
    notifyLocalChange();
  },

  /**
   * Borra de este dispositivo los documentos que llegaron desde Drive, con su PDF
   * y subrayados. NO crea tombstones y NO dispara 'folio:local-change': si lo
   * hiciera, la próxima sincronización borraría los PDF del Drive del usuario.
   * Devuelve la cantidad de documentos borrados.
   */
  async removeDriveDocumentsFromDevice(): Promise<number> {
    return db.transaction(
      'rw',
      db.documents,
      db.documentFiles,
      db.highlights,
      async () => {
        const ids = await db.documents
          .filter((doc) => doc.fromDrive === true)
          .primaryKeys();
        for (const id of ids) {
          await db.highlights.where('documentId').equals(id).delete();
          await db.documentFiles.delete(id);
          await db.documents.delete(id);
        }
        return ids.length;
      },
    );
  },

  async remove(id: string): Promise<void> {
    const now = Date.now();
    await db.transaction(
      'rw',
      db.documents,
      db.documentFiles,
      db.highlights,
      db.syncTombstones,
      async () => {
        const docHighlights = await db.highlights
          .where('documentId')
          .equals(id)
          .primaryKeys();
        if (docHighlights.length > 0) {
          await db.syncTombstones.bulkPut(
            docHighlights.map((hId) => ({
              id: hId,
              entityType: 'highlight' as const,
              deletedAt: now,
            })),
          );
        }
        await db.highlights.where('documentId').equals(id).delete();
        await db.documentFiles.delete(id);
        await db.documents.delete(id);
        await db.syncTombstones.put({
          id,
          entityType: 'document',
          deletedAt: now,
        });
      },
    );
    notifyLocalChange();
  },
};
