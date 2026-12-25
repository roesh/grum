import React from 'react';
import { Moon, Sun } from 'lucide-react';

// 跟随系统：左上半个太阳、右下一弯月亮，中间斜线隔开，表示会自动切换。
// 线条粗细、圆角和月亮朝向与“浅色”“深色”的图标一致；月亮缩小后按比例加粗，保持同样的线宽
function AutoThemeIcon({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5.7 10.9A3.7 3.7 0 0 1 10.9 5.7M8.3 1.2v.6M1.2 8.3h.6M3.1 3.1l.4.4" />
      <path d="M20 4 4 20" />
      <path
        d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
        transform="translate(11.2 11.2) scale(.56)"
        strokeWidth="3.57"
      />
    </svg>
  );
}

const THEMES = [
  { value: 'system', label: '跟随系统', icon: AutoThemeIcon },
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'dark', label: '深色', icon: Moon }
];

// 顶栏右侧的外观切换：依次为跟随系统、浅色、深色
export default function ThemeToggle({ theme, onChange }) {
  const index = THEMES.findIndex((t) => t.value === theme);
  const { label, icon: Icon } = THEMES[index];
  const next = THEMES[(index + 1) % THEMES.length];
  const title = `外观：${label}（点击切换为${next.label}）`;
  return (
    <button
      type="button"
      onClick={() => onChange(next.value)}
      title={title}
      aria-label={title}
      className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 shrink-0 transition-colors"
    >
      <Icon className="w-5 h-5" />
    </button>
  );
}
