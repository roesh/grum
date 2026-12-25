import React from 'react';
import { Circle } from 'lucide-react';

// 待整理标记：点亮表示随手记下、尚未归类，空心表示已整理
export default function PendingToggle({ pending, onToggle }) {
  const title = pending ? '待整理：点击标为已整理' : '标为待整理';
  return (
    <button
      type="button"
      onClick={onToggle}
      title={title}
      aria-label={title}
      aria-pressed={Boolean(pending)}
      className={`inline-flex items-center p-1.5 rounded-lg hover:bg-slate-100 ${
        pending ? 'text-emerald-600' : 'text-slate-400'
      }`}
    >
      <Circle className="w-3.5 h-3.5" fill={pending ? 'currentColor' : 'none'} />
    </button>
  );
}
