import {
  generateObsidianDailyNotesMarkdown,
  generateSidecarMetadata,
  groupMemosByDateForObsidian
} from '../utils/markdownParser.js';
import {
  AI_GUIDE,
  getContentRev,
  getInboxFileName,
  isInboxNote,
  parseInboxNote,
  serializeInboxNote
} from '../utils/aiInbox.js';

const DB_NAME = 'BigMouthFileSyncDB';
const STORE_NAME = 'Handles';
const HANDLE_KEY = 'savedDirectoryHandle';
const MEMOS_KEY = 'memosSnapshot';
const FOLDER_REVS_KEY = 'folderRevs';
const CHANNEL_NAME = 'bigmouth-memos';

// --- 极简原生 IndexedDB 封装：持久化保存用户授权过的本地文件夹句柄 ---
function openHandleDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE_NAME);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveDirectoryHandleToIDB(handle) {
  try {
    const db = await openHandleDB();
    if (!db) return;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
  } catch (e) {
    // 忽略沙盒或隐私模式下的 IDB 限制
  }
}

export async function loadDirectoryHandleFromIDB() {
  try {
    const db = await openHandleDB();
    if (!db) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(HANDLE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

// --- 读写同一事务内完成，多个标签页同时保存也不会互相覆盖；update 返回 null 表示无需写入 ---
async function updateStoredValue(key, update) {
  const db = await openHandleDB();
  if (!db) throw new Error('IndexedDB unavailable');
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      let written = false;
      req.onsuccess = () => {
        const next = update(req.result ?? null);
        if (next === null) return;
        store.put(next, key);
        written = true;
      };
      tx.oncomplete = () => resolve(written);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

// --- 浏览器内的闪念快照：未连接文件夹时也能在刷新后恢复 ---
export async function updateStoredMemos(update) {
  const written = await updateStoredValue(MEMOS_KEY, update);
  if (!written) return;
  navigator.storage?.persist?.().catch(() => {});
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.postMessage('changed');
  channel.close();
}

export function watchStoredMemos(onChange) {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = () => onChange();
  return () => channel.close();
}

// --- 上次与文件夹一致时的版本表，用于判断断开期间哪一方有改动 ---
export async function loadFolderRevs(dirHandle) {
  const saved = await loadDirectoryHandleFromIDB();
  if (!saved || !(await saved.isSameEntry(dirHandle))) return {};
  let revs = {};
  await updateStoredValue(FOLDER_REVS_KEY, (stored) => {
    revs = stored || {};
    return null;
  });
  return revs;
}

export async function saveFolderRevs(revs) {
  await updateStoredValue(FOLDER_REVS_KEY, () => revs);
}

async function writeTextFile(dirHandle, name, text) {
  const fileHandle = await dirHandle.getFileHandle(name, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(text);
  await writable.close();
}

// --- 核心：将闪念数据以“表里分离 + DailyNotes 按日拆分”写入本地同步文件夹 ---
export async function writeMemosToDirectory(dirHandle, memos) {
  if (!dirHandle) return false;

  // 1. 写入汇总纯净版 Obsidian-Thino-Memos.md
  await writeTextFile(dirHandle, 'Obsidian-Thino-Memos.md', generateObsidianDailyNotesMarkdown(memos));

  // 2. 在本地自动创建 DailyNotes/ 子目录，并按日期写入 YYYY-MM-DD.md（可直接放入 Obsidian Daily Notes 文件夹）
  try {
    const dailyDirHandle = await dirHandle.getDirectoryHandle('DailyNotes', { create: true });
    const byDate = groupMemosByDateForObsidian(memos);
    for (const [dateStr, lines] of Object.entries(byDate)) {
      await writeTextFile(dailyDirHandle, `${dateStr}.md`, `# ${dateStr}\n\n${lines.join('\n')}\n`);
    }
  } catch (subDirErr) {
    // 如果部分环境不支持子目录创建则跳过
  }

  // 3. 写入独立的后台元数据文件 .bigmouth-meta.json (记录复习次数、星标、待整理等，不污染 Markdown)
  await writeTextFile(
    dirHandle,
    '.bigmouth-meta.json',
    JSON.stringify(generateSidecarMetadata(memos), null, 2)
  );

  // 4. 写入完整数据快照 bigmouth-memos.json 供快速完整恢复
  await writeTextFile(dirHandle, 'bigmouth-memos.json', JSON.stringify(memos, null, 2));
  return true;
}

// --- 从已挂载的本地文件夹读取已有闪念数据（首次挂载返回 null，文件损坏则抛错以免被覆盖） ---
export async function readMemosFromDirectory(dirHandle) {
  if (!dirHandle) return null;
  let fileHandle;
  try {
    fileHandle = await dirHandle.getFileHandle('bigmouth-memos.json', { create: false });
  } catch (err) {
    if (err?.name === 'NotFoundError') return null;
    throw err;
  }
  const text = await (await fileHandle.getFile()).text();
  if (!text.trim()) return null;
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed)) throw new Error('bigmouth-memos.json is not a list');
  return parsed;
}

const INBOX_DIR = 'AI-Inbox';
const INBOX_SETTLE_MS = 1500;

// --- 读取 AI 收件箱；刚修改过的文件可能尚未写完，留到下次再读 ---
export async function readAiInbox(dirHandle) {
  let inbox;
  try {
    inbox = await dirHandle.getDirectoryHandle(INBOX_DIR);
  } catch (err) {
    if (err?.name === 'NotFoundError') return [];
    throw err;
  }
  const entries = [];
  for await (const [name, handle] of inbox.entries()) {
    if (handle.kind !== 'file' || !isInboxNote(name)) continue;
    const file = await handle.getFile();
    entries.push({
      ...parseInboxNote(name, await file.text(), file.lastModified),
      settled: Date.now() - file.lastModified > INBOX_SETTLE_MS
    });
  }
  return entries;
}

// --- 更新 AI 收件箱：清理已回收文件、写入待整理闪念；AI 动过但未完成的文件保持原样 ---
export async function writeAiInbox(dirHandle, memos, entries, consumed, tagListText) {
  const inbox = await dirHandle.getDirectoryHandle(INBOX_DIR, { create: true });
  const isUnchanged = async (entry) => {
    try {
      const file = await (await inbox.getFileHandle(entry.name)).getFile();
      return file.lastModified === entry.lastModified;
    } catch (err) {
      return false;
    }
  };

  const remaining = new Map(entries.map((e) => [e.name, e]));
  for (const entry of consumed) {
    if (!(await isUnchanged(entry))) continue;
    await inbox.removeEntry(entry.name);
    remaining.delete(entry.name);
  }

  const pendingMemos = new Map(
    memos.filter((m) => m.pending).map((m) => [getInboxFileName(m.id), m])
  );
  for (const [name, memo] of pendingMemos) {
    const entry = remaining.get(name);
    const isCurrent = entry && entry.rev === getContentRev(memo.content);
    if (entry && (!entry.untouched || isCurrent || !(await isUnchanged(entry)))) continue;
    await writeTextFile(inbox, name, serializeInboxNote(memo));
  }
  for (const entry of remaining.values()) {
    if (!entry.untouched || pendingMemos.has(entry.name)) continue;
    if (await isUnchanged(entry)) await inbox.removeEntry(entry.name);
  }

  await writeTextFile(inbox, '_tags.md', tagListText);
  try {
    await inbox.getFileHandle('AGENTS.md');
  } catch (err) {
    if (err?.name !== 'NotFoundError') throw err;
    await writeTextFile(inbox, 'AGENTS.md', AI_GUIDE);
  }
}
