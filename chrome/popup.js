// 获取当前激活的标签页并发送消息
async function getCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

// 发送消息给content script
async function sendToContent(action) {
  const tab = await getCurrentTab();
  if (!tab.id) return;
  chrome.tabs.sendMessage(tab.id, { action: action }, (response) => {
    if (chrome.runtime.lastError) {
      // 如果页面还未加载content script，可以忽略错误或尝试重新注入（本插件已通过manifest注入）
      console.warn(chrome.runtime.lastError.message);
    } else {
      console.log(`Action ${action} done`, response);
    }
  });
}

// 绑定按钮
document.getElementById('enableBtn').addEventListener('click', () => {
  sendToContent('enable');
  window.close(); // 发送后关闭弹窗，避免遮挡
});

document.getElementById('disableBtn').addEventListener('click', () => {
  sendToContent('disable');
  window.close();
});

document.getElementById('clearHighlightsBtn').addEventListener('click', () => {
  sendToContent('clearHighlights');
  window.close();
});