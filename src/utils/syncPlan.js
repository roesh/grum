import { stripTagsFromBody } from './markdownParser.js';
import { getContentRev, getMemoRev, mergeMemoLists, mergeReviews } from './memoMerge.js';

export const DEFAULT_LIMITS = { maxCount: 50, maxPercent: 50 };
const MIN_PERCENT_CHANGES = 5; // 只有几条笔记时，改动一两条就会超过比例，不必每次都问

const withReviews = (memos, reviews) =>
  memos.map((m) => mergeReviews(m, reviews[m.id]?.count, reviews[m.id]?.last));

// 合并文件夹中的改动：没变的笔记沿用应用内版本，缺少的视为已在文件夹中删除
export function mergeFolder(memos, { entries, reviews }, state) {
  const remote = [];
  const memoById = new Map(memos.map((m) => [m.id, m]));
  entries.forEach((entry, id) => {
    if (entry.changed && !entry.held) remote.push(entry.memo);
    else if (memoById.has(id)) remote.push(memoById.get(id));
  });
  // 笔记文件全部消失时按意外处理，重新写入而不是清空应用
  const base = entries.size === 0 ? {} : Object.fromEntries(Object.entries(state).map(([id, s]) => [id, s.rev]));
  return withReviews(mergeMemoLists({ base, local: memos, remote }), reviews);
}

// 用户指定以哪一边为准时使用。以文件夹为准时，scan 必须已读出全部笔记内容。
// 任何一边新增、另一边从未有过的笔记始终保留
export function pickSide(side, memos, { entries, reviews }, state) {
  const memoById = new Map(memos.map((m) => [m.id, m]));
  const isNew = (id) => !state[id];
  const picked = [];
  if (side === 'app') {
    picked.push(...memos);
    entries.forEach((entry, id) => {
      if (!memoById.has(id) && isNew(id) && entry.memo && !entry.held) picked.push(entry.memo);
    });
  } else {
    entries.forEach((entry, id) => {
      const mine = memoById.get(id);
      if (entry.memo && !entry.held) picked.push(mergeReviews(entry.memo, mine?.reviewCount, mine?.lastReviewedAt));
      else if (mine) picked.push(mine);
    });
    picked.push(...memos.filter((m) => !entries.has(m.id) && isNew(m.id)));
  }
  return withReviews(picked, reviews).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

const revOf = (memo) => getContentRev(getMemoRev(memo));
const toRevs = (memos) => new Map(memos.map((m) => [m.id, revOf(m)]));

function countLosses(before, after) {
  const removed = [];
  const updated = [];
  before.forEach((rev, id) => {
    if (!after.has(id)) removed.push(id);
    else if (after.get(id) !== rev) updated.push(id);
  });
  return { removed, updated };
}

// 统计这次同步会删除或改写多少已有内容（新增不算），超过上限时返回供用户确认的摘要，否则返回 null
export function reviewSync(before, merged, { entries }, state, { maxCount, maxPercent }) {
  const after = toRevs(merged);
  const inFolder = new Map();
  entries.forEach((entry, id) => {
    if (!entry.held) inFolder.set(id, entry.changed ? revOf(entry.memo) : getContentRev(state[id].rev));
  });
  const isEmptied = entries.size === 0 && Object.keys(state).length > 0;
  const app = isEmptied
    ? { removed: before.filter((m) => state[m.id]).map((m) => m.id), updated: [] }
    : countLosses(toRevs(before), after);
  const folder = countLosses(inFolder, after);
  const count = new Set([...app.removed, ...app.updated, ...folder.removed, ...folder.updated]).size;
  const total = Math.max(before.length, entries.size, Object.keys(state).length);
  const percent = total > 0 ? Math.round((count / total) * 100) : 0;
  const isOver = count > maxCount || (count >= MIN_PERCENT_CHANGES && (count / total) * 100 > maxPercent);
  if (!isOver) return null;
  return { count, percent };
}

function countDiff(from, to) {
  const { removed, updated } = countLosses(from, to);
  const added = Array.from(to.keys()).filter((id) => !from.has(id));
  return { added: added.length, updated: updated.length, removed: removed.length };
}

const maxTime = (times) => times.reduce((a, b) => Math.max(a, b), 0);

const summarize = (memos, others, sinceSync, lastEdit) => ({
  count: memos.length,
  chars: memos.reduce((sum, m) => sum + stripTagsFromBody(m.content).replace(/\s/g, '').length, 0),
  newest: maxTime(memos.map((m) => new Date(m.createdAt).getTime())),
  onlyHere: memos.filter((m) => !others.has(m.id)).length,
  sinceSync,
  lastEdit
});

// 列出两边的数量、新旧与差异，供用户判断以哪边为准。scan 必须已读出全部笔记内容；
// externalIds 为上次同步后在文件夹中被改过或新增的笔记。应用自己写入文件的时间不算文件夹的修改
export function compareSides(memos, scan, state, externalIds, lastEditAt) {
  const files = Array.from(scan.entries.values()).filter((e) => e.memo && !e.held);
  const folderMemos = files.map((e) => e.memo);
  const appRevs = toRevs(memos);
  const folderRevs = toRevs(folderMemos);
  const synced = new Map(Object.entries(state).map(([id, s]) => [id, getContentRev(s.rev)]));
  const hasSynced = synced.size > 0;
  const appSince = hasSynced ? countDiff(synced, appRevs) : null;
  const folderSince = hasSynced ? countDiff(synced, folderRevs) : null;
  const folderEdit = maxTime(files.filter((e) => externalIds.has(e.memo.id)).map((e) => e.mtime));
  const app = summarize(memos, folderRevs, appSince, lastEditAt || maxTime(memos.map((m) => new Date(m.createdAt).getTime())));
  const folder = summarize(folderMemos, appRevs, folderSince, folderEdit);

  // 只按“新增或修改”比较新旧；单纯少了笔记不算更新，以免误导用户选择会丢内容的一边
  const isAppEdited = !appSince || appSince.added + appSince.updated > 0;
  let newer = null;
  if (memos.length > 0 && folderMemos.length > 0) {
    if (isAppEdited && folderEdit) newer = app.lastEdit === folderEdit ? null : app.lastEdit > folderEdit ? 'app' : 'folder';
    else if (isAppEdited) newer = 'app';
    else if (folderEdit) newer = 'folder';
  }

  const folderById = new Map(folderMemos.map((m) => [m.id, m]));
  const toItem = (memo, where) => ({
    id: memo.id,
    where,
    createdAt: memo.createdAt,
    title: stripTagsFromBody(memo.content).split('\n').find((l) => l.trim())?.replace(/^[#>\s-]+/, '').slice(0, 60) || '（没有文字）'
  });
  const items = [
    ...memos.filter((m) => !folderRevs.has(m.id)).map((m) => toItem(m, '只在咕噜记')),
    ...folderMemos.filter((m) => !appRevs.has(m.id)).map((m) => toItem(m, '只在文件夹')),
    ...memos.filter((m) => folderById.has(m.id) && folderRevs.get(m.id) !== appRevs.get(m.id)).map((m) => toItem(m, '内容不同'))
  ];
  return {
    app,
    folder,
    newer,
    items,
    different: items.filter((i) => i.where === '内容不同').length,
    // 选择某一边后，另一边会发生的变化
    ifApp: countDiff(folderRevs, toRevs(pickSide('app', memos, scan, state))),
    ifFolder: countDiff(appRevs, toRevs(pickSide('folder', memos, scan, state)))
  };
}

export function describeChanges(before, after) {
  const old = new Map(before.map((m) => [m.id, m]));
  const ids = new Set(after.map((m) => m.id));
  const added = after.filter((m) => !old.has(m.id));
  const conflicts = added.filter((m) => m.id.includes('-copy-')).length;
  const updated = after.filter((m) => old.has(m.id) && getMemoRev(old.get(m.id)) !== getMemoRev(m)).length;
  const removed = before.filter((m) => !ids.has(m.id)).length;
  return [
    updated > 0 && `更新 ${updated} 条`,
    added.length > conflicts && `新增 ${added.length - conflicts} 条`,
    removed > 0 && `删除 ${removed} 条`,
    conflicts > 0 && `${conflicts} 条与你的修改冲突，已另存为待整理`
  ].filter(Boolean).join('，');
}
