import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

const INTERVALS = [
  { value: 1, label: '每 1 分钟' },
  { value: 5, label: '每 5 分钟' },
  { value: 15, label: '每 15 分钟' },
  { value: 30, label: '每 30 分钟' },
  { value: 0, label: '仅手动' }
];

// 数字输入：输入过程中允许为空，离开时才保存有效值
function LimitInput({ value, max, label, onSave }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const save = () => {
    const next = Math.min(max, Math.max(1, Math.round(Number(text)) || value));
    setText(String(next));
    if (next !== value) onSave(next);
  };
  return (
    <input
      type="number"
      min={1}
      max={max}
      value={text}
      aria-label={label}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') save();
      }}
      className="w-16 px-2 py-1 rounded-lg bg-surface border border-slate-200 text-slate-700 text-center focus:outline-none focus:border-emerald-500"
    />
  );
}

// 文件夹同步的间隔、需要确认的改动上限、当前状态与立即同步按钮
export default function SyncSettings({
  interval,
  onIntervalChange,
  limits,
  onLimitsChange,
  isPaused,
  hasUnsynced,
  isSyncing,
  lastSyncTime,
  onSyncNow
}) {
  let status = lastSyncTime ? `上次同步 ${lastSyncTime}` : '';
  if (hasUnsynced) status = '有改动尚未写入文件夹';
  if (isPaused) status = '改动较多，同步已暂停';
  if (isSyncing) status = '正在同步…';
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
      <label className="flex items-center gap-2">
        自动同步
        <select
          value={interval}
          onChange={(e) => onIntervalChange(Number(e.target.value))}
          className="px-2 py-1 rounded-lg bg-surface border border-slate-200 text-slate-700 focus:outline-none focus:border-emerald-500"
        >
          {INTERVALS.map(({ value, label }) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-2.5">
        <span className={hasUnsynced || isPaused ? 'text-amber-700' : 'text-slate-400'}>{status}</span>
        <button
          type="button"
          onClick={onSyncNow}
          disabled={isSyncing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 text-emerald-700 font-semibold"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          {isPaused ? '检查并同步' : '立即同步'}
        </button>
      </div>
      <div className="w-full flex flex-wrap items-center gap-1.5">
        一次改动超过
        <LimitInput
          value={limits.maxCount}
          max={99999}
          label="改动条数上限"
          onSave={(maxCount) => onLimitsChange({ ...limits, maxCount })}
        />
        条，或超过全部的
        <LimitInput
          value={limits.maxPercent}
          max={100}
          label="改动比例上限"
          onSave={(maxPercent) => onLimitsChange({ ...limits, maxPercent })}
        />
        % 时，先问我以哪边为准
      </div>
    </div>
  );
}
