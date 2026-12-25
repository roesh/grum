import React from 'react';
import { parseMarkdownLines, stripTagsFromBody, tokenizeInlineMarkdown } from '../utils/markdownParser.js';
import { HEADING_CLASSES, INLINE_STYLES, LINK_CLASS, TODO_DONE_CLASS } from './editor/editableDom.js';

const HEADING_TAGS = { 1: 'h2', 2: 'h3', 3: 'h4' };

function renderInline(line) {
  return tokenizeInlineMarkdown(line).map((tok, idx) => {
    if (tok.type === 'text') return <React.Fragment key={idx}>{tok.content}</React.Fragment>;
    if (tok.type === 'link') {
      return (
        <a key={idx} href={tok.href} target="_blank" rel="noreferrer" className={`${LINK_CLASS} hover:text-emerald-700 break-all`}>
          {tok.label || tok.href}
        </a>
      );
    }
    const { tag: Tag, className } = INLINE_STYLES[tok.type];
    return <Tag key={idx} className={className}>{tok.type === 'code' ? tok.content : renderInline(tok.content)}</Tag>;
  });
}

function renderTable(items, idx) {
  const { aligns } = items[0];
  const rows = items.filter((r) => r.role !== 'rule');
  return (
    <div key={idx} className="overflow-x-auto my-1">
      <table className="text-left border-collapse">
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className={row.role === 'header' ? 'bg-slate-50 font-semibold text-slate-900' : ''}>
              {aligns.map((textAlign, c) => {
                const Cell = row.role === 'header' ? 'th' : 'td';
                return (
                  <Cell key={c} style={{ textAlign }} className="border border-slate-200 px-2.5 py-1">
                    {renderInline(row.cells[c] || '')}
                  </Cell>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderListItem({ kind, num, indent, content, checked, todoIndex }, idx, onToggleTodo) {
  const isTodo = kind === 'todo';
  return (
    <li
      key={idx}
      className="flex items-baseline gap-2 leading-relaxed"
      style={{ paddingLeft: `${Math.min(indent.length, 8) * 0.5}em` }}
    >
      {isTodo ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          aria-label={content || '待办'}
          disabled={!onToggleTodo}
          onClick={() => onToggleTodo(todoIndex)}
          className="md-checkbox shrink-0 self-start mt-1"
        />
      ) : (
        <span className="text-emerald-600 font-semibold tabular-nums shrink-0 select-none">
          {kind === 'ol' ? `${num}.` : '•'}
        </span>
      )}
      <span className={`min-w-0 flex-1 break-words ${isTodo && checked ? TODO_DONE_CLASS : ''}`}>{renderInline(content)}</span>
    </li>
  );
}

// 卡片展示态的轻量 Markdown 渲染器：与编辑器共用词法与样式，支持标题、列表、待办、引用、代码块、表格、分隔线与行内样式
export default function FormattedMarkdown({ text, onToggleTodo }) {
  const cleanText = stripTagsFromBody(text);
  if (!cleanText) {
    return <p className="text-slate-400 italic text-xs">（仅标签卡片）</p>;
  }

  // 将连续的列表行、引用行归为一组；空行转为一段间距
  const groups = [];
  let todoCount = 0;
  parseMarkdownLines(cleanText).forEach((line) => {
    if (line.kind === 'fence') {
      if (line.isOpen) groups.push({ type: 'code', items: [] });
      return;
    }
    const isEmptyMarker = line.marker && !['quote', 'todo'].includes(line.kind) && !line.content.trim();
    const kind = isEmptyMarker ? 'paragraph' : line.kind;
    const type = ['ul', 'ol', 'todo'].includes(kind) ? 'list' : kind;
    if (kind === 'todo') line.todoIndex = todoCount++;
    const item = isEmptyMarker ? { ...line, content: line.raw } : line;
    const prev = groups[groups.length - 1];
    if (prev?.type === type && (['list', 'quote', 'blank', 'code'].includes(type) || (type === 'table' && line.role !== 'header'))) prev.items.push(item);
    else groups.push({ type, items: [item] });
  });

  const elements = groups.map(({ type, items }, idx) => {
    const [first] = items;
    if (type === 'blank') return <div key={idx} className="h-1.5" aria-hidden="true" />;
    if (type === 'code') {
      return (
        <pre key={idx} className="my-1 p-3 rounded-lg bg-slate-100 text-slate-700 font-mono text-[12.5px] leading-relaxed overflow-x-auto">
          {items.map((l) => l.raw).join('\n')}
        </pre>
      );
    }
    if (type === 'table') return renderTable(items, idx);
    if (type === 'hr') return <hr key={idx} className="border-0 border-t border-slate-200 my-2" />;
    if (type === 'list') return <ul key={idx} className="list-none pl-0 space-y-1">{items.map((item, i) => renderListItem(item, i, onToggleTodo))}</ul>;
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
