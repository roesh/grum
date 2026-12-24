import React, { useState, useRef } from 'react';
import {
  FolderOpen,
  CheckCircle2,
  Database,
  FileText,
  Copy,
  Download,
  Upload,
  RefreshCw
} from 'lucide-react';
import {
  getSimpleDateKey,
  generateObsidianDailyNotesMarkdown,
  generateSidecarMetadata
} from '../../utils/markdownParser.js';

export default function SyncView({
  memos,
  connectedFolderName,
  savedHandlePending,
  lastSyncTime,
  virtualFilesPreview,
  onConnectFolder,
  onReconnectSavedFolder,
  onImportMemos,
  showToast
}) {
  const [previewTab, setPreviewTab] = useState('md');
  const fileInputRef = useRef(null);

  const handleExportJSON = () => {
    const payload = {
      memos,
      sidecarMeta: generateSidecarMetadata(memos)
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bigmouth-backup-${getSimpleDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast?.('已导出包含后台元数据的 JSON 备份');
  };

  const handleExportObsidianMD = () => {
    const mdContent = generateObsidianDailyNotesMarkdown(memos);
    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Obsidian-Thino-Memos-${getSimpleDateKey(new Date())}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast?.('已导出纯净版 Obsidian Thino 格式 Markdown 笔记');
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result;
      if (typeof text !== 'string') return;

      if (file.name.endsWith('.json')) {
        try {
          const parsed = JSON.parse(text);
          const list = Array.isArray(parsed) ? parsed : parsed.memos;
          if (Array.isArray(list)) {
            await onImportMemos(list, true);
            showToast?.(`成功从 JSON 导入 ${list.length} 条闪念`);
          }
        } catch (err) {
          showToast?.('JSON 文件格式解析失败', 'error');
        }
      } else if (file.name.endsWith('.md')) {
        const lines = text.split('\n');
        const imported = [];
        lines.forEach((line, idx) => {
          const match = line.match(/^-\s+(\d{1,2}:\d{2})\s+(.+)$/);
          if (match) {
            imported.push({
              id: `imported-${Date.now()}-${idx}`,
              content: match[2].trim(),
              createdAt: new Date().toISOString(),
              pinned: false,
              reviewCount: 0,
              lastReviewedAt: null,
              starred: false,
              sourceUrl: '',
              attachments: []
            });
          }
        });
        if (imported.length > 0) {
          await onImportMemos(imported, false);
          showToast?.(`成功从 Obsidian Markdown 解析并导入 ${imported.length} 条闪念`);
        } else {
          showToast?.('未识别到 `- HH:mm 内容` 格式的列表项', 'error');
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
            <h2 className="text-lg font-bold text-slate-900">本地文件夹直连 & 表里分离存储</h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed max-w-xl">
              为了不让“复习次数、最后复习时间”等后台数据弄脏你的 Markdown 笔记，系统在本地文件夹中自动采用
              <strong>「表里分离」</strong>结构：表面内容存进纯净的 <code>.md</code> 文件（兼容 Obsidian Thino），而复习次数等后台数据按卡片 ID 独立存进 <code>.bigmouth-meta.json</code>。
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
                {connectedFolderName || '尚未挂载 (点击上方按钮选择文件夹)'}
              </code>
            </span>
            {lastSyncTime && <span className="text-slate-400">最近写入: {lastSyncTime}</span>}
          </div>

          <div className="divide-y divide-slate-200/70 bg-white rounded-xl border border-slate-200/80 overflow-hidden">
            {virtualFilesPreview.map((f, idx) => (
              <div
                key={idx}
                className="px-3.5 py-2.5 flex items-center justify-between text-xs gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {f.type === 'json' ? (
                    <Database className="w-4 h-4 text-amber-500 shrink-0" />
                  ) : (
                    <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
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

        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl text-xs font-medium">
              <button
                onClick={() => setPreviewTab('md')}
                className={`px-2.5 sm:px-3 py-1 rounded-lg transition-all ${
                  previewTab === 'md'
                    ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                    : 'text-slate-600'
                }`}
              >
                📄 表面笔记 (.md)
              </button>
              <button
                onClick={() => setPreviewTab('meta')}
                className={`px-2.5 sm:px-3 py-1 rounded-lg transition-all ${
                  previewTab === 'meta'
                    ? 'bg-white text-amber-700 shadow-sm font-semibold'
                    : 'text-slate-600'
                }`}
              >
                🗄️ 后台元数据 (.json)
              </button>
            </div>

            <button
              onClick={() => {
                const textToCopy =
                  previewTab === 'md'
                    ? generateObsidianDailyNotesMarkdown(memos)
                    : JSON.stringify(generateSidecarMetadata(memos), null, 2);
                navigator.clipboard?.writeText(textToCopy);
                showToast?.('已复制到剪贴板');
              }}
              className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:underline font-medium"
            >
              <Copy className="w-3.5 h-3.5" /> 复制预览内容
            </button>
          </div>

          <pre className="bg-slate-900 text-slate-100 p-4 rounded-xl text-xs font-mono overflow-x-auto max-h-56 leading-relaxed">
            {previewTab === 'md'
              ? generateObsidianDailyNotesMarkdown(memos)
              : JSON.stringify(generateSidecarMetadata(memos), null, 2)}
          </pre>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900 mb-1">数据导出与导入</h3>
        <p className="text-xs text-slate-500 mb-4">
          随时导出纯净版 Obsidian Markdown 笔记，或包含后台复习元数据的完整 JSON 备份包。
        </p>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            onClick={handleExportObsidianMD}
            className="flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            导出 Obsidian (.md)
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
