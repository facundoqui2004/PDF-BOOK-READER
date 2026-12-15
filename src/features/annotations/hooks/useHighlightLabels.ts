import { useLiveQuery } from 'dexie-react-hooks';
import { settingsRepo } from '@/db/repositories/settings.repo';
import { DEFAULT_HIGHLIGHT_LABELS, type HighlightLabels } from '@/db/types';

/** Label (name and role) the user assigned to each highlight color. */
export function useHighlightLabels(): HighlightLabels {
  return useLiveQuery(
    async () => (await settingsRepo.get()).highlightLabels,
    [],
    DEFAULT_HIGHLIGHT_LABELS,
  );
}
