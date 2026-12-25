import { parseMarkdownLine } from './markdownParser.js';

// 编辑器文本变换纯函数：输入 (全文, 选区起点, 选区终点)，输出 { value, start, end }

const BLOCK_PREFIX_RE = /^(\s*)(?:>\s?|[-*]\s+\[[ xX]\](?:\s+|$)|[-*]\s+|\d+\.\s+|#{1,3}\s+)(.*)$/;
const EMPTY_PREFIX_RE = /^(\s*)(#{1,3}|>|-|\*|\d+\.|[-*]\s\[[ xX]\])\s$/;
const TODO_PREFIX_RE = /^(\s*)[-*]\s+\[[ xX]\]\s?$/;
const INSERT_PREFIX = { quote: '> ', ul: '- ', ol: '1. ', todo: '- [ ] ' };
const BLOCK_RE = {
  quote: /^(\s*)>\s?(.*)$/,
  ul: /^(?!\s*[-*]\s+\[[ xX]\](?:\s|$))(\s*)[-*]\s+(.*)$/,
  todo: /^(\s*)[-*]\s+\[[ xX]\](?:\s+|$)(.*)$/,
  ol: /^(\s*)\d+\.\s+(.*)$/
};

function getLineBounds(text, start, end) {
  const blockStart = start > 0 ? text.lastIndexOf('\n', start - 1) + 1 : 0;
  const effectiveEnd = end > start && text[end - 1] === '\n' ? end - 1 : end;
  const nextNl = text.indexOf('\n', effectiveEnd);
  return { blockStart, blockEnd: nextNl === -1 ? text.length : nextNl };
}

export function replaceRange(value, start, end, insert) {
  const caret = start + insert.length;
  return { value: value.slice(0, start) + insert + value.slice(end), start: caret, end: caret };
}

// 仅选中了行内一部分文字时，把选中内容单独拆成一行再加前缀
function isolateSelection(value, start, end, prefix) {
  const selected = value.slice(start, end);
  const lead = start > 0 && value[start - 1] !== '\n' ? '\n' : '';
  const trail = end < value.length && value[end] !== '\n' ? '\n' : '';
  const nextStart = start + lead.length + prefix.length;
  return {
    value: value.slice(0, start) + lead + prefix + selected + trail + value.slice(end),
    start: nextStart,
    end: nextStart + selected.length
  };
}

function isMidLineSelection(value, start, end, blockStart) {
  const selected = value.slice(start, end);
  if (!selected || selected.includes('\n')) return false;
  const before = value.slice(blockStart, start);
  const match = BLOCK_PREFIX_RE.exec(before);
  return (match ? match[2] : before.trim()).length > 0;
}

// 切换行内语法：已包裹则取消，未选中文字时光标停在成对符号正中间
export function toggleWrap(value, start, end, sym) {
  const size = sym.length;
  const selected = value.slice(start, end);
  if (selected.length > size * 2 && selected.startsWith(sym) && selected.endsWith(sym)) {
    const inner = selected.slice(size, -size);
    return { value: value.slice(0, start) + inner + value.slice(end), start, end: start + inner.length };
  }
  const insideBold = sym === '*' && (value[start - 2] === '*' || value[end + 1] === '*');
  const wrapped =
    start >= size && value.slice(start - size, start) === sym && value.slice(end, end + size) === sym;
  if (wrapped && !insideBold) {
    return {
      value: value.slice(0, start - size) + selected + value.slice(end + size),
      start: start - size,
      end: start - size + selected.length
    };
  }
  return {
    value: value.slice(0, start) + sym + selected + sym + value.slice(end),
    start: start + size,
    end: start + size + selected.length
  };
}

// 切换引用 / 无序 / 有序 / 待办列表，支持多行选区与有序编号接续
export function toggleBlock(value, start, end, kind) {
  const { blockStart, blockEnd } = getLineBounds(value, start, end);
  if (isMidLineSelection(value, start, end, blockStart)) {
    return isolateSelection(value, start, end, INSERT_PREFIX[kind]);
  }
  const blockText = value.slice(blockStart, blockEnd);
  const lines = blockText.split('\n');
  const filled = lines.filter((l) => l.trim());
  const isOff = (filled.length > 0 ? filled : lines).every((l) => BLOCK_RE[kind].test(l));
  const prevLine = value.slice(0, Math.max(0, blockStart - 1)).split('\n').pop();
  const prevNum = blockStart > 0 ? /^\s*(\d+)\.\s/.exec(prevLine) : null;
  let num = prevNum ? Number(prevNum[1]) : 0;

  const replaced = lines
    .map((line) => {
      if (lines.length > 1 && !line.trim()) return line;
      if (isOff) return line.replace(BLOCK_RE[kind], '$1$2');
      const existing = BLOCK_PREFIX_RE.exec(line);
      const indent = existing ? existing[1] : /^\s*/.exec(line)[0];
      const rest = existing ? existing[2] : line.slice(indent.length);
      if (kind === 'ol') num += 1;
      return `${indent}${kind === 'ol' ? `${num}. ` : INSERT_PREFIX[kind]}${rest}`;
    })
    .join('\n');

  const nextValue = value.slice(0, blockStart) + replaced + value.slice(blockEnd);
  const blockTail = blockStart + replaced.length;
  if (start !== end) return { value: nextValue, start: blockStart, end: blockTail };
  const caret = Math.max(blockStart, Math.min(blockTail, start + replaced.length - blockText.length));
  return { value: nextValue, start: caret, end: caret };
}

// 循环切换标题级别：正文 → 一级 → 二级 → 三级 → 正文
export function cycleHeading(value, start, end) {
  const { blockStart } = getLineBounds(value, start, end);
  if (isMidLineSelection(value, start, end, blockStart)) {
    return isolateSelection(value, start, end, '# ');
  }
  const tail = value.slice(blockStart);
  const oldPrefix = /^[^\S\n]*(?:(?:#{1,3}|>|[-*][^\S\n]+\[[ xX]\]|[-*]|\d+\.)[^\S\n]+)?/.exec(tail)[0];
  const indent = /^\s*/.exec(oldPrefix)[0];
  const level = (/#+/.exec(oldPrefix) || [''])[0].length;
  const newPrefix = level === 3 ? indent : `${indent}${'#'.repeat(level + 1)} `;
  const delta = newPrefix.length - oldPrefix.length;
  const nextStart = Math.max(blockStart + indent.length, start + delta);
  return {
    value: value.slice(0, blockStart) + newPrefix + tail.slice(oldPrefix.length),
    start: nextStart,
    end: Math.max(nextStart, end + delta)
  };
}

// 回车：清除空前缀，或自动延续列表（有序列表编号递增）
export function applyEnter(value, start, end) {
  if (start !== end) return replaceRange(value, start, end, '\n');
  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  const before = start > 0 ? value.slice(lineStart, start) : '';
  if (EMPTY_PREFIX_RE.test(before)) return replaceRange(value, lineStart, start, '');
  const todo = /^(\s*[-*])\s+\[[ xX]\]\s+\S/.exec(before);
  if (todo) return replaceRange(value, start, start, `\n${todo[1]} [ ] `);
  const ul = /^(\s*[-*])\s+\S/.exec(before);
  if (ul) return replaceRange(value, start, start, `\n${ul[1]} `);
  const ol = /^(\s*)(\d+)\.\s+\S/.exec(before);
  if (ol) return replaceRange(value, start, start, `\n${ol[1]}${Number(ol[2]) + 1}. `);
  return replaceRange(value, start, start, '\n');
}

// 退格：先撤销行首语法前缀的空格，或合并上一行；其他情况返回 null 交给浏览器处理
export function applyBackspace(value, start, end) {
  if (start !== end || start === 0) return null;
  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  // 待办的方框是一个整体，一次删除
  const todo = TODO_PREFIX_RE.exec(value.slice(lineStart, start));
  if (todo) return replaceRange(value, lineStart + todo[1].length, start, '');
  const isPrefix = EMPTY_PREFIX_RE.test(value.slice(lineStart, start));
  if (isPrefix || value[start - 1] === '\n') return replaceRange(value, start - 1, start, '');
  return null;
}

// 勾选或取消第 index 个待办（从 0 开始），其余文字不变
export function toggleTodoAt(value, index) {
  let seen = -1;
  return value.split('\n').map((line) => {
    const { kind, checked } = parseMarkdownLine(line);
    if (kind !== 'todo') return line;
    seen += 1;
    return seen === index ? line.replace(/\[[ xX]\]/, checked ? '[ ]' : '[x]') : line;
  }).join('\n');
}

// 行首输入 [] 加空格时展开为待办；不匹配时原样返回
export function expandTodoShortcut(edit) {
  const { value, start, end } = edit;
  if (start !== end) return edit;
  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  const match = /^(\s*)(?:[-*]\s+)?(?:\[\]|【】)\s$/.exec(start > 0 ? value.slice(lineStart, start) : '');
  return match ? replaceRange(value, lineStart, start, `${match[1]}- [ ] `) : edit;
}
