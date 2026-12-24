import {
  generateObsidianDailyNotesMarkdown,
  generateSidecarMetadata,
  groupMemosByDateForObsidian
} from '../utils/markdownParser.js';

const DB_NAME = 'BigMouthFileSyncDB';
const STORE_NAME = 'Handles';
const HANDLE_KEY = 'savedDirectoryHandle';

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

// --- 核心：将闪念数据以“表里分离 + DailyNotes 按日拆分”写入本地同步文件夹 ---
export async function writeMemosToDirectory(dirHandle, memos) {
  if (!dirHandle) return false;

  // 1. 写入汇总纯净版 Obsidian-Thino-Memos.md
  const mdHandle = await dirHandle.getFileHandle('Obsidian-Thino-Memos.md', { create: true });
  const writableMd = await mdHandle.createWritable();
  await writableMd.write(generateObsidianDailyNotesMarkdown(memos));
  await writableMd.close();

  // 2. 在本地自动创建 DailyNotes/ 子目录，并按日期写入 YYYY-MM-DD.md（可直接放入 Obsidian Daily Notes 文件夹）
  try {
    const dailyDirHandle = await dirHandle.getDirectoryHandle('DailyNotes', { create: true });
    const byDate = groupMemosByDateForObsidian(memos);
    for (const [dateStr, lines] of Object.entries(byDate)) {
      const dayFileHandle = await dailyDirHandle.getFileHandle(`${dateStr}.md`, { create: true });
      const dayWritable = await dayFileHandle.createWritable();
      await dayWritable.write(`# ${dateStr}\n\n${lines.join('\n')}\n`);
      await dayWritable.close();
    }
  } catch (subDirErr) {
    // 如果部分环境不支持子目录创建则跳过
  }

  // 3. 写入独立的后台元数据文件 .bigmouth-meta.json (记录复习次数、星标等，不污染 Markdown)
  const metaHandle = await dirHandle.getFileHandle('.bigmouth-meta.json', { create: true });
  const writableMeta = await metaHandle.createWritable();
  await writableMeta.write(JSON.stringify(generateSidecarMetadata(memos), null, 2));
  await writableMeta.close();

  // 4. 写入完整数据快照 bigmouth-memos.json 供快速完整恢复
  const fullHandle = await dirHandle.getFileHandle('bigmouth-memos.json', { create: true });
  const writableFull = await fullHandle.createWritable();
  await writableFull.write(JSON.stringify(memos, null, 2));
  await writableFull.close();

  return true;
}

// --- 从已挂载的本地文件夹读取已有闪念数据 ---
export async function readMemosFromDirectory(dirHandle) {
  if (!dirHandle) return null;
  const existingFileHandle = await dirHandle.getFileHandle('bigmouth-memos.json', {
    create: false
  });
  const file = await existingFileHandle.getFile();
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (Array.isArray(parsed) && parsed.length > 0) {
    return parsed;
  }
  return null;
}
