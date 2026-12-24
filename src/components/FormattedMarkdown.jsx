import React from 'react';
import { parseMarkdownLine, stripTagsFromBody, tokenizeInlineMarkdown } from '../utils/markdownParser.js';
import { HEADING_CLASSES, INLINE_STYLES } from './editor/editableDom.js';

const HEADING_TAGS = { 1: 'h2', 2: 'h3', 3: 'h4' };

function renderInline(line) {
  return tokenizeInlineMarkdown(line).map((tok, idx) => {
    if (tok.type === 'text') return <React.Fragment key={idx}>{tok.content}</React.Fragment>;
    const { tag: Tag, className } = INLINE_STYLES[tok.type];
    return <Tag key={idx} className={className}>{tok.content}</Tag>;
  });
}

function renderListItem({ kind, num, indent, content }, idx) {
  return (
    <li
      key={idx}
      className="flex items-baseline gap-2 leading-relaxed"
      style={{ paddingLeft: `${Math.min(indent.length, 8) * 0.5}em` }}
    >
      <span className="text-emerald-600 font-semibold tabular-nums shrink-0 select-none">
        {kind === 'ol' ? `${num}.` : '•'}
      </span>
      <span className="min-w-0 flex-1 break-words">{renderInline(content)}</span>
    </li>
  );
}

// 卡片展示态的轻量 Markdown 渲染器：与编辑器共用词法与样式，支持标题、列表、引用、分隔线与行内样式
export default function FormattedMarkdown({ text }) {
  const cleanText = stripTagsFromBody(text);
  if (!cleanText) {
    return <p className="text-slate-400 italic text-xs">（仅标签卡片）</p>;
  }

  // 将连续的列表行、引用行归为一组；空行转为一段间距
  const groups = [];
  cleanText.split('\n').forEach((rawLine) => {
    const line = parseMarkdownLine(rawLine);
    const isEmptyMarker = line.marker && line.kind !== 'quote' && !line.content.trim();
    const kind = isEmptyMarker ? 'paragraph' : line.kind;
    const type = kind === 'ul' || kind === 'ol' ? 'list' : kind;
    const item = isEmptyMarker ? { ...line, content: rawLine } : line;
    const prev = groups[groups.length - 1];
    if (prev?.type === type && ['list', 'quote', 'blank'].includes(type)) prev.items.push(item);
    else groups.push({ type, items: [item] });
  });

  const elements = groups.map(({ type, items }, idx) => {
    const [first] = items;
    if (type === 'blank') return <div key={idx} className="h-1.5" aria-hidden="true" />;
    if (type === 'hr') return <hr key={idx} className="border-0 border-t border-slate-200 my-2" />;
    if (type === 'list') return <ul key={idx} className="list-none pl-0 space-y-1">{items.map(renderListItem)}</ul>;
    if (type === 'quote') {
      return (
        <blockquote
          key={idx}
          className="border-l-3 border-emerald-400 bg-emerald-50/40 pl-3 pr-2 py-1 my-1 rounded-r-lg text-slate-600 italic space-y-0.5"
        >
          {items.map((q, i) => (
            <p key={i} className="leading-relaxed break-words">{q.content ? renderInline(q.content) : '\u00A0'}</p>
          ))}
        </blockquote>
      );
    }
    if (type === 'heading') {
      const Tag = HEADING_TAGS[first.level];
      return <Tag key={idx} className={HEADING_CLASSES[first.level]}>{renderInline(first.content)}</Tag>;
    }
    return <p key={idx} className="leading-relaxed break-words">{renderInline(first.content)}</p>;
  });

  return <div className="space-y-1 text-sm text-slate-700">{elements}</div>;
}
