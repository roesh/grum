import React, { useEffect, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import { formatTime } from '../utils/markdownParser.js';

const MAX_ITEMS = 100;

const describe = ({ added, updated, removed }, unit) =>
  [removed > 0 && `删除 ${removed} ${unit}`, updated > 0 && `修改 ${updated} ${unit}`, added > 0 && `新增 ${added} ${unit}`]
    .filter(Boolean)
    .join('，');

const describeSince = ({ added, updated, removed }) =>
  [removed > 0 && `少了 ${removed} 条`, updated > 0 && `改了 ${updated} 条`, added > 0 && `多了 ${added} 条`]
    .filter(Boolean)
    .join('，') || '没有变化';

function Badge({ text, isStrong }) {
  return (
    <span
      className={`ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${
        isStrong ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200/80 text-slate-600'
      }`}
    >
      {text}
    </span>
  );
}

// 两边的数量与新旧并排对比；better 为数值较大或较新的一边，相同或无法比较时为 null
function CompareTable({ review }) {
  const { app, folder, newer } = review;
  const larger = (key) => (app[key] === folder[key] ? null : app[key] > folder[key] ? 'app' : 'folder');
  const time = (ms, empty) => (ms ? formatTime(ms) : empty);
  const rows = [
    { label: '笔记数量', app: `${app.count} 条`, folder: `${folder.count} 条`, better: larger('count'), words: ['较多', '较少'] },
    { label: '总字数', app: `${app.chars} 字`, folder: `${folder.chars} 字`, better: larger('chars'), words: ['较多', '较少'] },
    {
      label: '最近修改',
      app: time(app.lastEdit, '无'),
      folder: time(folder.lastEdit, folder.count > 0 ? '同步后没改过' : '无'),
      better: newer,
      words: ['较新', '较旧']
    },
    { label: '最新一条记于', app: time(app.newest, '无'), folder: time(folder.newest, '无') },
    app.sinceSync && { label: '上次同步后', app: describeSince(app.sinceSync), folder: describeSince(folder.sinceSync) },
    { label: '只有这边有', app: `${app.onlyHere} 条`, folder: `${folder.onlyHere} 条` }
  ].filter(Boolean);
  return (
    <table className="w-full text-xs text-left border-collapse">
      <thead>
        <tr className="text-slate-900">
          <th className="py-1.5 pr-2 font-normal text-slate-400">对比</th>
          <th className="py-1.5 pr-2 font-bold">咕噜记</th>
          <th className="py-1.5 font-bold">文件夹</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className="border-t border-slate-200/80 align-top">
            <th className="py-1.5 pr-2 font-normal text-slate-500 whitespace-nowrap">{row.label}</th>
            {['app', 'folder'].map((side) => (
              <td key={side} className="py-1.5 pr-2 text-slate-800">
                {row[side]}
                {row.better && <Badge text={row.words[row.better === side ? 0 : 1]} isStrong={row.better === side} />}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// 一次同步改动过多时的确认框。确认之前，咕噜记和文件夹都不会有任何改动
export default function SyncReviewDialog({ review, folderName, onResolve, onPause }) {
  const pauseRef = useRef(null);
  const isFolderEmpty = review.folder.count === 0;

  useEffect(() => {
    pauseRef.current?.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key === 'Escape') onPause();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const options = [
    {
      side: 'app',
      title: `以咕噜记为准（${review.app.count} 条）`,
      desc: `文件夹会${describe(review.ifApp, '个笔记文件') || '保持不变'}`,
      isLossy: review.ifApp.removed > 0
    },
    {
      side: 'folder',
      title: `以文件夹为准（${review.folder.count} 条）`,
      desc: isFolderEmpty
        ? '文件夹里没有笔记，不能选这一项'
        : `咕噜记会${describe(review.ifFolder, '条闪念') || '保持不变'}`,
      isLossy: !isFolderEmpty && review.ifFolder.removed > 0,
      disabled: isFolderEmpty
    }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sync-review-title"
        className="w-full max-w-lg max-h-full overflow-y-auto bg-white rounded-2xl shadow-2xl p-5 space-y-3.5 text-sm text-slate-700"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 mt-0.5 text-amber-500 shrink-0" />
          <div>
            <h2 id="sync-review-title" className="font-bold text-slate-900">这次同步改动较多，以哪边为准？</h2>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              「{folderName}」涉及 {review.count} 条，占全部的 {review.percent}%。同步已暂停，目前两边都没有改动。
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-1.5">
          <CompareTable review={review} />
        </div>
        {isFolderEmpty && (
          <p className="text-xs text-amber-700">文件夹里没有笔记，请检查是否选对了文件夹，或网盘是否下载完。</p>
        )}
        {review.items.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer text-emerald-700 font-medium">
              查看两边不一致的 {review.items.length} 条
              {review.different > 0 && `（其中 ${review.different} 条两边都有，但内容不同）`}
            </summary>
            <ul className="mt-2 max-h-40 overflow-y-auto divide-y divide-slate-100 border border-slate-200/80 rounded-xl">
              {review.items.slice(0, MAX_ITEMS).map((item) => (
                <li key={item.id} className="px-3 py-1.5 flex items-center gap-2">
                  <span className="shrink-0 text-slate-400">{item.where}</span>
                  <span className="truncate flex-1">{item.title}</span>
                  <span className="shrink-0 font-mono text-slate-400">{formatTime(item.createdAt).slice(0, 10)}</span>
                </li>
              ))}
              {review.items.length > MAX_ITEMS && (
                <li className="px-3 py-1.5 text-slate-400">还有 {review.items.length - MAX_ITEMS} 条未列出</li>
              )}
            </ul>
          </details>
        )}

        <div className="space-y-2">
          {options.map(({ side, title, desc, isLossy, disabled }) => (
            <button
              key={side}
              type="button"
              disabled={disabled}
              onClick={() => onResolve(side)}
              className="w-full text-left px-3.5 py-2.5 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 disabled:opacity-50 disabled:pointer-events-none transition-colors"
            >
              <div className="font-semibold text-slate-900">{title}</div>
              <div className={`text-xs mt-0.5 ${isLossy ? 'text-rose-600' : 'text-slate-500'}`}>{desc}</div>
            </button>
          ))}
          <p className="text-[11px] text-slate-400 leading-relaxed">从未同步过的新笔记，选哪边都会保留。</p>
        </div>

        <div className="flex justify-end">
          <button
            ref={pauseRef}
            type="button"
            onClick={onPause}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
          >
            先不同步
          </button>
        </div>
      </div>
    </div>
  );
}
