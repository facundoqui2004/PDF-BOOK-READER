import { db } from '../db';
import type { FolderRecord } from '../types';

function notifyLocalChange() {
  window.dispatchEvent(new CustomEvent('folio:local-change'));
}

export const foldersRepo = {
  async list(): Promise<FolderRecord[]> {
    const folders = await db.folders.toArray();
    return folders.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  },

  async create(name: string): Promise<FolderRecord> {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new Error('El nombre de la carpeta no puede estar vacío.');
    }

    const now = Date.now();
    const record: FolderRecord = {
      id: crypto.randomUUID(),
      name: trimmed,
      createdAt: now,
      updatedAt: now,
    };

    await db.transaction('rw', db.folders, db.syncTombstones, async () => {
      await db.syncTombstones.delete(record.id);
      await db.folders.add(record);
    });

    notifyLocalChange();
    return record;
  },

  async rename(id: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) return;
    await db.folders.update(id, {
      name: trimmed,
      updatedAt: Date.now(),
    });
    notifyLocalChange();
  },

  async remove(id: string): Promise<void> {
    const now = Date.now();
    await db.transaction(
      'rw',
      db.folders,
      db.documents,
      db.syncTombstones,
      async () => {
        // Keep all documents intact; simply unassign them from the deleted folder
        const docsInFolder = await db.documents
          .where('folderId')
          .equals(id)
          .toArray();
        for (const doc of docsInFolder) {
          await db.documents.update(doc.id, { folderId: undefined });
        }

        await db.folders.delete(id);
        await db.syncTombstones.put({
          id,
          entityType: 'folder',
          deletedAt: now,
        });
      },
    );
    notifyLocalChange();
  },
};
