import { parseMarkdownLines, tokenizeInlineMarkdown } from '../../utils/markdownParser.js';

// contentEditable 编辑区的 DOM 渲染、文本读取与光标换算。
// 一律使用节点所属的 document，使编辑器在桌面小窗 (PiP) 中同样可用。

export const HEADING_CLASSES = {
  1: 'text-[18px] font-extrabold text-slate-900 tracking-tight leading-snug pt-1 pb-1 mb-0.5 border-b border-slate-200/80 break-words',
  2: 'text-[16px] font-extrabold text-slate-900 tracking-tight leading-snug pt-1 break-words',
  3: 'text-[15px] font-bold text-emerald-700 leading-snug pt-0.5 break-words'
};

export const INLINE_STYLES = {
  boldItalic: { tag: 'strong', className: 'font-bold italic text-slate-900' },
  bold: { tag: 'strong', className: 'font-bold text-slate-900' },
  highlight: { tag: 'mark', className: 'bg-amber-200/80 text-slate-900 px-0.5 rounded-[4px]' },
  strike: { tag: 'del', className: 'text-slate-400 line-through' },
  code: {
    tag: 'code',
    className: 'bg-slate-100 text-emerald-700 px-1 py-px rounded-[4px] text-[0.9em] font-mono'
  },
  italic: { tag: 'em', className: 'italic' }
};

export const LINK_CLASS = 'text-emerald-600 underline decoration-emerald-300 underline-offset-2';
export const TODO_DONE_CLASS = 'text-slate-400 line-through decoration-slate-300';
const LINE_CLASS = 'leading-relaxed break-words';
const BLOCK_STYLES = {
  quote: {
    line: 'border-l-3 border-emerald-400 bg-emerald-50/40 pl-3 pr-2 py-0.5 my-0.5 rounded-r-lg text-slate-600 italic leading-relaxed break-words',
    marker: 'text-emerald-400 font-semibold not-italic'
  },
  ul: { line: LINE_CLASS, marker: 'text-emerald-500 font-bold' },
  ol: { line: LINE_CLASS, marker: 'text-emerald-600 font-semibold tabular-nums' },
  todo: { line: LINE_CLASS, marker: 'md-todo' },
  hr: { line: 'text-center text-xs text-slate-300 tracking-widest border-b border-slate-200 my-1 leading-tight' }
};
const CODE_LINE = 'font-mono text-[12.5px] leading-relaxed bg-slate-100 text-slate-700 px-2 break-words';
const RAW_LINES = {
  fence: `${CODE_LINE} text-slate-400`,
  code: CODE_LINE,
  table: 'font-mono text-[12.5px] leading-relaxed text-slate-700 break-words'
};
const MUTED_MARKER = 'text-slate-300 font-normal not-italic';

function createEl(doc, tag, className, text) {
  const el = doc.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
}

function appendInline(doc, parent, content) {
  tokenizeInlineMarkdown(content).forEach((tok) => {
    if (tok.type === 'text') {
      parent.appendChild(doc.createTextNode(tok.content));
      return;
    }
    if (tok.type === 'link') {
      const link = createEl(doc, 'span', LINK_CLASS, tok.label || tok.href);
      link.dataset.href = tok.href;
      link.title = '按住 Ctrl 或 ⌘ 点击打开';
      if (!tok.label) parent.append(link);
      else {
        const tail = tok.content.slice(tok.label.length + 1);
        parent.append(createEl(doc, 'span', MUTED_MARKER, '['), link, createEl(doc, 'span', MUTED_MARKER, tail));
      }
      return;
    }
    const { tag, className } = INLINE_STYLES[tok.type];
    const styled = createEl(doc, tag, className, tok.type === 'code' ? tok.content : '');
    if (tok.type !== 'code') appendInline(doc, styled, tok.content);
    parent.append(
      createEl(doc, 'span', MUTED_MARKER, tok.marker),
      styled,
      createEl(doc, 'span', MUTED_MARKER, tok.marker)
    );
  });
}

export function renderMarkdownToDOM(root, value) {
  const doc = root.ownerDocument;
  const frag = doc.createDocumentFragment();
  parseMarkdownLines(value).forEach((parsed) => {
    const line = parsed.raw;
    const lineEl = createEl(doc, 'div', LINE_CLASS);
    lineEl.setAttribute('data-md-line', '1');
    frag.appendChild(lineEl);
    if (RAW_LINES[parsed.kind]) lineEl.className = RAW_LINES[parsed.kind];
    if (line === '') {
      const br = doc.createElement('br');
      br.setAttribute('data-md-empty', 'true');
      lineEl.appendChild(br);
      return;
    }
    if (RAW_LINES[parsed.kind]) {
      lineEl.textContent = line;
      return;
    }
    if (parsed.kind === 'heading') {
      lineEl.className = HEADING_CLASSES[parsed.level];
      const markerSize = parsed.level === 3 ? 'text-xs' : 'text-sm';
      lineEl.appendChild(
        createEl(doc, 'span', `${MUTED_MARKER} ${markerSize}`, parsed.indent + parsed.marker)
      );
    } else if (BLOCK_STYLES[parsed.kind]) {
      const style = BLOCK_STYLES[parsed.kind];
      lineEl.className = style.line;
      if (parsed.kind === 'todo') {
        if (parsed.indent) lineEl.appendChild(doc.createTextNode(parsed.indent));
        const box = createEl(doc, 'span', style.marker, parsed.marker);
        box.dataset.checked = String(parsed.checked);
        lineEl.appendChild(box);
        if (parsed.checked) lineEl.className += ` ${TODO_DONE_CLASS}`;
      } else if (parsed.marker) {
        lineEl.appendChild(createEl(doc, 'span', style.marker, parsed.indent + parsed.marker));
      }
    }
    if (parsed.kind === 'hr') lineEl.textContent = line;
    else appendInline(doc, lineEl, parsed.content);
  });
  root.replaceChildren(frag);
}

const isBlock = (node) => node.nodeName === 'DIV' || node.nodeName === 'P';

function hasMeaningfulNext(node) {
  for (let sib = node.nextSibling; sib; sib = sib.nextSibling) {
    if (sib.nodeType === Node.TEXT_NODE && sib.nodeValue) return true;
    if (sib.nodeType === Node.ELEMENT_NODE && sib.nodeName !== 'BR') return true;
  }
  return false;
}

// 单次遍历同时得到纯文本与选区偏移，保证两者不会错位
export function readEditableState(root) {
  const sel = root.ownerDocument.defaultView?.getSelection();
  const inRoot =
    sel && sel.rangeCount > 0 && root.contains(sel.anchorNode) && root.contains(sel.focusNode);
  let text = '';
  let anchor = null;
  let focus = null;

  const mark = (node, offset, pos) => {
    if (!inRoot) return;
    if (sel.anchorNode === node && sel.anchorOffset === offset) anchor = pos;
    if (sel.focusNode === node && sel.focusOffset === offset) focus = pos;
  };
  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const raw = node.nodeValue || '';
      if (inRoot && sel.anchorNode === node) anchor = text.length + sel.anchorOffset;
      if (inRoot && sel.focusNode === node) focus = text.length + sel.focusOffset;
      text += raw;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.nodeName === 'BR') {
      mark(node, 0, text.length);
      if (!node.hasAttribute('data-md-empty') && hasMeaningfulNext(node)) text += '\n';
      return;
    }
    node.childNodes.forEach((child, i) => {
      mark(node, i, text.length);
      walk(child);
    });
    mark(node, node.childNodes.length, text.length);
  };

  root.childNodes.forEach((child, i) => {
    mark(root, i, text.length);
    if (i > 0 && (isBlock(child) || isBlock(root.childNodes[i - 1]))) text += '\n';
    walk(child);
  });
  mark(root, root.childNodes.length, text.length);

  const selection =
    anchor === null || focus === null
      ? null
      : { start: Math.min(anchor, focus), end: Math.max(anchor, focus) };
  return { text: text.replace(/\r/g, ''), selection };
}

function resolveOffset(root, target) {
  const lineEls = Array.from(root.children);
  let remaining = target;
  for (let i = 0; i < lineEls.length; i++) {
    const lineEl = lineEls[i];
    const length = lineEl.textContent.length;
    if (remaining > length && i < lineEls.length - 1) {
      remaining -= length + 1;
      continue;
    }
    const walker = root.ownerDocument.createTreeWalker(lineEl, NodeFilter.SHOW_TEXT);
    let last = null;
    while (walker.nextNode()) {
      last = walker.currentNode;
      if (remaining <= last.nodeValue.length) return { node: last, offset: remaining };
      remaining -= last.nodeValue.length;
    }
    return last ? { node: last, offset: last.nodeValue.length } : { node: lineEl, offset: 0 };
  }
  return { node: root, offset: 0 };
}

export function restoreSelection(root, start, end) {
  const sel = root.ownerDocument.defaultView?.getSelection();
  if (!sel) return;
  const from = resolveOffset(root, start);
  const to = end === start ? from : resolveOffset(root, end);
  sel.setBaseAndExtent(from.node, from.offset, to.node, to.offset);
}
