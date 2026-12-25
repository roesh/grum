import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

const PAGE_SIZE = 30;

// 长列表分批渲染：先显示一屏多一点，滚动接近末尾时再加载下一批，闪念再多也不会拖慢打开和输入。
// resetKey 变化（例如换了筛选条件）时回到顶部和第一批；focusId 指定的条目会先加载出来再滚动过去
export default function IncrementalList({ items, renderItem, resetKey = '', focusId = null, onFocused, className = 'space-y-3' }) {
  const [count, setCount] = useState(PAGE_SIZE);
  const [shownKey, setShownKey] = useState(resetKey);
  const listRef = useRef(null);
  const endRef = useRef(null);
  if (shownKey !== resetKey) {
    setShownKey(resetKey);
    setCount(PAGE_SIZE);
  }
  const hasMore = count < items.length;

  // 换筛选条件后回到顶部；否则浏览器会停在原来那几张卡片处，连带加载前面的全部内容
  const scrolledKeyRef = useRef(resetKey);
  useLayoutEffect(() => {
    if (scrolledKeyRef.current === resetKey) return;
    scrolledKeyRef.current = resetKey;
    listRef.current.closest('main').scrollTop = 0;
  }, [resetKey]);

  useEffect(() => {
    if (!hasMore) return undefined;
    const observer = new IntersectionObserver(
      (records) => {
        if (records.some((r) => r.isIntersecting)) setCount((n) => n + PAGE_SIZE);
      },
      { root: endRef.current.closest('main'), rootMargin: '1000px' }
    );
    observer.observe(endRef.current);
    return () => observer.disconnect();
  }, [hasMore, count]);

  useEffect(() => {
    if (!focusId) return;
    const index = items.findIndex((item) => item.id === focusId);
    if (index >= count) {
      setCount(index + PAGE_SIZE);
      return;
    }
    listRef.current.children[index]?.scrollIntoView({ block: 'center' });
    onFocused?.();
  }, [focusId, items, count]);

  return (
    <div ref={listRef} className={className}>
      {items.slice(0, count).map(renderItem)}
      {hasMore && <div ref={endRef} className="h-px" aria-hidden="true" />}
    </div>
  );
}
