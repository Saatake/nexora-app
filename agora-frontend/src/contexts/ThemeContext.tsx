import { useEffect, useState, type ReactNode } from 'react';
import { ThemeContext, type Theme } from './themeContextValue';

const darkVars: Record<string, string> = {
  '--agora-ink': '#e9ede6',
  '--agora-muted': '#98a39a',
  '--agora-bg': '#0d1511',
  '--agora-panel': '#142019',
  '--agora-border': '#243329',
  '--agora-accent': '#3dbb7b',
  '--agora-accent-hover': '#2fa468',
  '--agora-accent-light': '#6fd9a0',
  '--agora-accent-bg': '#0f2a1b',
  '--agora-sidebar': '#09100c',
  '--agora-sidebar-soft': '#070d0a',
  '--agora-shadow': '0 12px 32px -12px rgb(0 0 0 / 0.55)',
  '--agora-card-bg': '#142019',
  '--agora-input-bg': '#1a2a20',
};

const lightVars: Record<string, string> = {
  '--agora-ink': '#17221c',
  '--agora-muted': '#5d6860',
  '--agora-bg': '#f4f2ec',
  '--agora-panel': '#fcfbf7',
  '--agora-border': '#e2dfd3',
  '--agora-accent': '#0a5c2f',
  '--agora-accent-hover': '#084925',
  '--agora-accent-light': '#2f8f5b',
  '--agora-accent-bg': '#e8f1ea',
  '--agora-sidebar': '#13201a',
  '--agora-sidebar-soft': '#0f1a15',
  '--agora-shadow': '0 8px 24px -8px rgb(19 32 26 / 0.14)',
  '--agora-card-bg': '#fcfbf7',
  '--agora-input-bg': '#fcfbf7',
};

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setTheme] = useState<Theme>(() => {
    const stored = localStorage.getItem('agora-theme') as Theme | null;
    return stored ?? 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    const vars = theme === 'dark' ? darkVars : lightVars;
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    root.style.colorScheme = theme;
    localStorage.setItem('agora-theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};
