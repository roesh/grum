import { useState, useEffect, useRef } from 'react';
import { buildTagTree } from '../utils/markdownParser.js';
import { generateTagList } from '../utils/aiGuide.js';
import { getMemoRev, mergeMemoLists, mergeReviews } from '../utils/memoMerge.js';
import { INITIAL_MEMOS } from '../data/initialMemos.js';
import {
  scanFolder,
  writeFolder,
  saveDirectoryHandle,
  loadDirectoryHandle,
  loadFolderState,
  saveFolderState,
  loadSyncInterval,
  saveSyncInterval
} from '../services/folderNotes.js';

const DEFAULT_INTERVAL = 5; // 分钟，0 表示仅手动

// 本地开发用的示例闪念不写入文件夹
const isDemoMemo = (memo) =>
  INITIAL_MEMOS.some((demo) => demo.id === memo.id && demo.content === memo.content);

// 合并文件夹中的改动：没变的笔记沿用应用内版本，缺少的视为已在文件夹中删除
function mergeFolder(memos, { entries, reviews }, state) {
  const remote = [];
  const memoById = new Map(memos.map((m) => [m.id, m]));
  entries.forEach((entry, id) => {
    if (entry.changed && !entry.held) remote.push(entry.memo);
    else if (memoById.has(id)) remote.push(memoById.get(id));
  });
  // 笔记文件全部消失时按意外处理，重新写入而不是清空应用
  const base = entries.size === 0 ? {} : Object.fromEntries(Object.entries(state).map(([id, s]) => [id, s.rev]));
  return mergeMemoLists({ base, local: memos, remote }).map((m) =>
    mergeReviews(m, reviews[m.id]?.count, reviews[m.id]?.last)
  );
}

function describeChanges(before, after) {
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

const withFolderLock = (task) =>
  navigator.locks ? navigator.locks.request('grum-folder', task) : task();

// 本地文件夹同步：授权连接，按设定间隔成批写入改动并读回外部修改。
// 改动先即时保存在浏览器中，不会每次都写文件夹；页面在后台且没有改动时不访问磁盘
export function useFolderSync({ memosRef, commit, whenLoaded, showToast }) {
  const [dirHandle, setDirHandle] = useState(null);
  const [savedHandlePending, setSavedHandlePending] = useState(null);
  const [connectedFolderName, setConnectedFolderName] = useState('');
  const [lastSyncTime, setLastSyncTime] = useState(null);

  const [syncInterval, setIntervalState] = useState(DEFAULT_INTERVAL);
  const [hasUnsynced, setHasUnsynced] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const dirtyRef = useRef(false);
  const lastCheckRef = useRef(0);
  const handleRef = useRef(null);
  const queueRef = useRef(Promise.resolve());
  const queuedRef = useRef(null);

  // 启动时检查 IndexedDB 中是否存有上次授权过的本地文件夹句柄
  useEffect(() => {
    loadDirectoryHandle().then((handle) => {
      if (handle) setSavedHandlePending(handle);
    });
    loadSyncInterval().then((minutes) => {
      if (minutes !== null) setIntervalState(minutes);
    });
  }, []);

  const setDirty = (isDirty) => {
    dirtyRef.current = isDirty;
    setHasUnsynced(isDirty);
  };
  const markDirty = () => {
    if (handleRef.current) setDirty(true);
  };

  const syncFolder = async (canSkip) => {
    const handle = handleRef.current;
    const state = await loadFolderState(handle);
    const scan = await scanFolder(handle, state, memosRef.current);
    const hasExternal =
      Object.keys(state).some((id) => !scan.entries.has(id)) ||
      Array.from(scan.entries.values()).some((e) => e.changed && !e.held);
    if (canSkip && !hasExternal) return;

    const before = memosRef.current;
    const merged = mergeFolder(before, scan, state);
    const report = describeChanges(before, merged);
    if (report) commit(() => merged);

    const snapshot = memosRef.current;
    const tagList = generateTagList(buildTagTree(snapshot));
    await saveFolderState(await writeFolder(handle, snapshot, scan, state, tagList));
    if (report) showToast?.(`文件夹有改动：${report}`);
  };

  const runSync = async () => {
    if (!handleRef.current) return false;
    const wasDirty = dirtyRef.current;
    const isFirst = lastCheckRef.current === 0;
    setDirty(false);
    setIsSyncing(true);
    try {
      await withFolderLock(() => syncFolder(!wasDirty && !isFirst));
      lastCheckRef.current = Date.now();
      setLastSyncTime(new Date().toLocaleTimeString());
      return true;
    } catch (err) {
      if (wasDirty) setDirty(true);
      showToast?.('读写本地文件夹失败，请检查文件夹权限', 'error');
      return false;
    } finally {
      setIsSyncing(false);
    }
  };

  // 同步严格串行；已在排队的任务执行时会读取最新列表，无需重复排队
  const requestSync = () => {
    if (!handleRef.current) return Promise.resolve(false);
    if (queuedRef.current) return queuedRef.current;
    const task = queueRef.current.then(() => {
      queuedRef.current = null;
      return runSync();
    });
    queuedRef.current = task;
    queueRef.current = task;
    return task;
  };

  const syncRef = useRef(requestSync);
  syncRef.current = requestSync;
  useEffect(() => {
    if (!dirHandle || syncInterval === 0) return undefined;
    const intervalMs = syncInterval * 60000;
    const onTick = () => {
      if (!document.hidden || dirtyRef.current) syncRef.current();
    };
    // 离开页面时写入尚未同步的改动；回来时若已超过间隔则检查一次
    const onVisibility = () => {
      const isDue = Date.now() - lastCheckRef.current >= intervalMs;
      if (document.hidden ? dirtyRef.current : isDue) syncRef.current();
    };
    const timer = setInterval(onTick, intervalMs);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [dirHandle, syncInterval]);

  const setSyncInterval = (minutes) => {
    setIntervalState(minutes);
    saveSyncInterval(minutes);
  };
  const syncNow = async () => {
    if (await requestSync()) showToast?.('已与文件夹同步');
  };

  // 与文件夹合并而不是替换，连接前记下的内容不会丢失
  const attachFolder = async (handle) => {
    await whenLoaded();
    // 先换成该文件夹的同步状态再记住它，避免把旧文件夹的状态套用到新文件夹
    await saveFolderState(await loadFolderState(handle));
    await saveDirectoryHandle(handle);
    commit((list) => list.filter((m) => !isDemoMemo(m)));
    handleRef.current = handle;
    lastCheckRef.current = 0;
    if (!(await requestSync())) {
      handleRef.current = null;
      return;
    }
    setDirHandle(handle);
    setSavedHandlePending(null);
    setConnectedFolderName(handle.name);
    showToast?.(`已连接本地文件夹「${handle.name}」，共 ${memosRef.current.length} 条闪念`);
  };

  // 选择并挂载本地同步文件夹
  const connectLocalFolder = async () => {
    if (typeof window.showDirectoryPicker !== 'function') {
      showToast?.('当前浏览器不支持连接本地文件夹，请使用桌面版 Chrome 或 Edge', 'error');
      return;
    }
    try {
      await attachFolder(await window.showDirectoryPicker({ mode: 'readwrite' }));
    } catch (err) {
      if (err?.name !== 'AbortError') showToast?.('连接本地文件夹失败，请重试', 'error');
    }
  };

  // 一键恢复上次保存的文件夹句柄授权
  const reconnectSavedFolder = async () => {
    if (!savedHandlePending) return;
    try {
      const perm = await savedHandlePending.requestPermission({ mode: 'readwrite' });
      if (perm === 'granted') await attachFolder(savedHandlePending);
    } catch (e) {
      connectLocalFolder();
    }
  };

  return {
    dirHandle,
    savedHandlePending,
    connectedFolderName,
    lastSyncTime,
    markDirty,
    hasUnsynced,
    isSyncing,
    syncInterval,
    setSyncInterval,
    syncNow,
    connectLocalFolder,
    reconnectSavedFolder
  };
}
