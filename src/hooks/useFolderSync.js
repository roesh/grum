import { useState, useEffect, useRef } from 'react';
import { buildTagTree } from '../utils/markdownParser.js';
import { generateTagList } from '../utils/aiGuide.js';
import { DEFAULT_LIMITS, compareSides, describeChanges, mergeFolder, pickSide, reviewSync } from '../utils/syncPlan.js';
import { INITIAL_MEMOS } from '../data/initialMemos.js';
import {
  scanFolder,
  writeFolder,
  saveDirectoryHandle,
  loadDirectoryHandle,
  loadFolderState,
  saveFolderState,
  loadSyncSetting,
  saveSyncSetting
} from '../services/folderNotes.js';

const DEFAULT_INTERVAL = 5; // 分钟，0 表示仅手动

// 本地开发用的示例闪念不写入文件夹
const isDemoMemo = (memo) =>
  INITIAL_MEMOS.some((demo) => demo.id === memo.id && demo.content === memo.content);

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
  const [syncLimits, setLimitsState] = useState(DEFAULT_LIMITS);
  const [syncReview, setSyncReview] = useState(null); // 改动过多、等待用户确认的摘要
  const [hasUnsynced, setHasUnsynced] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const limitsRef = useRef(DEFAULT_LIMITS);
  const pausedRef = useRef(false); // 等待确认期间，自动同步不再访问文件夹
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
    loadSyncSetting('syncInterval').then((minutes) => {
      if (minutes !== null) setIntervalState(minutes);
    });
    loadSyncSetting('syncLimits').then((limits) => {
      if (limits) applyLimits(limits);
    });
  }, []);

  const applyLimits = (limits) => {
    limitsRef.current = limits;
    setLimitsState(limits);
  };
  const setDirty = (isDirty) => {
    dirtyRef.current = isDirty;
    setHasUnsynced(isDirty);
  };
  // 记下最近一次修改的时间，需要用户选择以哪边为准时用来比较新旧
  const markDirty = () => {
    saveSyncSetting('lastEditAt', Date.now());
    if (handleRef.current) setDirty(true);
  };

  // side 为用户确认后选择的一边（'app' 或 'folder'）；未指定时照常合并，改动过多则返回 false 等待确认
  const syncFolder = async (canSkip, side) => {
    const handle = handleRef.current;
    const state = await loadFolderState(handle);
    const scan = await scanFolder(handle, state, memosRef.current, { readAll: side === 'folder' });
    const hasExternal =
      Object.keys(state).some((id) => !scan.entries.has(id)) ||
      Array.from(scan.entries.values()).some((e) => e.changed && !e.held);
    if (canSkip && !hasExternal) return true;

    const before = memosRef.current;
    // 确认期间文件夹被清空时，不允许以它为准
    const isSideValid = side === 'app' || (side === 'folder' && scan.entries.size > 0);
    const merged = isSideValid ? pickSide(side, before, scan, state) : mergeFolder(before, scan, state);
    const review = isSideValid ? null : reviewSync(before, merged, scan, state, limitsRef.current);
    pausedRef.current = Boolean(review);
    if (review) {
      const external = new Set(Array.from(scan.entries).filter(([, e]) => e.changed).map(([id]) => id));
      const full = await scanFolder(handle, state, before, { readAll: true });
      setSyncReview({ ...review, ...compareSides(before, full, state, external, await loadSyncSetting('lastEditAt')) });
      return false;
    }
    setSyncReview(null);

    const report = describeChanges(before, merged);
    if (report) commit(() => merged);

    const snapshot = memosRef.current;
    const tagList = generateTagList(buildTagTree(snapshot));
    await saveFolderState(await writeFolder(handle, snapshot, scan, state, tagList));
    if (report) showToast?.(side ? `已按你的选择同步：${report}` : `文件夹有改动：${report}`);
    return true;
  };

  // 返回 'done'、'paused'（等待确认）或 false（失败）
  const runSync = async (side) => {
    if (!handleRef.current) return false;
    const wasDirty = dirtyRef.current;
    const isFirst = lastCheckRef.current === 0;
    setDirty(false);
    setIsSyncing(true);
    try {
      const isDone = await withFolderLock(() => syncFolder(!wasDirty && !isFirst && !side && !pausedRef.current, side));
      if (!isDone) {
        if (wasDirty) setDirty(true);
        return 'paused';
      }
      lastCheckRef.current = Date.now();
      setLastSyncTime(new Date().toLocaleTimeString());
      return 'done';
    } catch (err) {
      if (wasDirty) setDirty(true);
      showToast?.('读写本地文件夹失败，请检查文件夹权限', 'error');
      return false;
    } finally {
      setIsSyncing(false);
    }
  };

  // 同步严格串行；已在排队的任务执行时会读取最新列表，无需重复排队
  const requestSync = (side) => {
    if (!handleRef.current) return Promise.resolve(false);
    if (queuedRef.current && !side) return queuedRef.current;
    const task = queueRef.current.then(() => {
      queuedRef.current = null;
      return runSync(side);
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
      if (pausedRef.current) return;
      if (!document.hidden || dirtyRef.current) syncRef.current();
    };
    // 离开页面时写入尚未同步的改动；回来时若已超过间隔则检查一次
    const onVisibility = () => {
      if (pausedRef.current) return;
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
    saveSyncSetting('syncInterval', minutes);
  };
  const setSyncLimits = (limits) => {
    applyLimits(limits);
    saveSyncSetting('syncLimits', limits);
  };
  const resolveReview = (side) => {
    setSyncReview(null);
    return requestSync(side);
  };
  // 关闭确认框但保持暂停，点“立即同步”会重新检查
  const pauseReview = () => setSyncReview(null);
  const syncNow = async () => {
    if ((await requestSync()) === 'done') showToast?.('已与文件夹同步');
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
    pausedRef.current = false;
    const result = await requestSync();
    if (!result) {
      handleRef.current = null;
      return;
    }
    setDirHandle(handle);
    setSavedHandlePending(null);
    setConnectedFolderName(handle.name);
    if (result === 'paused') return;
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
    syncLimits,
    setSyncLimits,
    syncReview,
    isPaused: pausedRef.current,
    resolveReview,
    pauseReview,
    syncNow,
    connectLocalFolder,
    reconnectSavedFolder
  };
}
