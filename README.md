# 🦖 大嘴怪闪念 (BigMouth Memo)

一款极简、零负担、无服务器的本地优先闪念记录工具。结合了 **Flomo / Thino 的轻记录与多级标签体验**、**Bear 熊掌记风格的实时 Markdown 符号淡化渲染**、**大嘴怪跨网页拖拽置顶悬浮窗 (Document PiP)**、**免费卡片回顾** 以及 **基于 File System Access API 的本地文件夹 / OneDrive / Obsidian Vault 直连**。

## ✨ 核心特性

1. **大嘴怪跨网页拖拽快记 (Floating Widget & Document PiP)**
   - 支持页内右下角悬浮挂件与浏览器原生 `documentPictureInPicture` 桌面级常驻置顶小窗。
   - 浏览任何网页时，鼠标左键选中句子直接拖入大嘴怪嘴里，自动展开编辑框、提取网页来源链接并智能推荐 `#语言学习` 或 `#摘抄` 标签。
2. **Bear 熊掌记风格实时 Markdown 编辑器**
   - 双层同步渲染：输入 `**加粗**`、`==高亮==`、`*斜体*`、`~~删除线~~` 时实时呈现排版效果，并将两侧语法符号自动淡化处理。
   - 选中任意文本自动弹出快捷样式气泡栏；未选中文本点击样式按钮时直接插入成对符号并将光标置于正中间（无废话占位符）。
   - **标签确认自动沉底**：在正文中输入 `#标签` 按空格/回车确认，或从底部 `#` 菜单点选后，标签自动从正文中抽离并归入编辑器底部的独立标签托盘，保持正文干净清爽。
3. **表里分离的本地文件夹 & Obsidian 直连架构**
   - 直接调用浏览器原生 `window.showDirectoryPicker({ mode: 'readwrite' })` 挂载本地 OneDrive / iCloud / 坚果云同步目录或 Obsidian Vault。
   - 使用原生 `IndexedDB` 自动记忆上次授权的文件夹句柄，下次打开一键恢复连接。
   - **表面内容纯净**：自动在本地目录写入 `Obsidian-Thino-Memos.md` 及按日拆分的 `DailyNotes/YYYY-MM-DD.md`（`- HH:mm 内容 #标签` 格式），不含任何后台数字污染。
   - **后台元数据独立**：每张卡片的复习次数 (`reviewCount`)、最后复习时间 (`lastReviewedAt`)、星标、置顶状态独立保存在 `.bigmouth-meta.json` 中。

## 🚀 快速启动（在 Antigravity 或本地终端运行）

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务器 (默认打开 http://localhost:5173)
npm run dev

# 3. 打包生产版本
npm run build
```

## 📂 项目目录结构（模块化高内聚解耦设计）

```text
bigmouth-memo/
├── index.html                        # 入口 HTML
├── package.json                      # 极简依赖配置 (React + Lucide + Tailwind + Vite)
├── vite.config.js                    # Vite 构建配置
└── src/
    ├── main.jsx                      # React 挂载入口
    ├── index.css                     # Tailwind 导入与自定义微动效
    ├── App.jsx                       # 顶层布局骨架（组装侧边栏、顶部栏、三大视图与悬浮窗）
    ├── data/
    │   └── initialMemos.js           # 初始演示闪念数据
    ├── utils/
    │   └── markdownParser.js         # 纯函数：#标签提取、正文剥离、多级标签树、Obsidian导出生成
    ├── services/
    │   ├── fileSyncService.js        # 本地硬盘直连、IndexedDB 句柄持久化、DailyNotes按日写入与表里分离存储
    │   └── pipService.js             # 跨网页置顶 Document PiP 原生小窗注入与通信
    ├── hooks/
    │   └── useMemos.js               # 核心状态中枢：统管闪念增删改查、筛选、复习计数与自动触发本地落盘
    └── components/
        ├── BigMouthMascot.jsx        # 大嘴怪 SVG 矢量吉祥物（待机 / 张大嘴投喂 / 咀嚼三态）
        ├── BearLiveEditor.jsx        # Bear 熊掌记风格实时高亮编辑器 + 标签自动沉底托盘 + 划词工具栏
        ├── FormattedMarkdown.jsx     # 卡片展示态的轻量 Markdown 渲染器
        ├── Sidebar.jsx               # 左侧信息栏（统计、12周热力图、导航、多级标签树、桌面折叠与移动端抽屉）
        ├── FloatingWidget.jsx        # 右下角大嘴怪跨网页拖拽快记悬浮窗
        └── views/
            ├── StreamView.jsx        # 视图1：闪念时间流与卡片列表
            ├── ReviewView.jsx        # 视图2：每日回顾（按标签抽卡 / 随机漫步 / 周期回顾）
            └── SyncView.jsx          # 视图3：本地文件夹挂载、表里分离实时预览与导入导出
```
