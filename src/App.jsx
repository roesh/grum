import React, { useState } from 'react';
import {
  Search,
  Hash,
  X,
  ExternalLink,
  Sparkles,
  FolderOpen,
  Layers,
  CheckCircle2,
  PanelLeftOpen,
  Menu
} from 'lucide-react';
import { useMemos } from './hooks/useMemos.js';
import { stripTagsFromBody, extractTags } from './utils/markdownParser.js';
import { openNativePiPWindow } from './services/pipService.js';
import Sidebar from './components/Sidebar.jsx';
import FloatingWidget from './components/FloatingWidget.jsx';
import StreamView from './components/views/StreamView.jsx';
import ReviewView from './components/views/ReviewView.jsx';
import SyncView from './components/views/SyncView.jsx';

export default function App() {
  const [activeTab, setActiveTab] = useState('stream'); // 'stream' | 'review' | 'sync'
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [toast, setToast] = useState(null);
  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3200);
  };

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
  } = useMemos(showToast);

  // 大嘴怪悬浮窗状态
  const [widgetVisible, setWidgetVisible] = useState(true);
  const [widgetExpanded, setWidgetExpanded] = useState(false);
  const [widgetDraggingOver, setWidgetDraggingOver] = useState(false);
  const [widgetBody, setWidgetBody] = useState('');
  const [widgetTags, setWidgetTags] = useState([]);
  const [widgetSourceUrl, setWidgetSourceUrl] = useState('');
  const [widgetAttachments, setWidgetAttachments] = useState([]);
  const [pipActive, setPipActive] = useState(false);

  const simulateDragSample = (sampleText, sampleUrl) => {
    setWidgetDraggingOver(true);
    setWidgetVisible(true);
    setTimeout(() => {
      setWidgetDraggingOver(false);
      let suggestedTags = extractTags(sampleText);
      if (suggestedTags.length === 0 && /^[A-Za-z0-9\s.,!?;:'"*=—()-]+$/.test(sampleText.trim())) {
        suggestedTags = ['语言学习/英语'];
      }
      setWidgetBody(stripTagsFromBody(sampleText));
      setWidgetTags(suggestedTags);
      setWidgetSourceUrl(sampleUrl || '');
      setWidgetExpanded(true);
    }, 400);
  };

  const handleLaunchPiP = async () => {
    const win = await openNativePiPWindow({
      onSaveMemo: (txt) => addMemo(txt, []),
      onClose: () => setPipActive(false),
      onFallback: (msg) => {
        showToast(msg, 'info');
        setWidgetVisible(true);
      }
    });
    if (win) setPipActive(true);
  };

  return (
    <div className="h-screen overflow-hidden bg-slate-50 text-slate-800 flex flex-row font-sans selection:bg-emerald-100 selection:text-emerald-900">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-lg bg-slate-900 text-white text-sm font-medium animate-fade-in max-w-[90vw]">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{toast.msg}</span>
        </div>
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
              className="md:hidden p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 shrink-0"
              title="打开菜单与标签栏"
            >
              <Menu className="w-4 h-4" />
            </button>

            {sidebarCollapsed && (
              <button
                onClick={() => setSidebarCollapsed(false)}
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-emerald-700 hover:border-emerald-200 text-xs font-medium shrink-0 shadow-2xs transition-colors"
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
                className="w-full pl-9 pr-7 py-1.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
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

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={() => {
                setWidgetVisible(true);
                setWidgetExpanded((prev) => !prev);
              }}
              className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
            >
              <span>🦖</span>
              <span className="hidden sm:inline">
                {widgetExpanded ? '收起悬浮窗' : '展开悬浮窗'}
              </span>
            </button>

            <button
              onClick={handleLaunchPiP}
              className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-colors shadow-sm"
              title="弹出桌面常驻小窗"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {pipActive ? '桌面小窗运行中' : '弹出桌面悬浮窗'}
              </span>
              <span className="sm:hidden">PiP</span>
            </button>
          </div>
        </header>

        <div className="max-w-3xl w-full mx-auto px-3 sm:px-6 md:px-8 py-4 sm:py-6 space-y-4 sm:space-y-5 pb-36">
          {activeTab === 'stream' && (
            <StreamView
              filteredMemos={filteredMemos}
              allUniqueTags={allUniqueTags}
              selectedTag={selectedTag}
              setSelectedTag={setSelectedTag}
              selectedDate={selectedDate}
              setSelectedDate={setSelectedDate}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              onAddMemo={addMemo}
              onDeleteMemo={deleteMemo}
              onTogglePin={togglePinMemo}
              onToggleStar={toggleStarMemo}
              onSaveEdit={saveEditMemo}
              onSimulateDrag={simulateDragSample}
            />
          )}

          {activeTab === 'review' && (
            <ReviewView
              memos={memos}
              tagTree={tagTree}
              selectedTag={selectedTag}
              onSelectTagFilter={(tagVal) => {
                setSelectedTag(tagVal === selectedTag ? null : tagVal);
                setActiveTab('stream');
              }}
              onMarkReviewed={markReviewed}
              showToast={showToast}
            />
          )}

          {activeTab === 'sync' && (
            <SyncView
              memos={memos}
              connectedFolderName={connectedFolderName}
              savedHandlePending={savedHandlePending}
              lastSyncTime={lastSyncTime}
              virtualFilesPreview={virtualFilesPreview}
              onConnectFolder={connectLocalFolder}
              onReconnectSavedFolder={reconnectSavedFolder}
              onImportMemos={importMemosList}
              showToast={showToast}
            />
          )}
        </div>

        {/* 移动端底部导航栏 */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-4 py-1.5 flex items-center justify-around">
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

      {/* 右下角常驻大嘴怪悬浮窗 */}
      <FloatingWidget
        visible={widgetVisible}
        expanded={widgetExpanded}
        setExpanded={setWidgetExpanded}
        draggingOver={widgetDraggingOver}
        setDraggingOver={setWidgetDraggingOver}
        widgetBody={widgetBody}
        setWidgetBody={setWidgetBody}
        widgetTags={widgetTags}
        setWidgetTags={setWidgetTags}
        widgetSourceUrl={widgetSourceUrl}
        setWidgetSourceUrl={setWidgetSourceUrl}
        widgetAttachments={widgetAttachments}
        setWidgetAttachments={setWidgetAttachments}
        allUniqueTags={allUniqueTags}
        onSave={() => {
          if (!widgetBody.trim() && widgetTags.length === 0 && widgetAttachments.length === 0)
            return;
          addMemo(widgetBody, widgetTags, widgetSourceUrl, widgetAttachments);
          setWidgetBody('');
          setWidgetTags([]);
          setWidgetSourceUrl('');
          setWidgetAttachments([]);
          setWidgetExpanded(false);
        }}
      />
    </div>
  );
}
