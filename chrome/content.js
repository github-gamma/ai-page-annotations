// ============================================================
// 核心状态
// ============================================================
let isHighlightsActive = false;
let isSelecting = false;
let startX = 0, startY = 0;
let selectionDiv = null;
let currentHighlights = [];
let controlPanel = null;
let ctrlPressed = false;
let hoverTarget = null;
let lastHoveredElement = null;

// ============================================================
// 监听来自popup的消息
// ============================================================
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  switch (request.action) {
    case 'enable':
      enablePanelMode();
      sendResponse({ success: true });
      break;
    case 'disable':
      disablePanelMode();
      sendResponse({ success: true });
      break;
    case 'clearHighlights':
      clearHighlights();
      updatePanelCount(0);
      sendResponse({ success: true });
      break;
    default:
      sendResponse({ success: false });
  }
  return true;
});

// ============================================================
// 面板模式
// ============================================================
function enablePanelMode() {
  if (isHighlightsActive) return;
  isHighlightsActive = true;
  createControlPanel();
  showTemporaryMessage('按住 Ctrl 悬停选中元素', '#0078ff');
}

function disablePanelMode() {
  if (!isHighlightsActive) return;
  isHighlightsActive = false;
  clearHighlights();
  removeHoverHighlight();
  if (controlPanel) { controlPanel.remove(); controlPanel = null; }
  showTemporaryMessage('高亮模式已关闭', '#666');
}

// ============================================================
// Ctrl 键监听
// ============================================================
window.addEventListener('keydown', (e) => {
  if (e.key === 'Control' && !ctrlPressed) { ctrlPressed = true; }
  if (e.key === 'Escape') {
    if (hoverTarget) { removeHoverHighlight(); showTemporaryMessage('已取消选中', '#ff9800'); }
    if (currentHighlights.length > 0) { clearHighlights(); updatePanelCount(0); }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'Control') {
    ctrlPressed = false;
    if (hoverTarget && !currentHighlights.includes(hoverTarget)) removeHoverHighlight();
  }
});

window.addEventListener('blur', () => { ctrlPressed = false; removeHoverHighlight(); });

// ============================================================
// 鼠标事件
// ============================================================
window.addEventListener('mouseover', onMouseOver, true);
window.addEventListener('mouseout', onMouseOut, true);
window.addEventListener('click', onClick, true);

function onMouseOver(e) {
  if (e.target.closest('.selector-control-panel')) return;
  if (!ctrlPressed) return;
  const el = getTargetElement(e.target);
  if (!el) return;
  if (el !== lastHoveredElement) {
    removeHoverHighlight();
    if (el.classList && !el.classList.contains('element-highlight')) {
      el.classList.add('element-hover-preview');
      hoverTarget = el; lastHoveredElement = el;
    }
  }
}

function onMouseOut(e) {
  if (!ctrlPressed) return;
  if (e.target.closest('.selector-control-panel')) return;
  const el = getTargetElement(e.target);
  if (el && el === hoverTarget && !currentHighlights.includes(el)) {
    el.classList.remove('element-hover-preview');
    hoverTarget = null; lastHoveredElement = null;
  }
}

function onClick(e) {
  if (!ctrlPressed) return;
  if (e.target.closest('.selector-control-panel')) return;
  e.preventDefault(); e.stopPropagation();
  const el = hoverTarget || getTargetElement(e.target);
  if (!el) return;
  if (el.classList.contains('element-hover-preview')) el.classList.remove('element-hover-preview');
  if (currentHighlights.includes(el)) {
    el.classList.remove('element-highlight');
    currentHighlights = currentHighlights.filter(item => item !== el);
    showTemporaryMessage('已取消选中该元素', '#ff9800');
  } else {
    el.classList.add('element-highlight');
    currentHighlights.push(el);
    showTemporaryMessage('已选中 1 个（共 ' + currentHighlights.length + ' 个）', '#4caf50');
  }
  updatePanelCount(currentHighlights.length);
  if (!isHighlightsActive && currentHighlights.length > 0) enablePanelMode();
  hoverTarget = null; lastHoveredElement = null;
}

function getTargetElement(el) {
  while (el && (el === document.body || el === document.documentElement)) { el = el.parentElement; }
  return el;
}

function removeHoverHighlight() {
  if (hoverTarget) { hoverTarget.classList.remove('element-hover-preview'); hoverTarget = null; }
  lastHoveredElement = null;
}

// ============================================================
// 控制面板
// ============================================================
function createControlPanel() {
  if (controlPanel) controlPanel.remove();
  controlPanel = document.createElement('div');
  controlPanel.className = 'selector-control-panel';
  controlPanel.innerHTML = '<span>&#x1F50D; <span style="color:#0078ff;">&#x25CF; 激活</span></span>' +
    '<span class="badge" id="selected-count-badge">' + currentHighlights.length + '</span>' +
    '<button id="clear-highlight-btn" style="background:#f5f5f5;">清除高亮</button>' +
    '<button id="add-annotation-btn" style="background:#e3f2fd;color:#1565c0;">添加批注</button>' +
    '<button id="remove-annotations-btn" style="background:#fff3e0;color:#e65100;">删除批注</button>' +
    '<button id="export-html-btn" style="background:#e8f5e9;color:#2e7d32;">导出HTML</button>' +
    '<button id="exit-selector-btn" style="background:#fee;color:#d32f2f;">退出模式</button>';
  document.body.appendChild(controlPanel);

  document.getElementById('clear-highlight-btn').addEventListener('click', () => { clearHighlights(); updatePanelCount(0); });
  document.getElementById('add-annotation-btn').addEventListener('click', () => { addAnnotations(); });
  document.getElementById('remove-annotations-btn').addEventListener('click', () => { removeAllAnnotations(); });
  document.getElementById('export-html-btn').addEventListener('click', () => { exportHTML(); });
  document.getElementById('exit-selector-btn').addEventListener('click', () => { disablePanelMode(); });
}

function updatePanelCount(count) {
  const badge = document.querySelector('#selected-count-badge');
  if (badge) badge.textContent = count;
}

// ============================================================
// 添加批注
// ============================================================
function addAnnotations() {
  if (currentHighlights.length === 0) { showTemporaryMessage('请先选中元素', '#ff9800'); return; }
  const annotation = prompt('批注内容（指导AI优化）：', '此元素需要优化');
  if (annotation === null || annotation.trim() === '') return;
  const trimmedAnnotation = annotation.trim();
  let count = 0;
  currentHighlights.forEach(el => {
    removeAnnotationsFromElement(el);
    el.setAttribute('data-ai-annotation', trimmedAnnotation);
    const markerId = 'ai-annotation-marker-' + Date.now() + '-' + count;
    const startComment = document.createComment(' AI-ANNOTATION-START id="' + markerId + '" content="' + trimmedAnnotation + '" ');
    const endComment = document.createComment(' AI-ANNOTATION-END id="' + markerId + '" content="' + trimmedAnnotation + '" ');
    el.parentNode.insertBefore(startComment, el);
    if (el.nextSibling) { el.parentNode.insertBefore(endComment, el.nextSibling); } else { el.parentNode.appendChild(endComment); }
    count++;
  });
  showTemporaryMessage('已为 ' + count + ' 个元素添加批注', '#4caf50');
}

function removeAnnotationsFromElement(el) {
  el.removeAttribute('data-ai-annotation');
  let prev = el.previousSibling;
  if (prev && prev.nodeType === Node.COMMENT_NODE && prev.textContent.indexOf('AI-ANNOTATION-START') !== -1) prev.remove();
  let next = el.nextSibling;
  if (next && next.nodeType === Node.COMMENT_NODE && next.textContent.indexOf('AI-ANNOTATION-END') !== -1) next.remove();
}

function removeAllAnnotations() {
  const annotatedElements = document.querySelectorAll('[data-ai-annotation]');
  annotatedElements.forEach(el => el.removeAttribute('data-ai-annotation'));
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_COMMENT, null, false);
  const commentsToRemove = [];
  while (walker.nextNode()) {
    const comment = walker.currentNode;
    if (comment.textContent.indexOf('AI-ANNOTATION') !== -1) commentsToRemove.push(comment);
  }
  commentsToRemove.forEach(comment => comment.remove());
  const totalRemoved = annotatedElements.length + commentsToRemove.length;
  if (totalRemoved === 0) { showTemporaryMessage('没有批注需要删除', '#ff9800'); } else { showTemporaryMessage('已删除 ' + totalRemoved + ' 个批注', '#e65100'); }
}

// ============================================================
// CDN 映射（仅 CSS）
// ============================================================
const CSS_CDN_MAP = [
  { patterns: ['bootstrap.min.css','bootstrap.css'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/bootstrap/5.3.3/css/bootstrap.min.css' },
  { patterns: ['animate.min.css','animate.css'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/animate.css/4.1.1/animate.min.css' }
];

function matchCSSLibrary(filename) {
  const lower = filename.toLowerCase();
  for (const entry of CSS_CDN_MAP) {
    for (const pattern of entry.patterns) { if (lower.indexOf(pattern) !== -1) return entry.cdn; }
  }
  return null;
}

// ============================================================
// 导出 HTML
// ============================================================
function exportHTML() {
  showTemporaryMessage('正在准备导出...', '#0078ff');
  setTimeout(() => {
    try {
      const origin = window.location.origin;
      const docClone = document.cloneNode(true);

      // 清理控制面板和高亮
      const panelClone = docClone.querySelector('.selector-control-panel');
      if (panelClone) panelClone.remove();
      const highlightedElements = docClone.querySelectorAll('.element-highlight, .element-hover-preview');
      highlightedElements.forEach(el => el.classList.remove('element-highlight', 'element-hover-preview'));
      const toastClone = docClone.querySelector('#selector-toast-msg');
      if (toastClone) toastClone.remove();

      // 禁用本域名 JS + 第三方干扰脚本（极验证等）
      blockSPARerender(docClone);

      // 本域名 CSS 替换为公开 CDN
      replaceLocalCSS(docClone, origin);

      // 移除服务端模板语法
      removeServerTemplateSyntax(docClone);

      // 修复资源路径为绝对路径
      fixAllResourcePaths(docClone, origin);
      fixInlineStyleUrls(docClone, origin);

      // 注入最小覆盖样式
      injectMinimalOverrides(docClone);

      // 生成最终 HTML 并下载
      let htmlContent = '<!DOCTYPE html>\n' + docClone.documentElement.outerHTML;
      const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'page-with-annotations.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showTemporaryMessage('HTML 已导出', '#4caf50');
    } catch (err) {
      showTemporaryMessage('导出失败: ' + err.message, '#d32f2f');
      console.error('Export error:', err);
    }
  }, 100);
}

// ============================================================
// 禁用所有本域名 JS + 第三方干扰脚本
// ============================================================
function blockSPARerender(doc) {
  var scripts = doc.querySelectorAll('script[src]');
  for (var i = 0; i < scripts.length; i++) {
    var s = scripts[i];
    var src = s.getAttribute('src') || '';
    var shouldBlock = false;

    // 1. 禁用本域名 JS
    if (src.indexOf(window.location.origin) === 0 || (src.indexOf('/') === 0 && src.indexOf('//') !== 0)) {
      shouldBlock = true;
    }

    // 2. 禁用 SPA 构建文件（chunk-vendors, app. 等）
    if (src.indexOf('chunk-vendors') !== -1 || src.indexOf('app.') !== -1 || src.indexOf('chunk-') !== -1) {
      shouldBlock = true;
    }

    // 3. 禁用第三方干扰脚本（这些会导致页面跳转或重定向）
    if (src.indexOf('geetest') !== -1 || src.indexOf('geevisit') !== -1) shouldBlock = true;
    if (src.indexOf('wpstranslate') !== -1) shouldBlock = true;
    if (src.indexOf('wps_ai') !== -1) shouldBlock = true;
    if (src.indexOf('baidu.com') !== -1) shouldBlock = true;
    if (src.indexOf('cnzz') !== -1 || src.indexOf('tongji') !== -1) shouldBlock = true;

    if (shouldBlock) {
      s.setAttribute('data-original-src', src);
      s.removeAttribute('src');
      s.textContent = '/* Disabled: ' + src.split('/').pop() + ' */';
    }
  }
}

// ============================================================
// 本域名 CSS 替换为公开 CDN（保留样式）
// ============================================================
function replaceLocalCSS(doc, origin) {
  const links = doc.querySelectorAll('link[rel="stylesheet"][href]');
  for (const link of links) {
    const href = link.getAttribute('href');
    if (!href || !href.startsWith(origin)) continue;
    const pathname = new URL(href).pathname;
    const filename = pathname.split('/').pop() || '';
    const cdnUrl = matchCSSLibrary(filename);
    if (cdnUrl) link.setAttribute('href', cdnUrl);
  }
}

// ============================================================
// 注入最小覆盖样式
// ============================================================
function injectMinimalOverrides(doc) {
  const style = doc.createElement('style');
  style.id = 'ai-export-overrides';
  style.textContent = '.geetest_panel,.geetest_popup,.geetest_logo,.geetest_window,.gee_popup{display:none!important}.wps_ai_link{display:none!important}.login-modal-overlay{display:none!important}';
  const head = doc.querySelector('head') || doc.documentElement;
  head.appendChild(style);
}

// ============================================================
// 移除服务端模板语法
// ============================================================
function removeServerTemplateSyntax(doc) {
  const walker = doc.createTreeWalker(doc.documentElement, NodeFilter.SHOW_ALL, null, false);
  const nodesToRemove = [];
  const textNodesToFix = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.COMMENT_NODE) {
      if (/{if\s|{\/if}|{else}|{elseif|{volist|{foreach|{for|{\/volist|{\/foreach|{\/for}/i.test(node.textContent)) nodesToRemove.push(node);
      continue;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      if (/{\$|{:|{if|{else|{\/if|{volist|{foreach|{empty|{present|{\/volist|{\/foreach|{\/present|\/empty}/i.test(node.textContent)) textNodesToFix.push(node);
    }
  }
  for (const n of nodesToRemove) { if (n.parentNode) n.parentNode.removeChild(n); }
  for (const node of textNodesToFix) { node.textContent = node.textContent.replace(/\{[^}]+\}/g, '').trim(); }
}

// ============================================================
// 资源路径修复
// ============================================================
function fixAllResourcePaths(doc, origin) {
  const attrMap = [
    { t:'img',a:'src'},{t:'img',a:'srcset'},{t:'source',a:'src'},{t:'source',a:'srcset'},
    {t:'video',a:'src'},{t:'video',a:'poster'},{t:'audio',a:'src'},{t:'iframe',a:'src'},
    {t:'embed',a:'src'},{t:'object',a:'data'},{t:'input',a:'src'},{t:'link',a:'href'},
    {t:'script',a:'src'},{t:'image',a:'href'}
  ];
  for (const m of attrMap) {
    const els = doc.querySelectorAll(m.t + '[' + m.a + ']');
    for (const el of els) {
      const v = el.getAttribute(m.a); if (!v) continue;
      const r = resolvePath(v, origin); if (r !== v) el.setAttribute(m.a, r);
    }
  }
  const srcsetEls = doc.querySelectorAll('[srcset]');
  for (const el of srcsetEls) {
    const v = el.getAttribute('srcset'); if (!v) continue;
    const r = resolveSrcset(v, origin); if (r !== v) el.setAttribute('srcset', r);
  }
  const styleEls = doc.querySelectorAll('[style]');
  for (const el of styleEls) {
    const v = el.getAttribute('style'); if (!v) continue;
    const r = v.replace(/url\(["\']?(?!data:|https?:\/\/|\/\/)([^"\')]+)["\']?\)/gi, (m, p) => 'url(' + resolvePath(p, origin) + ')');
    if (r !== v) el.setAttribute('style', r);
  }
}

function resolvePath(path, origin) {
  if (!path) return path;
  if (/^(https?:|data:|mailto:|tel:|javascript:|#)/i.test(path)) return path;
  if (path.startsWith('//')) return window.location.protocol + path;
  if (path.startsWith('/')) return origin + path;
  return new URL(path, window.location.href).href;
}

function resolveSrcset(srcset, origin) {
  return srcset.split(',').map(part => {
    part = part.trim(); if (!part) return '';
    const segs = part.split(/\s+/);
    if (segs.length > 0) segs[0] = resolvePath(segs[0], origin);
    return segs.join(' ');
  }).join(', ');
}

function fixInlineStyleUrls(doc, origin) {
  const styles = doc.querySelectorAll('style');
  for (const style of styles) {
    if (!style.textContent) continue;
    const r = style.textContent.replace(/url\(["\']?(?!data:)(?!https?:\/\/)(?!\/\/)([^"\')]+)["\']?\)/gi, (m, p) => 'url(' + resolvePath(p, origin) + ')');
    if (r !== style.textContent) style.textContent = r;
  }
}

// ============================================================
// 高亮管理
// ============================================================
function clearHighlights() {
  currentHighlights.forEach(el => { if (el && el.classList) el.classList.remove('element-highlight'); });
  currentHighlights = [];
  removeHoverHighlight();
}

// ============================================================
// 临时消息
// ============================================================
let messageTimeout;
function showTemporaryMessage(text, color) {
  let toast = document.querySelector('#selector-toast-msg');
  if (toast) toast.remove();
  toast = document.createElement('div');
  toast.id = 'selector-toast-msg';
  toast.textContent = text;
  toast.style.cssText = 'position:fixed;bottom:80px;right:20px;background:' + (color||'#333') + ';color:#fff;padding:8px 18px;border-radius:40px;font:500 13px system-ui,sans-serif;z-index:1000002;box-shadow:0 2px 8px rgba(0,0,0,0.2);pointer-events:none';
  document.body.appendChild(toast);
  if (messageTimeout) clearTimeout(messageTimeout);
  messageTimeout = setTimeout(() => toast.remove(), 1800);
}

// ============================================================
// 页面卸载时清理
// ============================================================
window.addEventListener('beforeunload', () => {
  window.removeEventListener('mouseover', onMouseOver, true);
  window.removeEventListener('mouseout', onMouseOut, true);
  window.removeEventListener('click', onClick, true);
  clearHighlights();
  removeHoverHighlight();
  if (controlPanel) { controlPanel.remove(); controlPanel = null; }
});