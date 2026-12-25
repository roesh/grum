# 咕噜记 (Grum)

一款本地优先的轻记录工具：随手记、拖拽摘抄、标签整理、卡片回顾，笔记以 Markdown 文件保存在你自己的文件夹里，不经过任何服务器。

## ✨ 核心特性

1. **咕噜跨网页拖拽快记 (Floating Widget & Document PiP)**
   - 点右下角按钮弹出浏览器原生 `documentPictureInPicture` 置顶小窗：平时只占一行，点击后自动展开编辑，保存后收回。
   - 浏览任何网页时，鼠标左键选中句子直接拖入小窗，可直接保存或点击展开编辑，并智能推荐 `#语言学习` 或 `#摘抄` 标签。
2. **实时渲染的 Markdown 编辑器**
   - 实时渲染：输入 `**加粗**`、`==高亮==`、`*斜体*`、`~~删除线~~` 时实时呈现排版效果，并将两侧语法符号自动淡化处理。
   - 待办列表：行首输入 `[]` 加空格，或点工具栏按钮；编辑时和卡片上都可以直接点方框勾选，侧边栏「待办」集中列出未完成项。
   - 链接：网址自动可点，选中文字后粘贴网址会变成 `[文字](网址)`；编辑时按住 Ctrl 或 ⌘ 点击打开。
   - 图片：直接粘贴截图或拖入图片文件，编辑已有闪念时也可以增删。
   - 列表按 Tab / Shift+Tab 调整层级；输入三个反引号加回车插入代码块；支持 `| 列 | 列 |` 表格。
   - 选中任意文本自动弹出快捷样式气泡栏；未选中文本点击样式按钮时直接插入成对符号并将光标置于正中间。
   - **标签确认自动沉底**：在正文中输入 `#标签` 按空格/回车确认，或从底部 `#` 菜单点选后，标签自动从正文中抽离并归入编辑器底部的独立标签托盘，保持正文干净清爽。
3. **本地文件夹同步**
   - 直接调用浏览器原生 `window.showDirectoryPicker({ mode: 'readwrite' })` 连接本地文件夹，也可以选择网盘的同步目录。
   - 使用原生 `IndexedDB` 自动记忆上次授权的文件夹句柄，下次打开一键恢复连接。
   - 未连接文件夹时，闪念也会自动保存在浏览器中，刷新不丢失；连接文件夹时两边合并。清除浏览器网站数据会删掉这份保存，重要内容建议连接文件夹。
   - 浏览器中每条闪念也是独立保存的，改一条只写一条，不影响其他内容。
   - 改动即时保存在浏览器中，再按设定的间隔（默认 5 分钟，可改为 1～30 分钟或仅手动）成批写入文件夹；没有改动时不写文件，页面在后台时不扫描。
   - 一次同步要删除或修改的笔记过多时（默认超过 50 条或 50%，可以改），会先暂停并询问以哪边为准，避免误删。
   - 每条闪念保存为一个 Markdown 文件，可以用任何编辑器修改、新建、移动或删除，下次同步时自动读回：

     ```text
     你的文件夹/
     ├── memos/2026-12/2026-12-24-1757-a1b2.md   # 开头是标签、状态等属性，下面是正文
     ├── attachments/                            # 图片
     ├── AGENTS.md                               # 给 AI 的整理规则，可自行修改
     └── .grum/                                  # 复习记录与标签列表，由应用维护
     ```
4. **待整理标记与 AI 整理**
   - 点卡片右上角圆圈标为待整理，可在侧边栏和每日回顾中集中处理。
   - 连接本地文件夹后，用能读写本地文件的 AI 工具打开该文件夹，让它按 `AGENTS.md` 整理，改好后点「立即同步」或等下一次自动同步；AI 也可以在 `memos/` 里新建 `.md` 来添加闪念。
5. **自定义形象**
   - 把 PNG 放进 `src/assets/mascot/` 即可替换咕噜的形象，见该目录的说明。

## 🚀 快速启动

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
grum/
├── index.html                        # 入口 HTML
├── package.json                      # 极简依赖配置 (React + Lucide + Tailwind + Vite)
├── vite.config.js                    # Vite 构建配置
└── src/
    ├── main.jsx                      # React 挂载入口
    ├── index.css                     # Tailwind 导入与自定义微动效
    ├── App.jsx                       # 顶层布局骨架（组装侧边栏、顶部栏、三大视图与悬浮窗）
    ├── data/
    │   └── initialMemos.js           # 初始数据（正式版本为空）
    ├── utils/
    │   ├── markdownParser.js         # 纯函数：#标签提取、正文剥离、多级标签树
    │   ├── markdownEditing.js        # 纯函数：编辑器文本变换
    │   ├── memoMerge.js              # 纯函数：闪念列表三方合并
    │   ├── syncPlan.js               # 纯函数：文件夹同步的合并与大量改动的判断
    │   ├── noteFile.js               # 纯函数：笔记文件格式、导入导出
    │   └── aiGuide.js                # 给 AI 的说明文案
    ├── services/
    │   ├── browserStore.js           # 浏览器存储与多标签页通知
    │   ├── folderNotes.js            # 本地文件夹扫描与写入
    │   ├── themeService.js           # 深浅色的保存与应用
    │   └── pipService.js             # 跨网页置顶 Document PiP 原生小窗注入与通信
    ├── hooks/
    │   ├── useLocalStore.js          # 浏览器自动保存与多标签页合并
    │   ├── useFolderSync.js          # 文件夹授权与双向同步
    │   ├── useTheme.js               # 深浅色设置
    │   ├── useDraft.js               # 编辑草稿，切换栏目不丢
    │   ├── useQuickNote.js           # 快记草稿与桌面小窗状态
    │   └── useMemos.js               # 核心状态中枢：统管闪念增删改查、筛选、复习计数与自动触发本地落盘
    └── components/
        ├── GrumMascot.jsx        # 咕噜形象（读取 assets/mascot/ 的 PNG，缺失时用 SVG）
        ├── LiveEditor.jsx        # 实时渲染编辑器 + 标签自动沉底托盘 + 划词工具栏
        ├── FormattedMarkdown.jsx     # 卡片展示态的轻量 Markdown 渲染器
        ├── Sidebar.jsx               # 左侧信息栏（统计、12周热力图、导航、多级标签树、桌面折叠与移动端抽屉）
        ├── FloatingWidget.jsx        # 右下角按钮与桌面小窗内容
        ├── MemoCard.jsx              # 时间流中的一张卡片与原地编辑
        ├── MemoContent.jsx           # 闪念展示内容（正文、图片、来源、标签）
        ├── IncrementalList.jsx       # 长列表分批渲染
        ├── SyncSettings.jsx          # 同步间隔、确认上限与立即同步
        ├── SyncReviewDialog.jsx      # 改动过多时的确认框
        ├── ThemeToggle.jsx           # 外观切换：跟随系统 / 浅色 / 深色
        ├── PendingToggle.jsx         # 待整理标记
        ├── AiGuidePanel.jsx          # AI 协作说明
        ├── editor/                   # 编辑区 DOM 渲染与排版工具栏
        └── views/
            ├── TodoView.jsx          # 未完成待办汇总
            ├── StreamView.jsx        # 视图1：闪念时间流与卡片列表
            ├── ReviewView.jsx        # 视图2：每日回顾（按标签抽卡 / 随机漫步 / 周期回顾）
            └── SyncView.jsx          # 视图3：本地文件夹同步、文件预览与导入导出
```
