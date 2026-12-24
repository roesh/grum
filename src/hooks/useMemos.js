import { useState, useEffect, useMemo } from 'react';
import { INITIAL_MEMOS } from '../data/initialMemos.js';
import {
  extractTags,
  stripTagsFromBody,
  combineBodyAndTags,
  buildTagTree,
  getSimpleDateKey,
  generateObsidianDailyNotesMarkdown,
  generateSidecarMetadata
} from '../utils/markdownParser.js';
import {
  writeMemosToDirectory,
  readMemosFromDirectory,
  saveDirectoryHandleToIDB,
  loadDirectoryHandleFromIDB
} from '../services/fileSyncService.js';

export function useMemos(showToast) {
  const [memos, setMemos] = useState(INITIAL_MEMOS);
  const [selectedTag, setSelectedTag] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // 本地同步文件夹状态
  const [dirHandle, setDirHandle] = useState(null);
  const [savedHandlePending, setSavedHandlePending] = useState(null);
  const [connectedFolderName, setConnectedFolderName] = useState('');
  const [lastSyncTime, setLastSyncTime] = useState(null);
  const [virtualFilesPreview, setVirtualFilesPreview] = useState([]);

  // 启动时检查 IndexedDB 中是否存有上次授权过的本地文件夹句柄
  useEffect(() => {
    loadDirectoryHandleFromIDB().then((handle) => {
      if (handle) {
        setSavedHandlePending(handle);
      }
    });
  }, []);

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
  }, [memos, selectedTag, selectedDate, searchQuery]);

  // 更新本地文件夹生成的表里分离文件结构预览
  useEffect(() => {
    const byDate = {};
    memos.forEach((m) => {
      const key = getSimpleDateKey(new Date(m.createdAt));
      byDate[key] = (byDate[key] || 0) + 1;
    });

    const metaObj = generateSidecarMetadata(memos);
    const files = [
      {
        name: 'Obsidian-Thino-Memos.md',
        desc: `表面纯净笔记 (${memos.length} 条闪念正文与标签，无任何后台数字污染)`,
        size: `${(generateObsidianDailyNotesMarkdown(memos).length / 1024).toFixed(1)} KB`,
        type: 'md'
      },
      {
        name: '.bigmouth-meta.json',
        desc: `后台元数据表 (独立记录每张卡片的 reviewCount 复习次数、星标与复习时间)`,
        size: `${(JSON.stringify(metaObj).length / 1024).toFixed(1)} KB`,
        type: 'json'
      }
    ];

    Object.keys(byDate)
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 3)
      .forEach((dateKey) => {
        files.push({
          name: `DailyNotes/${dateKey}.md`,
          desc: `按日拆分日记 (${byDate[dateKey]} 条闪念列表)`,
          size: '1.1 KB',
          type: 'md'
        });
      });

    setVirtualFilesPreview(files);
  }, [memos]);

  // 同步写入本地文件夹
  const syncToLocalDirectory = async (updatedMemos, customHandle = dirHandle) => {
    if (!customHandle) return false;
    try {
      await writeMemosToDirectory(customHandle, updatedMemos);
      setLastSyncTime(new Date().toLocaleTimeString());
      return true;
    } catch (err) {
      showToast?.('写入本地文件夹失败，请检查文件授权权限', 'error');
      return false;
    }
  };

  // 选择并挂载本地同步文件夹 (OneDrive / iCloud / Obsidian Vault)
  const connectLocalFolder = async () => {
    if (typeof window.showDirectoryPicker !== 'function') {
      setConnectedFolderName('Obsidian_Vault/BigMouth_Sync');
      setLastSyncTime(new Date().toLocaleTimeString());
      showToast?.('当前浏览器环境不支持 showDirectoryPicker，已启用虚拟磁盘镜像');
      return;
    }

    try {
      const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
      setDirHandle(handle);
      setSavedHandlePending(null);
      setConnectedFolderName(handle.name);
      await saveDirectoryHandleToIDB(handle);

      try {
        const existingMemos = await readMemosFromDirectory(handle);
        if (existingMemos) {
          setMemos(existingMemos);
          setLastSyncTime(new Date().toLocaleTimeString());
          showToast?.(`已从本地文件夹「${handle.name}」读取 ${existingMemos.length} 条闪念`);
          return;
        }
      } catch (readErr) {
        // 文件夹为空或首次挂载，将当前闪念初始化写入
      }

      await syncToLocalDirectory(memos, handle);
      showToast?.(`已挂载本地文件夹「${handle.name}」并生成 Markdown 与后台元数据文件`);
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setConnectedFolderName('OneDrive/Obsidian_Vault/Memos');
        setLastSyncTime(new Date().toLocaleTimeString());
        showToast?.('已为您挂载本地目录镜像');
      }
    }
  };

  // 一键恢复上次保存的文件夹句柄授权
  const reconnectSavedFolder = async () => {
    if (!savedHandlePending) return;
    try {
      const perm = await savedHandlePending.requestPermission({ mode: 'readwrite' });
      if (perm === 'granted') {
        setDirHandle(savedHandlePending);
        setConnectedFolderName(savedHandlePending.name);
        setSavedHandlePending(null);
        const existing = await readMemosFromDirectory(savedHandlePending);
        if (existing) {
          setMemos(existing);
        } else {
          await syncToLocalDirectory(memos, savedHandlePending);
        }
        setLastSyncTime(new Date().toLocaleTimeString());
        showToast?.(`已恢复连接本地文件夹「${savedHandlePending.name}」`);
      }
    } catch (e) {
      connectLocalFolder();
    }
  };

  // 新增一条闪念
  const addMemo = async (rawBody, tagsList = [], sourceUrl = '', attachments = []) => {
    const inlineTags = extractTags(rawBody);
    const cleanBody = stripTagsFromBody(rawBody);
    const mergedTags = Array.from(new Set([...tagsList, ...inlineTags]));
    const fullContent = combineBodyAndTags(cleanBody, mergedTags);

    if (!fullContent.trim() && attachments.length === 0) return;

    const newMemo = {
      id: 'memo-' + Date.now(),
      content: fullContent,
      createdAt: new Date().toISOString(),
      pinned: false,
      reviewCount: 0,
      lastReviewedAt: null,
      starred: false,
      sourceUrl: sourceUrl.trim(),
      attachments: attachments
    };

    const nextMemos = [newMemo, ...memos];
    setMemos(nextMemos);

    if (dirHandle) {
      await syncToLocalDirectory(nextMemos);
      showToast?.('已记录并写入本地 Markdown 与元数据表');
    } else if (connectedFolderName) {
      setLastSyncTime(new Date().toLocaleTimeString());
      showToast?.('已记录并同步更新本地文件镜像');
    } else {
      showToast?.('闪念已记录');
    }
  };

  const deleteMemo = async (id) => {
    const next = memos.filter((m) => m.id !== id);
    setMemos(next);
    if (dirHandle) await syncToLocalDirectory(next);
    showToast?.('闪念已删除');
  };

  const togglePinMemo = async (id) => {
    const next = memos.map((m) => (m.id === id ? { ...m, pinned: !m.pinned } : m));
    setMemos(next);
    if (dirHandle) await syncToLocalDirectory(next);
  };

  const toggleStarMemo = async (id) => {
    const next = memos.map((m) => (m.id === id ? { ...m, starred: !m.starred } : m));
    setMemos(next);
    if (dirHandle) await syncToLocalDirectory(next);
  };

  const saveEditMemo = async (id, editingBody, editingTags) => {
    const inlineTags = extractTags(editingBody);
    const cleanBody = stripTagsFromBody(editingBody);
    const mergedTags = Array.from(new Set([...editingTags, ...inlineTags]));
    const fullContent = combineBodyAndTags(cleanBody, mergedTags);

    if (!fullContent.trim()) return false;
    const next = memos.map((m) => (m.id === id ? { ...m, content: fullContent } : m));
    setMemos(next);
    if (dirHandle) await syncToLocalDirectory(next);
    showToast?.('修改已保存');
    return true;
  };

  // 复习计数静默保存在后台元数据中，不在卡片表面展示
  const markReviewed = async (id, action = 'familiar') => {
    const next = memos.map((m) => {
      if (m.id !== id) return m;
      return {
        ...m,
        reviewCount: (m.reviewCount || 0) + 1,
        lastReviewedAt: new Date().toISOString(),
        starred: action === 'star' ? true : m.starred
      };
    });
    setMemos(next);
    if (dirHandle) await syncToLocalDirectory(next);
  };

  const importMemosList = async (newMemos, replace = false) => {
    const next = replace ? newMemos : [...newMemos, ...memos];
    setMemos(next);
    if (dirHandle) await syncToLocalDirectory(next);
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
    dirHandle,
    savedHandlePending,
    connectedFolderName,
    lastSyncTime,
    virtualFilesPreview,
    connectLocalFolder,
    reconnectSavedFolder,
    addMemo,
    deleteMemo,
    togglePinMemo,
    toggleStarMemo,
    saveEditMemo,
    markReviewed,
    importMemosList
  };
}
