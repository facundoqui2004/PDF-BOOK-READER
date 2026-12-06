import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { settingsRepo } from '@/db/repositories/settings.repo';
import type { ThemeMode } from '@/db/types';

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  cycleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const THEME_ORDER: ThemeMode[] = ['light', 'sepia', 'dark'];
const LOCAL_THEME_KEY = 'folio-theme-cache';

function applyThemeClass(theme: ThemeMode) {
  const root = document.documentElement;
  root.classList.remove('light', 'dark', 'sepia');
  root.classList.add(theme);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const cached = localStorage.getItem(LOCAL_THEME_KEY);
    if (cached === 'light' || cached === 'dark' || cached === 'sepia') {
      return cached;
    }
    return 'light';
  });

  useEffect(() => {
    applyThemeClass(theme);
    localStorage.setItem(LOCAL_THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    settingsRepo.get().then((settings) => {
      if (active) {
        setThemeState(settings.theme);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    void settingsRepo.update({ theme: next });
  }, []);

  const cycleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next =
        THEME_ORDER[(THEME_ORDER.indexOf(prev) + 1) % THEME_ORDER.length];
      void settingsRepo.update({ theme: next });
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, cycleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme debe usarse dentro de ThemeProvider');
  }
  return ctx;
}
