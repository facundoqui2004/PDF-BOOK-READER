import { settingsRepo } from '@/db/repositories/settings.repo';
import type { TranslationProviderId, TranslationSettings } from '@/db/types';
import { deeplProvider } from './providers/deepl.provider';
import { libreTranslateProvider } from './providers/libretranslate.provider';
import { myMemoryProvider } from './providers/mymemory.provider';
import type { TranslationProvider, TranslationResult } from './types';

const PROVIDERS: Record<TranslationProviderId, TranslationProvider> = {
  mymemory: myMemoryProvider,
  libretranslate: libreTranslateProvider,
  deepl: deeplProvider,
};

const MAX_CACHE_ENTRIES = 120;
const translationCache = new Map<string, TranslationResult>();

function makeCacheKey(
  provider: TranslationProviderId,
  sourceLang: string,
  targetLang: string,
  text: string,
): string {
  return `${provider}|${sourceLang}|${targetLang}|${text}`;
}

export function getProviderLabel(id: TranslationProviderId): string {
  return PROVIDERS[id]?.label ?? id;
}

export interface TranslateTextOptions {
  text: string;
  sourceLang?: string;
  targetLang?: string;
  providerOverride?: TranslationProviderId;
  signal?: AbortSignal;
}

export async function translateText(
  options: TranslateTextOptions,
): Promise<TranslationResult> {
  const cleaned = options.text.trim();
  if (!cleaned) {
    throw new Error('No hay texto para traducir.');
  }

  const appSettings = await settingsRepo.get();
  const txSettings: TranslationSettings = appSettings.translation;

  const providerId = options.providerOverride ?? txSettings.provider;
  const sourceLang = options.sourceLang ?? txSettings.sourceLang;
  const targetLang = options.targetLang ?? txSettings.targetLang;

  if (sourceLang !== 'auto' && sourceLang === targetLang) {
    return {
      translatedText: cleaned,
      provider: providerId,
      fromCache: true,
    };
  }

  const cacheKey = makeCacheKey(providerId, sourceLang, targetLang, cleaned);
  const cached = translationCache.get(cacheKey);
  if (cached) {
    return { ...cached, fromCache: true };
  }

  const provider = PROVIDERS[providerId] ?? myMemoryProvider;
  const result = await provider.translate(
    {
      text: cleaned,
      sourceLang,
      targetLang,
      signal: options.signal,
    },
    txSettings,
  );

  if (translationCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey) translationCache.delete(oldestKey);
  }
  translationCache.set(cacheKey, result);

  return result;
}
