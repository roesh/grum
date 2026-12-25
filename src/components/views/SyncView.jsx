import React, { useRef } from 'react';
import {
  FolderOpen,
  CheckCircle2,
  Folder,
  FileText,
  Copy,
  Download,
  Upload,
  RefreshCw
} from 'lucide-react';
import { getSimpleDateKey } from '../../utils/markdownParser.js';
import { generateNotesMarkdown, getNotePath, parseNotesMarkdown, serializeNote } from '../../utils/noteFile.js';
import SyncSettings from '../SyncSettings.jsx';
import AiGuidePanel from '../AiGuidePanel.jsx';

export default function SyncView({
  memos,
  pendingCount,
  connectedFolderName,
  savedHandlePending,
  syncSettings,
  onConnectFolder,
  onReconnectSavedFolder,
  onImportMemos,
  showToast
}) {
  const latest = memos.reduce((a, b) => (a && a.createdAt >= b.createdAt ? a : b), null);
  const previewPath = latest && getNotePath(latest);
  const previewText = latest && serializeNote(latest, previewPath);
  const imageCount = memos.reduce((sum, m) => sum + (m.attachments?.length || 0), 0);
  const folderItems = [
    { name: 'memos/', desc: '每条闪念一个 Markdown 文件，按月份存放', size: `${memos.length} 条` },
    { name: 'attachments/', desc: '闪念中的图片', size: `${imageCount} 张` },
    { name: 'AGENTS.md', desc: '给 AI 看的整理规则，可以自己修改', isFile: true },
    { name: '.grum/', desc: '复习记录与标签列表，由应用维护' }
  ];
  const fileInputRef = useRef(null);

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify({ memos }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grum-backup-${getSimpleDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast?.('已导出完整备份');
  };

  const handleExportMarkdown = () => {
    const mdContent = generateNotesMarkdown(memos);
    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Grum-Memos-${getSimpleDateKey(new Date())}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast?.('已导出 Markdown 笔记');
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result;
      if (typeof text !== 'string') return;

      if (file.name.endsWith('.json')) {
        try {
          const parsed = JSON.parse(text);
          const list = Array.isArray(parsed) ? parsed : parsed.memos;
          if (Array.isArray(list)) {
            const added = onImportMemos(list);
            const skipped = list.length - added;
            showToast?.(`已从备份导入 ${added} 条闪念${skipped > 0 ? `，跳过 ${skipped} 条已有或无效的` : ''}`);
          } else showToast?.('文件中没有可导入的内容', 'error');
        } catch (err) {
          showToast?.('JSON 文件格式解析失败', 'error');
        }
      } else if (file.name.endsWith('.md')) {
        const imported = parseNotesMarkdown(text).map((item, idx) => ({
          ...item,
          id: `memo-${Date.now()}-i${idx}`
        }));
        if (imported.length > 0) {
          onImportMemos(imported);
          showToast?.(`已从 Markdown 导入 ${imported.length} 条闪念`);
        } else {
          showToast?.('文件中没有可导入的内容', 'error');
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">本地文件夹同步</h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed max-w-xl">
              选择一个文件夹，每条闪念会保存为一个 Markdown 文件。你可以用任何编辑器直接修改、新建或删除，下次同步时会自动更新。
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {savedHandlePending && !connectedFolderName && (
              <button
                onClick={onReconnectSavedFolder}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold transition-all"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>恢复上次目录 ({savedHandlePending.name})</span>
              </button>
            )}

            <button
              onClick={onConnectFolder}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-all"
            >
              <FolderOpen className="w-4 h-4" />
              <span>{connectedFolderName ? '重新选择本地文件夹' : '选择本地同步文件夹'}</span>
            </button>
          </div>
        </div>

        <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between text-xs flex-wrap gap-2">
            <span className="font-semibold text-slate-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>当前同步目录：</span>
              <code className="px-2 py-0.5 rounded bg-white border border-slate-200 text-emerald-700 font-mono">
                {connectedFolderName || '未连接'}
              </code>
            </span>
          </div>
          {connectedFolderName && <SyncSettings {...syncSettings} />}

          <div className="divide-y divide-slate-200/70 bg-white rounded-xl border border-slate-200/80 overflow-hidden">
            {folderItems.map((f) => (
              <div
                key={f.name}
                className="px-3.5 py-2.5 flex items-center justify-between text-xs gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {f.isFile ? (
                    <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-slate-800 truncate">{f.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">{f.desc}</div>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">{f.size}</span>
              </div>
            ))}
          </div>
        </div>

        {latest && (
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
              <span className="text-slate-500">
                最近一条的文件内容：<code className="font-mono text-slate-700">memos/{previewPath}</code>
              </span>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(previewText);
                  showToast?.('已复制到剪贴板');
                }}
                className="inline-flex items-center gap-1 text-emerald-600 hover:underline font-medium"
              >
                <Copy className="w-3.5 h-3.5" /> 复制
              </button>
            </div>
            <pre className="bg-slate-900 text-slate-100 p-4 rounded-xl text-xs font-mono overflow-x-auto max-h-56 leading-relaxed">
              {previewText}
            </pre>
          </div>
        )}
      </div>

      <AiGuidePanel
        pendingCount={pendingCount}
        isConnected={Boolean(connectedFolderName)}
        showToast={showToast}
      />

      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900 mb-1">数据导出与导入</h3>
        <p className="text-xs text-slate-500 mb-4">
          Markdown 只包含笔记内容；完整备份还包含星标、复习记录和图片。导入时只补回缺少的闪念，不会改动已有内容。
        </p>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            onClick={handleExportMarkdown}
            className="flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            导出笔记 (.md)
          </button>

          <button
            onClick={handleExportJSON}
            className="flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            导出完整备份 (.json)
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.md"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
          >
            <Upload className="w-3.5 h-3.5" />
            导入本地文件 (.json / .md)
          </button>
        </div>
      </div>
    </div>
  );
}
