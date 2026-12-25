import React from 'react';
import LiveEditor from '../LiveEditor.jsx';
import GrumMascot from '../GrumMascot.jsx';
import IncrementalList from '../IncrementalList.jsx';
import MemoCard from '../MemoCard.jsx';
import { useDraft } from '../../hooks/useDraft.js';

const EMPTY_DRAFT = { body: '', tags: [], attachments: [] };

// 主录入框单独成组件：打字时只更新自己，不牵动下方的卡片
function Composer({ drafts, allTags, onAddMemo }) {
  const [draft, patchDraft] = useDraft(drafts, 'new', () => EMPTY_DRAFT);
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-3.5 sm:p-4 focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/10 transition-all">
      <LiveEditor
        bodyValue={draft.body}
        onBodyChange={(body) => patchDraft({ body })}
        tags={draft.tags}
        onTagsChange={(tags) => patchDraft({ tags })}
        allTags={allTags}
        attachments={draft.attachments}
        onAddAttachment={(att) => patchDraft((d) => ({ attachments: [...d.attachments, att] }))}
        onRemoveAttachment={(id) => patchDraft((d) => ({ attachments: d.attachments.filter((a) => a.id !== id) }))}
        onSubmit={() => {
          onAddMemo(draft.body, draft.tags, '', draft.attachments);
          patchDraft(EMPTY_DRAFT);
        }}
        submitLabel="记录"
        placeholder="记点什么，支持 Markdown 与 #标签"
        rows={3}
      />
    </div>
  );
}

function StreamView({
  filteredMemos,
  allUniqueTags,
  selectedTag,
  setSelectedTag,
  onSelectTag,
  selectedDate,
  setSelectedDate,
  searchQuery,
  setSearchQuery,
  pendingOnly,
  setPendingOnly,
  drafts,
  actions,
  focusId,
  onFocused
}) {
  const isFiltering = Boolean(selectedTag || selectedDate || searchQuery || pendingOnly);

  return (
    <>
      <Composer drafts={drafts} allTags={allUniqueTags} onAddMemo={actions.addMemo} />

      {/* 激活的筛选条件提示 */}
      {isFiltering && (
        <div className="flex items-center justify-between bg-slate-100 px-3.5 py-2 rounded-xl text-xs text-slate-600">
          <div className="flex items-center gap-2 flex-wrap">
            <span>筛选中：</span>
            {pendingOnly && (
              <span className="bg-emerald-600 text-white px-2.5 py-0.5 rounded-full font-medium">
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

      {filteredMemos.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/70 p-10 text-center">
          <GrumMascot state="idle" size={44} />
          <div className="text-sm font-semibold text-slate-700 mt-2">
            {pendingOnly ? '没有待整理的闪念' : isFiltering ? '暂无匹配的闪念' : '还没有闪念'}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {pendingOnly
              ? '点卡片右上角的圆圈，可以把随手记的内容标为待整理'
              : '在上方输入框随手记一条，或点右下角按钮弹出桌面小窗'}
          </p>
        </div>
      ) : (
        <IncrementalList
          items={filteredMemos}
          resetKey={[selectedTag, selectedDate, searchQuery, pendingOnly].join('|')}
          focusId={focusId}
          onFocused={onFocused}
          renderItem={(memo) => (
            <MemoCard
              key={memo.id}
              memo={memo}
              drafts={drafts}
              allTags={allUniqueTags}
              selectedTag={selectedTag}
              onSelectTag={onSelectTag}
              actions={actions}
            />
          )}
        />
      )}
    </>
  );
}

export default React.memo(StreamView);
