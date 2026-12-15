import { db } from '../db';
import {
  DEFAULT_SETTINGS,
  type AppSettingsRecord,
  type CloudSyncSettings,
  type TranslationSettings,
} from '../types';

const SETTINGS_ID = 'app-settings' as const;

export function getGoogleClientId(): string {
  return (
    import.meta.env.VGOOGLE_CLIENT_ID ||
    import.meta.env.VITE_GOOGLE_CLIENT_ID ||
    ''
  ).trim();
}

export const settingsRepo = {
  async get(): Promise<AppSettingsRecord> {
    const stored = await db.settings.get(SETTINGS_ID);
    if (!stored) {
      return {
        ...DEFAULT_SETTINGS,
        cloudSync: {
          ...DEFAULT_SETTINGS.cloudSync,
        },
      };
    }

    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      id: SETTINGS_ID,
      highlightLabels: {
        ...DEFAULT_SETTINGS.highlightLabels,
        ...stored.highlightLabels,
      },
      translation: {
        ...DEFAULT_SETTINGS.translation,
        ...stored.translation,
      },
      cloudSync: {
        ...DEFAULT_SETTINGS.cloudSync,
        ...stored.cloudSync,
      },
    };
  },

  async update(
    partial: Partial<
      Omit<AppSettingsRecord, 'id' | 'translation' | 'cloudSync'>
    > & {
      translation?: Partial<TranslationSettings>;
      cloudSync?: Partial<CloudSyncSettings>;
    },
  ): Promise<AppSettingsRecord> {
    const current = await this.get();
    const next: AppSettingsRecord = {
      ...current,
      ...partial,
      id: SETTINGS_ID,
      translation: {
        ...current.translation,
        ...partial.translation,
      },
      cloudSync: {
        ...current.cloudSync,
        ...partial.cloudSync,
      },
    };

    await db.settings.put(next);
    return next;
  },
};
