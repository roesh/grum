import { useState, useMemo, useRef } from 'react';
import { INITIAL_MEMOS } from '../data/initialMemos.js';
import {
  extractTags,
  stripTagsFromBody,
  combineBodyAndTags,
  buildTagTree,
  getSimpleDateKey
} from '../utils/markdownParser.js';
import { getTodos, toggleTodoAt } from '../utils/markdownEditing.js';
import { useFolderSync } from './useFolderSync.js';
import { useLocalStore } from './useLocalStore.js';

export function useMemos(showToast) {
  const [memos, setMemos] = useState(INITIAL_MEMOS);
  const [selectedTag, setSelectedTag] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);

  // 所有修改都基于 ref 中的最新列表，避免小窗等长期存活的回调用旧列表覆盖新闪念
  const memosRef = useRef(memos);
  const applyMemos = (next) => {
    memosRef.current = next;
    setMemos(next);
  };
  const requestSyncRef = useRef(null);
  const { save, whenLoaded } = useLocalStore({
    memosRef,
    applyMemos,
    onExternalChange: () => requestSyncRef.current?.(),
    showToast
  });
  const commit = (updater) => {
    applyMemos(updater(memosRef.current));
    save();
  };

  const {
    dirHandle,
    savedHandlePending,
    connectedFolderName,
    lastSyncTime,
    requestSync,
    connectLocalFolder,
    reconnectSavedFolder
  } = useFolderSync({ memosRef, commit, whenLoaded, showToast });
  requestSyncRef.current = requestSync;

  // 多级标签树与唯一标签集合
  const tagTree = useMemo(() => buildTagTree(memos), [memos]);
  const allUniqueTags = useMemo(() => {
    const s = new Set();
    memos.forEach((m) => extractTags(m.content).forEach((t) => s.add(t)));
    return Array.from(s);
  }, [memos]);

  // 过去 84 天（12周）活跃热力图数据
  const heatmapDays = useMemo(() => {
    const countMap = {};
    memos.forEach((m) => {
      const k = getSimpleDateKey(new Date(m.createdAt));
      countMap[k] = (countMap[k] || 0) + 1;
    });

    const days = [];
    const today = new Date();
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = getSimpleDateKey(d);
      days.push({
        date: key,
        count: countMap[key] || 0
      });
    }
    return days;
  }, [memos]);

  // 过滤后的闪念列表
  const filteredMemos = useMemo(() => {
    return memos
      .filter((m) => {
        if (pendingOnly && !m.pending) return false;
        if (selectedTag) {
          const tags = extractTags(m.content);
          const matchTag = tags.some((t) => t === selectedTag || t.startsWith(selectedTag + '/'));
          if (!matchTag) return false;
        }
        if (selectedDate) {
          const dateKey = getSimpleDateKey(new Date(m.createdAt));
          if (dateKey !== selectedDate) return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          if (!m.content.toLowerCase().includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }, [memos, selectedTag, selectedDate, searchQuery, pendingOnly]);
  const pendingCount = useMemo(() => memos.filter((m) => m.pending).length, [memos]);
  const openTodoCount = useMemo(
    () => memos.reduce((sum, m) => sum + getTodos(m.content).filter((t) => !t.checked).length, 0),
    [memos]
  );

  const updateMemo = (id, patch) => {
    commit((list) => list.map((m) => (m.id === id ? { ...m, ...patch(m) } : m)));
    return requestSync();
  };

  // 新增一条闪念
  const addMemo = async (rawBody, tagsList = [], sourceUrl = '', attachments = []) => {
    const inlineTags = extractTags(rawBody);
    const cleanBody = stripTagsFromBody(rawBody);
    const mergedTags = Array.from(new Set([...tagsList, ...inlineTags]));
    const fullContent = combineBodyAndTags(cleanBody, mergedTags);

    if (!fullContent.trim() && attachments.length === 0) return;

    const newMemo = {
      id: `memo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      content: fullContent,
      createdAt: new Date().toISOString(),
      pinned: false,
      reviewCount: 0,
      lastReviewedAt: null,
      starred: false,
      pending: false,
      sourceUrl: sourceUrl.trim(),
      attachments: attachments
    };

    commit((list) => [newMemo, ...list]);
    const synced = await requestSync();
    if (synced) showToast?.('已记录并写入本地文件夹');
    else if (!dirHandle) showToast?.('闪念已记录');
  };

  const deleteMemo = async (id) => {
    const removed = memosRef.current.find((m) => m.id === id);
    if (!removed) return;
    commit((list) => list.filter((m) => m.id !== id));
    const undo = () => {
      commit((list) => (list.some((m) => m.id === id) ? list : [removed, ...list]));
      requestSync();
      showToast?.('已恢复');
    };
    showToast?.('闪念已删除', 'success', { label: '撤销', onClick: undo });
    await requestSync();
  };

  const togglePinMemo = (id) => updateMemo(id, (m) => ({ pinned: !m.pinned }));
  const toggleStarMemo = (id) => updateMemo(id, (m) => ({ starred: !m.starred }));
  const togglePendingMemo = (id) => updateMemo(id, (m) => ({ pending: !m.pending }));

  const toggleTodo = (id, index) => updateMemo(id, (m) => ({ content: toggleTodoAt(m.content, index) }));

  const saveEditMemo = async (id, editingBody, editingTags, attachments) => {
    const mergedTags = Array.from(new Set([...editingTags, ...extractTags(editingBody)]));
    const content = combineBodyAndTags(stripTagsFromBody(editingBody), mergedTags);
    if (!content.trim() && attachments.length === 0) return false;
    await updateMemo(id, () => ({ content, attachments }));
    showToast?.('修改已保存');
    return true;
  };

  // 复习计数静默保存在后台元数据中，不在卡片表面展示
  const markReviewed = (id, action = 'familiar') =>
    updateMemo(id, (m) => ({
      reviewCount: (m.reviewCount || 0) + 1,
      lastReviewedAt: new Date().toISOString(),
      starred: action === 'star' ? true : m.starred
    }));

  const importMemosList = async (newMemos, replace = false) => {
    commit((list) => (replace ? newMemos : [...newMemos, ...list]));
    await requestSync();
  };

  return {
    memos,
    filteredMemos,
    tagTree,
    allUniqueTags,
    heatmapDays,
    selectedTag,
    setSelectedTag,
    selectedDate,
    setSelectedDate,
    searchQuery,
    setSearchQuery,
    pendingOnly,
    setPendingOnly,
    pendingCount,
    openTodoCount,
    dirHandle,
    savedHandlePending,
    connectedFolderName,
    lastSyncTime,
    connectLocalFolder,
    reconnectSavedFolder,
    addMemo,
    deleteMemo,
    togglePinMemo,
    toggleStarMemo,
    togglePendingMemo,
    saveEditMemo,
    toggleTodo,
    markReviewed,
    importMemosList
  };
}
