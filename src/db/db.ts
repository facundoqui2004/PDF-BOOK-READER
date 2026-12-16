import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSettingsRecord,
  DocumentFileRecord,
  DocumentRecord,
  FolderRecord,
  HighlightRecord,
  SyncTombstoneRecord,
} from './types';

export class ReaderDatabase extends Dexie {
  documents!: EntityTable<DocumentRecord, 'id'>;
  documentFiles!: EntityTable<DocumentFileRecord, 'id'>;
  highlights!: EntityTable<HighlightRecord, 'id'>;
  folders!: EntityTable<FolderRecord, 'id'>;
  settings!: EntityTable<AppSettingsRecord, 'id'>;
  syncTombstones!: EntityTable<SyncTombstoneRecord, 'id'>;

  constructor() {
    super('PdfStudyReaderDB');

    this.version(1).stores({
      documents: 'id, title, lastOpenedAt, createdAt',
      documentFiles: 'id',
      highlights: 'id, documentId, [documentId+pageNumber], createdAt',
      settings: 'id',
    });

    this.version(2).stores({
      documents: 'id, title, lastOpenedAt, createdAt',
      documentFiles: 'id',
      highlights: 'id, documentId, [documentId+pageNumber], createdAt',
      settings: 'id',
      syncTombstones: 'id, entityType, deletedAt',
    });

    this.version(3).stores({
      documents: 'id, title, folderId, lastOpenedAt, createdAt',
      documentFiles: 'id',
      highlights: 'id, documentId, [documentId+pageNumber], createdAt',
      folders: 'id, name, createdAt, updatedAt',
      settings: 'id',
      syncTombstones: 'id, entityType, deletedAt',
    });

    this.version(4).stores({
      documents: 'id, title, folderId, lastOpenedAt, createdAt, driveFileId',
    });
  }
}

export const db = new ReaderDatabase();
