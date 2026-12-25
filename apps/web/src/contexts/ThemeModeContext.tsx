import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Theme, type ThemeMode } from '@astryxdesign/core/theme';
import { sprintdmTheme } from '../themes/sprintdm';
import { readStorage, writeStorage } from '../lib/storage';

const STORAGE_KEY = 'sprintdm_theme_mode';

interface ThemeModeContextValue {
  mode: 'light' | 'dark';
  setMode: (mode: 'light' | 'dark') => void;
  toggleMode: () => void;
}

const ThemeModeContext = createContext<ThemeModeContextValue>({
  mode: 'dark',
  setMode: () => {},
  toggleMode: () => {},
});

function readInitialMode(): 'light' | 'dark' {
  const stored = readStorage(STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return 'dark';
}

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<'light' | 'dark'>(readInitialMode);

  useEffect(() => {
    writeStorage(STORAGE_KEY, mode);
    document.documentElement.setAttribute('data-theme', mode);
  }, [mode]);

  const setMode = (next: 'light' | 'dark') => setModeState(next);
  const toggleMode = () => setModeState((prev) => (prev === 'dark' ? 'light' : 'dark'));

  return (
    <ThemeModeContext.Provider value={{ mode, setMode, toggleMode }}>
      <Theme theme={sprintdmTheme} mode={mode as ThemeMode}>
        {children}
      </Theme>
    </ThemeModeContext.Provider>
  );
}

export function useThemeMode(): ThemeModeContextValue {
  return useContext(ThemeModeContext);
}
