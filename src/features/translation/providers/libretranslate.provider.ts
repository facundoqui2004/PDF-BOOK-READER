import type { TranslationProvider } from '../types';

interface LibreTranslateResponse {
  translatedText?: string;
  detectedLanguage?: { language?: string };
  error?: string;
}

export const libreTranslateProvider: TranslationProvider = {
  id: 'libretranslate',
  label: 'LibreTranslate',

  async translate({ text, sourceLang, targetLang, signal }, settings) {
    const endpoint =
      settings.libreTranslateUrl.trim() || 'https://libretranslate.com/translate';

    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          q: text,
          source: sourceLang || 'auto',
          target: targetLang,
          format: 'text',
        }),
        signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      throw new Error(
        `No se pudo conectar con LibreTranslate (${endpoint}). Verifica la URL o cambia a MyMemory en Configuración.`,
      );
    }

    const data = (await res.json().catch(() => ({}))) as LibreTranslateResponse;
    if (!res.ok || !data.translatedText) {
      throw new Error(
        data.error ||
          `LibreTranslate devolvió error HTTP ${res.status}. Algunas instancias públicas requieren API Key o límite de uso.`,
      );
    }

    return {
      translatedText: data.translatedText,
      provider: 'libretranslate',
      detectedSourceLang: data.detectedLanguage?.language,
    };
  },
};
