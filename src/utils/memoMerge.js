import { getContentRev, hashText } from './aiInbox.js';

const revCache = new WeakMap();

// 单条闪念的完整版本号（正文与所有元数据）；附件只取编号与长度，避免反复计算大图
export function getMemoRev(memo) {
  if (!revCache.has(memo)) {
    const fields = Object.keys(memo).sort().map((key) => {
      const value = key === 'attachments'
        ? (memo.attachments || []).map((a) => `${a.id}:${a.url?.length || 0}`)
        : memo[key];
      return [key, value];
    });
    revCache.set(memo, hashText(JSON.stringify(fields)));
  }
  return revCache.get(memo);
}

export function getRevMap(memos) {
  return Object.fromEntries(memos.map((m) => [m.id, getMemoRev(m)]));
}

export function isSameMemoSet(a, b) {
  if (a.length !== b.length) return false;
  const revs = getRevMap(b);
  return a.every((m) => revs[m.id] === getMemoRev(m));
}

function mergeEdited(local, remote) {
  return {
    ...remote,
    ...local,
    reviewCount: Math.max(local.reviewCount || 0, remote.reviewCount || 0),
    lastReviewedAt: [local.lastReviewedAt, remote.lastReviewedAt].filter(Boolean).sort().pop() || null
  };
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
    const theirsChanged = base[mine.id] !== getMemoRev(theirs);
    if (!mineChanged || getMemoRev(mine) === getMemoRev(theirs)) merged.set(mine.id, theirs);
    else if (!theirsChanged) merged.set(mine.id, mine);
    else if (getContentRev(mine.content) === getContentRev(theirs.content)) {
      merged.set(mine.id, mergeEdited(mine, theirs));
    } else {
      merged.set(mine.id, theirs);
      const copyId = `${mine.id}-copy-${getContentRev(mine.content)}`;
      if (!remoteMap.has(copyId)) merged.set(copyId, { ...mine, id: copyId, pending: true });
    }
  });
  remote.forEach((theirs) => {
    if (localIds.has(theirs.id)) return;
    if (base[theirs.id] !== getMemoRev(theirs)) merged.set(theirs.id, theirs);
  });
  return Array.from(merged.values()).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}
