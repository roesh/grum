// 从文本中提取所有 #标签（自动忽略 Markdown 标题如 `# 标题`）
export function extractTags(text) {
  if (!text) return [];
  const regex = /(?:^|\s)#([^\s#.,!?;:"'()[\]{}]+)/g;
  const matches = [];
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (!matches.includes(match[1])) {
      matches.push(match[1]);
    }
  }
  return matches;
}

// 将正文中的 #标签 剥离，使正文干净纯粹，标签统一在卡片底部展示（保留缩进与段落空行）
export function stripTagsFromBody(text) {
  if (!text) return '';
  const tagRegex = /(^|\s)#([^\s#.,!?;:"'()[\]{}]+)/g;
  const lines = [];
  text.replace(/\r\n?/g, '\n').split('\n').forEach((line) => {
    const stripped = line.replace(tagRegex, '$1');
    if (stripped === line) {
      lines.push(line.trimEnd());
      return;
    }
    if (!stripped.trim()) return;
    const indent = /^\s*/.exec(line)[0];
    lines.push(indent + stripped.trim().replace(/\s{2,}/g, ' '));
  });
  return lines.join('\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd();
}

// 编辑时抽离光标之前已用空格/换行确认的 #标签；没有可抽离的标签时返回 null
export function extractCompletedTags(text, cursor) {
  const regex = /(^|\s)#([^\s#.,!?;:"'()[\]{}]+)(?=\s)/g;
  const tags = [];
  let body = '';
  let last = 0;
  let nextCursor = cursor;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const start = match.index + match[1].length;
    const tagEnd = start + 1 + match[2].length;
    if (cursor <= tagEnd) break;
    const end = text[tagEnd] === '\n' ? tagEnd : tagEnd + 1;
    if (!tags.includes(match[2])) tags.push(match[2]);
    body += text.slice(last, start);
    last = end;
    nextCursor -= end - start;
  }
  if (tags.length === 0) return null;
  return { body: body + text.slice(last), tags, cursor: Math.max(0, nextCursor) };
}

const INLINE_TOKEN_RE =
  /(\*{3}[^*\n]+\*{3}|\*{2}[^*\n]+\*{2}|==[^=\n]+==|~~[^~\n]+~~|`[^`\n]+`|\*[^*\s\n](?:[^*\n]*[^*\s\n])?\*)/g;
const INLINE_MARKERS = [
  ['***', 'boldItalic'],
  ['**', 'bold'],
  ['==', 'highlight'],
  ['~~', 'strike'],
  ['`', 'code'],
  ['*', 'italic']
];

// 将单行 Markdown 无损切分为行内样式片段（编辑器与卡片共用同一套词法）
export function tokenizeInlineMarkdown(line) {
  if (!line) return [];
  return line.split(INLINE_TOKEN_RE).filter(Boolean).map((part) => {
    const hit = INLINE_MARKERS.find(
      ([mk]) => part.length > mk.length * 2 && part.startsWith(mk) && part.endsWith(mk)
    );
    if (!hit) return { type: 'text', marker: '', content: part };
    return { type: hit[1], marker: hit[0], content: part.slice(hit[0].length, -hit[0].length) };
  });
}

// 解析单行 Markdown 的块级类型，并逐字符保留缩进与语法符号
export function parseMarkdownLine(line) {
  if (!line.trim()) return { kind: 'blank', indent: '', marker: '', content: line };
  if (/^\s*(?:---+|\*\*\*+)\s*$/.test(line)) {
    return { kind: 'hr', indent: '', marker: '', content: line };
  }
  const heading = /^(\s*)(#{1,3}\s+)(.*)$/.exec(line);
  if (heading) {
    const level = heading[2].trim().length;
    return { kind: 'heading', level, indent: heading[1], marker: heading[2], content: heading[3] };
  }
  const ul = /^(\s*)([-*]\s+)(.*)$/.exec(line);
  if (ul) return { kind: 'ul', indent: ul[1], marker: ul[2], content: ul[3] };
  const ol = /^(\s*)((\d+)\.\s+)(.*)$/.exec(line);
  if (ol) return { kind: 'ol', num: Number(ol[3]), indent: ol[1], marker: ol[2], content: ol[4] };
  const quote = /^(\s*)(>\s?)(.*)$/.exec(line);
  if (quote) return { kind: 'quote', indent: quote[1], marker: quote[2], content: quote[3] };
  return { kind: 'paragraph', indent: '', marker: '', content: line };
}

// 解析拖入的网页文字：拆分正文与标签、提取链接，并在无标签时推荐分类
export function parseDroppedContent(text, html = '') {
  const body = stripTagsFromBody(text).trim();
  let tags = extractTags(text);
  if (body && tags.length === 0) {
    if (/[\u3040-\u30ff]/.test(body)) tags = ['语言学习/日语'];
    else if (/^[A-Za-z0-9\s.,!?;:'"*=—()-]+$/.test(body)) tags = ['语言学习/英语'];
    else tags = ['摘抄'];
  }
  const href = /href=["'](https?:\/\/[^"']+)["']/i.exec(html);
  return { body, tags, sourceUrl: href ? href[1] : '' };
}

// 将剥离标签后的正文与底部标签列表重新组合为完整 Markdown 存储串
export function combineBodyAndTags(bodyText, tagsList = []) {
  const cleanBody = (bodyText || '').replace(/^(?:[ \t]*\n)+/, '').trimEnd();
  const uniqueTags = Array.from(
    new Set(tagsList.map((t) => t.replace(/^#+/, '').trim()).filter(Boolean))
  );
  const tagLine = uniqueTags.map((t) => `#${t}`).join(' ');
  if (!cleanBody && !tagLine) return '';
  if (!cleanBody) return tagLine;
  if (!tagLine) return cleanBody;
  return `${cleanBody}\n${tagLine}`;
}

// 构建多级标签树 (如 #语言学习/英语)
export function buildTagTree(memos) {
  const tagCounts = {};
  memos.forEach((memo) => {
    const tags = extractTags(memo.content);
    tags.forEach((t) => {
      tagCounts[t] = (tagCounts[t] || 0) + 1;
      const parts = t.split('/');
      if (parts.length > 1) {
        const parent = parts[0];
        tagCounts[parent] = (tagCounts[parent] || 0) + 1;
      }
    });
  });

  const tree = {};
  Object.keys(tagCounts).forEach((fullTag) => {
    const parts = fullTag.split('/');
    const root = parts[0];
    if (!tree[root]) {
      tree[root] = { name: root, fullTag: root, count: 0, children: {} };
    }
    if (parts.length === 1) {
      tree[root].count = tagCounts[root];
    } else {
      const childName = parts.slice(1).join('/');
      tree[root].children[fullTag] = {
        name: childName,
        fullTag: fullTag,
        count: tagCounts[fullTag]
      };
      if (!tree[root].count) {
        tree[root].count = tagCounts[root];
      }
    }
  });
  return Object.values(tree).sort((a, b) => b.count - a.count);
}

// 格式化时间戳为 YYYY-MM-DD HH:mm
export function formatTime(isoStr) {
  const d = new Date(isoStr);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 获取日期 Key (YYYY-MM-DD)
export function getSimpleDateKey(dateObj) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}`;
}

// 按日期分组生成每日 Obsidian Thino 格式内容 ({ '2026-11-04': '- 14:20 内容 #标签\n...' })
export function groupMemosByDateForObsidian(memos) {
  const byDate = {};
  memos.forEach((m) => {
    const d = new Date(m.createdAt);
    const pad = (n) => String(n).padStart(2, '0');
    const dateStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const timeStr = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    if (!byDate[dateStr]) byDate[dateStr] = [];

    const tags = extractTags(m.content).map((t) => `#${t}`).join(' ');
    const source = m.sourceUrl ? `[来源](${m.sourceUrl})` : '';
    const suffix = [tags, source].filter(Boolean).join(' ');
    // 多行正文以两格缩进续行，保留标题、列表等结构，仍属于同一个列表项
    const bodyLines = stripTagsFromBody(m.content).split('\n');
    if (bodyLines.length > 1 && suffix) bodyLines.push(suffix);
    else if (suffix) bodyLines[0] = [bodyLines[0], suffix].filter(Boolean).join(' ');
    const block = bodyLines.map((l, i) => (i === 0 || !l ? l : `  ${l}`)).join('\n');
    byDate[dateStr].push(`- ${timeStr} ${block}`);
  });
  return byDate;
}

// 生成汇总版纯净 Obsidian Thino Markdown（不含任何后台复习次数污染）
export function generateObsidianDailyNotesMarkdown(memos) {
  const byDate = groupMemosByDateForObsidian(memos);
  let md = `# 大嘴怪闪念笔记 (Obsidian Thino 格式)\n\n`;
  Object.keys(byDate)
    .sort((a, b) => b.localeCompare(a))
    .forEach((date) => {
      md += `## ${date}\n\n`;
      byDate[date].forEach((line) => {
        md += `${line}\n`;
      });
      md += `\n`;
    });
  return md;
}

// 解析 Obsidian Thino 格式（含日期标题与缩进续行），是上方导出函数的逆操作
export function parseObsidianMarkdown(text) {
  const items = [];
  let date = getSimpleDateKey(new Date());
  let current = null;
  text.replace(/\r\n?/g, '\n').split('\n').forEach((line) => {
    const dateMatch = /^#{1,2}\s+(\d{4}-\d{2}-\d{2})\s*$/.exec(line);
    const itemMatch = /^-\s+(\d{1,2}):(\d{2})\s+(.*)$/.exec(line);
    if (dateMatch) {
      date = dateMatch[1];
      current = null;
    } else if (itemMatch) {
      const time = `${itemMatch[1].padStart(2, '0')}:${itemMatch[2]}:00`;
      current = { createdAt: new Date(`${date}T${time}`).toISOString(), lines: [itemMatch[3]] };
      items.push(current);
    } else if (current && (!line.trim() || line.startsWith('  '))) {
      current.lines.push(line.slice(2));
    } else {
      current = null;
    }
  });
  return items.map(({ createdAt, lines }) => {
    const raw = lines.join('\n').trimEnd();
    const source = /\s*\[来源\]\((\S+)\)$/.exec(raw);
    const full = source ? raw.slice(0, source.index) : raw;
    return {
      createdAt,
      content: combineBodyAndTags(stripTagsFromBody(full), extractTags(full)),
      sourceUrl: source ? source[1] : ''
    };
  });
}

// 生成与内容分离的后台元数据 JSON (Sidecar Metadata)
export function generateSidecarMetadata(memos) {
  const metaMap = {};
  memos.forEach((m) => {
    metaMap[m.id] = {
      id: m.id,
      createdAt: m.createdAt,
      reviewCount: m.reviewCount || 0,
      lastReviewedAt: m.lastReviewedAt || null,
      pinned: Boolean(m.pinned),
      starred: Boolean(m.starred),
      pending: Boolean(m.pending),
      sourceUrl: m.sourceUrl || '',
      attachmentCount: m.attachments ? m.attachments.length : 0
    };
  });
  return metaMap;
}
