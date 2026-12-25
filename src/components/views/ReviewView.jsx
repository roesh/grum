import React, { useState, useEffect, useMemo } from 'react';
import { Sparkles, Shuffle } from 'lucide-react';
import FormattedMarkdown from '../FormattedMarkdown.jsx';
import PendingToggle from '../PendingToggle.jsx';
import { extractTags, formatTime } from '../../utils/markdownParser.js';

export default function ReviewView({
  memos,
  tagTree,
  selectedTag,
  onSelectTagFilter,
  onMarkReviewed,
  onTogglePending,
  onToggleTodo,
  showToast
}) {
  const [reviewMode, setReviewMode] = useState('deck'); // 'deck' | 'random' | 'time'
  const [reviewTagFilter, setReviewTagFilter] = useState('ALL');
  const [deckIndex, setDeckIndex] = useState(0);
  const [randomIds, setRandomIds] = useState([]);
  const randomMemos = randomIds.map((id) => memos.find((m) => m.id === id)).filter(Boolean);

  const reviewDeckMemos = useMemo(() => {
    if (reviewTagFilter === 'ALL') return memos;
    if (reviewTagFilter === 'STARRED') return memos.filter((m) => m.starred);
    if (reviewTagFilter === 'PENDING') return memos.filter((m) => m.pending);
    return memos.filter((m) => {
      const tags = extractTags(m.content);
      return tags.some((t) => t === reviewTagFilter || t.startsWith(reviewTagFilter + '/'));
    });
  }, [memos, reviewTagFilter]);

  const shuffleRandomMemos = () => {
    const shuffled = [...memos].sort(() => 0.5 - Math.random());
    setRandomIds(shuffled.slice(0, 3).map((m) => m.id));
  };

  useEffect(() => {
    if (randomMemos.length === 0 && memos.length > 0) {
      shuffleRandomMemos();
    }
  }, [memos]);

  const renderBottomTagBar = (content) => {
    const tags = extractTags(content);
    if (tags.length === 0) return null;
    return (
      <div className="mt-3 pt-2.5 border-t border-slate-100/90 flex items-center gap-1.5 flex-wrap">
        {tags.map((tagValue) => (
          <button
            key={tagValue}
            type="button"
            onClick={() => onSelectTagFilter(tagValue)}
            className={`inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors ${
              selectedTag === tagValue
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
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-600" />
              闪念回顾
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              按标签、随机或按时间重温记过的内容。
            </p>
          </div>

          <div className="inline-flex bg-slate-100 p-1 rounded-xl text-xs font-medium">
            <button
              onClick={() => setReviewMode('deck')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                reviewMode === 'deck'
                  ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                  : 'text-slate-600'
              }`}
            >
              按标签抽卡
            </button>
            <button
              onClick={() => {
                setReviewMode('random');
                shuffleRandomMemos();
              }}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                reviewMode === 'random'
                  ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                  : 'text-slate-600'
              }`}
            >
              随机漫步
            </button>
            <button
              onClick={() => setReviewMode('time')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                reviewMode === 'time'
                  ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                  : 'text-slate-600'
              }`}
            >
              周期回顾
            </button>
          </div>
        </div>

        {reviewMode === 'deck' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500">专题筛选：</span>
              <button
                onClick={() => {
                  setReviewTagFilter('ALL');
                  setDeckIndex(0);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                  reviewTagFilter === 'ALL'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                全部 ({memos.length})
              </button>
              <button
                onClick={() => {
                  setReviewTagFilter('STARRED');
                  setDeckIndex(0);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                  reviewTagFilter === 'STARRED'
                    ? 'bg-amber-500 text-white'
                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
              >
                星标 ({memos.filter((m) => m.starred).length})
              </button>
              <button
                onClick={() => {
                  setReviewTagFilter('PENDING');
                  setDeckIndex(0);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                  reviewTagFilter === 'PENDING'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                待整理 ({memos.filter((m) => m.pending).length})
              </button>
              {tagTree.map((t) => (
                <button
                  key={t.fullTag}
                  onClick={() => {
                    setReviewTagFilter(t.fullTag);
                    setDeckIndex(0);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                    reviewTagFilter === t.fullTag
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  #{t.name} ({t.count})
                </button>
              ))}
            </div>

            {reviewDeckMemos.length > 0 ? (
              <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-5 sm:p-8 flex flex-col justify-between min-h-[240px]">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-4">
                    <span>
                      卡片 {(deckIndex % reviewDeckMemos.length) + 1} / {reviewDeckMemos.length}
                    </span>
                    <span className="flex items-center gap-1">
                      {formatTime(reviewDeckMemos[deckIndex % reviewDeckMemos.length].createdAt)}
                      <PendingToggle
                        pending={reviewDeckMemos[deckIndex % reviewDeckMemos.length].pending}
                        onToggle={() =>
                          onTogglePending(reviewDeckMemos[deckIndex % reviewDeckMemos.length].id)
                        }
                      />
                    </span>
                  </div>
                  <FormattedMarkdown
                    text={reviewDeckMemos[deckIndex % reviewDeckMemos.length].content}
                    onToggleTodo={(i) =>
                      onToggleTodo(reviewDeckMemos[deckIndex % reviewDeckMemos.length].id, i)
                    }
                  />
                  {renderBottomTagBar(reviewDeckMemos[deckIndex % reviewDeckMemos.length].content)}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-6 mt-6 border-t border-slate-200/70">
                  <button
                    onClick={() =>
                      setDeckIndex(
                        (prev) => (prev - 1 + reviewDeckMemos.length) % reviewDeckMemos.length
                      )
                    }
                    className="px-3.5 py-2 rounded-xl text-xs font-medium bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                  >
                    上一张
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        const current = reviewDeckMemos[deckIndex % reviewDeckMemos.length];
                        onMarkReviewed(current.id, 'star');
                        setDeckIndex((prev) => (prev + 1) % reviewDeckMemos.length);
                        showToast?.('已加入星标');
                      }}
                      className="px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"
                    >
                      ⭐ 重点星标
                    </button>
                    <button
                      onClick={() => {
                        const current = reviewDeckMemos[deckIndex % reviewDeckMemos.length];
                        onMarkReviewed(current.id, 'familiar');
                        setDeckIndex((prev) => (prev + 1) % reviewDeckMemos.length);
                      }}
                      className="px-4 sm:px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
                    >
                      ✓ 已温习，下一张
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-xs text-slate-400">该分类下暂无闪念卡片</div>
            )}
          </div>
        )}

        {reviewMode === 'random' && (
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">随机抽取 3 条历史闪念：</span>
              <button
                onClick={shuffleRandomMemos}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
              >
                <Shuffle className="w-3.5 h-3.5" />
                换一批
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3">
              {randomMemos.map((m) => (
                <div key={m.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5 font-mono">
                    {formatTime(m.createdAt)}
                    <PendingToggle pending={m.pending} onToggle={() => onTogglePending(m.id)} />
                  </div>
                  <FormattedMarkdown text={m.content} onToggleTodo={(i) => onToggleTodo(m.id, i)} />
                  {renderBottomTagBar(m.content)}
                </div>
              ))}
            </div>
          </div>
        )}

        {reviewMode === 'time' && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="text-xs text-slate-500">按时间跨度聚合的历史闪念：</div>
            {memos.map((m) => {
              const diffDays = Math.floor(
                (Date.now() - new Date(m.createdAt).getTime()) / (1000 * 60 * 60 * 24)
              );
              const badge =
                diffDays === 0 ? '今天' : diffDays === 1 ? '昨天' : `${diffDays} 天前`;
              return (
                <div key={m.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-mono text-slate-400">
                      {formatTime(m.createdAt)}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        {badge}
                      </span>
                      <PendingToggle pending={m.pending} onToggle={() => onTogglePending(m.id)} />
                    </span>
                  </div>
                  <FormattedMarkdown text={m.content} onToggleTodo={(i) => onToggleTodo(m.id, i)} />
                  {renderBottomTagBar(m.content)}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
