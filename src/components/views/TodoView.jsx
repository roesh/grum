import React, { useMemo, useState } from 'react';
import { ArrowUpRight, ListTodo } from 'lucide-react';
import FormattedMarkdown from '../FormattedMarkdown.jsx';
import IncrementalList from '../IncrementalList.jsx';
import { formatTime } from '../../utils/markdownParser.js';
import { getTodos } from '../../utils/markdownEditing.js';

// 待办汇总：按闪念分组列出未完成的待办；在这里勾选的会留到离开本页，方便改回
function TodoView({ memos, onToggleTodo, onOpenMemo }) {
  const [touched, setTouched] = useState(() => new Set());
  const groups = useMemo(
    () =>
      memos
        .map((memo) => ({
          memo,
          todos: getTodos(memo.content).filter((t) => !t.checked || touched.has(`${memo.id}:${t.index}`))
        }))
        .filter((g) => g.todos.length > 0)
        .sort((a, b) => new Date(b.memo.createdAt) - new Date(a.memo.createdAt)),
    [memos, touched]
  );

  const toggle = (id, index) => {
    setTouched((prev) => new Set(prev).add(`${id}:${index}`));
    onToggleTodo(id, index);
  };

  if (groups.length === 0) {
    return (
      <div className="bg-surface rounded-2xl border border-slate-200/70 p-10 text-center">
        <ListTodo className="w-8 h-8 mx-auto text-emerald-600" />
        <div className="text-sm font-semibold text-slate-700 mt-2">没有未完成的待办</div>
        <p className="text-xs text-slate-400 mt-1">在闪念里行首输入 [] 加空格，就能添加待办</p>
      </div>
    );
  }
  return (
    <IncrementalList
      items={groups}
      renderItem={({ memo, todos }) => (
        <section key={memo.id} className="bg-surface rounded-2xl border border-slate-200/80 shadow-sm p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span className="font-mono">{formatTime(memo.createdAt)}</span>
            <button
              type="button"
              onClick={() => onOpenMemo(memo.id)}
              className="inline-flex items-center gap-0.5 text-emerald-600 hover:underline"
            >
              查看闪念
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <FormattedMarkdown
            text={todos.map((t) => t.line).join('\n')}
            onToggleTodo={(i) => toggle(memo.id, todos[i].index)}
          />
        </section>
      )}
    />
  );
}

export default React.memo(TodoView);
