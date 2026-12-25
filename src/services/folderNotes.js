import { getAttachmentFile, getNotePath, getReviewData, hashText, noteToMemo, parseNote, serializeNote } from '../utils/noteFile.js';
import { AI_GUIDE } from '../utils/aiGuide.js';
import { getContentRev, getMemoRev } from '../utils/memoMerge.js';
import { FOLDER_STATE_STORE, readStoredRecords, readStoredValue, updateStoredRecords, updateStoredValue } from './browserStore.js';

const HANDLE_KEY = 'savedDirectoryHandle';
const NOTES_DIR = 'memos';
const ATTACHMENTS_DIR = 'attachments';
const APP_DIR = '.grum';
const REVIEWS_FILE = 'reviews.json';
const SETTLE_MS = 1500;

// 本次打开期间删除的笔记的位置与自定义属性，撤销删除时按原样写回
const removedNotes = new Map();

export async function saveDirectoryHandle(handle) {
  await updateStoredValue(HANDLE_KEY, () => handle).catch(() => {});
}

export async function loadDirectoryHandle() {
  return readStoredValue(HANDLE_KEY).catch(() => null);
}

// 同步设置：syncInterval 为间隔分钟数，syncLimits 为需要确认的改动上限，lastEditAt 为最近一次修改的时间
export async function saveSyncSetting(key, value) {
  await updateStoredValue(key, () => value).catch(() => {});
}

export async function loadSyncSetting(key) {
  return readStoredValue(key).catch(() => null);
}

// --- 上次同步时每条笔记的状态 { [id]: { path, mtime, hash, rev, files } }，用于判断哪一方有改动 ---
export async function loadFolderState(dirHandle) {
  const saved = await loadDirectoryHandle();
  if (!saved || !(await saved.isSameEntry(dirHandle))) return {};
  return readStoredRecords(FOLDER_STATE_STORE);
}

export async function saveFolderState(state) {
  await updateStoredRecords(FOLDER_STATE_STORE, state);
}

const orNull = (promise) =>
  promise.catch((err) => {
    if (err?.name === 'NotFoundError') return null;
    throw err;
  });

async function readTextFile(dir, name) {
  const handle = dir && (await orNull(dir.getFileHandle(name)));
  return handle ? (await handle.getFile()).text() : null;
}

async function writeFile(dir, name, data) {
  const handle = await dir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(data);
  await writable.close();
  return (await handle.getFile()).lastModified;
}

async function listNotes(dir, prefix = '') {
  const found = [];
  for await (const [name, handle] of dir.entries()) {
    if (name.startsWith('.')) continue;
    if (handle.kind === 'directory') found.push(...(await listNotes(handle, `${prefix}${name}/`)));
    else if (/\.md$/i.test(name)) found.push({ path: prefix + name, name, dir, file: await handle.getFile() });
  }
  return found;
}

const toDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

async function loadAttachments(dirHandle, images, known) {
  if (images.length === 0) return [];
  const dir = await orNull(dirHandle.getDirectoryHandle(ATTACHMENTS_DIR));
  const loaded = [];
  for (const { file, name } of images) {
    const existing = known.get(file);
    const handle = !existing && dir && !file.includes('/') && (await orNull(dir.getFileHandle(file)));
    if (existing) loaded.push(existing);
    else if (handle) loaded.push({ id: file.replace(/\.\w+$/, ''), name, file, url: await toDataUrl(await handle.getFile()) });
  }
  return loaded;
}

// --- 扫描文件夹：未改动的笔记只比较修改时间，不重复读取。
// entries 按编号索引；readAll 时读出全部内容；held 表示文件刚改过或内容为空，本轮不读也不写 ---
export async function scanFolder(dirHandle, state, memos, { readAll = false } = {}) {
  const notesDir = await orNull(dirHandle.getDirectoryHandle(NOTES_DIR));
  const idByPath = new Map(Object.entries(state).map(([id, s]) => [s.path, id]));
  const files = notesDir ? await listNotes(notesDir) : [];
  // 位置没变的文件优先认领编号，复制出来的副本会得到新编号
  files.sort((a, b) => idByPath.has(b.path) - idByPath.has(a.path) || (a.path < b.path ? -1 : 1));
  const memoById = new Map(memos.map((m) => [m.id, m]));
  const known = new Map(memos.flatMap((m) => (m.attachments || []).map((a) => [getAttachmentFile(a), a])));
  const entries = new Map();

  for (const { path, name, dir, file } of files) {
    const knownId = idByPath.get(path);
    const entry = { path, name, dir, mtime: file.lastModified, changed: false, held: false };
    if (!readAll && knownId && state[knownId].mtime === file.lastModified) {
      entries.set(knownId, entry);
      continue;
    }
    const text = await file.text();
    entry.hash = hashText(text);
    if (!readAll && knownId && state[knownId].hash === entry.hash) {
      entries.set(knownId, entry);
      continue;
    }
    const note = parseNote(text);
    let id = note.id || knownId || `note-${hashText(path)}`;
    if (entries.has(id)) id = `note-${hashText(`${path}|${id}`)}`;
    const mine = memoById.get(id);
    const isSameSecond = note.createdAt && mine?.createdAt.slice(0, 19) === note.createdAt.slice(0, 19);
    entry.changed = true;
    entry.hasId = note.id === id && Boolean(note.createdAt);
    entry.memo = noteToMemo(note, {
      id,
      createdAt: (isSameSecond && mine.createdAt) || note.createdAt || mine?.createdAt || new Date(file.lastModified).toISOString(),
      attachments: await loadAttachments(dirHandle, note.images, known)
    });
    const isEmpty = !entry.memo.content && entry.memo.attachments.length === 0;
    entry.held = isEmpty || Date.now() - file.lastModified < SETTLE_MS;
    entries.set(id, entry);
  }

  const appDir = await orNull(dirHandle.getDirectoryHandle(APP_DIR));
  let reviews = {};
  try {
    reviews = JSON.parse((await readTextFile(appDir, REVIEWS_FILE)) || '{}') || {};
  } catch (err) {
    // 复习记录损坏时以应用内的记录为准
  }
  return { entries, reviews };
}

async function isUntouched({ dir, name, mtime }) {
  const handle = await orNull(dir.getFileHandle(name));
  return Boolean(handle) && (await handle.getFile()).lastModified === mtime;
}

async function writeNote(dirHandle, notesDir, memo, entry, previous, isTaken) {
  const files = (memo.attachments || []).filter((a) => a.file || a.url?.startsWith('data:'));
  for (const att of files) {
    const name = getAttachmentFile(att);
    // 笔记文件已不在时图片可能也一起没了，需要重新检查
    if (entry && previous?.files?.includes(name)) continue;
    const dir = await dirHandle.getDirectoryHandle(ATTACHMENTS_DIR, { create: true });
    if (att.file && (await orNull(dir.getFileHandle(name)))) continue;
    await writeFile(dir, name, await (await fetch(att.url)).blob());
  }
  const removed = entry ? null : removedNotes.get(memo.id);
  const path = entry?.path || (removed && !isTaken(removed.path) ? removed.path : getNotePath(memo, isTaken));
  let { dir, name } = entry || {};
  let extra = removed?.extra || [];
  if (entry) {
    extra = parseNote((await readTextFile(dir, name)) || '').extra;
  } else {
    const parts = path.split('/');
    name = parts.pop();
    dir = notesDir;
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true });
  }
  const text = serializeNote(memo, path, extra);
  const mtime = await writeFile(dir, name, text);
  return { path, mtime, hash: hashText(text), rev: getMemoRev(memo), files: files.map(getAttachmentFile) };
}

// --- 把闪念写回文件夹，只改动有变化的文件；扫描之后又被外部改过的文件留到下一轮。返回新的同步状态 ---
export async function writeFolder(dirHandle, memos, { entries, reviews }, state, tagList) {
  const notesDir = await dirHandle.getDirectoryHandle(NOTES_DIR, { create: true });
  const paths = new Set(Array.from(entries.values(), (e) => e.path));
  const next = {};
  for (const memo of memos) {
    const entry = entries.get(memo.id);
    const previous = state[memo.id];
    const synced = entry?.changed ? entry.hasId && getMemoRev(entry.memo) : previous?.rev;
    if (entry && !entry.held && synced && getContentRev(synced) === getContentRev(getMemoRev(memo))) {
      const files = (memo.attachments || []).map(getAttachmentFile);
      const hash = entry.hash || previous.hash;
      next[memo.id] = { path: entry.path, mtime: entry.mtime, hash, rev: getMemoRev(memo), files };
    } else if (entry && (entry.held || !(await isUntouched(entry)))) {
      if (previous) next[memo.id] = previous;
    } else {
      next[memo.id] = await writeNote(dirHandle, notesDir, memo, entry, previous, (p) => paths.has(p));
      paths.add(next[memo.id].path);
    }
  }

  const memoIds = new Set(memos.map((m) => m.id));
  for (const [id, entry] of entries) {
    if (memoIds.has(id)) continue;
    if (entry.held || !(await isUntouched(entry))) {
      if (state[id]) next[id] = state[id];
    } else {
      const { extra } = parseNote((await readTextFile(entry.dir, entry.name)) || '');
      removedNotes.set(id, { path: entry.path, extra });
      await entry.dir.removeEntry(entry.name);
    }
  }

  // 清理应用写入过、但已没有任何闪念使用的图片
  const inUse = new Set(Object.values(next).flatMap((s) => s.files || []));
  const unused = Object.values(state).flatMap((s) => s.files || []).filter((f) => !inUse.has(f));
  const attachmentsDir = unused.length > 0 && (await orNull(dirHandle.getDirectoryHandle(ATTACHMENTS_DIR)));
  if (attachmentsDir) for (const name of new Set(unused)) await orNull(attachmentsDir.removeEntry(name));

  const appDir = await dirHandle.getDirectoryHandle(APP_DIR, { create: true });
  const nextReviews = getReviewData(memos);
  if (JSON.stringify(nextReviews) !== JSON.stringify(reviews)) {
    await writeFile(appDir, REVIEWS_FILE, `${JSON.stringify(nextReviews, null, 2)}\n`);
  }
  if ((await readTextFile(appDir, 'tags.md')) !== tagList) await writeFile(appDir, 'tags.md', tagList);
  if ((await readTextFile(dirHandle, 'AGENTS.md')) === null) await writeFile(dirHandle, 'AGENTS.md', AI_GUIDE);
  return next;
}
