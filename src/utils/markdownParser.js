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

// 将正文中的 #标签 剥离，使正文干净纯粹，标签统一在卡片底部展示
export function stripTagsFromBody(text) {
  if (!text) return '';
  const cleanedLines = text
    .split('\n')
    .map((line) => {
      return line
        .replace(/(^|\s)#([^\s#.,!?;:"'()[\]{}]+)/g, '$1')
        .replace(/\s{2,}/g, ' ')
        .trim();
    })
    .filter((line, idx, arr) => {
      if (line === '' && (idx === 0 || idx === arr.length - 1)) return false;
      return true;
    });
  return cleanedLines.join('\n').trim();
}

// 将剥离标签后的正文与底部标签列表重新组合为完整 Markdown 存储串
export function combineBodyAndTags(bodyText, tagsList = []) {
  const cleanBody = (bodyText || '').trim();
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

    const bodyClean = stripTagsFromBody(m.content).replace(/\n+/g, ' ');
    const tags = extractTags(m.content)
      .map((t) => `#${t}`)
      .join(' ');
    const sourceSuffix = m.sourceUrl ? ` [来源](${m.sourceUrl})` : '';
    const combined = [bodyClean, tags].filter(Boolean).join(' ');
    byDate[dateStr].push(`- ${timeStr} ${combined}${sourceSuffix}`);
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
      sourceUrl: m.sourceUrl || '',
      attachmentCount: m.attachments ? m.attachments.length : 0
    };
  });
  return metaMap;
}
