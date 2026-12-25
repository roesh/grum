import { combineBodyAndTags, extractTags, stripTagsFromBody } from './markdownParser.js';
import { hashText } from './noteFile.js';

const revCache = new WeakMap();
const CONTENT_KEYS = ['id', 'content', 'attachments'];
const REVIEW_KEYS = ['reviewCount', 'lastReviewedAt'];

// 单条闪念的版本号，由“正文.属性.复习”三段组成；附件只取编号与长度，避免反复计算大图
export function getMemoRev(memo) {
  if (!revCache.has(memo)) {
    const content = combineBodyAndTags(stripTagsFromBody(memo.content), extractTags(memo.content));
    const files = (memo.attachments || []).map((a) => `${a.id}:${a.url?.length || 0}`);
    const meta = Object.keys(memo)
      .filter((key) => !CONTENT_KEYS.includes(key) && !REVIEW_KEYS.includes(key))
      .sort()
      .map((key) => [key, memo[key]]);
    const review = [memo.reviewCount || 0, memo.lastReviewedAt || null];
    revCache.set(memo, [[content, files], meta, review].map((v) => hashText(JSON.stringify(v))).join('.'));
  }
  return revCache.get(memo);
}

// 版本号中的正文与属性部分，不含复习记录
export const getContentRev = (rev) => rev.split('.').slice(0, 2).join('.');

export function getRevMap(memos) {
  return Object.fromEntries(memos.map((m) => [m.id, getMemoRev(m)]));
}

export function isSameMemoSet(a, b) {
  if (a.length !== b.length) return false;
  const revs = getRevMap(b);
  return a.every((m) => revs[m.id] === getMemoRev(m));
}

export function mergeReviews(memo, count = 0, last = null) {
  const reviewCount = Math.max(memo.reviewCount || 0, count);
  const lastReviewedAt = [memo.lastReviewedAt, last].filter(Boolean).sort().pop() || null;
  if (reviewCount === (memo.reviewCount || 0) && lastReviewedAt === (memo.lastReviewedAt || null)) return memo;
  return { ...memo, reviewCount, lastReviewedAt };
}

// 双方都有改动时，正文、属性、复习分别合并；只有正文都改过才算冲突
function combineEdits(mine, theirs, baseRev = '') {
  const [baseContent, baseMeta] = baseRev.split('.');
  const [myContent, myMeta] = getMemoRev(mine).split('.');
  const [theirContent] = getMemoRev(theirs).split('.');
  const isConflict = myContent !== theirContent && myContent !== baseContent && theirContent !== baseContent;
  const body = isConflict || myContent === baseContent ? theirs : mine;
  const meta = myMeta === baseMeta ? theirs : mine;
  const merged = { ...meta, content: body.content, attachments: body.attachments };
  merged.reviewCount = mine.reviewCount || 0;
  merged.lastReviewedAt = mine.lastReviewedAt || null;
  return { isConflict, memo: mergeReviews(merged, theirs.reviewCount, theirs.lastReviewedAt) };
}

// 三方合并：base 为双方上次一致时的版本表，用来区分“新增”与“对方已删除”。
// 双方都改了同一条正文时两份都保留，本地那份另存为待整理副本，绝不静默丢弃。
export function mergeMemoLists({ base = {}, local, remote }) {
  const remoteMap = new Map(remote.map((m) => [m.id, m]));
  const localIds = new Set(local.map((m) => m.id));
  const merged = new Map();

  local.forEach((mine) => {
    const theirs = remoteMap.get(mine.id);
    const mineChanged = base[mine.id] !== getMemoRev(mine);
    if (!theirs) {
      if (mineChanged) merged.set(mine.id, mine);
      return;
    }
    if (base[mine.id] === getMemoRev(theirs)) merged.set(mine.id, mine);
    else if (!mineChanged || getMemoRev(mine) === getMemoRev(theirs)) merged.set(mine.id, theirs);
    else {
      const { isConflict, memo } = combineEdits(mine, theirs, base[mine.id]);
      merged.set(mine.id, memo);
      const copyId = `${mine.id}-copy-${getMemoRev(mine).split('.')[0]}`;
      if (isConflict && !remoteMap.has(copyId)) merged.set(copyId, { ...mine, id: copyId, pending: true });
    }
  });
  remote.forEach((theirs) => {
    if (localIds.has(theirs.id)) return;
    if (base[theirs.id] !== getMemoRev(theirs)) merged.set(theirs.id, theirs);
  });
  return Array.from(merged.values()).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}
