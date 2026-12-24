import React from 'react';
import { createPortal } from 'react-dom';
import { Check, ExternalLink, Minimize2, X } from 'lucide-react';
import BigMouthMascot from './BigMouthMascot.jsx';
import BearLiveEditor from './BearLiveEditor.jsx';

function QuickNoteEditor({ note, allUniqueTags }) {
  const { draft, patchDraft } = note;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
          <BigMouthMascot state="eating" size={22} />
          大嘴怪快记
        </div>
        <button
          type="button"
          onClick={note.collapse}
          title="收起（草稿会保留）"
          className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <Minimize2 className="w-3.5 h-3.5" />
        </button>
      </div>
      {draft.sourceUrl && (
        <div className="flex items-center justify-between text-[11px] text-emerald-700 bg-emerald-50/70 px-2.5 py-1 rounded-lg">
          <span className="truncate">来源: {draft.sourceUrl}</span>
          <button type="button" title="移除来源" onClick={() => patchDraft({ sourceUrl: '' })}>
            <X className="w-3 h-3 text-slate-400 hover:text-slate-600" />
          </button>
        </div>
      )}
      <BearLiveEditor
        bodyValue={draft.body}
        onBodyChange={(body) => patchDraft({ body })}
        tags={draft.tags}
        onTagsChange={(tags) => patchDraft({ tags })}
        allTags={allUniqueTags}
        attachments={draft.attachments}
        onAddAttachment={(att) => patchDraft((d) => ({ attachments: [...d.attachments, att] }))}
        onRemoveAttachment={(id) =>
          patchDraft((d) => ({ attachments: d.attachments.filter((a) => a.id !== id) }))
        }
        onSubmit={note.save}
        submitLabel="保存"
        placeholder="随手记，支持 Markdown 与 #标签"
        rows={6}
        compact
        autoFocus
      />
    </div>
  );
}

// 桌面小窗收起时的单行状态：可拖入文字、点击展开；有草稿时可直接保存
function CompactBar({ note, draggingOver }) {
  const preview = note.draft.body.trim() || note.draft.tags.map((t) => `#${t}`).join(' ');
  let label = '拖入文字，或点击记录';
  if (note.hasDraft) label = preview || '图片草稿';
  if (draggingOver) label = '松手收下';
  return (
    <div className="h-full flex items-center gap-1.5">
      <button
        type="button"
        onClick={note.expand}
        title="展开编辑"
        className="h-full min-w-0 flex-1 flex items-center gap-2.5 text-left cursor-pointer"
      >
        <BigMouthMascot state={draggingOver ? 'hover' : 'idle'} size={34} />
        <span className={`truncate text-sm ${note.hasDraft ? 'text-slate-800' : 'text-slate-500'}`}>
          {label}
        </span>
      </button>
      {note.hasDraft && (
        <button
          type="button"
          onClick={note.save}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
        >
          <Check className="w-3.5 h-3.5" />
          保存
        </button>
      )}
    </div>
  );
}

// 快记入口：右下角按钮打开桌面小窗；浏览器不支持时改为页内面板
export default function FloatingWidget({ note, allUniqueTags }) {
  const [draggingOver, setDraggingOver] = React.useState(false);
  const { pipWindow, expanded, panelOpen } = note;

  const dropProps = {
    onDragOver: (e) => {
      e.preventDefault();
      setDraggingOver(true);
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setDraggingOver(false);
    }
  };
  const readDrop = (e) => {
    e.preventDefault();
    setDraggingOver(false);
    return note.ingest(e.dataTransfer.getData('text/plain'), e.dataTransfer.getData('text/html'));
  };

  return (
    <>
      <div className="fixed bottom-16 md:bottom-5 right-3 sm:right-5 z-40 flex flex-col items-end gap-2">
        {panelOpen && (
          <div className="w-[calc(100vw-24px)] max-w-sm bg-white rounded-2xl border border-emerald-300 shadow-2xl p-3.5 animate-fade-in">
            <QuickNoteEditor note={note} allUniqueTags={allUniqueTags} />
          </div>
        )}
        {!panelOpen && (
          <button
            type="button"
            onClick={note.toggleWindow}
            {...dropProps}
            onDrop={(e) => {
              if (readDrop(e) && !pipWindow) note.setPanelOpen(true);
            }}
            title={pipWindow ? '关闭桌面小窗' : '弹出桌面小窗'}
            aria-label={pipWindow ? '关闭桌面小窗' : '弹出桌面小窗'}
            className={`w-11 h-11 rounded-xl border shadow-lg flex items-center justify-center transition-colors ${
              pipWindow || draggingOver
                ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-white border-slate-200 text-emerald-700 hover:border-emerald-400 hover:bg-emerald-50'
            }`}
          >
            <ExternalLink className="w-5 h-5" />
          </button>
        )}
      </div>
      {pipWindow &&
        createPortal(
          <div
            {...dropProps}
            onDrop={(e) => {
              if (readDrop(e)) note.expand();
            }}
            className={`h-screen overflow-y-auto ${expanded ? 'p-3' : 'px-2.5'} ${
              draggingOver ? 'bg-emerald-50' : 'bg-white'
            }`}
          >
            {expanded ? (
              <QuickNoteEditor note={note} allUniqueTags={allUniqueTags} />
            ) : (
              <CompactBar note={note} draggingOver={draggingOver} />
            )}
          </div>,
          pipWindow.document.body
        )}
    </>
  );
}
