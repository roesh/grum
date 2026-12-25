import { useEffect, useRef } from 'react';
import { INITIAL_MEMOS } from '../data/initialMemos.js';
import { getRevMap, isSameMemoSet, mergeMemoLists } from '../utils/memoMerge.js';
import { updateStoredMemos, watchStoredMemos } from '../services/browserStore.js';

// 浏览器本地自动保存：每次修改立即写入 IndexedDB，刷新后恢复，并在多个标签页之间合并
export function useLocalStore({ memosRef, applyMemos, onExternalChange, showToast }) {
  const baseRef = useRef(getRevMap(INITIAL_MEMOS)); // 上次与存储一致时的版本
  const queueRef = useRef(null);
  const queuedRef = useRef(null);
  const failedRef = useRef(false);

  const reconcile = async (canCreate) => {
    let result = null;
    let hasExternal = false;
    try {
      await updateStoredMemos((stored) => {
        if (!stored && !canCreate) return null;
        const local = memosRef.current;
        result = stored
          ? mergeMemoLists({ base: baseRef.current, local, remote: stored })
          : local;
        if (!isSameMemoSet(result, local)) {
          hasExternal = true;
          applyMemos(result);
        }
        return stored && isSameMemoSet(result, stored) ? null : result;
      });
      if (result) baseRef.current = getRevMap(result);
      failedRef.current = false;
    } catch (err) {
      if (!failedRef.current) {
        showToast?.('浏览器自动保存失败，刷新页面会丢失新内容，请连接本地文件夹或导出备份', 'error');
      }
      failedRef.current = true;
    }
    if (hasExternal) onExternalChange?.();
  };

  // 首次读取排在队列最前，之后的保存依次执行；已在排队的保存会读取最新列表
  const start = () => {
    if (!queueRef.current) queueRef.current = reconcile(false);
    return queueRef.current;
  };
  const save = () => {
    if (queuedRef.current) return queuedRef.current;
    const task = start().then(() => {
      queuedRef.current = null;
      return reconcile(true);
    });
    queuedRef.current = task;
    queueRef.current = task;
    return task;
  };

  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    start();
    return watchStoredMemos(() => saveRef.current());
  }, []);

  return { save, whenLoaded: start };
}
