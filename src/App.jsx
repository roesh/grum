import React, { useCallback, useRef, useState } from 'react';
import {
  Search,
  Hash,
  X,
  Sparkles,
  FolderOpen,
  Layers,
  CheckCircle2,
  AlertCircle,
  PanelLeftOpen,
  Menu
} from 'lucide-react';
import { useMemos } from './hooks/useMemos.js';
import { useTheme } from './hooks/useTheme.js';
import { useQuickNote } from './hooks/useQuickNote.js';
import Sidebar from './components/Sidebar.jsx';
import FloatingWidget from './components/FloatingWidget.jsx';
import StreamView from './components/views/StreamView.jsx';
import ReviewView from './components/views/ReviewView.jsx';
import TodoView from './components/views/TodoView.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import SyncReviewDialog from './components/SyncReviewDialog.jsx';
import SyncView from './components/views/SyncView.jsx';

export default function App() {
  const [activeTab, setActiveTab] = useState('stream'); // 'stream' | 'todo' | 'review' | 'sync'
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [toast, setToast] = useState(null);
  // action 为可选的操作按钮 { label, onClick }，带按钮的提示停留更久，且不会被普通提示顶掉
  const showToast = useCallback((msg, type = 'success', action = null) => {
    const next = { msg, type, action };
    setToast((prev) => (prev?.action && !action && type !== 'error' ? prev : next));
    setTimeout(() => setToast((prev) => (prev === next ? null : prev)), action ? 8000 : 3200);
  }, []);

  const {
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
    savedHandlePending,
    connectedFolderName,
    lastSyncTime,
    hasUnsynced,
    isSyncing,
    syncInterval,
    setSyncInterval,
    syncLimits,
    setSyncLimits,
    syncReview,
    isPaused,
    resolveReview,
    pauseReview,
    syncNow,
    connectLocalFolder,
    reconnectSavedFolder,
    actions
  } = useMemos(showToast);

  const draftsRef = useRef(new Map()); // 未提交的新闪念与卡片修改，切换栏目时不丢
  const [focusId, setFocusId] = useState(null);
  const clearFocus = useCallback(() => setFocusId(null), []);
  const toggleTagFilter = useCallback((tag) => {
    setSelectedTag((prev) => (prev === tag ? null : tag));
    setActiveTab('stream');
  }, []);

  // 清除筛选后回到时间流，并滚动到指定闪念
  const openMemo = useCallback((id) => {
    setSelectedTag(null);
    setSelectedDate(null);
    setSearchQuery('');
    setPendingOnly(false);
    setActiveTab('stream');
    setFocusId(id);
  }, []);

  const { theme, setTheme } = useTheme();
  const quickNote = useQuickNote({ onAddMemo: actions.addMemo, showToast });

  return (
    <div className="h-screen overflow-hidden bg-slate-50 text-slate-800 flex flex-row font-sans selection:bg-emerald-100 selection:text-emerald-900">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-lg bg-ink text-white text-sm font-medium animate-fade-in max-w-[90vw] pointer-events-none">
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-ink-accent shrink-0" />
          )}
          <span className="truncate">{toast.msg}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                setToast(null);
                toast.action.onClick();
              }}
              className="pointer-events-auto shrink-0 ml-2 px-2 py-0.5 rounded-lg text-ink-accent hover:bg-white/10 font-semibold"
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}

      {syncReview && (
        <SyncReviewDialog
          review={syncReview}
          folderName={connectedFolderName || savedHandlePending?.name || '所选文件夹'}
          onResolve={resolveReview}
          onPause={pauseReview}
        />
      )}

      {/* 左侧信息栏（桌面可折叠 + 移动端滑出抽屉） */}
      <Sidebar
        memosCount={memos.length}
        uniqueTagsCount={allUniqueTags.length}
        heatmapDays={heatmapDays}
        tagTree={tagTree}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        selectedTag={selectedTag}
        setSelectedTag={setSelectedTag}
        selectedDate={selectedDate}
        setSelectedDate={setSelectedDate}
        pendingOnly={pendingOnly}
        setPendingOnly={setPendingOnly}
        pendingCount={pendingCount}
        openTodoCount={openTodoCount}
        connectedFolderName={connectedFolderName}
        sidebarCollapsed={sidebarCollapsed}
        setSidebarCollapsed={setSidebarCollapsed}
        mobileDrawerOpen={mobileDrawerOpen}
        setMobileDrawerOpen={setMobileDrawerOpen}
      />

      {/* 右侧核心主内容区 */}
      <main className="flex-1 h-full flex flex-col min-w-0 overflow-y-auto">
        <header className="sticky top-0 z-20 bg-slate-50/90 backdrop-blur border-b border-slate-200/80 px-3 sm:px-6 md:px-8 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-0 max-w-md">
            <button
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden p-2 rounded-xl bg-surface border border-slate-200 text-slate-600 hover:bg-slate-100 shrink-0"
              title="打开菜单与标签栏"
            >
              <Menu className="w-4 h-4" />
            </button>

            {sidebarCollapsed && (
              <button
                onClick={() => setSidebarCollapsed(false)}
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-surface border border-slate-200 text-slate-600 hover:text-emerald-700 hover:border-emerald-200 text-xs font-medium shrink-0 shadow-2xs transition-colors"
                title="展开左侧信息栏"
              >
                <PanelLeftOpen className="w-4 h-4 text-emerald-600" />
                <span className="hidden lg:inline">展开侧栏</span>
              </button>
            )}

            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab !== 'stream') setActiveTab('stream');
                }}
                placeholder="搜索闪念或 #标签..."
                className="w-full pl-9 pr-7 py-1.5 bg-surface border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          <ThemeToggle theme={theme} onChange={setTheme} />
        </header>

        <div className="max-w-3xl w-full mx-auto px-3 sm:px-6 md:px-8 py-4 sm:py-6 space-y-4 sm:space-y-5 pb-36">
          {activeTab === 'stream' && (
            <StreamView
              filteredMemos={filteredMemos}
              allUniqueTags={allUniqueTags}
              selectedTag={selectedTag}
              setSelectedTag={setSelectedTag}
              onSelectTag={toggleTagFilter}
              selectedDate={selectedDate}
              setSelectedDate={setSelectedDate}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              pendingOnly={pendingOnly}
              setPendingOnly={setPendingOnly}
              drafts={draftsRef.current}
              actions={actions}
              focusId={focusId}
              onFocused={clearFocus}
            />
          )}

          {activeTab === 'todo' && (
            <TodoView memos={memos} onToggleTodo={actions.toggleTodo} onOpenMemo={openMemo} />
          )}

          {activeTab === 'review' && (
            <ReviewView
              memos={memos}
              tagTree={tagTree}
              selectedTag={selectedTag}
              onSelectTagFilter={toggleTagFilter}
              onMarkReviewed={actions.markReviewed}
              onToggleTodo={actions.toggleTodo}
              onTogglePending={actions.togglePendingMemo}
              showToast={showToast}
            />
          )}

          {activeTab === 'sync' && (
            <SyncView
              memos={memos}
              pendingCount={pendingCount}
              connectedFolderName={connectedFolderName}
              savedHandlePending={savedHandlePending}
              syncSettings={{
                interval: syncInterval,
                onIntervalChange: setSyncInterval,
                limits: syncLimits,
                onLimitsChange: setSyncLimits,
                isPaused,
                hasUnsynced,
                isSyncing,
                lastSyncTime,
                onSyncNow: syncNow
              }}
              onConnectFolder={connectLocalFolder}
              onReconnectSavedFolder={reconnectSavedFolder}
              onImportMemos={actions.importMemosList}
              showToast={showToast}
            />
          )}
        </div>

        {/* 移动端底部导航栏 */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface/95 backdrop-blur border-t border-slate-200 px-4 py-1.5 flex items-center justify-around">
          <button
            onClick={() => setActiveTab('stream')}
            className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl text-[11px] font-medium ${
              activeTab === 'stream' ? 'text-emerald-600 font-semibold' : 'text-slate-500'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>闪念</span>
          </button>
          <button
            onClick={() => setActiveTab('review')}
            className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl text-[11px] font-medium ${
              activeTab === 'review' ? 'text-emerald-600 font-semibold' : 'text-slate-500'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>回顾</span>
          </button>
          <button
            onClick={() => setActiveTab('sync')}
            className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl text-[11px] font-medium ${
              activeTab === 'sync' ? 'text-emerald-600 font-semibold' : 'text-slate-500'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            <span>同步</span>
          </button>
          <button
            onClick={() => setMobileDrawerOpen(true)}
            className="flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl text-[11px] font-medium text-slate-500"
          >
            <Hash className="w-4 h-4" />
            <span>标签/热力图</span>
          </button>
        </nav>
      </main>

      {/* 右下角快记入口与桌面小窗 */}
      <FloatingWidget note={quickNote} allUniqueTags={allUniqueTags} />
    </div>
  );
}
