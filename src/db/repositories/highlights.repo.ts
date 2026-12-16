import { db } from '../db';
import type {
  HighlightColor,
  HighlightRecord,
  NormalizedRect,
} from '../types';

export interface CreateHighlightInput {
  documentId: string;
  pageNumber: number;
  kind?: HighlightRecord['kind'];
  color: HighlightColor;
  selectedText: string;
  note?: string;
  rects: NormalizedRect[];
  textOrder?: number;
}

export interface UpdateHighlightInput {
  color?: HighlightColor;
  note?: string;
}

function notifyLocalChange() {
  window.dispatchEvent(new CustomEvent('folio:local-change'));
}

export const highlightsRepo = {
  async listByDocument(documentId: string): Promise<HighlightRecord[]> {
    const items = await db.highlights
      .where('documentId')
      .equals(documentId)
      .toArray();

    // Older highlights have no text order: their whole page sorts by position.
    const pagesWithoutOrder = new Set(
      items.filter((h) => h.textOrder === undefined).map((h) => h.pageNumber),
    );

    return items.sort((a, b) => {
      if (a.pageNumber !== b.pageNumber) return a.pageNumber - b.pageNumber;
      if (!pagesWithoutOrder.has(a.pageNumber)) {
        return a.textOrder! - b.textOrder! || a.createdAt - b.createdAt;
      }
      const aY = a.rects[0]?.y ?? 0;
      const bY = b.rects[0]?.y ?? 0;
      if (Math.abs(aY - bY) > 0.005) return aY - bY;
      return a.createdAt - b.createdAt;
    });
  },

  async listByPage(
    documentId: string,
    pageNumber: number,
  ): Promise<HighlightRecord[]> {
    return db.highlights
      .where('[documentId+pageNumber]')
      .equals([documentId, pageNumber])
      .toArray();
  },

  async create(input: CreateHighlightInput): Promise<HighlightRecord> {
    const now = Date.now();
    const record: HighlightRecord = {
      id: crypto.randomUUID(),
      documentId: input.documentId,
      pageNumber: input.pageNumber,
      ...(input.kind ? { kind: input.kind } : {}),
      color: input.color,
      selectedText: input.selectedText,
      note: input.note?.trim() || undefined,
      rects: input.rects,
      textOrder: input.textOrder,
      createdAt: now,
      updatedAt: now,
    };

    await db.highlights.add(record);
    notifyLocalChange();
    return record;
  },

  async update(id: string, updates: UpdateHighlightInput): Promise<void> {
    const patch: Partial<HighlightRecord> = {
      updatedAt: Date.now(),
    };
    if (updates.color !== undefined) {
      patch.color = updates.color;
    }
    if (updates.note !== undefined) {
      patch.note = updates.note.trim() || undefined;
    }
    await db.highlights.update(id, patch);
    notifyLocalChange();
  },

  async remove(id: string): Promise<void> {
    const now = Date.now();
    await db.transaction('rw', db.highlights, db.syncTombstones, async () => {
      await db.highlights.delete(id);
      await db.syncTombstones.put({
        id,
        entityType: 'highlight',
        deletedAt: now,
      });
    });
    notifyLocalChange();
  },

  async countByDocument(documentId: string): Promise<number> {
    return db.highlights.where('documentId').equals(documentId).count();
  },
};
