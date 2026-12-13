(() => {
  if (location.origin !== 'http://127.0.0.1:5173' ||
      !['/extension-fixtures/connection.html', '/extension-fixtures/second.html'].includes(location.pathname)) return;
  if (globalThis.aiFillerFixtureBound) return;
  globalThis.aiFillerFixtureBound = true;
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id === chrome.runtime.id && sender.url === chrome.runtime.getURL('worker.js') &&
        message?.type === 'PING_FIXTURE' && Object.keys(message).length === 1) respond({ connected: true });
  });
})();
