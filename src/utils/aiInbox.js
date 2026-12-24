import { combineBodyAndTags, extractTags, stripTagsFromBody } from './markdownParser.js';

// AI 收件箱协议：每条待整理闪念对应一个带 frontmatter 的 .md，AI 改完标记 status: done 后由应用回收
const RESERVED_NAMES = /^(?:_.*|\..*|agents\.md|claude\.md|gemini\.md|readme\.md)$/i;

export function isInboxNote(name) {
  return /\.md$/i.test(name) && !RESERVED_NAMES.test(name);
}

export function getInboxFileName(id) {
  return `${id.replace(/[^\w\u4e00-\u9fff-]/g, '_')}.md`;
}

export function hashText(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// 内容版本号：用于判断 AI 整理期间用户是否又改过这条闪念
export function getContentRev(content) {
  return hashText(combineBodyAndTags(stripTagsFromBody(content), extractTags(content)));
}

export function serializeInboxNote(memo) {
  const meta = [
    `id: ${memo.id}`,
    'status: pending',
    `tags: [${extractTags(memo.content).join(', ')}]`,
    `created: ${memo.createdAt}`,
    memo.sourceUrl && `source: ${memo.sourceUrl}`,
    memo.attachments?.length > 0 && `attachments: ${memo.attachments.length}`,
    `rev: ${getContentRev(memo.content)}`
  ].filter(Boolean);
  return `---\n${meta.join('\n')}\n---\n\n${stripTagsFromBody(memo.content)}\n`;
}

const unquote = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2');

export function parseInboxNote(name, rawText, lastModified = 0) {
  const text = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const front = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text);
  const meta = {};
  let listKey = '';
  (front ? front[1].split('\n') : []).forEach((line) => {
    const item = /^\s*-\s+(.+)$/.exec(line);
    const pair = /^([\w-]+):\s*(.*)$/.exec(line);
    if (item && listKey) {
      meta[listKey] = [meta[listKey], unquote(item[1])].filter(Boolean).join(',');
    } else if (pair) {
      listKey = pair[1].toLowerCase();
      meta[listKey] = unquote(pair[2]);
    }
  });
  const rawBody = front ? text.slice(front[0].length) : text;
  const metaTags = (meta.tags || '').replace(/^\[|\]$/g, '').split(',').map(unquote);
  const tags = [...metaTags, ...extractTags(rawBody)];
  const content = combineBodyAndTags(stripTagsFromBody(rawBody), tags);
  const done = /^(?:done|organized|已整理)$/i.test(meta.status || '');
  return {
    name,
    lastModified,
    id: meta.id || '',
    rev: meta.rev || '',
    done,
    content,
    createdAt: meta.created || '',
    sourceUrl: meta.source || '',
    untouched: Boolean(meta.id) && !done && getContentRev(content) === meta.rev
  };
}

function toMemo(entry, id, pending) {
  const created = new Date(entry.createdAt || Date.now());
  return {
    id,
    content: entry.content,
    createdAt: (Number.isNaN(created.getTime()) ? new Date() : created).toISOString(),
    pinned: false,
    starred: false,
    pending,
    reviewCount: 0,
    lastReviewedAt: null,
    sourceUrl: entry.sourceUrl,
    attachments: []
  };
}

// 将 AI 处理完的文件合并进闪念列表；双方都改过时保留用户版本，并把 AI 版本另存为新的待整理闪念
export function mergeInboxEntries(memos, entries) {
  const result = { memos, consumed: [], organized: 0, added: 0, conflicts: 0 };
  entries.forEach((entry) => {
    if (!entry.content) return;
    const target = result.memos.find(
      (m) => m.id === entry.id || getInboxFileName(m.id) === entry.name
    );
    if (!entry.done && (target || entry.id)) return;
    result.consumed.push(entry);

    if (target) {
      const current = getContentRev(target.content);
      if (current === entry.rev || current === getContentRev(entry.content)) {
        result.memos = result.memos.map((m) =>
          m.id === target.id ? { ...m, content: entry.content, pending: false } : m
        );
        result.organized += 1;
        return;
      }
    }
    // 编号由文件内容推导，同一文件重复读取时不会产生重复闪念
    const newId = `ai-${hashText(`${entry.name}|${entry.lastModified}|${entry.content}`)}`;
    if (result.memos.some((m) => m.id === newId)) return;
    result.memos = [toMemo(entry, newId, Boolean(target) || !entry.done), ...result.memos];
    if (target) result.conflicts += 1;
    else result.added += 1;
  });
  return result;
}

export function generateInboxTagList(tagTree) {
  const rows = tagTree.flatMap((root) => [root, ...Object.values(root.children)]);
  return `# 现有标签（自动生成，请勿编辑）\n\n${rows.map((t) => `- ${t.fullTag} (${t.count})`).join('\n')}\n`;
}

export const AI_PROMPT =
  '请先阅读当前目录下的 AI-Inbox/AGENTS.md，按其中的规则整理 AI-Inbox/ 里所有 status: pending 的闪念，完成后告诉我处理了哪几条。';

export const AI_GUIDE = `# 大嘴怪闪念 · AI 协作说明

本目录是闪念应用与 AI 之间的收件箱。你可以按自己的偏好修改本文件，应用不会覆盖它。

## 整理待整理的闪念

1. 找出本目录中 \`status: pending\` 的 .md 文件，每个文件是一条闪念。
2. 整理正文：修正错字、理顺排版。保留原意和原文信息，不要编造内容。
3. 填写 \`tags\`，例如 \`tags: [语言学习/英语, 摘抄]\`。优先使用 \`_tags.md\` 中已有的标签，层级用 / 分隔。
4. 最后把 \`status\` 改为 \`done\`。应用会收回内容并删除该文件。

拿不准的闪念请保持 pending，不要改成 done。不要修改 \`id\` 和 \`rev\`。

## 添加新闪念

在本目录新建一个 .md 文件，文件名任意（不要以 _ 开头），不要写 \`id\`：

\`\`\`
---
status: done
tags: [读书笔记]
source: https://example.com
---

正文，支持 Markdown
\`\`\`

\`status\` 省略时，新闪念会带上待整理标记。所有字段都可以省略，只写正文也能导入。

## 正文支持的格式

一到三级标题、无序与有序列表、引用、分隔线、**加粗**、*斜体*、==高亮==、~~删除线~~、\`行内代码\`。

## 不要修改

上级目录的 \`bigmouth-memos.json\`、\`.bigmouth-meta.json\`、\`Obsidian-Thino-Memos.md\` 和 \`DailyNotes/\` 由应用生成，改动会被覆盖。可以读取它们来了解已有笔记。
`;
