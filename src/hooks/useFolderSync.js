import { useState, useEffect, useRef } from 'react';
import { buildTagTree } from '../utils/markdownParser.js';
import { generateInboxTagList, mergeInboxEntries } from '../utils/aiInbox.js';
import { getRevMap, mergeMemoLists } from '../utils/memoMerge.js';
import { INITIAL_MEMOS } from '../data/initialMemos.js';
import {
  writeMemosToDirectory,
  readMemosFromDirectory,
  readAiInbox,
  writeAiInbox,
  saveDirectoryHandleToIDB,
  loadDirectoryHandleFromIDB,
  loadFolderRevs,
  saveFolderRevs
} from '../services/fileSyncService.js';

const INBOX_POLL_MS = 5000;

// 未改动过的示例闪念不带入已有数据的文件夹
const isDemoMemo = (memo) =>
  INITIAL_MEMOS.some((demo) => demo.id === memo.id && demo.content === memo.content);

// 本地文件夹同步：授权挂载、串行落盘，以及定时回收 AI 收件箱中整理好的闪念
export function useFolderSync({ memosRef, commit, whenLoaded, showToast }) {
  const [dirHandle, setDirHandle] = useState(null);
  const [savedHandlePending, setSavedHandlePending] = useState(null);
  const [connectedFolderName, setConnectedFolderName] = useState('');
  const [lastSyncTime, setLastSyncTime] = useState(null);

  const handleRef = useRef(null);
  const queueRef = useRef(Promise.resolve());
  const queuedRef = useRef(null);

  // 启动时检查 IndexedDB 中是否存有上次授权过的本地文件夹句柄
  useEffect(() => {
    loadDirectoryHandleFromIDB().then((handle) => {
      if (handle) setSavedHandlePending(handle);
    });
  }, []);

  const runSync = async (pollOnly) => {
    const handle = handleRef.current;
    if (!handle) return false;
    try {
      const entries = await readAiInbox(handle);
      const merged = mergeInboxEntries(memosRef.current, entries.filter((e) => e.settled));
      if (pollOnly && merged.consumed.length === 0) return false;
      if (merged.memos !== memosRef.current) commit(() => merged.memos);

      // 先落盘全量快照，再清理收件箱，中途失败也不会丢内容
      const snapshot = memosRef.current;
      await writeMemosToDirectory(handle, snapshot);
      const tagList = generateInboxTagList(buildTagTree(snapshot));
      await writeAiInbox(handle, snapshot, entries, merged.consumed, tagList);
      await saveFolderRevs(getRevMap(snapshot)).catch(() => {});
      setLastSyncTime(new Date().toLocaleTimeString());

      const report = [
        merged.organized > 0 && `整理 ${merged.organized} 条`,
        merged.added > 0 && `新增 ${merged.added} 条`,
        merged.conflicts > 0 && `${merged.conflicts} 条与你的修改冲突，已另存为待整理`
      ].filter(Boolean);
      if (report.length > 0) showToast?.(`AI 收件箱：${report.join('，')}`);
      return true;
    } catch (err) {
      if (!pollOnly) showToast?.('写入本地文件夹失败，请检查文件授权权限', 'error');
      return false;
    }
  };

  // 写入严格串行；已在排队的任务执行时会读取最新列表，无需重复排队
  const requestSync = () => {
    if (!handleRef.current) return Promise.resolve(false);
    if (queuedRef.current) return queuedRef.current;
    const task = queueRef.current.then(() => {
      queuedRef.current = null;
      return runSync(false);
    });
    queuedRef.current = task;
    queueRef.current = task;
    return task;
  };

  const pollRef = useRef(null);
  pollRef.current = () => {
    if (queuedRef.current) return;
    queueRef.current = queueRef.current.then(() => runSync(true));
  };
  useEffect(() => {
    if (!dirHandle) return undefined;
    const poll = () => pollRef.current();
    const timer = setInterval(poll, INBOX_POLL_MS);
    window.addEventListener('focus', poll);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', poll);
    };
  }, [dirHandle]);

  const attachFolder = async (handle) => {
    let existing;
    let base;
    try {
      await whenLoaded();
      base = await loadFolderRevs(handle);
      existing = await readMemosFromDirectory(handle);
    } catch (err) {
      showToast?.('该文件夹中的 bigmouth-memos.json 无法读取，为避免覆盖数据已停止连接', 'error');
      return;
    }
    // 与文件夹合并而不是替换，连接前记下的内容不会丢失
    if (existing) {
      commit((list) =>
        mergeMemoLists({
          base,
          local: list.filter((m) => existing.some((e) => e.id === m.id) || !isDemoMemo(m)),
          remote: existing
        })
      );
    }
    // 先更新版本表再记住文件夹，避免把旧文件夹的版本套用到新文件夹
    await saveFolderRevs(base).catch(() => {});
    handleRef.current = handle;
    setDirHandle(handle);
    setSavedHandlePending(null);
    setConnectedFolderName(handle.name);
    await saveDirectoryHandleToIDB(handle);
    showToast?.(
      existing
        ? `已连接本地文件夹「${handle.name}」，合并后共 ${memosRef.current.length} 条闪念`
        : `已挂载本地文件夹「${handle.name}」并生成 Markdown 与后台元数据文件`
    );
    await requestSync();
  };

  // 选择并挂载本地同步文件夹 (OneDrive / iCloud / Obsidian Vault)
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
    requestSync,
    connectLocalFolder,
    reconnectSavedFolder
  };
}
