// Reel para o X — serviço de fundo.
//
// Faz de intermediário entre o Reel (separador da app) e a janela do X:
//   Reel  --play(url)-->  fundo  --abre/navega-->  janela do X
//   Reel  <--estado/fim--  fundo  <--vídeo acabou--  janela do X
//
// A extensão não lê nem guarda nada da conta do X: só abre a página de cada
// publicação e ouve o evento "o vídeo acabou". A sessão do X fica no browser.

const POST_URL = /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(?:[A-Za-z0-9_]{1,30}|i(?:\/web)?)\/status\/\d{5,25}(?:[/?#].*)?$/;
// Janela do X: maximizada, sem barras do browser.
const POPUP = { type: 'popup', state: 'maximized' };

// O serviço de fundo pode ser desligado pelo browser a qualquer momento, por
// isso o estado vive em chrome.storage.session e não em variáveis.
const load = async () => (await chrome.storage.session.get('s')).s || {};
const save = (s) => chrome.storage.session.set({ s });

async function toReel(state, payload) {
  if (state.reelTabId == null) return;
  try { await chrome.tabs.sendMessage(state.reelTabId, { kind: 'to-reel', payload }); } catch { /* separador fechado */ }
}

// Trazer o separador do Reel para a frente (por cima da janela do X).
async function focusReel(state) {
  if (!(await tabExists(state.reelTabId))) return;
  const tab = await chrome.tabs.get(state.reelTabId);
  try {
    await chrome.windows.update(tab.windowId, { focused: true });
    await chrome.tabs.update(state.reelTabId, { active: true });
  } catch { /* janela fechada */ }
}

async function tabExists(id) {
  if (id == null) return false;
  try { await chrome.tabs.get(id); return true; } catch { return false; }
}

async function play(msg, sender) {
  if (!POST_URL.test(String(msg.url || ''))) return;
  const state = await load();
  state.reelTabId = sender.tab.id;
  state.playId = msg.playId;
  state.label = String(msg.label || '').slice(0, 40);

  if (await tabExists(state.xTabId)) {
    const tab = await chrome.tabs.get(state.xTabId);
    await save(state);
    await chrome.windows.update(tab.windowId, { focused: true, state: 'maximized' });
    if (tab.url && tab.url.split('#')[0] === msg.url.split('#')[0]) await chrome.tabs.reload(state.xTabId);
    else await chrome.tabs.update(state.xTabId, { url: msg.url, active: true });
  } else {
    const win = await chrome.windows.create({ url: msg.url, focused: true, ...POPUP });
    state.xTabId = win.tabs[0].id;
    await save(state);
  }
  await toReel(state, { type: 'state', playId: msg.playId, state: 'opening' });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    const state = await load();

    // Do Reel
    if (msg.kind === 'play' && sender.tab) return play(msg, sender);
    if (msg.kind === 'stop' && sender.tab?.id === state.reelTabId) {
      // O Reel voltou a um vídeo seu: a janela do X fica quieta, atrás.
      state.playId = null; await save(state); await focusReel(state); return;
    }
    if (msg.kind === 'close' && sender.tab?.id === state.reelTabId) {
      if (await tabExists(state.xTabId)) {
        const tab = await chrome.tabs.get(state.xTabId);
        try { await chrome.windows.remove(tab.windowId); } catch { /* já fechada */ }
      }
      await save({}); return;
    }

    // Da janela do X
    if (msg.kind === 'x-ready') {
      const managed = sender.tab?.id === state.xTabId && state.playId != null;
      sendResponse({ managed, playId: state.playId, label: state.label || '' });
      return;
    }
    // Comandos do comando flutuante (anterior, seguinte, voltar ao Reel)
    if (msg.kind === 'x-command' && sender.tab?.id === state.xTabId && msg.playId === state.playId) {
      if (msg.cmd === 'reel') await focusReel(state);
      else if (msg.cmd === 'next' || msg.cmd === 'prev') await toReel(state, { type: 'command', playId: msg.playId, cmd: msg.cmd });
      return;
    }
    if (msg.kind === 'x-event' && sender.tab?.id === state.xTabId && msg.playId === state.playId) {
      await toReel(state, { type: 'state', playId: msg.playId, state: msg.state, duration: msg.duration });
    }
  })();
  return true; // resposta assíncrona
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const state = await load();
  if (tabId === state.xTabId) {
    const playId = state.playId;
    state.xTabId = null;
    await save(state);
    if (playId != null) await toReel(state, { type: 'state', playId, state: 'closed' });
  } else if (tabId === state.reelTabId) {
    // Fechou o Reel: a janela do X deixa de fazer sentido.
    if (await tabExists(state.xTabId)) {
      const tab = await chrome.tabs.get(state.xTabId);
      try { await chrome.windows.remove(tab.windowId); } catch { /* já fechada */ }
    }
    await save({});
  }
});
