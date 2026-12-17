import { db } from '../db';
import {
  DEFAULT_SETTINGS,
  type AppSettingsRecord,
  type CloudSyncSettings,
  type TranslationSettings,
} from '../types';

const SETTINGS_ID = 'app-settings' as const;

export function getGoogleClientId(): string {
  return (import.meta.env.VGOOGLE_CLIENT_ID || '').trim();
}

/** API key de navegador para Google Picker (restringida por referrer y a Picker API). */
export function getGoogleApiKey(): string {
  return (import.meta.env.VGOOGLE_API_KEY || '').trim();
}

/**
 * Número del proyecto de Google Cloud (App ID del Picker). Si no se configura,
 * se toma del Client ID, que empieza con ese número ("123456-abc.apps...").
 */
export function getGoogleAppId(): string {
  const configured = (import.meta.env.VGOOGLE_APP_ID || '').trim();
  return configured || (/^(\d+)-/.exec(getGoogleClientId())?.[1] ?? '');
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
