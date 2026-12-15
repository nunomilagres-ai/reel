// Ponte com a extensão "Reel para o X" (pasta extension/).
//
// A extensão injeta uma ponte nesta página; falamos com ela por
// window.postMessage. Serve para tocar publicações do X que exigem login: o
// Reel não as consegue ver (o X só as mostra a quem tem sessão iniciada no
// browser), por isso a extensão abre-as numa janela do X e avisa quando o
// vídeo acaba.

export function createBridge(onEvent) {
  const listen = (e) => {
    if (e.source !== window || e.origin !== window.location.origin) return;
    const d = e.data;
    if (d && d.source === 'reel-ext') onEvent(d);
  };
  window.addEventListener('message', listen);

  const post = (type, extra = {}) =>
    window.postMessage({ source: 'reel-app', type, ...extra }, window.location.origin);

  return {
    /** A extensão está instalada e ativa nesta página? */
    ping(timeoutMs = 1000) {
      return new Promise((resolve) => {
        const onPong = (e) => {
          if (e.source === window && e.data?.source === 'reel-ext' && e.data.type === 'pong') {
            window.removeEventListener('message', onPong);
            clearTimeout(timer);
            resolve(true);
          }
        };
        const timer = setTimeout(() => { window.removeEventListener('message', onPong); resolve(false); }, timeoutMs);
        window.addEventListener('message', onPong);
        post('ping');
      });
    },
    play: (url, playId, label) => post('play', { url, playId, label }),
    /** Deixar de ouvir a janela do X (sem a fechar). */
    stop: () => post('stop'),
    /** Fechar a janela do X. */
    close: () => post('close'),
    dispose() { window.removeEventListener('message', listen); },
  };
}

export const EXTENSION_URL = '/reel-extension.zip';
