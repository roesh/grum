export function generateTagList(tagTree) {
  const rows = tagTree.flatMap((root) => [root, ...Object.values(root.children)]);
  return `# 现有标签（自动生成，请勿编辑）\n\n${rows.map((t) => `- ${t.fullTag} (${t.count})`).join('\n')}\n`;
}

export const AI_PROMPT =
  '请先阅读当前目录下的 AGENTS.md，按其中的规则整理 memos/ 里所有 status: pending 的闪念，完成后告诉我处理了哪几条。';

export const AI_GUIDE = `# 咕噜记笔记文件夹

这里存放咕噜记的闪念。你可以直接读写这些文件，应用会自动读回改动。本文件可以按自己的习惯修改，应用不会覆盖它。

## 目录

- \`memos/\`：每条闪念一个 .md 文件，按月份分文件夹。可以改名或移动到其他子文件夹。
- \`attachments/\`：闪念中的图片。
- \`.grum/tags.md\`：现有标签列表，自动更新。
- \`.grum/reviews.json\`：复习记录，由应用维护，请勿修改。

## 文件格式

\`\`\`
---
id: memo-1798160220000-a1b2
created: 2026-12-24T17:57:00+08:00
tags: [读书, 想法/写作]
status: pending
source: https://example.com
---

正文，支持 Markdown
\`\`\`

- \`id\`：由应用生成，不要修改。
- \`tags\`：层级用 / 分隔，正文里不需要再写标签。
- \`status: pending\`：表示待整理。整理完删掉这一行，或改为 done。
- \`pinned: true\`、\`starred: true\`：置顶、星标，可省略。
- 其他自定义属性会原样保留。

正文支持一到三级标题、无序与有序列表、待办列表（\`- [ ]\` 未完成，\`- [x]\` 已完成）、引用、分隔线、**加粗**、*斜体*、==高亮==、~~删除线~~、\`行内代码\`、三个反引号的代码块、表格，以及 [文字](网址) 链接。

## 整理待整理的闪念

1. 找出 \`memos/\` 中 \`status: pending\` 的文件。
2. 修正错字、理顺排版。保留原意和原文信息，不要编造内容。
3. 填写 \`tags\`，优先使用 \`.grum/tags.md\` 中已有的标签。
4. 删掉 \`status: pending\`。拿不准的请保持不变。

## 添加与删除

在 \`memos/\` 中新建 .md 文件即可添加闪念，只写正文也可以，应用会补上开头的属性。删除文件就会删除对应的闪念，除非用户要求，不要删除。
`;
