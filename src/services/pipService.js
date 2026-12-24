// 跨网页置顶 Document Picture-in-Picture (PiP) 原生小窗管理服务（窗口内容由 React 组件渲染）
export const PIP_SIZE = { width: 320, compact: 66, expanded: 340 };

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
  pipWin.document.title = '大嘴怪快记';
  pipWin.document.documentElement.lang = 'zh-CN';
  pipWin.document.body.className = 'bg-white text-slate-800 antialiased overflow-hidden';
  pipWin.addEventListener('pagehide', () => onClose?.(), { once: true });
  return pipWin;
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
