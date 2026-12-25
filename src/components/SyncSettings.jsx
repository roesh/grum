import React from 'react';
import { RefreshCw } from 'lucide-react';

const INTERVALS = [
  { value: 1, label: '每 1 分钟' },
  { value: 5, label: '每 5 分钟' },
  { value: 15, label: '每 15 分钟' },
  { value: 30, label: '每 30 分钟' },
  { value: 0, label: '仅手动' }
];

// 文件夹同步的间隔设置、当前状态与立即同步按钮
export default function SyncSettings({ interval, onIntervalChange, hasUnsynced, isSyncing, lastSyncTime, onSyncNow }) {
  let status = lastSyncTime ? `上次同步 ${lastSyncTime}` : '';
  if (hasUnsynced) status = '有改动尚未写入文件夹';
  if (isSyncing) status = '正在同步…';
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
      <label className="flex items-center gap-2">
        自动同步
        <select
          value={interval}
          onChange={(e) => onIntervalChange(Number(e.target.value))}
          className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 focus:outline-none focus:border-emerald-500"
        >
          {INTERVALS.map(({ value, label }) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-2.5">
        <span className={hasUnsynced ? 'text-amber-700' : 'text-slate-400'}>{status}</span>
        <button
          type="button"
          onClick={onSyncNow}
          disabled={isSyncing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 text-emerald-700 font-semibold"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          立即同步
        </button>
      </div>
    </div>
  );
}
