import type { TranslationProvider } from '../types';

const MYMEMORY_ENDPOINT = 'https://api.mymemory.translated.net/get';
const MAX_CHUNK_CHARS = 450;

function splitTextIntoChunks(text: string, maxLen: number): string[] {
  const cleaned = text.trim();
  if (cleaned.length <= maxLen) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!?;\n])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (sentence.length > maxLen) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      // Split overly long sentence by words
      const words = sentence.split(/\s+/);
      let part = '';
      for (const word of words) {
        if ((part + ' ' + word).trim().length > maxLen) {
          if (part) chunks.push(part.trim());
          part = word;
        } else {
          part = part ? `${part} ${word}` : word;
        }
      }
      if (part) chunks.push(part.trim());
      continue;
    }

    if ((current + ' ' + sentence).trim().length > maxLen) {
      if (current) chunks.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }

  if (current) chunks.push(current.trim());
  return chunks;
}

interface MyMemoryApiResponse {
  responseStatus: number;
  responseDetails?: string;
  responseData?: {
    translatedText?: string;
    detectedLanguage?: string;
  };
}

export const myMemoryProvider: TranslationProvider = {
  id: 'mymemory',
  label: 'MyMemory',

  async translate({ text, sourceLang, targetLang, signal }) {
    const src = sourceLang === 'auto' ? 'Autodetect' : sourceLang;
    const chunks = splitTextIntoChunks(text, MAX_CHUNK_CHARS);
    const translatedChunks: string[] = [];
    let detectedSourceLang: string | undefined;

    for (const chunk of chunks) {
      const url = new URL(MYMEMORY_ENDPOINT);
      url.searchParams.set('q', chunk);
      url.searchParams.set('langpair', `${src}|${targetLang}`);

      const res = await fetch(url.toString(), { signal });
      if (!res.ok) {
        throw new Error(
          `MyMemory respondió con error HTTP ${res.status}. Intenta de nuevo en unos momentos.`,
        );
      }

      const data = (await res.json()) as MyMemoryApiResponse;
      if (data.responseStatus !== 200 || !data.responseData?.translatedText) {
        throw new Error(
          data.responseDetails ||
            'MyMemory no pudo traducir este texto. Verifica los idiomas seleccionados.',
        );
      }

      translatedChunks.push(data.responseData.translatedText);
      if (!detectedSourceLang && data.responseData.detectedLanguage) {
        detectedSourceLang = data.responseData.detectedLanguage;
      }
    }

    return {
      translatedText: translatedChunks.join(' '),
      provider: 'mymemory',
      detectedSourceLang,
    };
  },
};
