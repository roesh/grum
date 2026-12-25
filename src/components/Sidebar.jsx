import React from 'react';
import {
  Hash,
  CircleDot,
  FolderSync,
  Layers,
  Sparkles,
  FolderOpen,
  PanelLeftClose,
  X
} from 'lucide-react';
import BigMouthMascot from './BigMouthMascot.jsx';

export default function Sidebar({
  memosCount,
  uniqueTagsCount,
  heatmapDays,
  tagTree,
  activeTab,
  setActiveTab,
  selectedTag,
  setSelectedTag,
  selectedDate,
  setSelectedDate,
  pendingOnly,
  setPendingOnly,
  pendingCount,
  connectedFolderName,
  sidebarCollapsed,
  setSidebarCollapsed,
  mobileDrawerOpen,
  setMobileDrawerOpen
}) {
  const renderContent = (isMobile = false) => (
    <>
      <div className="p-4 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BigMouthMascot state="idle" size={34} />
          <div>
            <div className="font-bold text-slate-900 text-base leading-tight">
              咕噜记 <span className="text-xs font-semibold text-emerald-700">Grum</span>
            </div>
            <p className="text-[11px] text-slate-400">轻记录 · 本地与 Obsidian 同步</p>
          </div>
        </div>
        {isMobile ? (
          <button
            onClick={() => setMobileDrawerOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            title="关闭菜单"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={() => setSidebarCollapsed(true)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            title="收起左侧信息栏"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="px-4 pt-3">
        <div
          onClick={() => {
            setActiveTab('sync');
            if (isMobile) setMobileDrawerOpen(false);
          }}
          className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
            connectedFolderName
              ? 'bg-emerald-50/60 border-emerald-200 hover:bg-emerald-50'
              : 'bg-slate-50 border-slate-200/80 hover:bg-slate-100/70'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="flex items-center gap-1.5 text-slate-700">
              <FolderSync
                className={`w-3.5 h-3.5 ${
                  connectedFolderName ? 'text-emerald-600' : 'text-slate-400'
                }`}
              />
              {connectedFolderName ? '已连接本地目录' : '连接本地同步文件夹'}
            </span>
            <span className="text-[11px] text-emerald-600">设置</span>
          </div>
          {connectedFolderName && (
            <div className="mt-1 text-[11px] text-slate-500 truncate">
              📂 {connectedFolderName}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 px-4 py-3 text-center">
        <div className="bg-slate-50 rounded-lg py-2">
          <div className="text-base font-bold text-slate-800">{memosCount}</div>
          <div className="text-[10px] font-medium text-slate-400">闪念</div>
        </div>
        <div className="bg-slate-50 rounded-lg py-2">
          <div className="text-base font-bold text-slate-800">{uniqueTagsCount}</div>
          <div className="text-[10px] font-medium text-slate-400">标签</div>
        </div>
        <div className="bg-slate-50 rounded-lg py-2">
          <div className="text-base font-bold text-emerald-600">
            {heatmapDays.filter((d) => d.count > 0).length}
          </div>
          <div className="text-[10px] font-medium text-slate-400">记录天数</div>
        </div>
      </div>

      <div className="px-4 pb-3">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] text-slate-400">活跃热力图</span>
          {selectedDate && (
            <button
              onClick={() => setSelectedDate(null)}
              className="text-[11px] text-emerald-600 hover:underline"
            >
              清除: {selectedDate}
            </button>
          )}
        </div>
        <div className="grid grid-cols-12 gap-1 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
          {heatmapDays.map((day) => {
            const isSelected = selectedDate === day.date;
            let bgClass = 'bg-slate-200/70 hover:bg-slate-300';
            if (day.count === 1) bgClass = 'bg-emerald-200 hover:bg-emerald-300';
            if (day.count === 2) bgClass = 'bg-emerald-400 hover:bg-emerald-500';
            if (day.count >= 3) bgClass = 'bg-emerald-600 hover:bg-emerald-700';

            return (
              <div
                key={day.date}
                onClick={() => {
                  setSelectedDate(isSelected ? null : day.date);
                  setActiveTab('stream');
                  if (isMobile) setMobileDrawerOpen(false);
                }}
                title={`${day.date}: ${day.count} 条闪念`}
                className={`h-3 rounded-[3px] cursor-pointer transition-all ${bgClass} ${
                  isSelected ? 'ring-2 ring-slate-800 scale-110' : ''
                }`}
              />
            );
          })}
        </div>
      </div>

      <nav className="px-3 space-y-1">
        <button
          onClick={() => {
            setActiveTab('stream');
            setSelectedTag(null);
            setSelectedDate(null);
            setPendingOnly(false);
            if (isMobile) setMobileDrawerOpen(false);
          }}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
            activeTab === 'stream' && !selectedTag && !pendingOnly
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Layers className="w-4 h-4" />
            全部闪念
          </span>
          <span className="text-xs opacity-80">{memosCount}</span>
        </button>

        <button
          onClick={() => {
            setPendingOnly(true);
            setActiveTab('stream');
            if (isMobile) setMobileDrawerOpen(false);
          }}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
            activeTab === 'stream' && pendingOnly
              ? 'bg-sky-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <CircleDot className="w-4 h-4" />
            待整理
          </span>
          <span className="text-xs opacity-80">{pendingCount}</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('review');
            if (isMobile) setMobileDrawerOpen(false);
          }}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
            activeTab === 'review'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4" />
            每日回顾
          </span>
        </button>

        <button
          onClick={() => {
            setActiveTab('sync');
            if (isMobile) setMobileDrawerOpen(false);
          }}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
            activeTab === 'sync'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <FolderOpen className="w-4 h-4" />
            本地文件与同步
          </span>
        </button>
      </nav>

      <div className="px-4 pt-4 pb-2 flex items-center justify-between">
        <span className="text-xs font-medium text-slate-400">标签列表</span>
        {selectedTag && (
          <button
            onClick={() => setSelectedTag(null)}
            className="text-xs text-emerald-600 hover:underline"
          >
            重置
          </button>
        )}
      </div>
      <div className="px-3 pb-6 flex-1 overflow-y-auto space-y-0.5">
        {tagTree.map((rootTag) => {
          const hasChildren = Object.keys(rootTag.children).length > 0;
          const isRootSelected = selectedTag === rootTag.fullTag;
          return (
            <div key={rootTag.fullTag}>
              <button
                onClick={() => {
                  setSelectedTag(isRootSelected ? null : rootTag.fullTag);
                  setActiveTab('stream');
                  if (isMobile) setMobileDrawerOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  isRootSelected
                    ? 'bg-emerald-50 text-emerald-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <Hash className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{rootTag.name}</span>
                </span>
                <span className="text-[11px] text-slate-400">{rootTag.count}</span>
              </button>

              {hasChildren && (
                <div className="ml-4 pl-2 border-l border-slate-200 space-y-0.5 mt-0.5">
                  {Object.values(rootTag.children).map((child) => {
                    const isChildSelected = selectedTag === child.fullTag;
                    return (
                      <button
                        key={child.fullTag}
                        onClick={() => {
                          setSelectedTag(isChildSelected ? null : child.fullTag);
                          setActiveTab('stream');
                          if (isMobile) setMobileDrawerOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1 rounded-lg text-xs transition-colors ${
                          isChildSelected
                            ? 'bg-emerald-50 text-emerald-700 font-semibold'
                            : 'text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        <span className="truncate"># {child.name}</span>
                        <span className="text-[10px] text-slate-400">{child.count}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );

  return (
    <>
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
          />
          <aside className="relative z-10 w-72 max-w-[82vw] h-full overflow-y-auto bg-white shadow-2xl flex flex-col">
            {renderContent(true)}
          </aside>
        </div>
      )}

      {!sidebarCollapsed && (
        <aside className="hidden md:flex w-60 lg:w-64 h-full overflow-y-auto bg-white border-r border-slate-200/80 flex-col shrink-0 transition-all">
          {renderContent(false)}
        </aside>
      )}
    </>
  );
}
