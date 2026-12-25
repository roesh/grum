// 深浅色主题：'system' 跟随系统，'light' / 'dark' 为用户指定。结果写在 <html data-theme> 上，颜色见 index.css
const THEME_KEY = 'grum-theme';
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

export function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return ['light', 'dark'].includes(saved) ? saved : 'system';
  } catch (err) {
    return 'system';
  }
}

export function saveTheme(theme) {
  try {
    if (theme === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch (err) {
    // 无法保存时只在本次打开期间生效
  }
}

// 应用到主页面与已打开的桌面小窗
export function applyTheme(theme) {
  const isDark = theme === 'dark' || (theme === 'system' && darkQuery.matches);
  const docs = [document, window.documentPictureInPicture?.window?.document];
  docs.filter(Boolean).forEach((doc) => {
    doc.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  });
}

// 系统深浅色变化，或在其他标签页中切换时通知
export function watchTheme(onSystemChange, onSavedChange) {
  const onStorage = (e) => {
    if (e.key === THEME_KEY || e.key === null) onSavedChange(loadTheme());
  };
  darkQuery.addEventListener('change', onSystemChange);
  window.addEventListener('storage', onStorage);
  return () => {
    darkQuery.removeEventListener('change', onSystemChange);
    window.removeEventListener('storage', onStorage);
  };
}
