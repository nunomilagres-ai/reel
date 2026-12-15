// Reel para o X — ponte no site do Reel.
// Passa mensagens entre a página (window.postMessage) e a extensão.
(() => {
  const VERSION = chrome.runtime.getManifest().version;
  const origin = window.location.origin;
  const toPage = (payload) => window.postMessage({ source: 'reel-ext', ...payload }, origin);

  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== origin) return;
    const d = e.data;
    if (!d || d.source !== 'reel-app') return;
    if (d.type === 'ping') { toPage({ type: 'pong', version: VERSION }); return; }
    if (!['play', 'stop', 'close'].includes(d.type)) return;
    try {
      chrome.runtime.sendMessage({ kind: d.type, url: d.url, playId: d.playId, label: d.label });
    } catch {
      // A extensão foi atualizada com esta página aberta: é preciso recarregar.
      toPage({ type: 'state', playId: d.playId, state: 'reload' });
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.kind === 'to-reel') toPage(msg.payload);
  });
})();
