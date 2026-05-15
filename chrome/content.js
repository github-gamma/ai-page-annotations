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
// CDN 映射
// ============================================================
const CDN_MAP = [
  { patterns: ['jquery'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/jquery/3.7.1/jquery.min.js' },
  { patterns: ['vue.min.js','vue.js','vue.global'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/vue/3.4.27/vue.global.min.js' },
  { patterns: ['vue2'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/vue/2.7.16/vue.min.js' },
  { patterns: ['react.development','react.production','react.min.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js' },
  { patterns: ['react-dom.development','react-dom.production','react-dom.min.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js' },
  { patterns: ['axios.min.js','axios.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/axios/1.7.2/axios.min.js' },
  { patterns: ['lodash.min.js','lodash.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/lodash.js/4.17.21/lodash.min.js' },
  { patterns: ['moment.min.js','moment.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/moment.js/2.30.1/moment.min.js' },
  { patterns: ['dayjs.min.js','dayjs.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/dayjs/1.11.11/dayjs.min.js' },
  { patterns: ['bootstrap.min.js','bootstrap.js','bootstrap.bundle'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/bootstrap/5.3.3/js/bootstrap.bundle.min.js' },
  { patterns: ['alpinejs','alpine.min.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/alpinejs/3.14.1/cdn.min.js' },
  { patterns: ['swiper.min.js','swiper.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/Swiper/11.1.4/swiper-bundle.min.js' },
  { patterns: ['chart.min.js','chart.js','Chart.min.js'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.3/chart.min.js' }
];

function matchCDN(filename) {
  const lower = filename.toLowerCase();
  for (const entry of CDN_MAP) {
    for (const pattern of entry.patterns) {
      if (lower.indexOf(pattern) !== -1) return entry.cdn;
    }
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

      // 阻止 SPA JS 重新渲染
      blockSPARerender(docClone);

      // 移除服务端模板语法
      removeServerTemplateSyntax(docClone);

      // 替换本域公共库为公开 CDN
      replaceLocalCDN(docClone, origin);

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
// 阻止 SPA 脚本重新渲染
// ============================================================
function blockSPARerender(doc) {
  var blocked = ['chunk-vendors', 'app.', 'chunk-'];
  var scripts = doc.querySelectorAll('script[src]');
  for (var i = 0; i < scripts.length; i++) {
    var s = scripts[i];
    var src = s.getAttribute('src') || '';
    for (var j = 0; j < blocked.length; j++) {
      if (src.indexOf(blocked[j]) !== -1) {
        s.setAttribute('data-original-src', src);
        s.removeAttribute('src');
        s.textContent = '/* Disabled: ' + src.split('/').pop() + ' */';
        break;
      }
    }
  }
}

// ============================================================
// 替换本域公共库为 CDN
// ============================================================
function replaceLocalCDN(doc, origin) {
  const scripts = doc.querySelectorAll('script[src]');
  for (const script of scripts) {
    const src = script.getAttribute('src');
    if (!src || !src.startsWith(origin)) continue;
    const pathname = new URL(src).pathname;
    const filename = pathname.split('/').pop() || '';
    const cdnUrl = matchCDN(filename);
    if (cdnUrl) { script.setAttribute('src', cdnUrl); }
  }
  const links = doc.querySelectorAll('link[rel="stylesheet"][href]');
  for (const link of links) {
    const href = link.getAttribute('href');
    if (!href || !href.startsWith(origin)) continue;
    const pathname = new URL(href).pathname;
    const filename = pathname.split('/').pop() || '';
    const cssCDN = matchCSSLibrary(filename);
    if (cssCDN) link.setAttribute('href', cssCDN);
  }
}

function matchCSSLibrary(filename) {
  const lower = filename.toLowerCase();
  const cssMap = [
    { patterns: ['bootstrap.min.css','bootstrap.css'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/bootstrap/5.3.3/css/bootstrap.min.css' },
    { patterns: ['animate.min.css','animate.css'], cdn: 'https://cdnjs.cloudflare.com/ajax/libs/animate.css/4.1.1/animate.min.css' }
  ];
  for (const entry of cssMap) {
    for (const pattern of entry.patterns) { if (lower.indexOf(pattern) !== -1) return entry.cdn; }
  }
  return null;
}

// ============================================================
// 注入最小覆盖样式
// ============================================================
function injectMinimalOverrides(doc) {
  const style = doc.createElement('style');
  style.id = 'ai-export-overrides';
  style.textContent = '.geetest_panel{display:none!important}.wps_ai_link{display:none!important}.login-modal-overlay{display:none!important}';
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