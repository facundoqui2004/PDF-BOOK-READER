import type { TranslationProviderId, TranslationSettings } from '@/db/types';

export interface LanguageOption {
  code: string;
  label: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'Inglés' },
  { code: 'es', label: 'Español' },
  { code: 'pt', label: 'Portugués' },
  { code: 'fr', label: 'Francés' },
  { code: 'de', label: 'Alemán' },
  { code: 'it', label: 'Italiano' },
  { code: 'ja', label: 'Japonés' },
  { code: 'zh', label: 'Chino' },
  { code: 'ko', label: 'Coreano' },
  { code: 'ru', label: 'Ruso' },
];

export const SOURCE_LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'auto', label: 'Detectar idioma' },
  ...SUPPORTED_LANGUAGES,
];

export interface TranslationRequest {
  text: string;
  sourceLang: string;
  targetLang: string;
  signal?: AbortSignal;
}

export interface TranslationResult {
  translatedText: string;
  provider: TranslationProviderId;
  detectedSourceLang?: string;
  fromCache?: boolean;
}

export interface TranslationProvider {
  id: TranslationProviderId;
  label: string;
  translate(
    request: TranslationRequest,
    settings: TranslationSettings,
  ): Promise<TranslationResult>;
}
