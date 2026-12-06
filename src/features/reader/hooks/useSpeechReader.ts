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

function sortVoices(rawVoices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  const navLang =
    typeof navigator !== 'undefined'
      ? navigator.language.toLowerCase().split('-')[0]
      : 'es';

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const lang = v.lang.toLowerCase();
    let score = 0;
    if (lang.startsWith(navLang)) score += 40;
    else if (lang.startsWith('es')) score += 30;
    else if (lang.startsWith('en')) score += 20;
    if (v.default) score += 8;
    if (/natural|neural|google|online/i.test(v.name)) score += 6;
    return score;
  };

  return [...rawVoices].sort(
    (a, b) => scoreVoice(b) - scoreVoice(a) || a.name.localeCompare(b.name),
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
  voiceURI: string;
  voices: SpeechSynthesisVoice[];
  play: () => void;
  stop: () => void;
  toggle: () => void;
  setRate: (rate: number) => void;
  cycleRate: () => void;
  setVoiceURI: (voiceURI: string) => void;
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

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    isSupported ? sortVoices(window.speechSynthesis.getVoices()) : [],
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

  // Populate voices when the browser loads them asynchronously
  useEffect(() => {
    if (!isSupported) return;
    const synth = window.speechSynthesis;

    const handleVoicesChanged = () => {
      setVoices(sortVoices(synth.getVoices()));
    };

    synth.addEventListener?.('voiceschanged', handleVoicesChanged);
    return () => {
      synth.removeEventListener?.('voiceschanged', handleVoicesChanged);
    };
  }, [isSupported]);

  const effectiveVoice = useMemo(() => {
    if (voices.length === 0) return null;
    if (voiceURI) {
      const matched = voices.find((v) => v.voiceURI === voiceURI);
      if (matched) return matched;
    }
    return voices[0] ?? null;
  }, [voices, voiceURI]);

  const effectiveVoiceURI = effectiveVoice?.voiceURI ?? '';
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
    voiceURI: effectiveVoiceURI,
    voices,
    play,
    stop,
    toggle,
    setRate,
    cycleRate,
    setVoiceURI,
  };
}
