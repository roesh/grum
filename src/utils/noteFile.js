import { combineBodyAndTags, extractTags, formatTime, getSimpleDateKey, stripTagsFromBody } from './markdownParser.js';

// 笔记文件格式：每条闪念一个 .md，开头是属性，下面是正文，末尾是图片。
// 复习次数不写进笔记，单独存放，见 getReviewData
const KNOWN_KEYS = ['id', 'created', 'tags', 'status', 'pinned', 'starred', 'source'];
const ATTACHMENT_LINE = /^!\[([^\]]*)\]\((?:\.{1,2}\/)*attachments\/([^)]+)\)$/;
const EXPORT_HEADING = /^## (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/;

export function hashText(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// 带时区的本地时间，精确到秒，方便直接阅读
export function formatLocalIso(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  const offset = -d.getTimezoneOffset();
  const abs = Math.abs(offset);
  const time = [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join(':');
  return `${getSimpleDateKey(d)}T${time}${offset < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

// 新笔记的存放位置：按月分文件夹，文件名为时间加编号末尾；创建后不再改变
export function getNotePath(memo, isTaken = () => false) {
  const [date, time] = formatTime(memo.createdAt).split(' ');
  const safeId = memo.id.replace(/[^\w\u4e00-\u9fff-]/g, '_');
  const base = `${date.slice(0, 7)}/${date}-${time.replace(':', '')}`;
  const short = `${base}-${safeId.slice(-4)}.md`;
  return isTaken(short) ? `${base}-${safeId}.md` : short;
}

export function getAttachmentFile(att) {
  if (att.file) return att.file;
  const subtype = /^data:image\/([\w-]+)/.exec(att.url || '')?.[1] || 'png';
  return `${att.id}.${subtype === 'jpeg' ? 'jpg' : subtype}`;
}

const encodeName = (name) => encodeURIComponent(name).replace(/\(/g, '%28').replace(/\)/g, '%29');

// path 为 memos/ 内的相对路径，用来计算图片链接；extra 为需要原样保留的自定义属性行
export function serializeNote(memo, path, extra = []) {
  const meta = [
    `id: ${memo.id}`,
    `created: ${formatLocalIso(memo.createdAt)}`,
    `tags: [${extractTags(memo.content).join(', ')}]`,
    memo.pending && 'status: pending',
    memo.pinned && 'pinned: true',
    memo.starred && 'starred: true',
    memo.sourceUrl && `source: ${memo.sourceUrl}`,
    ...extra
  ].filter(Boolean);
  const root = '../'.repeat(path.split('/').length);
  const images = (memo.attachments || []).map((att) => {
    const isFile = att.file || att.url?.startsWith('data:');
    const link = isFile ? `${root}attachments/${encodeName(getAttachmentFile(att))}` : att.url;
    return `![${(att.name || '图片').replace(/[[\]\n]/g, ' ')}](${link})`;
  });
  const body = [stripTagsFromBody(memo.content), images.join('\n')].filter(Boolean).join('\n\n');
  return `---\n${meta.join('\n')}\n---\n\n${body}\n`;
}

const unquote = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2');

function parseFrontmatter(lines) {
  const meta = {};
  const extra = [];
  let key = '';
  lines.forEach((line) => {
    const pair = /^([^\s:#-][^:]*):(?:\s+(.*))?$/.exec(line);
    if (pair) key = pair[1].trim().toLowerCase();
    if (!KNOWN_KEYS.includes(key)) {
      if (line.trim()) extra.push(line);
      return;
    }
    const item = /^\s*-\s+(.+)$/.exec(line);
    if (pair) meta[key] = unquote(pair[2] || '');
    else if (item) meta[key] = [meta[key], unquote(item[1])].filter(Boolean).join(',');
  });
  return { meta, extra };
}

function decodeName(name) {
  try {
    return decodeURIComponent(name);
  } catch (err) {
    return name;
  }
}

export function parseNote(rawText) {
  const text = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const front = /^---\n([\s\S]*?\n)?---[ \t]*(?:\n|$)/.exec(text);
  const { meta, extra } = parseFrontmatter(front?.[1]?.split('\n') || []);
  const lines = (front ? text.slice(front[0].length) : text).trimEnd().split('\n');
  const images = [];
  while (lines.length > 0) {
    const last = lines[lines.length - 1].trim();
    const match = ATTACHMENT_LINE.exec(last);
    if (last && !match) break;
    lines.pop();
    if (match) images.unshift({ name: match[1], file: decodeName(match[2]), line: last });
  }
  const created = new Date(meta.created || NaN);
  return {
    id: meta.id || '',
    createdAt: Number.isNaN(created.getTime()) ? '' : created.toISOString(),
    tags: (meta.tags || '').replace(/^\[|\]$/g, '').split(',').map((t) => unquote(t).replace(/^#/, '')).filter(Boolean),
    body: lines.join('\n'),
    images,
    pending: /^pending$/i.test(meta.status || ''),
    pinned: /^true$/i.test(meta.pinned || ''),
    starred: /^true$/i.test(meta.starred || ''),
    sourceUrl: meta.source || '',
    extra
  };
}

// 由解析结果得到闪念；attachments 为已读到的图片，找不到文件的图片链接留在正文里
export function noteToMemo(note, { id, createdAt, attachments = [] }) {
  const missing = note.images.filter((img) => !attachments.some((a) => getAttachmentFile(a) === img.file));
  const body = [note.body, ...missing.map((img) => img.line)].filter(Boolean).join('\n');
  return {
    id,
    content: combineBodyAndTags(stripTagsFromBody(body), [...new Set([...note.tags, ...extractTags(body)])]),
    createdAt,
    pinned: note.pinned,
    starred: note.starred,
    pending: note.pending,
    reviewCount: 0,
    lastReviewedAt: null,
    sourceUrl: note.sourceUrl,
    attachments
  };
}

// 外部备份中的条目：补齐缺少的字段，无法识别的返回 null，避免坏数据让页面打不开
export function normalizeMemo(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const content = typeof raw.content === 'string' ? raw.content : '';
  const attachments = Array.isArray(raw.attachments) ? raw.attachments.filter((a) => a?.id && typeof a.url === 'string') : [];
  if (!content.trim() && attachments.length === 0) return null;
  const created = new Date(raw.createdAt || NaN);
  return {
    ...raw,
    id: String(raw.id || `memo-${hashText(`${raw.createdAt}|${content}`)}`),
    content,
    createdAt: Number.isNaN(created.getTime()) ? new Date().toISOString() : created.toISOString(),
    pinned: Boolean(raw.pinned),
    starred: Boolean(raw.starred),
    pending: Boolean(raw.pending),
    reviewCount: Number(raw.reviewCount) || 0,
    lastReviewedAt: raw.lastReviewedAt || null,
    sourceUrl: typeof raw.sourceUrl === 'string' ? raw.sourceUrl : '',
    attachments
  };
}

export function getReviewData(memos) {
  const reviewed = memos.filter((m) => m.reviewCount > 0).sort((a, b) => (a.id < b.id ? -1 : 1));
  return Object.fromEntries(reviewed.map((m) => [m.id, { count: m.reviewCount, last: m.lastReviewedAt }]));
}

// 导出为单个文件，便于阅读和分享；parseNotesMarkdown 是它的逆操作
export function generateNotesMarkdown(memos) {
  const sorted = [...memos].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const blocks = sorted.map((m) => {
    const tags = extractTags(m.content).map((t) => `#${t}`).join(' ');
    const source = m.sourceUrl && `[来源](${m.sourceUrl})`;
    const parts = [`## ${formatTime(m.createdAt)}`, stripTagsFromBody(m.content), tags, source];
    return parts.filter(Boolean).join('\n\n');
  });
  return `${['# 咕噜记', ...blocks].join('\n\n')}\n`;
}

// 没有时间标题的普通 .md 按一条闪念导入
export function parseNotesMarkdown(rawText) {
  const items = [];
  const text = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text.split('\n').some((line) => EXPORT_HEADING.test(line))) {
    const note = parseNote(text);
    const memo = noteToMemo(note, { createdAt: note.createdAt || new Date().toISOString() });
    return memo.content ? [memo] : [];
  }
  text.split('\n').forEach((line) => {
    const heading = EXPORT_HEADING.exec(line);
    if (heading) items.push({ createdAt: new Date(`${heading[1]}T${heading[2]}:00`).toISOString(), lines: [] });
    else items[items.length - 1]?.lines.push(line);
  });
  return items.map(({ createdAt, lines }) => {
    const raw = lines.join('\n').trimEnd();
    const source = /(?:^|\n)\[来源\]\((\S+)\)$/.exec(raw);
    const note = parseNote('');
    note.body = source ? raw.slice(0, source.index) : raw;
    note.sourceUrl = source ? source[1] : '';
    return noteToMemo(note, { createdAt });
  }).filter((m) => m.content);
}
