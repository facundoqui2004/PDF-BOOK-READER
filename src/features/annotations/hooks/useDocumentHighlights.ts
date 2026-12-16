import { useCallback, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { toast } from 'sonner';
import {
  highlightsRepo,
  type CreateHighlightInput,
  type UpdateHighlightInput,
} from '@/db/repositories/highlights.repo';
import type { HighlightRecord } from '@/db/types';

export function useDocumentHighlights(documentId: string) {
  const highlights = useLiveQuery(
    () => highlightsRepo.listByDocument(documentId),
    [documentId],
    [] as HighlightRecord[],
  );

  const highlightsByPage = useMemo(() => {
    const map = new Map<number, HighlightRecord[]>();
    for (const item of highlights) {
      const list = map.get(item.pageNumber);
      if (list) {
        list.push(item);
      } else {
        map.set(item.pageNumber, [item]);
      }
    }
    return map;
  }, [highlights]);

  const createHighlight = useCallback(async (input: CreateHighlightInput) => {
    const created = await highlightsRepo.create(input);
    toast.success(
      input.kind === 'capture'
        ? 'Captura agregada al Markdown.'
        : input.note?.trim()
          ? 'Subrayado y nota guardados.'
          : 'Texto subrayado.',
    );
    return created;
  }, []);

  const updateHighlight = useCallback(
    async (id: string, updates: UpdateHighlightInput) => {
      await highlightsRepo.update(id, updates);
    },
    [],
  );

  const deleteHighlight = useCallback(async (id: string) => {
    await highlightsRepo.remove(id);
    toast.success('Anotación eliminada.');
  }, []);

  return {
    highlights,
    highlightsByPage,
    createHighlight,
    updateHighlight,
    deleteHighlight,
  };
}
