// 初始示例闪念数据（当未连接本地文件夹时作为开箱即用演示，连接本地文件夹后将直接读写本地磁盘文件）
export const INITIAL_MEMOS = [
  {
    id: 'memo-101',
    content: '#产品灵感 #大嘴怪\n决定砍掉复杂的宠物养成，专注做**纯粹、零负担**的效率记录工具！\n- 平时在网页看到好句子，直接鼠标左键拖进角落的“大嘴怪”悬浮窗\n- 编辑框支持 **Bear 熊掌记风格** 的实时预览，输入 `#标签` 确认后会自动沉底到标签栏，不打乱正文排版',
    createdAt: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
    pinned: true,
    reviewCount: 2,
    lastReviewedAt: new Date(Date.now() - 1000 * 60 * 10).toISOString(),
    starred: true,
    sourceUrl: '',
    attachments: []
  },
  {
    id: 'memo-102',
    content: '#语言学习/英语 #摘抄\n> "Simplicity is the ultimate sophistication." — 至繁归于至简。\n\n在阅读外刊时遇到这种地道表达，不用纠结怎么做成标准闪卡，直接拖进来记下==核心语境==，周末在回顾里按标签抽卡温习就够了。',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
    pinned: false,
    reviewCount: 1,
    lastReviewedAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    starred: true,
    sourceUrl: 'https://en.wikipedia.org/wiki/Simplicity',
    attachments: []
  },
  {
    id: 'memo-103',
    content: '#技术笔记 #Obsidian\n**表里分离存储架构**：\n1. **表面内容 (`Obsidian-Thino-Memos.md`)**：只存干净纯粹的 Markdown 笔记与 `#标签`，在 Obsidian 中打开清爽无污染\n2. **后台元数据 (`.bigmouth-meta.json`)**：单独通过卡片 ID 记录复习次数、星标、置顶与遗忘曲线参数',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    pinned: false,
    reviewCount: 3,
    lastReviewedAt: new Date(Date.now() - 1000 * 60 * 300).toISOString(),
    starred: false,
    sourceUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API',
    attachments: []
  },
  {
    id: 'memo-104',
    content: '#语言学习/日语 #词汇\n**「木漏れ日」**（こもれび / `Komorebi`）：指阳光透过树叶缝隙洒下的光影。\n- 例句：森の中で美しい==木漏れ日==を見た。（在森林里看到了美丽的林间阳光。）',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
    pinned: false,
    reviewCount: 4,
    lastReviewedAt: new Date(Date.now() - 1000 * 60 * 600).toISOString(),
    starred: true,
    sourceUrl: '',
    attachments: []
  },
  {
    id: 'memo-105',
    content: '#读书笔记 #思考\n为什么我们以前记笔记总是半途而废？因为总想在一开始就搭建完美的分类目录。\n像 Flomo 和 Thino 这样只管往时间流里扔卡片，把 `#标签` 统一沉淀在卡片底部，靠回顾自然生长，才是零压力的记录方式。',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString(),
    pinned: false,
    reviewCount: 1,
    lastReviewedAt: null,
    starred: false,
    sourceUrl: '',
    attachments: []
  }
];
