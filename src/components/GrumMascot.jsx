import React from 'react';

// 自定义形象：把 idle.png / hover.png / eating.png 放进 src/assets/mascot/ 即自动替换下方 SVG
// 只放 idle.png 也可以，缺少的状态会沿用 idle.png；文件名加 -dark 的是深色模式下的版本，没有则沿用浅色版
const customImages = import.meta.glob('../assets/mascot/*.png', {
  eager: true,
  query: '?url',
  import: 'default'
});
const getCustomImages = (state) => {
  const name = customImages[`../assets/mascot/${state}.png`] ? state : 'idle';
  const light = customImages[`../assets/mascot/${name}.png`];
  return { light, dark: customImages[`../assets/mascot/${name}-dark.png`] || light };
};

// 咕噜形象组件（支持待机微笑 idle / 张大嘴等待拖入 hover / 展开编辑 eating 三种状态）
export default function GrumMascot({ state = 'idle', size = 56 }) {
  const isMouthOpen = state === 'hover';
  const isEating = state === 'eating';
  const custom = getCustomImages(state);
  // 渐变 id 需逐实例唯一：同名 id 所在的 SVG 被隐藏时，其他实例会丢失填色
  const uid = React.useId();

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none transition-transform duration-300 ${
        isMouthOpen ? 'scale-110' : isEating ? 'scale-95' : 'hover:scale-105'
      }`}
      style={{ width: size, height: size }}
    >
      {custom.light ? (
        <>
          <img src={custom.light} alt="" draggable={false} className="theme-light-only w-full h-full object-contain" />
          <img src={custom.dark} alt="" draggable={false} className="theme-dark-only w-full h-full object-contain" />
        </>
      ) : (
        <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-sm">
          <defs>
            <linearGradient id={`bodyGrad${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
            <linearGradient id={`mouthGrad${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#7f1d1d" />
              <stop offset="100%" stopColor="#dc2626" />
            </linearGradient>
          </defs>

          <path
            d="M60 16 Q65 4 75 9"
            stroke="#059669"
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="76" cy="9" r="5" fill="#34d399" />

          <rect
            x="14"
            y="16"
            width="92"
            height="90"
            rx="36"
            fill={`url(#bodyGrad${uid})`}
            stroke="#047857"
            strokeWidth="3"
          />

          <ellipse cx="28" cy="54" rx="6" ry="3.5" fill="#f43f5e" opacity="0.45" />
          <ellipse cx="92" cy="54" rx="6" ry="3.5" fill="#f43f5e" opacity="0.45" />

          {isEating ? (
            <>
              <path
                d="M34 42 Q42 34 50 42"
                stroke="#064e3b"
                strokeWidth="4.5"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M70 42 Q78 34 86 42"
                stroke="#064e3b"
                strokeWidth="4.5"
                strokeLinecap="round"
                fill="none"
              />
            </>
          ) : (
            <>
              <circle cx="42" cy="41" r={isMouthOpen ? 8 : 6.5} fill="#ffffff" />
              <circle cx="43" cy="41" r={isMouthOpen ? 4.5 : 3.5} fill="#064e3b" />
              <circle cx="45" cy="39" r="1.5" fill="#ffffff" />

              <circle cx="78" cy="41" r={isMouthOpen ? 8 : 6.5} fill="#ffffff" />
              <circle cx="77" cy="41" r={isMouthOpen ? 4.5 : 3.5} fill="#064e3b" />
              <circle cx="79" cy="39" r="1.5" fill="#ffffff" />
            </>
          )}

          {isMouthOpen ? (
            <g>
              <rect
                x="24"
                y="54"
                width="72"
                height="42"
                rx="18"
                fill={`url(#mouthGrad${uid})`}
                stroke="#064e3b"
                strokeWidth="3"
              />
              <polygon points="38,54 44,64 50,54" fill="#ffffff" />
              <polygon points="70,54 76,64 82,54" fill="#ffffff" />
              <path d="M40 94 Q60 78 80 94" fill="#fb7185" />
            </g>
          ) : isEating ? (
            <g>
              <path
                d="M36 66 Q60 82 84 66"
                stroke="#064e3b"
                strokeWidth="4.5"
                strokeLinecap="round"
                fill="none"
              />
              <polygon points="44,69 48,76 52,70" fill="#ffffff" />
              <polygon points="68,70 72,76 76,69" fill="#ffffff" />
            </g>
          ) : (
            <g>
              <path
                d="M30 64 Q60 88 90 64 Z"
                fill={`url(#mouthGrad${uid})`}
                stroke="#064e3b"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <polygon points="42,65 47,74 52,66" fill="#ffffff" />
              <polygon points="68,66 73,74 78,65" fill="#ffffff" />
            </g>
          )}
        </svg>
      )}
    </div>
  );
}
