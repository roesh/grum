import React from 'react';
import { Bot, Copy } from 'lucide-react';
import { AI_PROMPT } from '../utils/aiInbox.js';

// 同步页的 AI 协作说明：解释收件箱流程，并提供可直接粘贴给 AI 的指令
export default function AiInboxPanel({ pendingCount, isConnected, showToast }) {
  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_PROMPT);
      showToast?.('指令已复制，在同步文件夹中打开 AI 工具后粘贴即可');
    } catch (err) {
      showToast?.('复制失败，请手动选择文字复制', 'error');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Bot className="w-4 h-4 text-sky-600" />
            让 AI 帮忙整理
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            {isConnected ? `AI-Inbox 中有 ${pendingCount} 条待整理闪念。` : '连接本地文件夹后可用。'}
          </p>
        </div>
        <button
          type="button"
          onClick={copyPrompt}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-semibold"
        >
          <Copy className="w-3.5 h-3.5" />
          复制 AI 指令
        </button>
      </div>
      <ol className="text-xs text-slate-600 leading-relaxed list-decimal pl-4 space-y-1">
        <li>在卡片右上角点圆圈标为待整理，它会在同步文件夹的 <code>AI-Inbox/</code> 中生成一个 .md 文件。</li>
        <li>用 Claude Code 等能读写本地文件的 AI 工具打开同步文件夹，粘贴上面的指令。也可以设为定时任务。</li>
        <li>AI 改好并标记完成后，本页面会在几秒内收回内容。页面没开时，下次连接文件夹后收回。</li>
      </ol>
      <p className="text-xs text-slate-500 leading-relaxed">
        AI 也可以在 <code>AI-Inbox/</code> 里新建 .md 来添加闪念。整理规则写在其中的 <code>AGENTS.md</code>，可以按你的习惯修改。
      </p>
      <pre className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-xs text-slate-700 whitespace-pre-wrap">{AI_PROMPT}</pre>
    </div>
  );
}
