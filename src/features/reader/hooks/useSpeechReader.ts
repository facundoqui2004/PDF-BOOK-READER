import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { PageLineBand } from '../utils/pageLines';

export const SPEECH_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

const TTS_SETTINGS_STORAGE_KEY = 'folio_tts_settings';

interface StoredTtsSettings {
  rate?: number;
  voiceURI?: string;
}

function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function loadStoredTtsSettings(): StoredTtsSettings {
  try {
    const raw = localStorage.getItem(TTS_SETTINGS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as StoredTtsSettings;
  } catch {
    return {};
  }
}

function saveStoredTtsSettings(settings: StoredTtsSettings): void {
  try {
    localStorage.setItem(TTS_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors in private mode / quota limits
  }
}

function isNaturalOrNeuralVoice(voice: SpeechSynthesisVoice): boolean {
  return /natural|neural|google|wavenet|online|enhanced|premium|siri/i.test(
    voice.name,
  );
}

function detectTextLanguage(lines: PageLineBand[]): 'es' | 'en' | null {
  const sample = lines
    .slice(0, 18)
    .map((l) => l.text)
    .join(' ')
    .toLowerCase();
  if (sample.length < 24) return null;

  const words = sample.match(/[a-záéíóúñü]+/gi) ?? [];
  if (words.length < 5) return null;

  const esStopwords = new Set([
    'el', 'la', 'los', 'las', 'de', 'del', 'que', 'en', 'un', 'una',
    'por', 'para', 'con', 'como', 'pero', 'más', 'este', 'esta', 'son',
    'sobre', 'entre', 'también', 'cuando', 'donde', 'desde', 'porque',
  ]);
  const enStopwords = new Set([
    'the', 'and', 'of', 'to', 'in', 'is', 'that', 'for', 'it', 'with',
    'as', 'was', 'on', 'are', 'be', 'this', 'from', 'or', 'have', 'not',
    'but', 'which', 'you', 'they', 'their', 'about', 'would', 'there',
  ]);

  let esHits = 0;
  let enHits = 0;
  for (const w of words) {
    if (esStopwords.has(w)) esHits += 1;
    if (enStopwords.has(w)) enHits += 1;
  }

  // Spanish diacritics/ñ are strong signals too
  if (/[áéíóúñ¿¡]/.test(sample)) {
    esHits += 2;
  }

  if (enHits >= 2 && enHits > esHits * 1.2) return 'en';
  if (esHits >= 2 && esHits > enHits * 1.2) return 'es';
  return null;
}

function scoreVoiceForLang(
  voice: SpeechSynthesisVoice,
  preferredLang: string,
): number {
  const lang = voice.lang.toLowerCase();
  let score = 0;

  if (lang.startsWith(preferredLang)) score += 60;
  else if (lang.startsWith('es')) score += 25;
  else if (lang.startsWith('en')) score += 25;

  // Strongly prefer modern neural/online/Google voices over legacy robotic SAPI voices
  if (isNaturalOrNeuralVoice(voice)) score += 45;
  if (/natural|neural/i.test(voice.name)) score += 15;
  if (!voice.localService) score += 10;
  if (voice.default) score += 4;

  return score;
}

function sortVoices(
  rawVoices: SpeechSynthesisVoice[],
  preferredLang?: string,
): SpeechSynthesisVoice[] {
  const navLang =
    preferredLang ||
    (typeof navigator !== 'undefined'
      ? navigator.language.toLowerCase().split('-')[0]
      : 'es');

  return [...rawVoices].sort(
    (a, b) =>
      scoreVoiceForLang(b, navLang) - scoreVoiceForLang(a, navLang) ||
      a.name.localeCompare(b.name),
  );
}

interface UseSpeechReaderOptions {
  enabled: boolean;
  isExtracting: boolean;
  lines: PageLineBand[];
  activeLineIndex: number;
  currentPage: number;
  pageCount: number;
  onNextLine: () => void;
}

export interface SpeechReaderState {
  isSupported: boolean;
  isSpeaking: boolean;
  rate: number;
  /** Stored user preference: '' means Auto (best natural voice for page language) */
  voiceURI: string;
  activeVoiceURI: string;
  activeVoiceName: string;
  detectedLanguage: 'es' | 'en' | null;
  voices: SpeechSynthesisVoice[];
  play: () => void;
  stop: () => void;
  toggle: () => void;
  setRate: (rate: number) => void;
  cycleRate: () => void;
  setVoiceURI: (voiceURI: string) => void;
  refreshVoices: () => void;
}

export function useSpeechReader({
  enabled,
  isExtracting,
  lines,
  activeLineIndex,
  currentPage,
  pageCount,
  onNextLine,
}: UseSpeechReaderOptions): SpeechReaderState {
  const isSupported = isSpeechSynthesisSupported();

  const [rawVoices, setRawVoices] = useState<SpeechSynthesisVoice[]>(() =>
    isSupported ? window.speechSynthesis.getVoices() : [],
  );
  const [rate, setRateState] = useState<number>(() => {
    const stored = loadStoredTtsSettings().rate;
    return typeof stored === 'number' && stored >= 0.5 && stored <= 2.5
      ? stored
      : 1;
  });
  const [voiceURI, setVoiceURIState] = useState<string>(
    () => loadStoredTtsSettings().voiceURI ?? '',
  );
  const [isPlaying, setIsPlaying] = useState(false);

  const sessionIdRef = useRef(0);
  const onNextLineRef = useRef(onNextLine);

  useEffect(() => {
    onNextLineRef.current = onNextLine;
  }, [onNextLine]);

  const refreshVoices = useCallback(() => {
    if (!isSupported) return;
    const loaded = window.speechSynthesis.getVoices();
    if (loaded.length > 0) {
      setRawVoices(loaded);
    }
  }, [isSupported]);

  // Populate voices reliably across Chrome/Edge/Safari (handles async voiceschanged & missed initial load)
  useEffect(() => {
    if (!isSupported) return;
    const synth = window.speechSynthesis;

    const handleVoicesChanged = () => {
      const loaded = synth.getVoices();
      if (loaded.length > 0) {
        setRawVoices(loaded);
      }
    };

    synth.addEventListener?.('voiceschanged', handleVoicesChanged);
    const t1 = window.setTimeout(handleVoicesChanged, 200);
    const t2 = window.setTimeout(handleVoicesChanged, 1000);

    return () => {
      synth.removeEventListener?.('voiceschanged', handleVoicesChanged);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isSupported]);

  const detectedLanguage = useMemo(() => detectTextLanguage(lines), [lines]);

  const voices = useMemo(
    () => sortVoices(rawVoices, detectedLanguage ?? undefined),
    [rawVoices, detectedLanguage],
  );

  const effectiveVoice = useMemo(() => {
    if (voices.length === 0) return null;
    if (voiceURI) {
      const matched = voices.find((v) => v.voiceURI === voiceURI);
      if (matched) return matched;
    }
    return voices[0] ?? null;
  }, [voices, voiceURI]);

  const activeVoiceURI = effectiveVoice?.voiceURI ?? '';
  const activeVoiceName = effectiveVoice?.name ?? '';
  const isSpeaking = isSupported && enabled && isPlaying;

  const stop = useCallback(() => {
    sessionIdRef.current += 1;
    setIsPlaying(false);
    if (isSupported) {
      window.speechSynthesis.cancel();
    }
  }, [isSupported]);

  const play = useCallback(() => {
    if (!isSupported) {
      toast.error(
        'Tu navegador no admite lectura en voz alta (Web Speech API).',
      );
      return;
    }
    setIsPlaying(true);
  }, [isSupported]);

  const toggle = useCallback(() => {
    if (isSpeaking) {
      stop();
    } else {
      play();
    }
  }, [isSpeaking, stop, play]);

  const setRate = useCallback(
    (nextRate: number) => {
      setRateState(nextRate);
      saveStoredTtsSettings({ rate: nextRate, voiceURI });
    },
    [voiceURI],
  );

  const cycleRate = useCallback(() => {
    const idx = SPEECH_RATES.findIndex((r) => Math.abs(r - rate) < 0.01);
    const next = SPEECH_RATES[(idx + 1) % SPEECH_RATES.length];
    setRate(next);
  }, [rate, setRate]);

  const setVoiceURI = useCallback(
    (nextVoiceURI: string) => {
      setVoiceURIState(nextVoiceURI);
      saveStoredTtsSettings({ rate, voiceURI: nextVoiceURI });
    },
    [rate],
  );

  // Stop speech when component unmounts
  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      if (isSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isSupported]);

  // Speak the active focused line and advance automatically when it finishes
  useEffect(() => {
    if (!isSupported) return;
    const synth = window.speechSynthesis;

    if (!isSpeaking) {
      sessionIdRef.current += 1;
      synth.cancel();
      return;
    }

    // Wait while the next page's lines are being extracted
    if (isExtracting) {
      return;
    }

    const activeLine = lines[activeLineIndex];
    const hasMoreLines =
      activeLineIndex < lines.length - 1 || currentPage < pageCount;

    if (!activeLine) {
      return;
    }

    if (activeLine.isFallback) {
      const timer = window.setTimeout(() => {
        sessionIdRef.current += 1;
        synth.cancel();
        setIsPlaying(false);
        toast.info(
          'Esta página es una imagen sin texto seleccionable para leer en voz alta.',
        );
      }, 0);
      return () => window.clearTimeout(timer);
    }

    const text = activeLine.text.trim();
    if (!text) {
      const timer = window.setTimeout(() => {
        if (hasMoreLines) {
          onNextLineRef.current();
        } else {
          setIsPlaying(false);
        }
      }, 40);
      return () => window.clearTimeout(timer);
    }

    sessionIdRef.current += 1;
    const mySession = sessionIdRef.current;

    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rate;
    if (effectiveVoice) {
      utterance.voice = effectiveVoice;
      utterance.lang = effectiveVoice.lang;
    }

    utterance.onend = () => {
      if (sessionIdRef.current !== mySession) return;
      if (hasMoreLines) {
        onNextLineRef.current();
      } else {
        setIsPlaying(false);
        toast.success('Lectura del documento finalizada.');
      }
    };

    utterance.onerror = (event) => {
      if (sessionIdRef.current !== mySession) return;
      if (event.error === 'canceled' || event.error === 'interrupted') {
        return;
      }
      setIsPlaying(false);
      toast.error(
        'No se pudo reproducir la voz. Intenta seleccionar otra voz o reanudar.',
      );
    };

    synth.speak(utterance);

    return () => {
      if (sessionIdRef.current === mySession) {
        sessionIdRef.current += 1;
        synth.cancel();
      }
    };
  }, [
    isSupported,
    isSpeaking,
    isExtracting,
    lines,
    activeLineIndex,
    currentPage,
    pageCount,
    rate,
    effectiveVoice,
  ]);

  return {
    isSupported,
    isSpeaking,
    rate,
    voiceURI,
    activeVoiceURI,
    activeVoiceName,
    detectedLanguage,
    voices,
    play,
    stop,
    toggle,
    setRate,
    cycleRate,
    setVoiceURI,
    refreshVoices,
  };
}
