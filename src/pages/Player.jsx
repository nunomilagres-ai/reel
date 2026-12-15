import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDuration } from '../lib/format';
import { createBridge, EXTENSION_URL } from '../lib/extension';
import {
  BackIcon, CloseIcon, ExpandIcon, ExternalIcon, ListIcon, MuteIcon, NextIcon, PauseIcon, PlayIcon,
  PrevIcon, RepeatIcon, ShrinkIcon, VolumeIcon,
} from '../components/Icons';

// O leitor usa DOIS elementos <video> que alternam: enquanto um mostra o vídeo
// atual, o outro já está a carregar o seguinte. Quando o atual termina, troca-se
// de um para o outro e o seguinte começa logo, sem ecrã preto à espera.
//
// Os endereços dos vídeos são pedidos ao servidor (que os pede ao X) só no
// momento em que são precisos, e ficam apenas em memória enquanto a página
// está aberta.

const GIF_MIN_MS = 6000;      // GIFs animados repetem até perfazer ~6 s
const HIDE_CONTROLS_MS = 2500;

function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function readMuted() {
  try { return localStorage.getItem('reel:muted') === '1'; } catch { return false; }
}
function saveMuted(v) {
  try { localStorage.setItem('reel:muted', v ? '1' : '0'); } catch { /* sem armazenamento */ }
}

export default function Player() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();

  const [collection, setCollection] = useState(null);
  const [queue, setQueue] = useState(null);
  const [pos, setPos] = useState(0);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [needsTap, setNeedsTap] = useState(false);
  const [ended, setEnded] = useState(false);
  const [progress, setProgress] = useState({ t: 0, d: 0 });
  const [muted, setMuted] = useState(readMuted);
  const [repeat, setRepeat] = useState(false);
  const [showList, setShowList] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [notice, setNotice] = useState('');
  const [loadError, setLoadError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  // Publicação que exige login: toca na janela do X, através da extensão.
  const [ext, setExt] = useState(null); // { i, phase, duration }

  const stageRef = useRef(null);
  const videoRefs = [useRef(null), useRef(null)];
  // Estado mutável do motor (não provoca re-render): o que está em cada slot.
  const eng = useRef({
    active: 0,
    slots: [null, null],        // { i, info, variant }
    slotToken: [0, 0],
    goToken: 0,
    cache: new Map(),           // videoId → Promise<info>
    failures: 0,
    gifPlayed: 0,
    queue: [],
    pos: 0,
    repeat: false,
    muted: readMuted(),
    extActive: false,
  });
  const bridge = useRef(null);
  const playIdRef = useRef(0);
  const advanceRef = useRef(() => {});
  const backRef = useRef(() => {});

  // ── Carregar a coleção e montar a fila ────────────────────────────────────
  useEffect(() => {
    api.collection(id).then(c => {
      let items = c.items.filter(v => v.status === 'ok' || v.status === 'login');
      const startId = search.get('start');
      if (search.get('shuffle')) {
        items = shuffled(items);
        if (startId) {
          const k = items.findIndex(v => v.item_id === startId);
          if (k > 0) items.unshift(...items.splice(k, 1));
        }
      }
      const start = Math.max(0, items.findIndex(v => v.item_id === startId));
      setCollection(c);
      setQueue(items);
      eng.current.queue = items;
      eng.current.pos = start;
      setPos(start);
    }).catch(e => setLoadError(e.message));
    // Só ao abrir a página: mudar a fila a meio não faz sentido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => { eng.current.repeat = repeat; }, [repeat]);

  // O servidor de vídeos do X pode recusar pedidos que digam vir de outro site.
  // Enquanto o leitor está aberto, o browser deixa de enviar o endereço de
  // origem (Referer) — só nesta página, para não afetar o resto da app.
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'referrer';
    meta.content = 'no-referrer';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  // Ponte com a extensão: ouve o estado da janela do X.
  useEffect(() => {
    const b = createBridge((ev) => {
      if (ev.playId !== playIdRef.current) return;
      if (ev.type === 'command') {
        eng.current.failures = 0;
        if (ev.cmd === 'next') advanceRef.current();
        else if (ev.cmd === 'prev') backRef.current();
        return;
      }
      if (ev.type !== 'state') return;
      if (ev.state === 'ended') { eng.current.failures = 0; advanceRef.current(); return; }
      setExt(x => x && { ...x, phase: ev.state, duration: ev.duration ?? x.duration });
    });
    bridge.current = b;
    return () => { b.close(); b.dispose(); };
  }, []);

  const noticeTimer = useRef(null);
  const flash = useCallback((msg) => {
    setNotice(msg);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(''), 4000);
  }, []);

  // Ao sair da página: parar e largar os vídeos, para não continuarem a
  // descarregar em segundo plano.
  useEffect(() => () => {
    videoRefs.forEach(r => {
      const el = r.current;
      if (el) { el.pause(); el.removeAttribute('src'); el.load(); }
    });
    clearTimeout(noticeTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Motor ─────────────────────────────────────────────────────────────────
  const getStream = useCallback((item) => {
    const { cache } = eng.current;
    if (!cache.has(item.id)) {
      cache.set(item.id, api.stream(item.id).catch(e => ({ ok: false, reason: e.message, transient: true })));
    }
    return cache.get(item.id);
  }, []);

  const nextIndex = useCallback((i) => {
    const { queue, repeat } = eng.current;
    if (i + 1 < queue.length) return i + 1;
    return repeat && queue.length ? 0 : null;
  }, []);

  /** Carrega o vídeo `i` da fila no slot indicado. Devolve a info ou null se foi ultrapassado. */
  const loadInto = useCallback(async (slot, i) => {
    const e = eng.current;
    const token = ++e.slotToken[slot];
    const item = e.queue[i];
    const info = await getStream(item);
    if (token !== e.slotToken[slot]) return null;
    if (!info.ok) return info;
    const el = videoRefs[slot].current;
    e.slots[slot] = { i, info, variant: 0 };
    el.poster = info.poster || '';
    el.src = info.streams[0].url;
    el.load();
    return info;
    // videoRefs são refs estáveis
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getStream]);

  const preloadAfter = useCallback((i) => {
    const e = eng.current;
    const n = nextIndex(i);
    const slot = 1 - e.active;
    if (n === null || n === i) return;
    if (e.queue[n].status === 'login') return;
    if (e.slots[slot]?.i === n) return;
    loadInto(slot, n);
  }, [loadInto, nextIndex]);

  const goTo = useCallback(async (i) => {
    const e = eng.current;
    if (!e.queue.length) return;
    const token = ++e.goToken;
    e.pos = i;
    e.gifPlayed = 0;
    setPos(i);
    setEnded(false);
    setBuffering(true);
    setProgress({ t: 0, d: (e.queue[i].duration_ms || 0) / 1000 });

    if (e.queue[i].status === 'login') {
      // Não há vídeo para o leitor: toca na janela do X, com a extensão.
      videoRefs[e.active].current?.pause();
      e.extActive = true;
      setPlaying(false);
      setBuffering(false);
      setNeedsTap(false);
      const playId = ++playIdRef.current;
      const ready = await bridge.current.ping();
      if (token !== e.goToken) return;
      if (!ready) { setExt({ i, phase: 'noext' }); return; }
      setExt({ i, phase: 'opening' });
      bridge.current.play(e.queue[i].url, playId, `${i + 1} de ${e.queue.length}`);
      preloadAfter(i);
      return;
    }
    if (e.extActive) {
      // Voltou a um vídeo normal: a janela do X fica quieta e deixamos de a ouvir.
      e.extActive = false;
      playIdRef.current++;
      bridge.current?.stop();
      setExt(null);
    }

    let slot = e.slots.findIndex(s => s?.i === i);
    if (slot === -1) {
      slot = 1 - e.active;
      const info = await loadInto(slot, i);
      if (token !== e.goToken || !info) return;
      if (!info.ok) {
        e.failures++;
        flash(`Vídeo saltado: ${info.reason}`);
        const n = nextIndex(i);
        if (n === null || e.failures >= e.queue.length) { setEnded(true); setBuffering(false); return; }
        setTimeout(() => { if (token === eng.current.goToken) goTo(n); }, 800);
        return;
      }
    }

    // Trocar de slot: o anterior pára, o novo passa a ser o visível.
    const prev = videoRefs[e.active].current;
    if (slot !== e.active) {
      prev.pause();
      e.active = slot;
      setActive(slot);
    }
    const el = videoRefs[slot].current;
    el.muted = e.muted;
    if (el.currentTime > 0) el.currentTime = 0;
    try {
      await el.play();
      setNeedsTap(false);
    } catch (err) {
      // O browser não deixou começar sozinho (falta um toque do utilizador).
      if (err?.name === 'NotAllowedError') { setNeedsTap(true); setBuffering(false); }
    }
    if (token === e.goToken) preloadAfter(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadInto, nextIndex, preloadAfter, flash]);

  const advance = useCallback(() => {
    const n = nextIndex(eng.current.pos);
    if (n === null) {
      if (eng.current.extActive) { eng.current.extActive = false; playIdRef.current++; setExt(null); bridge.current?.close(); }
      setEnded(true);
      setPlaying(false);
      setControlsVisible(true);
      return;
    }
    goTo(n);
  }, [goTo, nextIndex]);

  advanceRef.current = advance;

  const back = useCallback(() => {
    const e = eng.current;
    const el = e.extActive ? null : videoRefs[e.active].current;
    if (el && el.currentTime > 3) { el.currentTime = 0; return; }
    if (e.pos > 0) goTo(e.pos - 1);
    else if (e.repeat) goTo(e.queue.length - 1);
    else if (el) el.currentTime = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo]);

  backRef.current = back;

  // Arrancar quando a fila estiver pronta.
  useEffect(() => {
    if (queue?.length) goTo(eng.current.pos);
  }, [queue, goTo]);

  // ── Eventos de cada <video> ───────────────────────────────────────────────
  const handlers = (slot) => ({
    onEnded: () => {
      const e = eng.current;
      if (slot !== e.active) return;
      e.failures = 0;
      const s = e.slots[slot];
      const el = videoRefs[slot].current;
      if (s?.info.is_gif) {
        e.gifPlayed += (el.duration || 0) * 1000;
        if (e.gifPlayed < GIF_MIN_MS) { el.currentTime = 0; el.play().catch(() => {}); return; }
      }
      advance();
    },
    onError: () => {
      const e = eng.current;
      const s = e.slots[slot];
      if (!s) return;
      const el = videoRefs[slot].current;
      // Tentar a qualidade seguinte antes de desistir deste vídeo.
      if (s.variant + 1 < s.info.streams.length) {
        s.variant++;
        el.src = s.info.streams[s.variant].url;
        el.load();
        if (slot === e.active) el.play().catch(() => {});
        return;
      }
      const code = el.error?.code;
      console.warn('Reel: vídeo falhou', { code, message: el.error?.message, src: el.currentSrc?.split('?')[0] });
      e.slots[slot] = null;
      e.cache.delete(e.queue[s.i]?.id);
      if (slot !== e.active) return;
      e.failures++;
      flash(`Vídeo saltado: o X não o deixou reproduzir${code ? ` (erro ${code})` : ''}.`);
      if (e.failures >= e.queue.length) { setEnded(true); return; }
      advance();
    },
    onPlay: () => { if (slot === eng.current.active) setPlaying(true); },
    onPause: () => { if (slot === eng.current.active) setPlaying(false); },
    onWaiting: () => { if (slot === eng.current.active) setBuffering(true); },
    onPlaying: () => {
      if (slot !== eng.current.active) return;
      eng.current.failures = 0;
      setBuffering(false);
    },
    onTimeUpdate: (ev) => {
      if (slot !== eng.current.active) return;
      setProgress({ t: ev.currentTarget.currentTime, d: ev.currentTarget.duration || 0 });
    },
  });

  // ── Controlos ─────────────────────────────────────────────────────────────
  const togglePlay = useCallback(() => {
    const el = videoRefs[eng.current.active].current;
    if (!el || eng.current.extActive) return;
    if (ended) { setEnded(false); goTo(0); return; }
    if (el.paused) el.play().then(() => setNeedsTap(false)).catch(() => {});
    else el.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended, goTo]);

  const toggleMute = useCallback(() => {
    const v = !eng.current.muted;
    eng.current.muted = v;
    videoRefs.forEach(r => { if (r.current) r.current.muted = v; });
    setMuted(v);
    saveMuted(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fullscreenSupported = typeof document !== 'undefined' &&
    !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);

  const toggleFullscreen = useCallback(() => {
    const doc = document;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
    } else {
      // Ecrã inteiro no palco, não no vídeo: assim não sai de ecrã inteiro
      // quando se troca de um vídeo para o seguinte.
      const el = stageRef.current;
      (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
    }
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!(document.fullscreenElement || document.webkitFullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);

  const seek = (ev) => {
    const el = videoRefs[eng.current.active].current;
    if (!el?.duration) return;
    const rect = ev.currentTarget.getBoundingClientRect();
    el.currentTime = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width)) * el.duration;
  };

  // Teclado: espaço, setas, F, M.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea')) return;
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'ArrowRight' && e.shiftKey) advance();
      else if (e.key === 'ArrowLeft' && e.shiftKey) back();
      else if (e.key === 'ArrowRight') { const el = videoRefs[eng.current.active].current; if (el) el.currentTime += 5; }
      else if (e.key === 'ArrowLeft') { const el = videoRefs[eng.current.active].current; if (el) el.currentTime -= 5; }
      else if (e.key === 'n' || e.key === 'N') advance();
      else if (e.key === 'p' || e.key === 'P') back();
      else if (e.key === 'f' || e.key === 'F') toggleFullscreen();
      else if (e.key === 'm' || e.key === 'M') toggleMute();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [togglePlay, advance, back, toggleFullscreen, toggleMute]);

  // Esconder os controlos quando o rato fica parado e o vídeo está a correr.
  const hideTimer = useRef(null);
  const poke = useCallback(() => {
    setControlsVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), HIDE_CONTROLS_MS);
  }, []);
  useEffect(() => {
    if (!playing) { clearTimeout(hideTimer.current); setControlsVisible(true); }
    else poke();
  }, [playing, poke]);

  // ── Render ────────────────────────────────────────────────────────────────
  if (loadError) {
    return (
      <div className="min-h-screen bg-stage text-stage-ink flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p>{loadError}</p>
        <Link to={`/c/${id}`} className="underline text-stage-ink-2">Voltar à coleção</Link>
      </div>
    );
  }

  if (queue && queue.length === 0) {
    return (
      <div className="min-h-screen bg-stage text-stage-ink flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p>Esta coleção ainda não tem vídeos que funcionem.</p>
        <Link to={`/c/${id}`} className="underline text-stage-ink-2">Voltar à coleção</Link>
      </div>
    );
  }

  const current = queue?.[pos];
  const showUi = controlsVisible || !playing || showList;
  const pct = progress.d ? (progress.t / progress.d) * 100 : 0;

  const btn = 'w-10 h-10 rounded-full flex items-center justify-center text-stage-ink hover:bg-stage-btn transition-colors';

  return (
    <div ref={stageRef} onMouseMove={poke} onTouchStart={poke}
      className={`fixed inset-0 bg-stage text-stage-ink select-none overflow-hidden ${showUi ? '' : 'cursor-none'}`}>

      {/* Os dois slots de vídeo: só o ativo se vê. */}
      {[0, 1].map(slot => (
        <video key={slot} ref={videoRefs[slot]} playsInline preload="auto" {...handlers(slot)}
          onClick={togglePlay}
          className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-200 ${
            active === slot && !ext ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'}`} />
      ))}

      {ext && !ended && (
        <ExtPanel ext={ext} item={queue?.[ext.i]}
          onSkip={() => { eng.current.failures = 0; advance(); }}
          onRetry={() => goTo(eng.current.pos)} />
      )}

      {buffering && !needsTap && !ended && !ext && (
        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
          <div className="w-10 h-10 rounded-full border-2 border-stage-btn border-t-stage-ink animate-spin" />
        </div>
      )}

      {needsTap && (
        <button onClick={() => { setNeedsTap(false); goTo(eng.current.pos); }}
          className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-stage-scrim">
          <span className="w-20 h-20 rounded-full bg-accent-solid text-on-accent flex items-center justify-center">
            <PlayIcon size={34} />
          </span>
          <span className="text-stage-ink-2 text-sm">Tocar para começar</span>
        </button>
      )}

      {ended && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-stage-scrim animate-fade-in">
          <p className="text-xl font-semibold">Fim da coleção</p>
          <div className="flex gap-3">
            <button onClick={() => { eng.current.failures = 0; goTo(0); }}
              className="px-5 py-2.5 rounded-full bg-accent-solid hover:bg-accent-solid-hover text-on-accent text-sm font-semibold">
              Ver outra vez
            </button>
            <button onClick={() => navigate(`/c/${id}`)}
              className="px-5 py-2.5 rounded-full bg-stage-btn hover:bg-stage-btn-hover text-sm font-medium">
              Voltar à coleção
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div role="status" className="absolute top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-stage-scrim text-sm animate-fade-in">
          {notice}
        </div>
      )}

      {/* Topo */}
      <div className={`absolute top-0 inset-x-0 z-30 p-3 sm:p-4 flex items-center gap-3 bg-gradient-to-b from-stage-scrim to-transparent transition-opacity duration-300 ${
        showUi ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <button onClick={() => navigate(`/c/${id}`)} aria-label="Voltar à coleção" className={btn}><BackIcon /></button>
        <div className="min-w-0">
          <p className="font-semibold truncate">{collection?.name}</p>
          {queue && <p className="text-stage-ink-2 text-xs">{pos + 1} de {queue.length}</p>}
        </div>
      </div>

      {/* Fundo: informação do vídeo, progresso e botões */}
      <div className={`absolute bottom-0 inset-x-0 z-30 px-3 sm:px-5 pb-3 sm:pb-5 pt-16 bg-gradient-to-t from-stage-scrim to-transparent transition-opacity duration-300 ${
        showUi ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        {current && (
          <div className="flex items-end justify-between gap-3 mb-3">
            <div className="min-w-0">
              <p className="font-semibold truncate">
                {current.status === 'login' && '🔒 '}
                {current.author_name || (current.author_handle ? '' : 'Post do X')}
                {current.author_handle && <span className="text-stage-ink-2 font-normal"> @{current.author_handle}</span>}
              </p>
              {current.text && <p className="text-stage-ink-2 text-sm line-clamp-2 max-w-2xl">{current.text}</p>}
            </div>
            <a href={current.url} target="_blank" rel="noreferrer"
              className="shrink-0 flex items-center gap-1.5 text-xs text-stage-ink-2 hover:text-stage-ink">
              Ver no X <ExternalIcon size={14} />
            </a>
          </div>
        )}

        <div onClick={seek} className="group h-4 flex items-center cursor-pointer" role="slider"
          aria-label="Posição no vídeo" aria-valuemin={0} aria-valuemax={Math.round(progress.d)} aria-valuenow={Math.round(progress.t)}>
          <div className="relative w-full h-1 group-hover:h-1.5 rounded-full bg-stage-btn transition-all">
            <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="flex items-center gap-1 mt-1">
          <button onClick={back} aria-label="Anterior" className={btn}><PrevIcon /></button>
          <button onClick={togglePlay} disabled={!!ext} aria-label={playing ? 'Pausa' : 'Reproduzir'}
            className="disabled:opacity-40 w-12 h-12 rounded-full flex items-center justify-center bg-stage-ink text-stage hover:opacity-90">
            {playing ? <PauseIcon size={22} /> : <PlayIcon size={22} />}
          </button>
          <button onClick={advance} aria-label="Seguinte" className={btn}><NextIcon /></button>
          <span className="text-stage-ink-2 text-xs tabular-nums ml-2">
            {formatDuration(progress.t * 1000) || '0:00'} / {formatDuration(progress.d * 1000) || '0:00'}
          </span>
          <div className="flex-1" />
          <button onClick={() => setRepeat(r => !r)} aria-pressed={repeat} aria-label="Repetir a coleção"
            className={`${btn} ${repeat ? 'bg-stage-btn' : 'text-stage-ink-2'}`}><RepeatIcon /></button>
          <button onClick={toggleMute} aria-label={muted ? 'Ligar o som' : 'Tirar o som'} className={btn}>
            {muted ? <MuteIcon /> : <VolumeIcon />}
          </button>
          <button onClick={() => setShowList(s => !s)} aria-pressed={showList} aria-label="Lista de vídeos"
            className={`${btn} ${showList ? 'bg-stage-btn' : ''}`}><ListIcon /></button>
          {fullscreenSupported && (
            <button onClick={toggleFullscreen} aria-label={isFullscreen ? 'Sair de ecrã inteiro' : 'Ecrã inteiro'} className={btn}>
              {isFullscreen ? <ShrinkIcon /> : <ExpandIcon />}
            </button>
          )}
        </div>
      </div>

      {/* Lista "a seguir" */}
      {showList && queue && (
        <aside className="absolute top-0 right-0 bottom-0 z-40 w-full sm:w-96 bg-stage-scrim backdrop-blur-xl flex flex-col animate-fade-in">
          <div className="flex items-center justify-between p-4">
            <p className="font-semibold">A seguir</p>
            <button onClick={() => setShowList(false)} aria-label="Fechar a lista" className={btn}><CloseIcon /></button>
          </div>
          <ol className="flex-1 overflow-y-auto px-2 pb-4">
            {queue.map((v, i) => (
              <li key={v.item_id}>
                <button onClick={() => { eng.current.failures = 0; goTo(i); }}
                  className={`w-full flex items-center gap-3 p-2 rounded-lg text-left hover:bg-stage-btn ${i === pos ? 'bg-stage-btn' : ''}`}>
                  <span className="w-5 text-xs text-stage-ink-2 tabular-nums text-right shrink-0">{i + 1}</span>
                  <span className="w-20 aspect-video rounded overflow-hidden bg-stage-btn shrink-0">
                    {v.thumbnail_url && <img src={v.thumbnail_url} alt="" className="w-full h-full object-cover" loading="lazy" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm truncate">
                      {v.status === 'login' && '🔒 '}{v.author_name || (v.author_handle ? `@${v.author_handle}` : 'Post do X')}
                    </span>
                    <span className="block text-xs text-stage-ink-2 truncate">{v.text || formatDuration(v.duration_ms)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </aside>
      )}
    </div>
  );
}

const EXT_TEXT = {
  opening: ['A abrir a janela do X…', 'Fica atento à janela que se abriu.'],
  waiting: ['À espera do vídeo na janela do X', 'Se o X pedir login, inicia sessão (só é preciso uma vez). Se pedir para ver conteúdo sensível, carrega em "Ver".'],
  playing: ['A tocar na janela do X', 'O Reel passa ao seguinte quando o vídeo acabar. Usa o comando flutuante na janela do X para saltar.'],
  muted:   ['A tocar sem som', 'Liga o som no comando flutuante da janela do X (ou carrega em M). O browser não deixa ligar o som sozinho.'],
  closed:  ['A janela do X foi fechada', 'Reabre-a para continuar, ou salta este vídeo.'],
  reload:  ['A extensão foi atualizada', 'Recarrega esta página (F5) e volta a reproduzir.'],
};

function ExtPanel({ ext, item, onSkip, onRetry }) {
  const who = item?.author_handle ? `@${item.author_handle}` : 'Publicação do X';
  const btn = 'px-5 py-2.5 rounded-full text-sm font-medium bg-stage-btn hover:bg-stage-btn-hover';

  if (ext.phase === 'noext') {
    return (
      <div className="absolute inset-0 z-20 flex items-center justify-center p-6">
        <div className="max-w-md text-center">
          <p className="text-xl font-semibold mb-2">🔒 Este vídeo exige login no X</p>
          <p className="text-stage-ink-2 text-sm mb-5">
            O X só o mostra a quem tem sessão iniciada. Para o Reel o tocar a seguir aos outros,
            instala a extensão do Reel no Chrome ou no Edge (computador), recarrega esta página
            e volta a reproduzir.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <a href={EXTENSION_URL} download
              className="px-5 py-2.5 rounded-full bg-accent-solid hover:bg-accent-solid-hover text-on-accent text-sm font-semibold">
              Descarregar a extensão
            </a>
            <button onClick={onRetry} className={btn}>Já instalei</button>
            <button onClick={onSkip} className={btn}>Saltar</button>
          </div>
          <p className="text-stage-ink-2 text-xs mt-4">
            Instalação: abre chrome://extensions, liga o "Modo de programador", arrasta lá a pasta
            descomprimida (ou "Carregar sem compactação"). Depois recarrega o Reel.
          </p>
        </div>
      </div>
    );
  }

  const [title, hint] = EXT_TEXT[ext.phase] || EXT_TEXT.opening;
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-6 pointer-events-none">
      <div className="max-w-md text-center pointer-events-auto">
        <p className="text-stage-ink-2 text-xs uppercase tracking-wide mb-2">🔒 {who}</p>
        <p className="text-xl font-semibold mb-2">{title}</p>
        <p className="text-stage-ink-2 text-sm mb-5">{hint}</p>
        <div className="flex justify-center gap-3">
          {['closed', 'waiting'].includes(ext.phase) && (
            <button onClick={onRetry} className={btn}>Reabrir a janela</button>
          )}
          {['waiting', 'closed', 'muted'].includes(ext.phase) && <button onClick={onSkip} className={btn}>Saltar</button>}
        </div>
      </div>
    </div>
  );
}
