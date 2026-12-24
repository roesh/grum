// 跨网页置顶 Document Picture-in-Picture (PiP) 原生小窗管理服务
export async function openNativePiPWindow({ onSaveMemo, onClose, onFallback }) {
  if (!('documentPictureInPicture' in window)) {
    onFallback?.('当前浏览器环境不支持 Document PiP，已为您激活右下角大嘴怪悬浮窗');
    return null;
  }

  try {
    const pipWin = await window.documentPictureInPicture.requestWindow({
      width: 340,
      height: 360
    });

    pipWin.document.head.innerHTML = `
      <meta charset="utf-8" />
      <title>大嘴怪快记</title>
      <style>
        * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
        body { margin: 0; padding: 12px; background: #f8fafc; color: #0f172a; display: flex; flex-direction: column; height: 100vh; overflow: hidden; }
        .drop-zone { flex: 1; border: 2px dashed #10b981; border-radius: 16px; background: #ecfdf5; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 16px; transition: all 0.2s; cursor: pointer; }
        .drop-zone.dragover { background: #d1fae5; transform: scale(0.98); border-color: #059669; }
        .editor { display: none; flex-direction: column; height: 100%; gap: 8px; }
        .editor.active { display: flex; }
        textarea { flex: 1; width: 100%; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px; font-size: 14px; resize: none; outline: none; line-height: 1.5; }
        textarea:focus { border-color: #10b981; box-shadow: 0 0 0 2px rgba(16,185,129,0.2); }
        .toolbar { display: flex; align-items: center; gap: 6px; padding: 2px 0; }
        .tool-btn { background: #f1f5f9; color: #475569; border: none; border-radius: 6px; padding: 4px 8px; font-size: 12px; cursor: pointer; }
        .tool-btn:hover { background: #e2e8f0; color: #0f172a; }
        .btn-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
        button.action { border: none; border-radius: 8px; padding: 8px 14px; font-size: 13px; font-weight: 600; cursor: pointer; }
        .btn-save { background: #10b981; color: white; flex: 1; }
        .btn-cancel { background: #e2e8f0; color: #475569; }
      </style>
    `;

    pipWin.document.body.innerHTML = `
      <div id="idleView" class="drop-zone">
        <div style="font-size: 44px; margin-bottom: 8px;" id="mascotEmoji">🦖</div>
        <div style="font-weight: 700; font-size: 15px; color: #065f46;">把网页文字拖进我嘴里</div>
        <div style="font-size: 12px; color: #047857; margin-top: 4px;">或直接点击此处随手记闪念</div>
      </div>
      <div id="editorView" class="editor">
        <div style="display:flex; align-items:center; justify-content:space-between;">
          <span style="font-size:13px; font-weight:700; color:#065f46;">🦖 大嘴怪快记</span>
        </div>
        <textarea id="pipInput" placeholder="支持 Markdown 与 #标签 ..."></textarea>
        <div class="toolbar">
          <button class="tool-btn" data-insert=" #">#</button>
          <button class="tool-btn" data-wrap="**"><b>B</b></button>
          <button class="tool-btn" data-wrap="==">高亮</button>
          <button class="tool-btn" data-prefix="- ">• 列表</button>
          <button class="tool-btn" data-prefix="1. ">1. 列表</button>
        </div>
        <div class="btn-row">
          <button id="pipCancel" class="action btn-cancel">收起</button>
          <button id="pipSave" class="action btn-save">记录 (Ctrl+Enter)</button>
        </div>
      </div>
    `;

    const idleView = pipWin.document.getElementById('idleView');
    const editorView = pipWin.document.getElementById('editorView');
    const pipInput = pipWin.document.getElementById('pipInput');
    const mascotEmoji = pipWin.document.getElementById('mascotEmoji');

    const openEditor = (text = '') => {
      idleView.style.display = 'none';
      editorView.classList.add('active');
      pipInput.value = text;
      pipInput.focus();
    };

    const closeEditor = () => {
      editorView.classList.remove('active');
      idleView.style.display = 'flex';
      pipInput.value = '';
    };

    idleView.addEventListener('click', () => openEditor(''));

    pipWin.document.body.addEventListener('dragover', (ev) => {
      ev.preventDefault();
      idleView.classList.add('dragover');
      mascotEmoji.textContent = '😮';
    });

    pipWin.document.body.addEventListener('dragleave', () => {
      idleView.classList.remove('dragover');
      mascotEmoji.textContent = '🦖';
    });

    pipWin.document.body.addEventListener('drop', (ev) => {
      ev.preventDefault();
      idleView.classList.remove('dragover');
      mascotEmoji.textContent = '🦖';
      const txt = ev.dataTransfer.getData('text/plain') || '';
      openEditor(`${txt.trim()}\n#摘抄`);
    });

    pipWin.document.querySelectorAll('.tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ins = btn.getAttribute('data-insert');
        const wrap = btn.getAttribute('data-wrap');
        const prefix = btn.getAttribute('data-prefix');
        const start = pipInput.selectionStart ?? pipInput.value.length;
        const end = pipInput.selectionEnd ?? pipInput.value.length;
        const sel = pipInput.value.slice(start, end);
        if (ins) {
          pipInput.value = pipInput.value.slice(0, start) + ins + pipInput.value.slice(end);
          pipInput.focus();
          pipInput.setSelectionRange(start + ins.length, start + ins.length);
        } else if (wrap) {
          pipInput.value =
            pipInput.value.slice(0, start) + wrap + sel + wrap + pipInput.value.slice(end);
          pipInput.focus();
          const pos = sel ? start + wrap.length + sel.length : start + wrap.length;
          pipInput.setSelectionRange(pos, pos);
        } else if (prefix) {
          pipInput.value += (pipInput.value ? '\n' : '') + prefix;
          pipInput.focus();
        }
      });
    });

    pipWin.document.getElementById('pipCancel').addEventListener('click', closeEditor);
    pipWin.document.getElementById('pipSave').addEventListener('click', () => {
      if (pipInput.value.trim()) {
        onSaveMemo?.(pipInput.value);
        closeEditor();
      }
    });

    pipInput.addEventListener('keydown', (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
        if (pipInput.value.trim()) {
          onSaveMemo?.(pipInput.value);
          closeEditor();
        }
      }
    });

    pipWin.addEventListener('pagehide', () => {
      onClose?.();
    });

    return pipWin;
  } catch (err) {
    onFallback?.('当前窗口限制了跨窗口弹出，已在右下角激活大嘴怪悬浮窗');
    return null;
  }
}
