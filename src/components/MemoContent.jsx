import React from 'react';
import { ExternalLink } from 'lucide-react';
import FormattedMarkdown from './FormattedMarkdown.jsx';
import { extractTags, stripTagsFromBody } from '../utils/markdownParser.js';

// 闪念的展示内容：正文、图片、来源与底部标签，时间流与回顾共用
export default function MemoContent({ memo, selectedTag, onSelectTag, onToggleTodo }) {
  const tags = extractTags(memo.content);
  const images = memo.attachments || [];
  const hasBody = Boolean(stripTagsFromBody(memo.content));
  return (
    <>
      {(hasBody || images.length === 0) && (
        <FormattedMarkdown text={memo.content} onToggleTodo={(i) => onToggleTodo(memo.id, i)} />
      )}

      {images.length > 0 && (
        <div className="mt-2.5 flex items-center gap-2 flex-wrap">
          {images.map((att) => (
            <img
              key={att.id}
              src={att.url}
              alt={att.name}
              decoding="async"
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

      {tags.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-slate-100/90 flex items-center gap-1.5 flex-wrap">
          {tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onSelectTag(tag)}
              className={`inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors ${
                selectedTag === tag
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50/90 text-emerald-700 hover:bg-emerald-100/80'
              }`}
            >
              <span className="opacity-60">#</span>
              <span>{tag}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
