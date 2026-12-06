import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSettingsRecord,
  DocumentFileRecord,
  DocumentRecord,
  HighlightRecord,
  SyncTombstoneRecord,
} from './types';

export class ReaderDatabase extends Dexie {
  documents!: EntityTable<DocumentRecord, 'id'>;
  documentFiles!: EntityTable<DocumentFileRecord, 'id'>;
  highlights!: EntityTable<HighlightRecord, 'id'>;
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
  }
}

export const db = new ReaderDatabase();
