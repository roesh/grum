import { useEffect, useState } from 'react';
import { applyTheme, loadTheme, saveTheme, watchTheme } from '../services/themeService.js';

// 深浅色设置：'system' | 'light' | 'dark'
export function useTheme() {
  const [theme, setThemeState] = useState(loadTheme);
  useEffect(() => {
    applyTheme(theme);
    return watchTheme(() => applyTheme(theme), setThemeState);
  }, [theme]);
  const setTheme = (next) => {
    saveTheme(next);
    setThemeState(next);
  };
  return { theme, setTheme };
}
