import React from 'react';
import { Minimize2 } from 'lucide-react';
import BigMouthMascot from './BigMouthMascot.jsx';
import BearLiveEditor from './BearLiveEditor.jsx';
import { extractTags, stripTagsFromBody } from '../utils/markdownParser.js';

export default function FloatingWidget({
  visible,
  expanded,
  setExpanded,
  draggingOver,
  setDraggingOver,
  widgetBody,
  setWidgetBody,
  widgetTags,
  setWidgetTags,
  widgetSourceUrl,
  setWidgetSourceUrl,
  widgetAttachments,
  setWidgetAttachments,
  allUniqueTags,
  onSave
}) {
  if (!visible) return null;

  const handleDropIntoBigMouth = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingOver(false);

    const droppedText = e.dataTransfer.getData('text/plain') || '';
    const droppedHtml = e.dataTransfer.getData('text/html') || '';

    let detectedUrl = '';
    if (droppedHtml) {
      const hrefMatch = droppedHtml.match(/href=["'](https?:\/\/[^"']+)["']/i);
      if (hrefMatch) detectedUrl = hrefMatch[1];
    }

    const existingTags = extractTags(droppedText);
    const cleanBody = stripTagsFromBody(droppedText);

    let finalTags = existingTags;
    if (finalTags.length === 0) {
      if (cleanBody && /^[A-Za-z0-9\s.,!?;:'"—()-]+$/.test(cleanBody)) {
        finalTags = ['语言学习/英语'];
      } else if (/[\u3040-\u30ff]/.test(cleanBody)) {
        finalTags = ['语言学习/日语'];
      }
    }

    setWidgetBody(cleanBody);
    setWidgetTags(finalTags);
    setWidgetSourceUrl(detectedUrl);
    setExpanded(true);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!draggingOver) setDraggingOver(true);
      }}
      onDragLeave={() => setDraggingOver(false)}
      onDrop={handleDropIntoBigMouth}
      className={`fixed bottom-14 md:bottom-5 right-3 sm:right-5 z-40 transition-all duration-300 ${
        expanded ? 'w-[calc(100vw-24px)] sm:w-80 max-w-sm' : 'w-44 sm:w-48'
      }`}
    >
      {!expanded ? (
        <div
          onClick={() => setExpanded(true)}
          className={`group rounded-2xl p-2.5 sm:p-3 border-2 shadow-xl backdrop-blur cursor-pointer flex items-center gap-2.5 sm:gap-3 transition-all ${
            draggingOver
              ? 'bg-emerald-50 border-emerald-500 scale-110 ring-4 ring-emerald-500/20'
              : 'bg-white/95 border-emerald-200 hover:border-emerald-400 hover:shadow-2xl'
          }`}
        >
          <BigMouthMascot state={draggingOver ? 'hover' : 'idle'} size={46} />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-slate-800 group-hover:text-emerald-700">
              {draggingOver ? '松手喂给我！' : '大嘴怪快记'}
            </div>
            <div className="text-[11px] text-slate-400 leading-tight mt-0.5 truncate">
              {draggingOver ? '自动展开编辑框...' : '拖入文字 或 点击快记'}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border-2 border-emerald-500 shadow-2xl overflow-visible animate-fade-in">
          <div className="bg-emerald-600 text-white px-3.5 py-2.5 flex items-center justify-between rounded-t-[14px]">
            <div className="flex items-center gap-2">
              <BigMouthMascot state="eating" size={26} />
              <div className="text-xs font-bold">大嘴怪快记窗</div>
            </div>
            <button
              onClick={() => setExpanded(false)}
              title="收起"
              className="p-1 rounded-lg hover:bg-emerald-700 text-emerald-100 hover:text-white"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3.5 space-y-2">
            {widgetSourceUrl && (
              <div className="flex items-center justify-between text-[11px] text-emerald-700 bg-emerald-50/70 px-2.5 py-1 rounded-lg">
                <span className="truncate">🔗 来源: {widgetSourceUrl}</span>
                <button
                  onClick={() => setWidgetSourceUrl('')}
                  className="text-slate-400 hover:text-slate-600 ml-2"
                >
                  ×
                </button>
              </div>
            )}

            <BearLiveEditor
              bodyValue={widgetBody}
              onBodyChange={setWidgetBody}
              tags={widgetTags}
              onTagsChange={setWidgetTags}
              allTags={allUniqueTags}
              attachments={widgetAttachments}
              onAddAttachment={(att) => setWidgetAttachments((prev) => [...prev, att])}
              onRemoveAttachment={(id) =>
                setWidgetAttachments((prev) => prev.filter((item) => item.id !== id))
              }
              onSubmit={onSave}
              submitLabel="保存"
              placeholder="拖入网页句子或直接记录（输入 #标签 按空格自动移入下方标签栏）..."
              rows={4}
              compact
              autoFocus
            />
          </div>
        </div>
      )}
    </div>
  );
}
