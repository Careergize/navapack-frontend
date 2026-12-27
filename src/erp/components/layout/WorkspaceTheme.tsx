import { createContext, useContext, useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';

const storageKey = 'navapack.dashboard.theme';
const ThemeContext = createContext<{ dark: boolean; toggle?: () => void }>({ dark: false });

export function WorkspaceTheme({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === 'dark';
    } catch {
      return false;
    }
  });

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.erpTheme = dark ? 'dark' : 'light';
    try {
      localStorage.setItem(storageKey, dark ? 'dark' : 'light');
    } catch {
      // Keep the selected theme for this session.
    }
    return () => { delete root.dataset.erpTheme; };
  }, [dark]);

  return <ThemeContext.Provider value={{ dark, toggle: () => setDark(value => !value) }}>
    {children}
  </ThemeContext.Provider>;
}

export const useWorkspaceTheme = () => useContext(ThemeContext);
