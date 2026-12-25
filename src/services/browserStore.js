const DB_NAME = 'GrumDB';
const STORE_NAME = 'Handles';
const MEMOS_KEY = 'memosSnapshot';
const CHANNEL_NAME = 'grum-memos';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// 在单个事务内执行 work(store)，事务提交后返回 work 给出的取值函数的结果
function runTransaction(db, mode, work) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const getResult = work(tx.objectStore(STORE_NAME));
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

// 浏览器内的闪念快照：未连接文件夹时也能在刷新后恢复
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
