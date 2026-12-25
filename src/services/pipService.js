// 跨网页置顶 Document Picture-in-Picture (PiP) 原生小窗管理服务（窗口内容由 React 组件渲染）
// expanded 是展开后的默认高度，也是最小高度；低于 usable 时编辑器放不下，改为单行显示；
// 单行状态被拉高到 reopen 时自动展开，两个值留出间隔，避免在边界来回切换
export const PIP_SIZE = { width: 320, compact: 66, expanded: 240, usable: 150, reopen: 170 };

export function isPiPSupported() {
  return 'documentPictureInPicture' in window;
}

function copyStyles(target) {
  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      const style = target.createElement('style');
      style.textContent = Array.from(sheet.cssRules).map((r) => r.cssText).join('\n');
      target.head.appendChild(style);
    } catch (err) {
      // 跨域样式表不允许读取规则，改用链接引入
      if (!sheet.href) return;
      const link = target.createElement('link');
      link.rel = 'stylesheet';
      link.href = sheet.href;
      target.head.appendChild(link);
    }
  });
}

// 打开小窗并返回其 window；必须在用户点击等手势中调用
export async function openNativePiPWindow({ height = PIP_SIZE.compact, onClose }) {
  const pipWin = await window.documentPictureInPicture.requestWindow({
    width: PIP_SIZE.width,
    height,
    preferInitialWindowPlacement: true
  });
  copyStyles(pipWin.document);
  pipWin.document.title = '咕噜记';
  pipWin.document.documentElement.lang = 'zh-CN';
  pipWin.document.documentElement.dataset.theme = document.documentElement.dataset.theme;
  pipWin.document.body.className = 'bg-surface text-slate-800 antialiased overflow-hidden';
  pipWin.addEventListener('pagehide', () => onClose?.(), { once: true });
  return pipWin;
}

// 浏览器不允许锁定最小高度：拖得过矮时先尝试恢复，不允许则等用户在小窗内点击或按键时恢复
export function keepPiPMinHeight(pipWin, minHeight, onTooSmall) {
  let timer = null;
  const restore = () => {
    if (pipWin.innerHeight < minHeight) resizePiPWindow(pipWin, minHeight);
  };
  const onResize = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      restore();
      if (pipWin.innerHeight < PIP_SIZE.usable) timer = setTimeout(checkUsable, 200);
    }, 150);
  };
  const checkUsable = () => {
    if (pipWin.innerHeight < PIP_SIZE.usable) onTooSmall();
  };
  onResize();
  pipWin.addEventListener('resize', onResize);
  pipWin.addEventListener('click', restore);
  pipWin.addEventListener('keydown', restore);
  return () => {
    clearTimeout(timer);
    pipWin.removeEventListener('resize', onResize);
    pipWin.removeEventListener('click', restore);
    pipWin.removeEventListener('keydown', restore);
  };
}

// 单行状态下监听拉伸，高度足够放下编辑器时通知展开
export function watchPiPReopen(pipWin, onTallEnough) {
  let timer = null;
  const onResize = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (pipWin.innerHeight >= PIP_SIZE.reopen) onTallEnough();
    }, 60);
  };
  pipWin.addEventListener('resize', onResize);
  return () => {
    clearTimeout(timer);
    pipWin.removeEventListener('resize', onResize);
  };
}

// 调整小窗内容区高度。浏览器只允许在小窗内的点击或按键后调整，拖放不算；不允许时返回 false
export function resizePiPWindow(pipWin, contentHeight) {
  try {
    pipWin.resizeTo(pipWin.outerWidth, contentHeight + pipWin.outerHeight - pipWin.innerHeight);
    return true;
  } catch (err) {
    return false;
  }
}
