// Reel para o X — dentro da janela do X.
// Se esta janela foi aberta pelo Reel, toca o vídeo da publicação e avisa
// quando acaba. Em qualquer outro separador do X não faz nada.
(async () => {
  let info;
  try { info = await chrome.runtime.sendMessage({ kind: 'x-ready' }); } catch { return; }
  if (!info || !info.managed) return;
  const playId = info.playId;

  const send = (state, extra = {}) => {
    try { chrome.runtime.sendMessage({ kind: 'x-event', playId, state, ...extra }); } catch { /* extensão atualizada */ }
  };

  const attached = new WeakSet();
  let started = false;
  let clickedView = false;
  const t0 = Date.now();

  const findVideo = () => document.querySelector('article video') || document.querySelector('video');

  // Publicações marcadas como sensíveis escondem o vídeo atrás de um botão
  // "Ver". Carregar nele é o que o utilizador faria — e só o faz uma vez.
  const revealSensitive = () => {
    if (clickedView) return;
    const article = document.querySelector('article');
    if (!article) return;
    const btn = [...article.querySelectorAll('button, [role="button"]')]
      .find(b => /^(ver|view|mostrar|show)$/i.test((b.textContent || '').trim()));
    if (btn) { clickedView = true; btn.click(); }
  };

  const attach = (video) => {
    attached.add(video);
    video.loop = false; // sem repetição, para o evento "acabou" disparar
    video.addEventListener('ended', () => send('ended'));
    video.addEventListener('playing', () => {
      if (!started) { started = true; send('playing', { duration: video.duration || 0 }); }
      setTimeout(() => { if (video.muted && !video.paused) send('muted'); }, 1200);
    });
    video.muted = false;
    video.play().catch(() => { video.muted = true; video.play().catch(() => {}); });
  };

  let warned = false;
  setInterval(() => {
    const video = findVideo();
    if (video && !attached.has(video)) { attach(video); return; }
    if (!video) {
      revealSensitive();
      if (!warned && Date.now() - t0 > 10000) { warned = true; send('waiting'); }
    }
  }, 500);
})();
