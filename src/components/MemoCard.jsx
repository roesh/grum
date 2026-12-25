import React, { useState } from 'react';
import { Star, Pin, Edit3, Trash2 } from 'lucide-react';
import LiveEditor from './LiveEditor.jsx';
import MemoContent from './MemoContent.jsx';
import PendingToggle from './PendingToggle.jsx';
import { useDraft } from '../hooks/useDraft.js';
import { extractTags, formatTime, stripTagsFromBody } from '../utils/markdownParser.js';

function MemoEditor({ memo, drafts, allTags, onSave, onClose }) {
  const [isRestored] = useState(() => drafts.has(memo.id));
  const [draft, patchDraft] = useDraft(drafts, memo.id, () => ({
    body: stripTagsFromBody(memo.content),
    tags: extractTags(memo.content),
    attachments: memo.attachments || []
  }));
  return (
    <div className="space-y-2 mt-2 pt-2 border-t border-slate-100">
      <LiveEditor
        bodyValue={draft.body}
        onBodyChange={(body) => patchDraft({ body })}
        tags={draft.tags}
        onTagsChange={(tags) => patchDraft({ tags })}
        allTags={allTags}
        attachments={draft.attachments}
        onAddAttachment={(att) => patchDraft((d) => ({ attachments: [...d.attachments, att] }))}
        onRemoveAttachment={(id) => patchDraft((d) => ({ attachments: d.attachments.filter((a) => a.id !== id) }))}
        onSubmit={async () => {
          if (await onSave(memo.id, draft.body, draft.tags, draft.attachments)) onClose();
        }}
        submitLabel="保存修改"
        rows={4}
        compact
        autoFocus={!isRestored}
      />
      <div className="flex justify-end">
        <button type="button" onClick={onClose} className="text-xs text-slate-400 hover:text-slate-600">
          取消编辑
        </button>
      </div>
    </div>
  );
}

// 时间流中的一张卡片。用 memo 包裹：其他卡片或输入框变化时不重新渲染，因此传入的函数必须保持不变
function MemoCard({ memo, drafts, allTags, selectedTag, onSelectTag, actions }) {
  const [isEditing, setIsEditing] = useState(() => drafts.has(memo.id));
  const closeEditor = () => {
    drafts.delete(memo.id);
    setIsEditing(false);
  };
  return (
    <div
      className={`group bg-surface rounded-2xl border transition-colors p-3.5 sm:p-4 shadow-sm ${
        memo.pinned ? 'border-emerald-300 bg-emerald-50/10' : 'border-slate-200/80 hover:border-slate-300'
      }`}
    >
      <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
        <div className="flex items-center gap-2">
          <span className="font-mono">{formatTime(memo.createdAt)}</span>
          {memo.pinned && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-medium">
              置顶
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 opacity-85 sm:opacity-75 group-hover:opacity-100 transition-opacity">
          <PendingToggle pending={memo.pending} onToggle={() => actions.togglePendingMemo(memo.id)} />
          <button
            onClick={() => actions.toggleStarMemo(memo.id)}
            title="星标"
            className={`p-1.5 rounded-lg hover:bg-slate-100 ${memo.starred ? 'text-amber-500' : 'text-slate-400'}`}
          >
            <Star className="w-3.5 h-3.5" fill={memo.starred ? 'currentColor' : 'none'} />
          </button>
          <button
            onClick={() => actions.togglePinMemo(memo.id)}
            title={memo.pinned ? '取消置顶' : '置顶'}
            className={`p-1.5 rounded-lg hover:bg-slate-100 ${memo.pinned ? 'text-emerald-600' : 'text-slate-400'}`}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setIsEditing(true)}
            title="编辑"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => actions.deleteMemo(memo.id)}
            title="删除"
            className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {isEditing ? (
        <MemoEditor memo={memo} drafts={drafts} allTags={allTags} onSave={actions.saveEditMemo} onClose={closeEditor} />
      ) : (
        <MemoContent memo={memo} selectedTag={selectedTag} onSelectTag={onSelectTag} onToggleTodo={actions.toggleTodo} />
      )}
    </div>
  );
}

export default React.memo(MemoCard);
