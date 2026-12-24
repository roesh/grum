#!/usr/bin/env node
/**
 * 大嘴怪闪念 (BigMouth Memo) 极简省 Token 架构门禁与代码质量检查脚本 (check_rules.mjs v1.0)
 * 用法：`node check_rules.mjs`
 * 输出规范：静默通过（仅 1 行 PASS），报错精准单行定位且最多打印前 8 条，极致节省 AI 上下文 Token。
 * 核心检查项：
 *  1. 相对 import 路径真实性校验（防 404 断链）与模块循环依赖检测
 *  2. 四层单向依赖防火墙（禁 Components 越权调磁盘/IDB、禁 Utils/Services 引 React 或上层、禁 Hooks 直接操作 DOM）
 *  3. 防重复造轮子（禁跨文件同名导出、禁私自手写 #标签 提取正则、禁连续 8 行重复克隆代码块）
 *  4. 核心体验防退化与代码规范（禁空选区样式占位废话、禁原生 alert/confirm/prompt、单文件有效行数上限门禁）
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const MAX_EFFECTIVE_LINES = 340;
const BEAR_EDITOR_MAX_LINES = 700;
const CLONE_WINDOW_SIZE = 8;
const MAX_REPORTED_ERRORS = 8;

// 严禁在编辑器中死灰复燃的空选区废话占位符（违反 Bear 编辑器零占位符铁律）
const BANNED_EDITOR_PLACEHOLDERS = ['加粗文字', '高亮文字', '斜体文字', '删除线文字', '代码文字'];

const errors = [];
const exportedSymbols = new Map();
const codeBlockFingerprints = new Map();
const depGraph = new Map();

function addErr(file, line, rule, msg) {
  errors.push(`${file}:${line} [${rule}] ${msg}`);
}

function walkFiles(dir, extFilter = ['.js', '.jsx', '.css']) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, extFilter));
    } else if (extFilter.includes(path.extname(entry.name))) {
      results.push(fullPath);
    }
  }
  return results;
}

function stripCommentsPreservingLines(content) {
  return content
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

function resolveImportTarget(baseDir, spec) {
  const rawTarget = path.resolve(baseDir, spec);
  const candidates = [
    rawTarget,
    `${rawTarget}.js`,
    `${rawTarget}.jsx`,
    `${rawTarget}.css`,
    path.join(rawTarget, 'index.js'),
    path.join(rawTarget, 'index.jsx')
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return path.relative(ROOT, c).replace(/\\/g, '/');
    }
  }
  return null;
}

function checkFile(fullPath) {
  const relPath = path.relative(ROOT, fullPath).replace(/\\/g, '/');
  const fileName = path.basename(fullPath);
  const ext = path.extname(fullPath);
  const rawContent = fs.readFileSync(fullPath, 'utf-8');
  const cleanContent = stripCommentsPreservingLines(rawContent);
  const lines = cleanContent.split(/\r?\n/);

  const isUtilOrData = relPath.startsWith('src/utils/') || relPath.startsWith('src/data/');
  const isService = relPath.startsWith('src/services/');
  const isHook = relPath.startsWith('src/hooks/');
  const isComponent = relPath.startsWith('src/components/');

  let effectiveLineCount = 0;
  const normalizedCodeLines = [];
  const fileDeps = [];

  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    const codeLine = rawLine.trim();
    if (!codeLine) return;
    effectiveLineCount++;

    if (ext === '.js' || ext === '.jsx') {
      // 1. 解析 import 语句与四层单向依赖边界
      for (const m of codeLine.matchAll(/from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]/g)) {
        const spec = m[1] || m[2];
        if (!spec) continue;

        if ((isUtilOrData || isService) && (spec === 'react' || spec.startsWith('react/'))) {
          addErr(relPath, lineNum, '架构越界', 'utils/ 与 services/ 必须保持纯 JS，严禁引入 React');
        }

        if (spec.startsWith('.')) {
          const resolvedRel = resolveImportTarget(path.dirname(fullPath), spec);
          if (!resolvedRel) {
            addErr(relPath, lineNum, '404断链', `import "${spec}" 目标文件不存在`);
          } else {
            fileDeps.push(resolvedRel);
            if (isUtilOrData && /^src\/(services|hooks|components)\//.test(resolvedRel)) {
              addErr(relPath, lineNum, '反向依赖', `utils/data 严禁反向引用上层模块 (${resolvedRel})`);
            }
            if (isService && /^src\/(hooks|components)\//.test(resolvedRel)) {
              addErr(relPath, lineNum, '反向依赖', `services/ 严禁反向引用 hooks 或 components (${resolvedRel})`);
            }
            if (isHook && /^src\/components\//.test(resolvedRel)) {
              addErr(relPath, lineNum, '反向依赖', `hooks/ 严禁反向引用 UI 组件 (${resolvedRel})`);
            }
            if (isComponent && resolvedRel === 'src/services/fileSyncService.js') {
              addErr(relPath, lineNum, '跨层调用', 'components/ 严禁直接调用 fileSyncService，须通过 useMemos 统一调度');
            }
          }
        }
      }

      // 2. 检查跨文件同名导出
      const expMatch = codeLine.match(/^export\s+(?:async\s+)?(?:function|const|let)\s+([a-zA-Z0-9_]+)/);
      if (expMatch) {
        const sym = expMatch[1];
        if (exportedSymbols.has(sym) && exportedSymbols.get(sym) !== relPath) {
          addErr(relPath, lineNum, '重复导出', `"${sym}" 已在 ${exportedSymbols.get(sym)} 中导出`);
        } else {
          exportedSymbols.set(sym, relPath);
        }
      }

      // 3. 拦截组件层直接操作本地磁盘 API 或 IndexedDB
      if (isComponent) {
        if (/\b(showDirectoryPicker|indexedDB\.open)\s*\(/.test(codeLine)) {
          addErr(relPath, lineNum, '越权调用', '组件层严禁直接调用 showDirectoryPicker/indexedDB，请走 useMemos / fileSyncService');
        }
      }

      // 4. 拦截 Hooks 层直接操作 DOM
      if (isHook && /\bdocument\.(getElementById|querySelector|querySelectorAll)\s*\(/.test(codeLine)) {
        addErr(relPath, lineNum, 'DOM污染', 'hooks/ 纯状态层严禁直接查询或操作 DOM');
      }

      // 5. 拦截在 markdownParser.js 外私自手写 #标签 提取正则
      if (fileName !== 'markdownParser.js' && fileName !== 'BearLiveEditor.jsx') {
        if (/\(\?:\^\|\\s\)#\(\[\^\\s#/.test(codeLine)) {
          addErr(relPath, lineNum, '重复造轮子', '请复用 src/utils/markdownParser.js 的 extractTags / stripTagsFromBody');
        }
      }

      // 6. 拦截 Bear 编辑器空选区占位废话回退
      for (const badWord of BANNED_EDITOR_PLACEHOLDERS) {
        if (codeLine.includes(`'${badWord}'`) || codeLine.includes(`"${badWord}"`)) {
          addErr(relPath, lineNum, '体验退化', `严禁插入 "${badWord}" 占位符，未选中文本点击样式须直接插入成对符号并将光标居中`);
        }
      }

      // 7. 拦截原生阻塞弹窗
      if (/\b(window\.)?(alert|confirm|prompt)\s*\(/.test(codeLine)) {
        addErr(relPath, lineNum, '原生弹窗', '严禁使用 alert/confirm/prompt，请使用 showToast 或内联确认态');
      }

      // 收集用于重复代码块克隆检测的归一化行
      if (
        !codeLine.startsWith('import ') &&
        !codeLine.startsWith('export ') &&
        codeLine.length > 18 &&
        !/^[{}()[\];,`'"\s]+$/.test(codeLine) &&
        !/^(<\/[a-zA-Z0-9-]+>\s*)+[,;]?$/.test(codeLine)
      ) {
        normalizedCodeLines.push({ lineNum, norm: codeLine.replace(/\s+/g, ' ') });
      }
    }
  });

  // 8. 单文件有效代码行上限检查
  if (ext === '.js' || ext === '.jsx') {
    const limit = fileName === 'BearLiveEditor.jsx' ? BEAR_EDITOR_MAX_LINES : MAX_EFFECTIVE_LINES;
    if (effectiveLineCount > limit) {
      addErr(relPath, lines.length, '文件超长', `有效代码 ${effectiveLineCount} 行 > ${limit} 行上限，请按子职责合理抽离`);
    }
    depGraph.set(relPath, fileDeps);
  }

  // 9. 连续克隆代码块检测
  if (normalizedCodeLines.length >= CLONE_WINDOW_SIZE) {
    for (let i = 0; i <= normalizedCodeLines.length - CLONE_WINDOW_SIZE; i++) {
      const slice = normalizedCodeLines.slice(i, i + CLONE_WINDOW_SIZE);
      const fingerprint = slice.map((s) => s.norm).join('\n');
      const startLine = slice[0].lineNum;
      if (codeBlockFingerprints.has(fingerprint)) {
        const prev = codeBlockFingerprints.get(fingerprint);
        if (prev.file !== relPath || Math.abs(startLine - prev.startLine) >= CLONE_WINDOW_SIZE) {
          addErr(relPath, startLine, '重复代码块', `与 ${prev.file}:${prev.startLine} 连续 ${CLONE_WINDOW_SIZE} 行雷同，请提炼公共函数或组件`);
          i += CLONE_WINDOW_SIZE - 1;
        }
      } else {
        codeBlockFingerprints.set(fingerprint, { file: relPath, startLine });
      }
    }
  }
}

const reportedCycles = new Set();
function detectCycles(startNode, currNode = startNode, chain = [startNode]) {
  for (const nextNode of depGraph.get(currNode) || []) {
    if (nextNode === startNode) {
      const key = [...chain].sort().join('|');
      if (!reportedCycles.has(key)) {
        reportedCycles.add(key);
        addErr(startNode, 1, '循环依赖', `${chain.join(' -> ')} -> ${startNode}`);
      }
    } else if (!chain.includes(nextNode)) {
      detectCycles(startNode, nextNode, [...chain, nextNode]);
    }
  }
}

const targetFiles = [
  ...(fs.existsSync(path.join(ROOT, 'index.html')) ? [path.join(ROOT, 'index.html')] : []),
  ...walkFiles(SRC_DIR)
];

if (targetFiles.length === 0) {
  console.error('❌ 未找到 src/ 目录，请在项目根目录下运行 node check_rules.mjs');
  process.exit(1);
}

for (const f of targetFiles) checkFile(f);
for (const node of depGraph.keys()) detectCycles(node);

// 极简输出：通过仅 1 行，失败最多打印前 8 条，极致节省 Token
if (errors.length > 0) {
  console.error(`❌ 门禁拦截 (${errors.length} 处违规):`);
  errors.slice(0, MAX_REPORTED_ERRORS).forEach((e) => console.error(`  ${e}`));
  if (errors.length > MAX_REPORTED_ERRORS) {
    console.error(`  ...及另外 ${errors.length - MAX_REPORTED_ERRORS} 处违规（请先修复以上问题后重跑）`);
  }
  process.exit(1);
} else {
  console.log(`✅ PASS (${targetFiles.length} files, 0 errors)`);
}