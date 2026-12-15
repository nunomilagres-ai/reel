// Reel para o X — dentro da janela do X.
// Se esta janela foi aberta pelo Reel: põe o vídeo da publicação a ocupar a
// janela, toca-o, mostra um comando flutuante do Reel (anterior, pausa, seguinte,
// som) e avisa o Reel quando o vídeo acaba. Em qualquer outro separador do X
// não faz nada.
(async () => {
  let info;
  try { info = await chrome.runtime.sendMessage({ kind: 'x-ready' }); } catch { return; }
  if (!info || !info.managed) return;
  const { playId, label } = info;

  const send = (state, extra = {}) => {
    try { chrome.runtime.sendMessage({ kind: 'x-event', playId, state, ...extra }); } catch { /* extensão atualizada */ }
  };
  const command = (cmd) => {
    try { chrome.runtime.sendMessage({ kind: 'x-command', playId, cmd }); } catch { /* extensão atualizada */ }
  };

  let current = null; // o <video> em reprodução

  // ── Vídeo a ocupar a janela ────────────────────────────────────────────────
  // O vídeo passa a ficar fixo sobre o ecrã todo. Os elementos à volta perdem
  // transformações e filtros, que fariam o "fixo" ficar preso à caixa deles.
  const style = document.createElement('style');
  style.textContent = `
    html, body { overflow: hidden !important; background: #000 !important; }
    [data-reel-anc] { transform: none !important; filter: none !important; contain: none !important;
      perspective: none !important; will-change: auto !important; clip-path: none !important; overflow: visible !important; }
    video[data-reel-video] { position: fixed !important; inset: 0 !important; width: 100vw !important;
      height: 100vh !important; max-width: none !important; max-height: none !important;
      object-fit: contain !important; background: #000 !important; z-index: 2147483000 !important; }`;
  document.documentElement.appendChild(style);

  const fill = (video) => {
    video.setAttribute('data-reel-video', '');
    for (let el = video.parentElement; el && el !== document.documentElement; el = el.parentElement) {
      el.setAttribute('data-reel-anc', '');
    }
  };

  // ── Comando flutuante ──────────────────────────────────────────────────────
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;left:0;right:0;bottom:28px;display:flex;justify-content:center;z-index:2147483647;pointer-events:none;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      .bar { pointer-events:auto; display:flex; align-items:center; gap:4px; padding:6px 8px; border-radius:999px;
        background:rgba(20,21,24,.86); border:1px solid rgba(255,255,255,.14); backdrop-filter:blur(12px);
        font:500 13px/1 Inter,system-ui,sans-serif; color:#fff; transition:opacity .3s; }
      .bar.hidden { opacity:0; }
      .label { padding:0 10px 0 8px; color:rgba(255,255,255,.72); white-space:nowrap; }
      button { all:unset; box-sizing:border-box; width:38px; height:38px; display:flex; align-items:center; justify-content:center;
        border-radius:50%; cursor:pointer; color:#fff; }
      button:hover { background:rgba(255,255,255,.18); }
      button:focus-visible { outline:2px solid #7098EE; }
      button.main { background:#fff; color:#000; }
      button.main:hover { background:rgba(255,255,255,.85); }
      svg { width:18px; height:18px; fill:currentColor; }
      .sep { width:1px; height:20px; background:rgba(255,255,255,.18); margin:0 4px; }
    </style>
    <div class="bar" role="toolbar" aria-label="Comando do Reel">
      <span class="label">Reel${label ? ' · ' + label : ''}</span>
      <button data-c="prev" title="Anterior (P)" aria-label="Anterior"><svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg></button>
      <button data-c="play" class="main" title="Pausa (espaço)" aria-label="Pausa"><svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg></button>
      <button data-c="next" title="Seguinte (N)" aria-label="Seguinte"><svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg></button>
      <span class="sep"></span>
      <button data-c="mute" title="Som (M)" aria-label="Som"><svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 4V5L7 9zM16.5 12a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg></button>
      <button data-c="reel" title="Voltar ao Reel" aria-label="Voltar ao Reel"><svg viewBox="0 0 24 24"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z"/></svg></button>
    </div>`;
  document.documentElement.appendChild(host);
  const bar = root.querySelector('.bar');

  let hideTimer;
  const poke = () => {
    bar.classList.remove('hidden');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => bar.classList.add('hidden'), 3000);
  };
  document.addEventListener('mousemove', poke, true);
  document.addEventListener('keydown', poke, true);
  poke();

  const togglePlay = () => { if (current) { if (current.paused) current.play().catch(() => {}); else current.pause(); } };
  const toggleMute = () => { if (current) current.muted = !current.muted; };
  const actions = { prev: () => command('prev'), next: () => command('next'), reel: () => command('reel'), play: togglePlay, mute: toggleMute };

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) actions[b.dataset.c]?.();
  });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, [contenteditable="true"]')) return;
    const k = e.key.toLowerCase();
    const map = { n: 'next', p: 'prev', m: 'mute', ' ': 'play', k: 'play' };
    if (map[k]) { e.preventDefault(); e.stopPropagation(); actions[map[k]](); }
  }, true);

  // ── Deteção e reprodução do vídeo ──────────────────────────────────────────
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

  const setPlayIcon = (paused) => {
    const b = root.querySelector('[data-c="play"]');
    b.title = b.ariaLabel = paused ? 'Reproduzir (espaço)' : 'Pausa (espaço)';
    b.innerHTML = paused
      ? '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
  };

  const attach = (video) => {
    attached.add(video);
    current = video;
    fill(video);
    video.loop = false; // sem repetição, para o evento "acabou" disparar
    video.addEventListener('ended', () => send('ended'));
    video.addEventListener('pause', () => setPlayIcon(true));
    video.addEventListener('play', () => setPlayIcon(false));
    video.addEventListener('playing', () => {
      if (!started) { started = true; send('playing', { duration: video.duration || 0 }); }
      setTimeout(() => { if (video.muted && !video.paused) send('muted'); }, 1200);
    });
    video.addEventListener('click', togglePlay);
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
