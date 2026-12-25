import React, { useCallback, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bold,
  Code,
  Heading,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  ListTodo,
  Quote,
  Strikethrough
} from 'lucide-react';

const BUTTONS = [
  { key: 'bold', title: '加粗 (**)', icon: Bold, wrap: '**' },
  { key: 'highlight', title: '高亮 (==)', icon: Highlighter, wrap: '==', tone: 'text-amber-600' },
  { key: 'italic', title: '斜体 (*)', icon: Italic, wrap: '*' },
  { key: 'strike', title: '删除线 (~~)', icon: Strikethrough, wrap: '~~' },
  { key: 'code', title: '代码 (`)，选中多行时为代码块', icon: Code, wrap: '`', tone: 'text-emerald-600' },
  { key: 'heading', title: '标题（点击切换一级、二级、三级）', icon: Heading, divider: true },
  { key: 'quote', title: '引用 (> )', icon: Quote },
  { key: 'ul', title: '无序列表 (- )', icon: List },
  { key: 'ol', title: '有序列表 (1. )', icon: ListOrdered },
  { key: 'todo', title: '待办列表 ([] 加空格)', icon: ListTodo }
];
const MARGIN = 12;
const MIN_SPACE_ABOVE = 58;

// 选区在编辑框可视范围内的矩形；选区不可用时退回整个编辑框
function getSelectionAnchor(editableEl, win) {
  const box = editableEl.getBoundingClientRect();
  const sel = win.getSelection();
  if (sel && sel.rangeCount > 0 && !sel.isCollapsed && editableEl.contains(sel.anchorNode)) {
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      const top = Math.max(box.top, Math.min(box.bottom - 16, rect.top));
      const bottom = Math.max(box.top + 16, Math.min(box.bottom, rect.bottom));
      return { top, bottom, centerX: rect.left + rect.width / 2 };
    }
  }
  return { top: box.top, bottom: box.bottom, centerX: box.left + box.width / 2 };
}

// 排版工具栏：鼠标操作时浮在选区或 Aa 按钮旁；触屏操作时嵌入编辑器底部，不遮挡文字与系统选区菜单
export default function FormatToolbar({ mode, inline, editableRef, aaBtnRef, toolbarRef, positionKey, onWrap, onBlock }) {
  const [pos, setPos] = useState(null);

  const updatePosition = useCallback(() => {
    const editableEl = editableRef.current;
    const win = editableEl?.ownerDocument.defaultView;
    if (!win || inline) return;
    const width = toolbarRef.current?.offsetWidth || 292;
    let anchor;
    if (mode === 'aa' && aaBtnRef.current) {
      const rect = aaBtnRef.current.getBoundingClientRect();
      anchor = { top: rect.top, bottom: rect.bottom, centerX: rect.left + width / 2 };
    } else {
      anchor = getSelectionAnchor(editableEl, win);
    }
    const above = anchor.top >= MIN_SPACE_ABOVE;
    const maxLeft = Math.max(MARGIN, win.innerWidth - width - MARGIN);
    setPos({
      top: above ? anchor.top - 8 : anchor.bottom + 8,
      left: Math.min(maxLeft, Math.max(MARGIN, anchor.centerX - width / 2)),
      transform: above ? 'translateY(-100%)' : undefined
    });
  }, [mode, inline, editableRef, aaBtnRef, toolbarRef]);

  useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition, positionKey]);

  useLayoutEffect(() => {
    const win = editableRef.current?.ownerDocument.defaultView;
    if (!win) return undefined;
    win.addEventListener('resize', updatePosition);
    win.addEventListener('scroll', updatePosition, true);
    return () => {
      win.removeEventListener('resize', updatePosition);
      win.removeEventListener('scroll', updatePosition, true);
    };
  }, [updatePosition, editableRef]);

  const bar = (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label="文本排版"
      onMouseDown={(e) => e.preventDefault()}
      className={`flex items-center gap-0.5 overflow-x-auto animate-fade-in ${
        inline ? 'pt-1.5 border-t border-slate-100' : 'bg-surface rounded-xl shadow-lg border border-slate-200 p-1'
      }`}
    >
      {BUTTONS.map(({ key, title, icon: Icon, wrap, tone = 'text-slate-700', divider }) => (
        <React.Fragment key={key}>
          {divider && <div className="h-3.5 w-px bg-slate-200 mx-0.5 shrink-0" />}
          <button
            type="button"
            title={title}
            aria-label={title}
            onClick={() => (wrap ? onWrap(wrap) : onBlock(key))}
            className={`w-6.5 h-7 shrink-0 rounded-lg flex items-center justify-center hover:bg-slate-100 ${tone}`}
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        </React.Fragment>
      ))}
    </div>
  );

  if (inline) return bar;
  const doc = editableRef.current?.ownerDocument;
  if (!doc) return null;
  return createPortal(
    <div
      className="fixed z-[60] max-w-[calc(100vw-24px)]"
      style={pos || { top: 0, left: 0, visibility: 'hidden' }}
    >
      {bar}
    </div>,
    doc.body
  );
}
