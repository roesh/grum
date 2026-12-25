import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Hash, Image as ImageIcon, CornerDownLeft, Check, X } from 'lucide-react';
import { extractCompletedTags } from '../utils/markdownParser.js';
import {
  applyBackspace,
  applyEnter,
  cycleHeading,
  expandTodoShortcut,
  indentLines,
  replaceRange,
  toggleBlock,
  toggleTodoAt,
  toggleWrap
} from '../utils/markdownEditing.js';
import { readEditableState, renderMarkdownToDOM, restoreSelection } from './editor/editableDom.js';
import { readImageAttachments } from './editor/imageFiles.js';
import FormatToolbar from './editor/FormatToolbar.jsx';

const HISTORY_LIMIT = 50;
const normalizeText = (text) => (text || '').replace(/\r\n?/g, '\n');

// 实时渲染的 Markdown 编辑器（单层 contentEditable）+ 标签确认后自动移至底部托盘 + 划词工具栏
export default function LiveEditor({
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
  fill = false, // 填满父容器高度，工具栏贴底
  autoFocus = false
}) {
  const containerRef = useRef(null);
  const editableRef = useRef(null);
  const toolbarRef = useRef(null);
  const aaBtnRef = useRef(null);
  const imageInputRef = useRef(null);
  const composingRef = useRef(false);
  const renderedRef = useRef(null);
  const selectionRef = useRef({ start: bodyValue.length, end: bodyValue.length });
  const historyRef = useRef({ list: [{ value: bodyValue, start: 0, end: 0 }], index: 0 });

  const [showTagMenu, setShowTagMenu] = useState(false);
  const [showFormatMenu, setShowFormatMenu] = useState(false);
  const [selectionKey, setSelectionKey] = useState(''); // 有选中文字时为 "起点-终点"
  const [isComposing, setIsComposing] = useState(false);
  const [isTouch, setIsTouch] = useState(
    () => Boolean(window.matchMedia?.('(pointer: coarse)').matches)
  );
  const [customTagInput, setCustomTagInput] = useState('');
  const [editingTagIdx, setEditingTagIdx] = useState(null);
  const [editingTagVal, setEditingTagVal] = useState('');

  const closeToolbar = () => {
    setShowFormatMenu(false);
    setSelectionKey('');
  };

  const paint = (value, start, end, focus) => {
    const el = editableRef.current;
    if (!el) return;
    renderMarkdownToDOM(el, value);
    renderedRef.current = value;
    selectionRef.current = { start, end };
    if (focus) {
      el.focus({ preventScroll: true });
      restoreSelection(el, start, end);
      const node = el.ownerDocument.defaultView.getSelection()?.focusNode;
      const target = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
      if (target && target !== el) target.scrollIntoView?.({ block: 'nearest' });
    }
  };

  // 外部改动（提交后清空、拖入文字、切换卡片）同步进编辑区，并重置撤销历史
  useLayoutEffect(() => {
    const el = editableRef.current;
    const value = normalizeText(bodyValue);
    if (!el || composingRef.current || value === renderedRef.current) return;
    const focused = el.ownerDocument.activeElement === el;
    historyRef.current = { list: [{ value, start: value.length, end: value.length }], index: 0 };
    paint(value, value.length, value.length, focused);
    closeToolbar();
  }, [bodyValue]);

  useEffect(() => {
    const len = renderedRef.current?.length || 0;
    if (autoFocus) paint(renderedRef.current || '', len, len, true);
  }, [autoFocus]);

  // 所有编辑操作的唯一出口：抽离已确认标签、重绘、记录历史、通知父组件
  const applyEdit = (edit, { record = true, focus = true, detectTags = true } = {}) => {
    let { value, start, end } = edit;
    const done = detectTags && start === end ? extractCompletedTags(value, start) : null;
    if (done) {
      value = done.body;
      start = done.cursor;
      end = done.cursor;
      const fresh = done.tags.filter((t) => !tags.includes(t));
      if (fresh.length > 0) onTagsChange?.([...tags, ...fresh]);
    }
    paint(value, start, end, focus);
    if (record) {
      const list = historyRef.current.list.slice(0, historyRef.current.index + 1);
      if (list[list.length - 1].value !== value) list.push({ value, start, end });
      if (list.length > HISTORY_LIMIT) list.shift();
      historyRef.current = { list, index: list.length - 1 };
    }
    onBodyChange(value);
  };

  const stepHistory = (step) => {
    const { list, index } = historyRef.current;
    const entry = list[index + step];
    if (!entry) return;
    historyRef.current.index = index + step;
    closeToolbar();
    applyEdit(entry, { record: false, detectTags: false });
  };

  const syncFromDOM = () => {
    const el = editableRef.current;
    if (!el) return;
    const { text, selection } = readEditableState(el);
    const caret = selection || { start: text.length, end: text.length };
    setSelectionKey('');
    applyEdit(expandTodoShortcut({ value: text, ...caret }), { focus: el.ownerDocument.activeElement === el });
  };

  const getSelection = () => {
    const live = editableRef.current && readEditableState(editableRef.current).selection;
    if (live) selectionRef.current = live;
    return selectionRef.current;
  };

  const handleWrap = (sym) => {
    const { start, end } = getSelection();
    closeToolbar();
    applyEdit(toggleWrap(bodyValue, start, end, sym), { detectTags: false });
  };

  // 标题按钮可连续点击切换级别，因此不关闭工具栏
  const handleBlock = (kind) => {
    const { start, end } = getSelection();
    if (kind !== 'heading') closeToolbar();
    const edit = kind === 'heading' ? cycleHeading(bodyValue, start, end) : toggleBlock(bodyValue, start, end, kind);
    applyEdit(edit, { detectTags: false });
  };

  // 点击待办方框直接勾选，不移动光标；按住 Ctrl 或 ⌘ 点击链接时打开
  const handleEditorMouseDown = (e) => {
    const href = (e.ctrlKey || e.metaKey) && e.target.closest?.('[data-href]')?.dataset.href;
    if (href) {
      e.preventDefault();
      window.open(href, '_blank', 'noopener,noreferrer');
      return;
    }
    const box = e.target.closest?.('.md-todo');
    if (!box) return;
    e.preventDefault();
    const el = editableRef.current;
    const index = Array.from(el.querySelectorAll('.md-todo')).indexOf(box);
    const focus = el.ownerDocument.activeElement === el;
    applyEdit({ value: toggleTodoAt(bodyValue, index), ...getSelection() }, { focus, detectTags: false });
  };

  const checkSelection = useCallback(() => {
    const el = editableRef.current;
    if (!el || composingRef.current || el.ownerDocument.activeElement !== el) return;
    const { text, selection } = readEditableState(el);
    if (!selection) return;
    selectionRef.current = selection;
    const hasText = text.slice(selection.start, selection.end).trim().length > 0;
    setSelectionKey(hasText ? `${selection.start}-${selection.end}` : '');
  }, []);

  useEffect(() => {
    const doc = editableRef.current.ownerDocument;
    doc.addEventListener('selectionchange', checkSelection);
    return () => doc.removeEventListener('selectionchange', checkSelection);
  }, [checkSelection]);

  const handleKeyDown = (e) => {
    if (e.nativeEvent.isComposing || composingRef.current) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      const shortcuts = {
        z: () => stepHistory(e.shiftKey ? 1 : -1),
        y: () => stepHistory(1),
        b: () => handleWrap('**'),
        i: () => handleWrap('*'),
        enter: () => onSubmit?.()
      };
      if (!shortcuts[key]) return;
      e.preventDefault();
      shortcuts[key]();
      return;
    }
    if (!['enter', 'backspace', 'tab'].includes(key)) return;
    const { start, end } = getSelection();
    if (key === 'tab') {
      const edit = indentLines(bodyValue, start, end, e.shiftKey);
      if (!edit) return;
      e.preventDefault();
      applyEdit(edit, { detectTags: false });
      return;
    }
    if (key === 'backspace') {
      const edit = applyBackspace(bodyValue, start, end);
      if (!edit) return;
      e.preventDefault();
      applyEdit(edit);
      return;
    }
    e.preventDefault();
    // 行尾的 #标签 按回车只确认标签，不额外换行
    const confirmed = start === end ? extractCompletedTags(replaceRange(bodyValue, start, start, ' ').value, start + 1) : null;
    const endsWithTag = confirmed && /(^|\s)#[^\s#]+$/.test(bodyValue.slice(0, start));
    if (endsWithTag) applyEdit(replaceRange(bodyValue, start, start, ' '));
    else applyEdit(e.shiftKey ? replaceRange(bodyValue, start, end, '\n') : applyEnter(bodyValue, start, end));
  };

  const addImages = async (files) => {
    const images = await readImageAttachments(files).catch(() => []);
    images.forEach((image) => onAddAttachment?.(image));
  };

  // 粘贴图片时存为附件；选中文字后粘贴网址，自动变成链接
  const handlePaste = (e) => {
    const text = normalizeText(e.clipboardData.getData('text/plain'));
    e.preventDefault();
    if (!text) {
      addImages(e.clipboardData.files);
      return;
    }
    const { start, end } = getSelection();
    const selected = bodyValue.slice(start, end);
    const isLink = /^https?:\/\/\S+$/.test(text.trim()) && selected.trim() && !/[\n[\]]|^https?:/.test(selected);
    applyEdit(replaceRange(bodyValue, start, end, isLink ? `[${selected}](${text.trim()})` : text));
  };

  const handleDrop = (e) => {
    if (e.dataTransfer.files.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    addImages(e.dataTransfer.files);
  };

  const commitTagEdit = () => {
    if (editingTagIdx === null) return;
    const clean = editingTagVal.replace(/^#+/, '').trim();
    if (!clean) onTagsChange?.(tags.filter((_, i) => i !== editingTagIdx));
    else { const next = [...tags]; next[editingTagIdx] = clean; onTagsChange?.(next); }
    setEditingTagIdx(null);
    setEditingTagVal('');
  };

  // 点击外部区域或按 Esc 时自动关闭弹出菜单与划词工具栏
  useEffect(() => {
    const doc = containerRef.current.ownerDocument;
    const closeAll = () => {
      setShowTagMenu(false);
      closeToolbar();
    };
    const handleOutside = (e) => {
      if (containerRef.current?.contains(e.target) || toolbarRef.current?.contains(e.target)) return;
      closeAll();
      if (editingTagIdx !== null) commitTagEdit();
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') closeAll();
    };
    doc.addEventListener('pointerdown', handleOutside);
    doc.addEventListener('keydown', handleEsc);
    return () => {
      doc.removeEventListener('pointerdown', handleOutside);
      doc.removeEventListener('keydown', handleEsc);
    };
  }, [editingTagIdx, editingTagVal, tags]);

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

  const handleFileChange = async (e) => {
    const input = e.target;
    await addImages(input.files);
    input.value = '';
  };

  const popularTags =
    allTags.length > 0
      ? allTags.slice(0, 8)
      : ['想法', '摘抄', '待办'];

  const toolbarMode = showFormatMenu ? 'aa' : selectionKey ? 'selection' : null;
  const toolbar = toolbarMode && (
    <FormatToolbar
      mode={toolbarMode}
      inline={isTouch}
      editableRef={editableRef}
      aaBtnRef={aaBtnRef}
      toolbarRef={toolbarRef}
      positionKey={`${selectionKey}|${bodyValue.length}`}
      onWrap={handleWrap}
      onBlock={handleBlock}
    />
  );

  return (
    <div
      ref={containerRef}
      onPointerDownCapture={(e) => setIsTouch(e.pointerType !== 'mouse')}
      className={fill ? 'relative flex-1 min-h-0 flex flex-col gap-2' : 'relative space-y-2'}
    >
      <div
        className={fill ? 'relative w-full flex-1 min-h-12' : 'relative w-full'}
        onMouseDown={() => {
          setShowTagMenu(false);
          setShowFormatMenu(false);
        }}
      >
        {!bodyValue && !isComposing && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 p-1 text-sm leading-relaxed text-slate-400 select-none"
          >
            {placeholder}
          </div>
        )}
        <div
          ref={editableRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={placeholder}
          spellCheck={false}
          onInput={() => {
            if (!composingRef.current) syncFromDOM();
          }}
          onCompositionStart={() => {
            composingRef.current = true;
            setIsComposing(true);
          }}
          onCompositionEnd={() => {
            composingRef.current = false;
            setIsComposing(false);
            syncFromDOM();
          }}
          onKeyDown={handleKeyDown}
          onMouseDown={handleEditorMouseDown}
          onPaste={handlePaste}
          onDrop={handleDrop}
          className={`md-live-editor w-full p-1 text-sm leading-relaxed text-slate-800 overflow-y-auto ${
            fill ? 'absolute inset-0' : 'relative'
          }`}
          style={fill ? undefined : { minHeight: `${rows * 24 + 12}px`, maxHeight: 'min(60vh, 480px)' }}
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
                className="absolute top-0.5 right-0.5 bg-slate-900/75 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 transition-opacity"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 触屏操作时，排版按钮单独占一行，避免遮挡正文 */}
      {isTouch && toolbar}

      {/* 底部工具栏 */}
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
            multiple
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            title="添加图片（也可以直接粘贴截图）"
            className="p-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-800 transition-colors"
          >
            <ImageIcon className="w-4 h-4" />
          </button>

          <div className="h-3.5 w-[1px] bg-slate-200 mx-1" />

          <div className="relative">
            <button
              ref={aaBtnRef}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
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

            {!isTouch && toolbar}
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
