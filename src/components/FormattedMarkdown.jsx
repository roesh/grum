import React from 'react';
import { stripTagsFromBody } from '../utils/markdownParser.js';

// 卡片展示态的轻量 Markdown 渲染器（支持加粗、斜体、高亮 ==text==、删除线、行内代码、无序/有序列表、引用）
export default function FormattedMarkdown({ text }) {
  const cleanText = stripTagsFromBody(text);
  if (!cleanText) {
    return <p className="text-slate-400 italic text-xs">（仅标签卡片）</p>;
  }

  const renderInline = (lineStr) => {
    const tokenRegex = /(\*{2}[^*]+\*{2}|==[^=]+==|~~[^~]+~~|`[^`]+`|\*[^*\s][^*]*\*)/g;
    const parts = lineStr.split(tokenRegex);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={idx} className="font-semibold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('==') && part.endsWith('==') && part.length > 4) {
        return (
          <mark key={idx} className="bg-amber-200/80 text-slate-900 px-1 rounded">
            {part.slice(2, -2)}
          </mark>
        );
      }
      if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
        return (
          <del key={idx} className="text-slate-400 line-through">
            {part.slice(2, -2)}
          </del>
        );
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return (
          <code
            key={idx}
            className="bg-slate-100 text-emerald-700 px-1.5 py-0.5 rounded text-xs font-mono"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return (
          <em key={idx} className="italic text-slate-800">
            {part.slice(1, -1)}
          </em>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const lines = cleanText.split('\n');
  const elements = [];
  let listType = null;
  let listItems = [];

  const flushList = (keyPrefix) => {
    if (!listType || listItems.length === 0) return;
    if (listType === 'ul') {
      elements.push(
        <ul key={`ul-${keyPrefix}`} className="list-disc list-inside space-y-1 my-1 text-slate-700">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
    } else if (listType === 'ol') {
      elements.push(
        <ol key={`ol-${keyPrefix}`} className="list-decimal list-inside space-y-1 my-1 text-slate-700">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>
      );
    }
    listType = null;
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    const ulMatch = line.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (listType !== 'ul') flushList(idx);
      listType = 'ul';
      listItems.push(ulMatch[1]);
      return;
    }

    const olMatch = line.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listType !== 'ol') flushList(idx);
      listType = 'ol';
      listItems.push(olMatch[1]);
      return;
    }

    flushList(idx);

    if (line.startsWith('>')) {
      const quoteText = line.replace(/^>\s*/, '');
      elements.push(
        <blockquote
          key={`q-${idx}`}
          className="border-l-3 border-emerald-400 pl-3 py-0.5 my-1.5 text-slate-600 italic bg-slate-50/70 rounded-r-lg"
        >
          {renderInline(quoteText)}
        </blockquote>
      );
      return;
    }

    if (line.startsWith('### ')) {
      elements.push(
        <h4 key={`h3-${idx}`} className="font-bold text-slate-900 text-base mt-1">
          {renderInline(line.slice(4))}
        </h4>
      );
      return;
    }

    elements.push(
      <p key={`p-${idx}`} className="leading-relaxed text-slate-700">
        {renderInline(line)}
      </p>
    );
  });

  flushList('end');

  return <div className="space-y-1.5 text-sm">{elements}</div>;
}
