import React, { useState, useEffect, useRef } from 'react';
import {
  Hash,
  Image as ImageIcon,
  List,
  ListOrdered,
  Bold,
  Italic,
  Highlighter,
  Strikethrough,
  Code,
  Quote,
  CornerDownLeft,
  Check,
  X
} from 'lucide-react';

// Bear 熊掌记风格：实时编辑器内的单行语法高亮与符号淡化渲染
function renderBearLiveTokens(text) {
  if (!text) return null;
  const lines = text.split('\n');

  const renderInlineTokens = (lineStr) => {
    const tokenRegex =
      /(\*{2}[^*\n]+\*{2}|==[^=\n]+==|~~[^~\n]+~~|`[^`\n]+`|\*[^*\s\n][^*\n]*\*|(?<=^|\s)#[^\s#.,!?;:"'()[\]{}]*)/g;
    const parts = lineStr.split(tokenRegex);

    return parts.map((part, i) => {
      if (!part) return null;

      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return <span key={i}><span className="text-slate-300 font-normal">**</span><strong className="font-bold text-slate-900">{part.slice(2, -2)}</strong><span className="text-slate-300 font-normal">**</span></span>;
      }
      if (part.startsWith('==') && part.endsWith('==') && part.length > 4) {
        return <span key={i}><span className="text-slate-300">==</span><mark className="bg-amber-200/80 text-slate-900 rounded-sm">{part.slice(2, -2)}</mark><span className="text-slate-300">==</span></span>;
      }
      if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
        return <span key={i}><span className="text-slate-300">~~</span><del className="text-slate-400 line-through">{part.slice(2, -2)}</del><span className="text-slate-300">~~</span></span>;
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return <span key={i} className="bg-slate-100 rounded-sm"><span className="text-slate-300">`</span><span className="text-emerald-700">{part.slice(1, -1)}</span><span className="text-slate-300">`</span></span>;
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return <span key={i}><span className="text-slate-300">*</span><em className="italic text-slate-800">{part.slice(1, -1)}</em><span className="text-slate-300">*</span></span>;
      }
      if (part.startsWith('#')) {
        return <span key={i} className="text-emerald-600 font-medium bg-emerald-50/90 rounded-sm"><span className="text-emerald-400">#</span>{part.slice(1)}</span>;
      }

      return <span key={i}>{part}</span>;
    });
  };

  return lines.map((line, lineIdx) => {
    let lineNode = null;

    const ulMatch = line.match(/^(\s*[-*]\s+)(.*)$/);
    const olMatch = line.match(/^(\s*\d+\.\s+)(.*)$/);
    const quoteMatch = line.match(/^(\s*>\s*)(.*)$/);
    const headingMatch = line.match(/^(\s*#{1,3}\s+)(.*)$/);

    if (ulMatch) {
      lineNode = (
        <>
          <span className="text-emerald-500 font-bold">{ulMatch[1]}</span>
          {renderInlineTokens(ulMatch[2])}
        </>
      );
    } else if (olMatch) {
      lineNode = (
        <>
          <span className="text-emerald-600 font-semibold">{olMatch[1]}</span>
          {renderInlineTokens(olMatch[2])}
        </>
      );
    } else if (quoteMatch) {
      lineNode = (
        <span className="text-slate-600 italic bg-emerald-50/40 rounded px-0.5">
          <span className="text-emerald-500 font-bold not-italic">{quoteMatch[1]}</span>
          {renderInlineTokens(quoteMatch[2])}
        </span>
      );
    } else if (headingMatch) {
      lineNode = (
        <span className="font-bold text-slate-900">
          <span className="text-slate-300 font-normal">{headingMatch[1]}</span>
          {renderInlineTokens(headingMatch[2])}
        </span>
      );
    } else {
      lineNode = renderInlineTokens(line);
    }

    return (
      <React.Fragment key={lineIdx}>
        {lineNode}
        {lineIdx < lines.length - 1 ? '\n' : ''}
      </React.Fragment>
    );
  });
}

// Bear 熊掌记风格实时 Markdown 编辑器 + 标签确认后自动移至底部托盘 + 划词悬浮工具栏
export default function BearLiveEditor({
  bodyValue,
  onBodyChange,
  tags = [],
  onTagsChange,
  allTags = [],
  attachments = [],
  onAddAttachment,
  onRemoveAttachment,
  onSubmit,
  submitLabel = '记录',
  placeholder = '现在的想法是...（输入 #标签 按空格或从菜单选择后，标签会自动归入底部标签栏）',
  rows = 3,
  compact = false,
  autoFocus = false
}) {
  const containerRef = useRef(null);
  const textareaRef = useRef(null);
  const backdropRef = useRef(null);
  const imageInputRef = useRef(null);
  const isComposingRef = useRef(false);

  const [showTagMenu, setShowTagMenu] = useState(false);
  const [showFormatMenu, setShowFormatMenu] = useState(false);
  const [selectionBubble, setSelectionBubble] = useState(null);
  const [customTagInput, setCustomTagInput] = useState('');
  const [editingTagIdx, setEditingTagIdx] = useState(null);
  const [editingTagVal, setEditingTagVal] = useState('');

  const historyRef = useRef([bodyValue]);
  const historyIdxRef = useRef(0);
  const isUndoingRef = useRef(false);

  const pushHistory = (val) => {
    if (isUndoingRef.current) return;
    const hist = historyRef.current.slice(0, historyIdxRef.current + 1);
    if (hist[hist.length - 1] === val) return;
    hist.push(val);
    if (hist.length > 40) hist.shift();
    historyRef.current = hist;
    historyIdxRef.current = hist.length - 1;
  };
  const handleUndo = () => {
    if (historyIdxRef.current > 0) {
      isUndoingRef.current = true;
      historyIdxRef.current--;
      onBodyChange(historyRef.current[historyIdxRef.current]);
      setTimeout(() => { isUndoingRef.current = false; }, 0);
    }
  };
  const handleRedo = () => {
    if (historyIdxRef.current < historyRef.current.length - 1) {
      isUndoingRef.current = true;
      historyIdxRef.current++;
      onBodyChange(historyRef.current[historyIdxRef.current]);
      setTimeout(() => { isUndoingRef.current = false; }, 0);
    }
  };

  useEffect(() => {
    if (autoFocus && textareaRef.current) {
      textareaRef.current.focus();
      const len = textareaRef.current.value.length;
      textareaRef.current.setSelectionRange(len, len);
    }
  }, [autoFocus]);

  const commitTagEdit = () => {
    if (editingTagIdx === null) return;
    const clean = editingTagVal.replace(/^#+/, '').trim();
    if (!clean) onTagsChange?.(tags.filter((_, i) => i !== editingTagIdx));
    else { const next = [...tags]; next[editingTagIdx] = clean; onTagsChange?.(next); }
    setEditingTagIdx(null);
    setEditingTagVal('');
  };

  // 点击外部区域时自动关闭弹出菜单与划词气泡
  useEffect(() => {
    const handleOutsideMouseDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setShowTagMenu(false);
        setShowFormatMenu(false);
        setSelectionBubble(null);
        if (editingTagIdx !== null) commitTagEdit();
      }
    };
    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => document.removeEventListener('mousedown', handleOutsideMouseDown);
  }, [editingTagIdx, editingTagVal, tags]);

  const handleScroll = (e) => {
    if (backdropRef.current) {
      backdropRef.current.scrollTop = e.target.scrollTop;
      backdropRef.current.scrollLeft = e.target.scrollLeft;
    }
  };

  const checkTextSelection = () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end > start && el.value.slice(start, end).trim().length > 0) {
      setSelectionBubble({ active: true });
    } else {
      setSelectionBubble(null);
    }
  };

  const addTagToBottomTray = (rawTag) => {
    const clean = rawTag.replace(/^#+/, '').trim();
    if (!clean) return;
    if (!tags.includes(clean)) {
      onTagsChange?.([...tags, clean]);
    }
  };

  const startEditingTag = (index, currentVal) => {
    setEditingTagIdx(index);
    setEditingTagVal(currentVal);
  };

  const removeTagFromBottomTray = (tagToRemove) => {
    onTagsChange?.(tags.filter((t) => t !== tagToRemove));
  };

  // 当用户在正文中输入 `#标签 ` 并按下空格或换行确认时，自动抽离并移入底部标签栏
  const handleTextareaChange = (e) => {
    const rawVal = e.target.value;
    if (isComposingRef.current) {
      onBodyChange(rawVal);
      setSelectionBubble(null);
      return;
    }
    const cursorPos = e.target.selectionStart ?? rawVal.length;

    const completedTagRegex = /(^|\s)#([^\s#.,!?;:"'()[\]{}]+)(?=\s)/g;
    const extracted = [];
    let match;
    while ((match = completedTagRegex.exec(rawVal)) !== null) {
      const fullMatchStart = match.index + match[1].length;
      const fullMatchEnd = fullMatchStart + 1 + match[2].length;
      if (cursorPos > fullMatchEnd) {
        extracted.push({
          tag: match[2],
          start: fullMatchStart,
          end: fullMatchEnd + 1
        });
      }
    }

    if (extracted.length > 0) {
      let nextBody = rawVal;
      let offsetDelta = 0;
      const newTags = [...tags];

      extracted.forEach((item) => {
        if (!newTags.includes(item.tag)) {
          newTags.push(item.tag);
        }
      });

      for (let i = extracted.length - 1; i >= 0; i--) {
        const item = extracted[i];
        const removeEnd = Math.min(item.end, nextBody.length);
        const charAfter = nextBody[item.end - 1];
        const actualEnd = charAfter === '\n' ? item.end - 1 : removeEnd;
        nextBody = nextBody.slice(0, item.start) + nextBody.slice(actualEnd);
        if (cursorPos >= item.start) {
          offsetDelta += actualEnd - item.start;
        }
      }

      onTagsChange?.(newTags);
      onBodyChange(nextBody);
      pushHistory(nextBody);
      setSelectionBubble(null);

      setTimeout(() => {
        if (textareaRef.current) {
          const nextCursor = Math.max(0, cursorPos - offsetDelta);
          textareaRef.current.setSelectionRange(nextCursor, nextCursor);
        }
      }, 0);
      return;
    }

    onBodyChange(rawVal);
    pushHistory(rawVal);
    setSelectionBubble(null);
  };

  // 包裹行内语法（未选中文字时将光标精准停在符号正中间，零废话占位）
  const applyWrap = (sym) => {
    const el = textareaRef.current;
    if (!el) {
      const nextVal = `${bodyValue}${sym}${sym}`;
      onBodyChange(nextVal);
      pushHistory(nextVal);
      return;
    }
    const start = el.selectionStart ?? bodyValue.length;
    const end = el.selectionEnd ?? bodyValue.length;
    const selected = bodyValue.slice(start, end);
    const nextValue = bodyValue.slice(0, start) + sym + selected + sym + bodyValue.slice(end);
    onBodyChange(nextValue);
    pushHistory(nextValue);
    setShowFormatMenu(false);
    setSelectionBubble(null);

    setTimeout(() => {
      el.focus();
      if (selected.length > 0) {
        el.setSelectionRange(start + sym.length, start + sym.length + selected.length);
      } else {
        const midPos = start + sym.length;
        el.setSelectionRange(midPos, midPos);
      }
    }, 15);
  };

  // 块级排版语法（引用、无序列表、有序列表）
  // 选中文本时：前后换行隔离，仅作用于选中内容；无选区时：作用于当前段落整行
  const applyBlock = (prefix) => {
    const el = textareaRef.current;
    if (!el) {
      const nextVal = bodyValue ? `${bodyValue}\n${prefix}` : prefix;
      onBodyChange(nextVal);
      pushHistory(nextVal);
      return;
    }
    const start = el.selectionStart ?? bodyValue.length;
    const end = el.selectionEnd ?? bodyValue.length;
    const selected = bodyValue.slice(start, end);

    let nextValue = '';
    let newStart = start;
    let newEnd = end;

    if (selected.length > 0) {
      const needLeadingNewline = start > 0 && bodyValue[start - 1] !== '\n';
      const needTrailingNewline = end < bodyValue.length && bodyValue[end] !== '\n';
      const insertText = `${needLeadingNewline ? '\n' : ''}${prefix}${selected}${needTrailingNewline ? '\n' : ''}`;
      nextValue = bodyValue.slice(0, start) + insertText + bodyValue.slice(end);
      newStart = start + (needLeadingNewline ? 1 : 0) + prefix.length;
      newEnd = newStart + selected.length;
    } else {
      const lineStart = bodyValue.lastIndexOf('\n', start - 1) + 1;
      nextValue = bodyValue.slice(0, lineStart) + prefix + bodyValue.slice(lineStart);
      newStart = start + prefix.length;
      newEnd = newStart;
    }

    onBodyChange(nextValue);
    pushHistory(nextValue);
    setShowFormatMenu(false);
    setSelectionBubble(null);

    setTimeout(() => {
      el.focus();
      el.setSelectionRange(newStart, newEnd);
    }, 15);
  };

  // 统一复用的白底排版工具气泡（划词选中文本 与 点击底栏 Aa 样式 100% 对齐）
  const renderUnifiedFormatToolbar = (isFloating = false) => (
    <div
      onMouseDown={(e) => e.preventDefault()}
      className={`${isFloating ? 'absolute -top-11 left-1/2 -translate-x-1/2 z-40' : 'absolute left-0 bottom-9 z-30'} flex items-center gap-0.5 bg-white rounded-xl shadow-lg border border-slate-200 p-1 animate-fade-in`}
    >
      <button type="button" onClick={() => applyWrap('**')} title="加粗 (**)" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"><Bold className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={() => applyWrap('==')} title="高亮 (==)" className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-600"><Highlighter className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={() => applyWrap('*')} title="斜体 (*)" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"><Italic className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={() => applyWrap('~~')} title="删除线 (~~)" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"><Strikethrough className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={() => applyWrap('`')} title="行内代码 (`)" className="p-1.5 rounded-lg hover:bg-slate-100 text-emerald-600"><Code className="w-3.5 h-3.5" /></button>
      <div className="h-3.5 w-[1px] bg-slate-200 mx-0.5" />
      <button type="button" onClick={() => applyBlock('> ')} title="引用 (> )" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"><Quote className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={() => applyBlock('- ')} title="无序列表 (- )" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"><List className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={() => applyBlock('1. ')} title="有序列表 (1. )" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"><ListOrdered className="w-3.5 h-3.5" /></button>
    </div>
  );

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        onAddAttachment?.({
          id: 'att-' + Date.now(),
          name: file.name,
          url: ev.target.result
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const popularTags =
    allTags.length > 0
      ? allTags.slice(0, 8)
      : ['闪念', '语言学习/英语', '语言学习/日语', '摘抄', '读书笔记', '产品灵感'];

  const minHeightPx = rows * 24 + 12;

  return (
    <div ref={containerRef} className="relative space-y-2">
      {/* 划词选中文本时自动浮现的快捷样式工具栏（统一白底气泡） */}
      {selectionBubble?.active && renderUnifiedFormatToolbar(true)}

      {/* Bear 熊掌记风格双层同步编辑器 */}
      <div
        className="relative w-full overflow-hidden rounded-lg"
        style={{ minHeight: `${minHeightPx}px` }}
        onMouseDown={() => {
          if (showTagMenu) setShowTagMenu(false);
          if (showFormatMenu) setShowFormatMenu(false);
        }}
      >
        <div
          ref={backdropRef}
          aria-hidden="true"
          className="pointer-events-none w-full h-full whitespace-pre-wrap break-words text-sm leading-relaxed font-sans text-slate-800 p-1"
          style={{ minHeight: `${minHeightPx}px` }}
        >
          {bodyValue ? (
            <>
              {renderBearLiveTokens(bodyValue)}
              {bodyValue.endsWith('\n') ? '\n ' : ''}
            </>
          ) : (
            <span className="text-slate-400 select-none">{placeholder}</span>
          )}
        </div>

        <textarea
          ref={textareaRef}
          value={bodyValue}
          onChange={handleTextareaChange}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={(e) => {
            isComposingRef.current = false;
            handleTextareaChange(e);
          }}
          onScroll={handleScroll}
          onSelect={checkTextSelection}
          onKeyUp={checkTextSelection}
          onMouseUp={checkTextSelection}
          onKeyDown={(e) => {
            if (e.nativeEvent?.isComposing || isComposingRef.current) return;

            // 1. 快捷撤回 (Ctrl+Z) 与 重做 (Ctrl+Y / Ctrl+Shift+Z)
            if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
              e.preventDefault();
              if (e.shiftKey) handleRedo();
              else handleUndo();
              return;
            }
            if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) {
              e.preventDefault();
              handleRedo();
              return;
            }

            // 2. 熊掌记退格（Backspace）撤销语法前缀
            if (e.key === 'Backspace') {
              const el = textareaRef.current;
              if (el && el.selectionStart === el.selectionEnd) {
                const pos = el.selectionStart;
                const beforeCursor = bodyValue.slice(0, pos);
                const lineStart = beforeCursor.lastIndexOf('\n') + 1;
                const lineUpToCursor = beforeCursor.slice(lineStart);
                const prefixMatch = lineUpToCursor.match(/^(\s*)(>|-|\*|\d+\.)\s$/);
                if (prefixMatch) {
                  e.preventDefault();
                  const indent = prefixMatch[1];
                  const sym = prefixMatch[2];
                  const nextBody = bodyValue.slice(0, lineStart) + indent + sym + bodyValue.slice(pos);
                  onBodyChange(nextBody);
                  pushHistory(nextBody);
                  setTimeout(() => {
                    const newPos = lineStart + indent.length + sym.length;
                    el.setSelectionRange(newPos, newPos);
                  }, 0);
                  return;
                }
              }
            }

            // 3. 回车处理：空前缀清除 或 标签确认
            if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
              const el = textareaRef.current;
              if (el && el.selectionStart === el.selectionEnd) {
                const pos = el.selectionStart;
                const beforeCursor = bodyValue.slice(0, pos);
                const lineStart = beforeCursor.lastIndexOf('\n') + 1;
                const lineUpToCursor = beforeCursor.slice(lineStart);
                const emptyPrefixMatch = lineUpToCursor.match(/^(\s*)(>|-|\*|\d+\.)\s$/);
                if (emptyPrefixMatch) {
                  e.preventDefault();
                  const nextBody = bodyValue.slice(0, lineStart) + bodyValue.slice(pos);
                  onBodyChange(nextBody);
                  pushHistory(nextBody);
                  setTimeout(() => {
                    el.setSelectionRange(lineStart, lineStart);
                  }, 0);
                  return;
                }
                const trailingTagMatch = beforeCursor.match(/(^|\s)#([^\s#.,!?;:"'()[\]{}]+)$/);
                if (trailingTagMatch) {
                  e.preventDefault();
                  const tagStr = trailingTagMatch[2];
                  const matchStart = pos - trailingTagMatch[2].length - 1;
                  const nextBody = bodyValue.slice(0, matchStart) + bodyValue.slice(pos);
                  addTagToBottomTray(tagStr);
                  onBodyChange(nextBody);
                  pushHistory(nextBody);
                  setTimeout(() => {
                    el.setSelectionRange(matchStart, matchStart);
                  }, 0);
                  return;
                }
              }
            }

            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              onSubmit?.();
            }
          }}
          rows={rows}
          className="absolute inset-0 w-full h-full resize-none border-none outline-none bg-transparent text-transparent caret-emerald-600 selection:bg-emerald-500/20 selection:text-transparent text-sm leading-relaxed font-sans p-1 overflow-y-auto"
          style={{ minHeight: `${minHeightPx}px` }}
        />
      </div>

      {/* 编辑器底部的“已确认标签栏” */}
      {tags && tags.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap pt-1.5 pb-0.5 border-t border-dashed border-slate-100">
          {tags.map((t, idx) => {
            if (editingTagIdx === idx) {
              return (
                <span
                  key={idx}
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-white text-emerald-800 border border-emerald-500 shadow-xs ring-2 ring-emerald-500/20"
                >
                  <span className="text-emerald-500 font-semibold mr-0.5 select-none">#</span>
                  <input
                    type="text"
                    value={editingTagVal}
                    onChange={(e) => setEditingTagVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitTagEdit();
                      } else if (e.key === 'Escape') {
                        setEditingTagIdx(null);
                      }
                    }}
                    onBlur={commitTagEdit}
                    autoFocus
                    className="w-16 sm:w-20 outline-none bg-transparent text-xs text-emerald-900 font-medium"
                  />
                </span>
              );
            }
            return (
              <span
                key={t}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 hover:border-emerald-300 transition-colors animate-fade-in select-none"
              >
                <span className="opacity-50">#</span>
                <span
                  onClick={() => startEditingTag(idx, t)}
                  title="点击修改标签"
                  className="cursor-pointer hover:bg-emerald-100/70 hover:text-emerald-800 rounded-full px-1 transition-colors"
                >
                  {t}
                </span>
                <button
                  type="button"
                  onClick={() => removeTagFromBottomTray(t)}
                  title="移除该标签"
                  className="text-emerald-400 hover:text-emerald-700 ml-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* 附件预览区 */}
      {attachments && attachments.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap pt-1">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="relative group w-16 h-16 rounded-lg overflow-hidden border border-slate-200 bg-slate-50"
            >
              <img src={att.url} alt={att.name} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => onRemoveAttachment?.(att.id)}
                className="absolute top-0.5 right-0.5 bg-slate-900/75 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Flomo 同款底部工具栏 */}
      <div className="flex items-center justify-between pt-2 border-t border-slate-100 relative">
        <div className="flex items-center gap-0.5 sm:gap-1 text-slate-500">
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => {
                setShowTagMenu((prev) => !prev);
                setShowFormatMenu(false);
              }}
              title="添加 #标签（自动归入底部标签栏）"
              className={`p-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-800 transition-colors ${
                showTagMenu ? 'bg-slate-100 text-emerald-600' : ''
              }`}
            >
              <Hash className="w-4 h-4" />
            </button>

            {showTagMenu && (
              <div
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute left-0 bottom-9 z-30 w-56 bg-white rounded-xl shadow-lg border border-slate-200 p-2 space-y-1.5 animate-fade-in"
              >
                <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg focus-within:border-emerald-500 focus-within:bg-white">
                  <Hash className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <input
                    type="text"
                    value={customTagInput}
                    onChange={(e) => setCustomTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (customTagInput.trim()) {
                          addTagToBottomTray(customTagInput);
                          setCustomTagInput('');
                          setShowTagMenu(false);
                        }
                      }
                    }}
                    placeholder="手写新标签按回车..."
                    className="w-full text-xs outline-none bg-transparent text-slate-800 placeholder:text-slate-400"
                    autoFocus
                  />
                </div>
                <div className="px-1 text-[11px] text-slate-400 font-medium">
                  常用标签
                </div>
                <div className={`${compact ? 'max-h-28' : 'max-h-36'} overflow-y-auto space-y-0.5`}>
                  {popularTags.map((t) => {
                    const isAdded = tags.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          addTagToBottomTray(t);
                          setShowTagMenu(false);
                        }}
                        className={`w-full text-left px-2 py-1 rounded-lg text-xs flex items-center justify-between ${
                          isAdded
                            ? 'bg-emerald-50/70 text-emerald-700 font-medium'
                            : 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Hash className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span className="truncate">{t}</span>
                        </span>
                        {isAdded && <Check className="w-3 h-3 text-emerald-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            title="上传图片附件"
            className="p-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-800 transition-colors"
          >
            <ImageIcon className="w-4 h-4" />
          </button>

          <div className="h-3.5 w-[1px] bg-slate-200 mx-1" />

          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => {
                setShowFormatMenu((prev) => !prev);
                setShowTagMenu(false);
              }}
              title="文本排版样式"
              className={`px-1.5 py-1 rounded-lg hover:bg-slate-100 hover:text-slate-800 transition-colors font-serif font-semibold text-sm leading-none ${
                showFormatMenu ? 'bg-slate-100 text-emerald-600' : ''
              }`}
            >
              Aa
            </button>

            {showFormatMenu && renderUnifiedFormatToolbar(false)}
          </div>
        </div>

        <button
          type="button"
          onClick={onSubmit}
          disabled={!bodyValue.trim() && tags.length === 0 && (!attachments || attachments.length === 0)}
          className={`flex items-center gap-1.5 ${
            compact ? 'px-3 py-1' : 'px-4 py-1.5'
          } rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold transition-all shadow-sm`}
        >
          <span>{submitLabel}</span>
          <CornerDownLeft className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
