import { useEffect, useState, useRef } from 'react';
import { parseDroppedContent } from '../utils/markdownParser.js';
import {
  PIP_SIZE,
  isPiPSupported,
  keepPiPMinHeight,
  openNativePiPWindow,
  resizePiPWindow,
  watchPiPReopen
} from '../services/pipService.js';

const EMPTY_DRAFT = { body: '', tags: [], sourceUrl: '', attachments: [] };

// 快记窗状态：草稿、桌面小窗的开关与伸缩、不支持小窗时的页内面板
export function useQuickNote({ onAddMemo, showToast }) {
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [pipWindow, setPipWindow] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const expandedHeightRef = useRef(PIP_SIZE.expanded);

  const patchDraft = (patch) =>
    setDraft((prev) => ({ ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) }));
  const hasDraft = Boolean(draft.body.trim() || draft.tags.length || draft.attachments.length);

  // 来源、标签、图片各占一行，最小高度随之增加，保证输入区始终够用
  const extraHeight =
    (draft.sourceUrl ? 34 : 0) + (draft.tags.length ? 38 : 0) + (draft.attachments.length ? 76 : 0);
  useEffect(() => {
    if (!pipWindow) return undefined;
    if (!expanded) return watchPiPReopen(pipWindow, () => setExpanded(true));
    return keepPiPMinHeight(pipWindow, PIP_SIZE.expanded + extraHeight, () => setExpanded(false));
  }, [pipWindow, expanded, extraHeight]);

  const openWindow = async (startExpanded = hasDraft) => {
    if (!isPiPSupported()) {
      setPanelOpen(true);
      return;
    }
    try {
      const win = await openNativePiPWindow({
        height: startExpanded ? expandedHeightRef.current + extraHeight : PIP_SIZE.compact,
        onClose: () => setPipWindow(null)
      });
      setExpanded(startExpanded);
      setPanelOpen(false);
      setPipWindow(win);
    } catch (err) {
      setPanelOpen(true);
      showToast?.('浏览器未能打开桌面小窗，已改用页内快记');
    }
  };

  // 关闭小窗时草稿会保留，下次打开继续编辑
  const toggleWindow = () => {
    if (pipWindow) pipWindow.close();
    else if (panelOpen) setPanelOpen(false);
    else openWindow();
  };

  const expand = () => {
    if (!pipWindow) return;
    if (resizePiPWindow(pipWindow, expandedHeightRef.current + extraHeight)) setExpanded(true);
  };
  const collapse = () => {
    setPanelOpen(false);
    if (!pipWindow || !expanded) return;
    expandedHeightRef.current = Math.max(PIP_SIZE.expanded, pipWindow.innerHeight - extraHeight);
    if (resizePiPWindow(pipWindow, PIP_SIZE.compact)) setExpanded(false);
  };

  // 收下拖入的文字；已有草稿时追加在后面，不覆盖
  const ingest = (text, html) => {
    const dropped = parseDroppedContent(text, html);
    if (!dropped.body && dropped.tags.length === 0) return false;
    patchDraft((prev) => ({
      body: [prev.body.trimEnd(), dropped.body].filter(Boolean).join('\n\n'),
      tags: Array.from(new Set([...prev.tags, ...dropped.tags])),
      sourceUrl: dropped.sourceUrl || prev.sourceUrl
    }));
    return true;
  };

  const save = () => {
    if (!hasDraft) return false;
    onAddMemo(draft.body, draft.tags, draft.sourceUrl, draft.attachments);
    setDraft(EMPTY_DRAFT);
    collapse();
    return true;
  };

  return {
    draft,
    patchDraft,
    hasDraft,
    pipWindow,
    expanded,
    panelOpen,
    setPanelOpen,
    openWindow,
    toggleWindow,
    expand,
    collapse,
    ingest,
    save
  };
}
