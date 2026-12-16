import type { TranslationProvider } from '../types';

interface DeepLResponse {
  translations?: Array<{
    detected_source_language?: string;
    text?: string;
  }>;
  message?: string;
}

function toDeepLLang(code: string, isTarget: boolean): string {
  const upper = code.toUpperCase();
  if (isTarget && upper === 'EN') return 'EN-US';
  if (isTarget && upper === 'PT') return 'PT-BR';
  return upper;
}

export const deeplProvider: TranslationProvider = {
  id: 'deepl',
  label: 'DeepL',

  async translate({ text, sourceLang, targetLang, signal }, settings) {
    const apiKey = settings.deeplApiKey.trim();
    if (!apiKey) {
      throw new Error(
        'Falta tu API Key de DeepL. Configurala en Configuración > Traducción o usá MyMemory.',
      );
    }

    const isFreeKey =
      settings.deeplApiPlan === 'free' || apiKey.endsWith(':fx');
    const baseUrl = isFreeKey
      ? 'https://api-free.deepl.com/v2/translate'
      : 'https://api.deepl.com/v2/translate';

    const proxyPrefix = settings.deeplCorsProxyUrl.trim();
    const requestUrl = proxyPrefix
      ? `${proxyPrefix.replace(/\/$/, '')}/${baseUrl}`
      : baseUrl;

    const payload: Record<string, unknown> = {
      text: [text],
      target_lang: toDeepLLang(targetLang, true),
    };
    if (sourceLang && sourceLang !== 'auto') {
      payload.source_lang = toDeepLLang(sourceLang, false);
    }

    let res: Response;
    try {
      res = await fetch(requestUrl, {
        method: 'POST',
        headers: {
          Authorization: `DeepL-Auth-Key ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      throw new Error(
        'DeepL bloqueó la petición directa desde el navegador (CORS) o no hay conexión. Agregá un proxy CORS en Configuración o cambiá a MyMemory.',
      );
    }

    const data = (await res.json().catch(() => ({}))) as DeepLResponse;
    if (!res.ok) {
      if (res.status === 403) {
        throw new Error('API Key de DeepL inválida o sin permisos.');
      }
      if (res.status === 456) {
        throw new Error('Se alcanzó el límite mensual de caracteres en DeepL.');
      }
      throw new Error(
        data.message || `DeepL devolvió error HTTP ${res.status}.`,
      );
    }

    const first = data.translations?.[0];
    if (!first?.text) {
      throw new Error('DeepL no devolvió texto traducido.');
    }

    return {
      translatedText: first.text,
      provider: 'deepl',
      detectedSourceLang: first.detected_source_language?.toLowerCase(),
    };
  },
};
