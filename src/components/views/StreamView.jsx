import React, { useState } from 'react';
import { Star, Pin, Edit3, Trash2, ExternalLink } from 'lucide-react';
import BearLiveEditor from '../BearLiveEditor.jsx';
import FormattedMarkdown from '../FormattedMarkdown.jsx';
import BigMouthMascot from '../BigMouthMascot.jsx';
import PendingToggle from '../PendingToggle.jsx';
import { extractTags, stripTagsFromBody, formatTime } from '../../utils/markdownParser.js';

export default function StreamView({
  filteredMemos,
  allUniqueTags,
  selectedTag,
  setSelectedTag,
  selectedDate,
  setSelectedDate,
  searchQuery,
  setSearchQuery,
  pendingOnly,
  setPendingOnly,
  onAddMemo,
  onDeleteMemo,
  onTogglePin,
  onToggleStar,
  onTogglePending,
  onSaveEdit,
  onSimulateDrag
}) {
  const [mainBody, setMainBody] = useState('');
  const [mainTags, setMainTags] = useState([]);
  const [mainAttachments, setMainAttachments] = useState([]);

  const [editingMemoId, setEditingMemoId] = useState(null);
  const [editingBody, setEditingBody] = useState('');
  const [editingTags, setEditingTags] = useState([]);

  const renderBottomTagBar = (content) => {
    const tags = extractTags(content);
    if (tags.length === 0) return null;
    return (
      <div className="mt-3 pt-2.5 border-t border-slate-100/90 flex items-center gap-1.5 flex-wrap">
        {tags.map((tagValue) => (
          <button
            key={tagValue}
            type="button"
            onClick={() => setSelectedTag(tagValue === selectedTag ? null : tagValue)}
            className={`inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors ${selectedTag === tagValue
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-50/90 text-emerald-700 hover:bg-emerald-100/80'
              }`}
          >
            <span className="opacity-60">#</span>
            <span>{tagValue}</span>
          </button>
        ))}
      </div>
    );
  };

  return (
    <>
      {/* 拖拽投喂演示区 */}
      <div className="bg-emerald-50/60 border border-emerald-200/70 rounded-2xl p-3 sm:p-3.5">
        <div className="text-xs font-medium text-emerald-900 mb-2 flex items-center gap-1.5">
          <BigMouthMascot state="idle" size={20} />
          <span>拖拽体验：点右下角按钮弹出桌面小窗，再把文字拖进去</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div
            draggable
            onDragStart={(e) => {
              const text =
                '**Ephemeral** (adj. 短暂的；朝生暮死的)\n- Fashion is by nature ==ephemeral==.';
              e.dataTransfer.setData('text/plain', text);
              e.dataTransfer.setData(
                'text/html',
                `<a href="https://dictionary.cambridge.org/dictionary/english/ephemeral">${text}</a>`
              );
            }}
            className="bg-white hover:bg-emerald-50/40 p-2.5 rounded-xl border border-emerald-200/60 text-xs text-slate-700 cursor-grab active:cursor-grabbing flex items-center justify-between gap-2"
          >
            <div className="truncate">
              <span className="font-semibold text-emerald-700">[拖我试试]</span>{' '}
              "Ephemeral (adj. 短暂的)..."
            </div>
            <button
              onClick={() =>
                onSimulateDrag(
                  '**Ephemeral** (adj. 短暂的；朝生暮死的)\n- Fashion is by nature ==ephemeral==.',
                  '<a href="https://dictionary.cambridge.org/dictionary/english/ephemeral">来源</a>'
                )
              }
              className="shrink-0 px-2 py-1 rounded bg-emerald-100 text-emerald-800 hover:bg-emerald-200 font-medium text-[11px]"
            >
              模拟拖入
            </button>
          </div>

          <div
            draggable
            onDragStart={(e) => {
              const text =
                '好的工具应该像空气一样自然，**需要时召之即来**，不需要时退居幕后。';
              e.dataTransfer.setData('text/plain', text);
            }}
            className="bg-white hover:bg-emerald-50/40 p-2.5 rounded-xl border border-emerald-200/60 text-xs text-slate-700 cursor-grab active:cursor-grabbing flex items-center justify-between gap-2"
          >
            <div className="truncate">
              <span className="font-semibold text-emerald-700">[拖我试试]</span>{' '}
              "好的工具应该像空气一样自然..."
            </div>
            <button
              onClick={() =>
                onSimulateDrag(
                  '好的工具应该像空气一样自然，**需要时召之即来**，不需要时退居幕后。',
                  ''
                )
              }
              className="shrink-0 px-2 py-1 rounded bg-emerald-100 text-emerald-800 hover:bg-emerald-200 font-medium text-[11px]"
            >
              模拟拖入
            </button>
          </div>
        </div>
      </div>

      {/* 主界面 Bear 风格实时 Markdown 编辑器 */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-3.5 sm:p-4 focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/10 transition-all">
        <BearLiveEditor
          bodyValue={mainBody}
          onBodyChange={setMainBody}
          tags={mainTags}
          onTagsChange={setMainTags}
          allTags={allUniqueTags}
          attachments={mainAttachments}
          onAddAttachment={(att) => setMainAttachments((prev) => [...prev, att])}
          onRemoveAttachment={(id) =>
            setMainAttachments((prev) => prev.filter((item) => item.id !== id))
          }
          onSubmit={() => {
            onAddMemo(mainBody, mainTags, '', mainAttachments);
            setMainBody('');
            setMainTags([]);
            setMainAttachments([]);
          }}
          submitLabel="记录"
          placeholder="试着输入 #标签 按空格（标签会自动移到底部标签栏），或输入 **你好** 体验实时渲染..."
          rows={3}
        />
      </div>

      {/* 激活的筛选条件提示 */}
      {(selectedTag || selectedDate || searchQuery || pendingOnly) && (
        <div className="flex items-center justify-between bg-slate-100 px-3.5 py-2 rounded-xl text-xs text-slate-600">
          <div className="flex items-center gap-2 flex-wrap">
            <span>筛选中：</span>
            {pendingOnly && (
              <span className="bg-sky-600 text-white px-2.5 py-0.5 rounded-full font-medium">
                待整理
              </span>
            )}
            {selectedTag && (
              <span className="bg-emerald-600 text-white px-2.5 py-0.5 rounded-full font-medium">
                #{selectedTag}
              </span>
            )}
            {selectedDate && (
              <span className="bg-slate-800 text-white px-2 py-0.5 rounded-md font-medium">
                {selectedDate}
              </span>
            )}
            {searchQuery && (
              <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded-md font-medium">
                "{searchQuery}"
              </span>
            )}
            <span className="text-slate-400">共 {filteredMemos.length} 条</span>
          </div>
          <button
            onClick={() => {
              setSelectedTag(null);
              setSelectedDate(null);
              setSearchQuery('');
              setPendingOnly(false);
            }}
            className="text-emerald-700 font-semibold hover:underline"
          >
            清除筛选
          </button>
        </div>
      )}

      {/* 闪念卡片流 */}
      <div className="space-y-3">
        {filteredMemos.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/70 p-10 text-center">
            <BigMouthMascot state="idle" size={44} />
            <div className="text-sm font-semibold text-slate-700 mt-2">
              {pendingOnly ? '没有待整理的闪念' : '暂无匹配的闪念'}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {pendingOnly
                ? '点卡片右上角的圆圈，可以把随手记的内容标为待整理'
                : '在上方输入框随手记一条，或点右下角按钮弹出桌面小窗'}
            </p>
          </div>
        ) : (
          filteredMemos.map((memo) => {
            const isEditing = editingMemoId === memo.id;
            return (
              <div
                key={memo.id}
                className={`group bg-white rounded-2xl border transition-all p-3.5 sm:p-4 ${memo.pinned
                    ? 'border-emerald-300 bg-emerald-50/10 shadow-sm'
                    : 'border-slate-200/80 hover:border-slate-300 shadow-sm'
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
                    <PendingToggle pending={memo.pending} onToggle={() => onTogglePending(memo.id)} />
                    <button
                      onClick={() => onToggleStar(memo.id)}
                      title="星标"
                      className={`p-1.5 rounded-lg hover:bg-slate-100 ${memo.starred ? 'text-amber-500' : 'text-slate-400'
                        }`}
                    >
                      <Star className="w-3.5 h-3.5" fill={memo.starred ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      onClick={() => onTogglePin(memo.id)}
                      title={memo.pinned ? '取消置顶' : '置顶'}
                      className={`p-1.5 rounded-lg hover:bg-slate-100 ${memo.pinned ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        setEditingMemoId(memo.id);
                        setEditingBody(stripTagsFromBody(memo.content));
                        setEditingTags(extractTags(memo.content));
                      }}
                      title="编辑"
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDeleteMemo(memo.id)}
                      title="删除"
                      className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="space-y-2 mt-2 pt-2 border-t border-slate-100">
                    <BearLiveEditor
                      bodyValue={editingBody}
                      onBodyChange={setEditingBody}
                      tags={editingTags}
                      onTagsChange={setEditingTags}
                      allTags={allUniqueTags}
                      onSubmit={async () => {
                        const ok = await onSaveEdit(memo.id, editingBody, editingTags);
                        if (ok) setEditingMemoId(null);
                      }}
                      submitLabel="保存修改"
                      rows={4}
                      compact
                      autoFocus
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setEditingMemoId(null)}
                        className="text-xs text-slate-400 hover:text-slate-600"
                      >
                        取消编辑
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <FormattedMarkdown text={memo.content} />

                    {memo.attachments && memo.attachments.length > 0 && (
                      <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                        {memo.attachments.map((att) => (
                          <img
                            key={att.id}
                            src={att.url}
                            alt={att.name}
                            className="max-h-44 rounded-xl border border-slate-200 object-cover"
                          />
                        ))}
                      </div>
                    )}

                    {memo.sourceUrl && (
                      <div className="mt-2 flex items-center text-xs text-slate-400">
                        <a
                          href={memo.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-600 hover:underline truncate max-w-md"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">来源: {memo.sourceUrl}</span>
                        </a>
                      </div>
                    )}

                    {renderBottomTagBar(memo.content)}
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
