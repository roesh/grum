const DB_NAME = 'GrumDB';
const DB_VERSION = 2;
const STORE_NAME = 'Handles'; // 文件夹授权、设置与图片
const MEMOS_STORE = 'Memos'; // 一条闪念一条记录
export const FOLDER_STATE_STORE = 'FolderState'; // 一条笔记一条同步记录
const RECORD_STORES = [MEMOS_STORE, FOLDER_STATE_STORE];
const CHANNEL_NAME = 'grum-memos';

const versionKey = (name) => `version:${name}`;
const newVersion = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// 旧版把全部闪念、全部同步记录各存成一整份；升级时在同一事务内拆成逐条存放，失败则保持原样
function splitLegacy(store, tx, legacyKey, name, toRecords) {
  const req = store.get(legacyKey);
  req.onsuccess = () => {
    if (!req.result) return;
    toRecords(req.result).forEach(([id, value]) => tx.objectStore(name).put(value, id));
    store.put(newVersion(), versionKey(name));
    store.delete(legacyKey);
  };
}

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = ({ oldVersion }) => {
      const db = req.result;
      RECORD_STORES.forEach((name) => db.createObjectStore(name));
      if (oldVersion === 0) {
        db.createObjectStore(STORE_NAME);
        return;
      }
      const store = req.transaction.objectStore(STORE_NAME);
      splitLegacy(store, req.transaction, 'memosSnapshot', MEMOS_STORE, (memos) =>
        detachImages(memos, (key, url) => store.put(url, key)).map((m) => [m.id, m])
      );
      splitLegacy(store, req.transaction, 'folderState', FOLDER_STATE_STORE, Object.entries);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// 在单个事务内执行 work(store, tx)，事务提交后返回 work 给出的取值函数的结果
function runTransaction(db, mode, work, storeNames = STORE_NAME) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    const getResult = work(tx.objectStore(STORE_NAME), tx);
    tx.oncomplete = () => resolve(getResult());
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function withDB(task) {
  if (typeof indexedDB === 'undefined') throw new Error('IndexedDB unavailable');
  const db = await openDB();
  try {
    return await task(db);
  } finally {
    db.close();
  }
}

export function readStoredValue(key) {
  return withDB((db) =>
    runTransaction(db, 'readonly', (store) => {
      const req = store.get(key);
      return () => req.result ?? null;
    })
  );
}

// 读写同一事务内完成，多个标签页同时保存也不会互相覆盖；update 返回 null 表示无需写入
export function updateStoredValue(key, update) {
  return withDB((db) =>
    runTransaction(db, 'readwrite', (store) => {
      let written = false;
      const req = store.get(key);
      req.onsuccess = () => {
        const next = update(req.result ?? null);
        if (next === null) return;
        store.put(next, key);
        written = true;
      };
      return () => written;
    })
  );
}

// --- 逐条存放的记录：改一条只写一条。
// 每次写入会换一个版本号；版本号与上次相同说明没有其他标签页改过，直接用内存中的副本，不重读全部记录 ---
const recordCopies = new Map();

// 从未保存过时给出 null，以便与“已全部删除”区分
function loadRecords(store, tx, name, onReady) {
  const versionReq = store.get(versionKey(name));
  versionReq.onsuccess = () => {
    const version = versionReq.result;
    const copy = recordCopies.get(name);
    if (!version) onReady(null);
    else if (copy?.version === version) onReady(copy.records);
    else {
      const keys = tx.objectStore(name).getAllKeys();
      const values = tx.objectStore(name).getAll();
      values.onsuccess = () => {
        const records = new Map(keys.result.map((key, i) => [key, values.result[i]]));
        recordCopies.set(name, { version, records });
        onReady(records);
      };
    }
  };
}

function saveRecords(store, tx, name, before, after) {
  const records = tx.objectStore(name);
  let changes = 0;
  after.forEach((value, key) => {
    const old = before?.get(key);
    if (old === value || (old && JSON.stringify(old) === JSON.stringify(value))) return;
    records.put(value, key);
    changes += 1;
  });
  before?.forEach((_, key) => {
    if (after.has(key)) return;
    records.delete(key);
    changes += 1;
  });
  if (before && changes === 0) return;
  const version = newVersion();
  store.put(version, versionKey(name));
  tx.addEventListener('complete', () => recordCopies.set(name, { version, records: after }));
}

// 以 { [编号]: 记录 } 读取与保存；保存时只写入有变化的记录
export function readStoredRecords(name) {
  return withDB((db) =>
    runTransaction(db, 'readonly', (store, tx) => {
      let result = {};
      loadRecords(store, tx, name, (records) => {
        result = Object.fromEntries(records || []);
      });
      return () => result;
    }, [STORE_NAME, name])
  );
}

export function updateStoredRecords(name, next) {
  return withDB((db) =>
    runTransaction(db, 'readwrite', (store, tx) => {
      loadRecords(store, tx, name, (records) => saveRecords(store, tx, name, records, new Map(Object.entries(next))));
      return () => true;
    }, [STORE_NAME, name])
  );
}

const imageKey = (att) => `image:${att.id}:${att.size ?? att.url.length}`;
const imageCache = new Map();

// 图片与闪念分开存放：闪念列表中只留引用，改文字或星标时不必重写图片
function detachImages(memos, putImage) {
  return memos.map((memo) => {
    if (!memo.attachments?.some((a) => a.url?.startsWith('data:'))) return memo;
    const attachments = memo.attachments.map((att) => {
      if (!att.url?.startsWith('data:')) return att;
      const { url, ...rest } = att;
      putImage(imageKey(att), url);
      return { ...rest, size: url.length };
    });
    return { ...memo, attachments };
  });
}

function attachImages(memos) {
  return memos.map((memo) => {
    if (!memo.attachments?.some((a) => a.size !== undefined)) return memo;
    const attachments = memo.attachments.map((att) => {
      if (att.size === undefined) return att;
      const { size, ...rest } = att;
      return { ...rest, url: imageCache.get(imageKey(att)) || '' };
    });
    return { ...memo, attachments };
  });
}

const getImageKeys = (memos) =>
  new Set((memos || []).flatMap((m) => (m.attachments || []).filter((a) => a.size !== undefined).map(imageKey)));

// 浏览器内保存的闪念：未连接文件夹时也能在刷新后恢复。整个读改写在同一事务内完成，只写有变化的闪念
export async function updateStoredMemos(update) {
  const written = await withDB((db) =>
    runTransaction(db, 'readwrite', (store, tx) => {
      let hasWritten = false;
      const apply = (records, stored) => {
        const next = update(stored && attachImages(stored));
        if (next === null) return;
        const savedKeys = getImageKeys(stored);
        const light = detachImages(next, (key, url) => {
          imageCache.set(key, url);
          if (!savedKeys.has(key)) store.put(url, key);
        });
        const usedKeys = getImageKeys(light);
        savedKeys.forEach((key) => {
          if (usedKeys.has(key)) return;
          store.delete(key);
          imageCache.delete(key);
        });
        saveRecords(store, tx, MEMOS_STORE, records, new Map(light.map((m) => [m.id, m])));
        hasWritten = true;
      };
      loadRecords(store, tx, MEMOS_STORE, (records) => {
        const stored = records && Array.from(records.values());
        const missing = [...getImageKeys(stored)].filter((key) => !imageCache.has(key));
        let waiting = missing.length;
        if (waiting === 0) apply(records, stored);
        missing.forEach((key) => {
          const image = store.get(key);
          image.onsuccess = () => {
            if (image.result) imageCache.set(key, image.result);
            waiting -= 1;
            if (waiting === 0) apply(records, stored);
          };
        });
      });
      return () => hasWritten;
    }, [STORE_NAME, MEMOS_STORE])
  );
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
