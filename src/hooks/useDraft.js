import { useState } from 'react';

// 编辑中的草稿：同时记在 drafts（由 App 持有的 Map）中，切换栏目或筛选导致组件卸载后仍能接着写
export function useDraft(drafts, key, createInitial) {
  const [draft, setDraft] = useState(() => drafts.get(key) || createInitial());
  const patchDraft = (patch) =>
    setDraft((prev) => {
      const next = { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) };
      drafts.set(key, next);
      return next;
    });
  return [draft, patchDraft];
}
