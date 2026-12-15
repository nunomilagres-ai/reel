// Leitura de posts do X.
//
// Usa o mesmo serviço público que o X usa para mostrar posts incorporados
// noutros sites (cdn.syndication.twimg.com). Não é uma API oficial e pode
// mudar sem aviso — se isso acontecer, é só este ficheiro que tem de mudar.
//
// O que daqui sai é o *endereço* do vídeo nos servidores do X. O browser
// reproduz a partir daí, em streaming, como na página do próprio X. Nada é
// descarregado nem guardado, e o endereço não fica na base de dados.

const STATUS_RE =
  /^(?:https?:\/\/)?(?:www\.|mobile\.|m\.)?(?:x|twitter|fxtwitter|vxtwitter|fixupx|fixvx)\.com\/(?:i\/web\/|i\/)?(?:([A-Za-z0-9_]{1,30})\/)?status(?:es)?\/(\d{5,25})(?:\/(?:video|photo)\/(\d))?/i;

/**
 * Extrai o id do post (e, se o link apontar para um vídeo concreto de um post
 * com vários — `/video/2` —, a posição desse vídeo, começando em 0).
 */
export function parseXUrl(input) {
  const m = String(input || '').trim().match(STATUS_RE);
  if (!m) return null;
  return { handle: m[1] || null, id: m[2], mediaIndex: m[3] ? Math.max(0, Number(m[3]) - 1) : 0 };
}

export function canonicalUrl(handle, id) {
  return `https://x.com/${handle || 'i'}/status/${id}`;
}

// Token exigido pelo serviço de incorporação; é derivado do id do post.
export function syndicationToken(id) {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
}

export async function fetchTweet(id) {
  const url = `https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=pt&token=${syndicationToken(id)}`;
  let r;
  try {
    r = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; Reel/1.0)',
      },
    });
  } catch {
    return { kind: 'error' };
  }
  if (r.status === 404) return { kind: 'missing' };
  if (!r.ok) return { kind: 'error', status: r.status };
  const body = await r.text();
  if (!body) return { kind: 'missing' };
  try {
    return { kind: 'ok', data: JSON.parse(body) };
  } catch {
    return { kind: 'error' };
  }
}

const isVideo = (m) => m && (m.type === 'video' || m.type === 'animated_gif') && m.video_info;

function pickMedia(tweet, mediaIndex) {
  const media = tweet?.mediaDetails || [];
  if (isVideo(media[mediaIndex])) return media[mediaIndex];
  return media.find(isVideo) || null;
}

function cleanText(text) {
  // O texto vem com o link t.co do próprio vídeo no fim — tirá-lo.
  return String(text || '').replace(/\s*https:\/\/t\.co\/\w+\s*$/, '').trim();
}

export const REASONS = {
  invalid_url: 'Não é um link de um post do X.',
  missing: 'O post não existe ou foi apagado.',
  unavailable: 'O post não está disponível publicamente (foi removido ou a conta já não existe).',
  login_required: 'Este post exige sessão iniciada no X (conteúdo sensível, conta protegida ou restrição de idade ou região). Toca na janela do X, com a extensão do Reel.',
  no_video: 'O post não tem vídeo.',
  no_stream: 'O X não disponibiliza este vídeo fora da página dele.',
  error: 'Não foi possível contactar o X agora. Tenta de novo daqui a pouco.',
};

/**
 * Valida um post e, se tiver vídeo reproduzível, devolve os metadados e as
 * variantes de streaming (mp4, da melhor para a pior qualidade).
 *
 * Resultado: { ok: true, meta, streams } ou { ok: false, code, reason, transient }
 * `transient` = falha que pode ser passageira (rede, X em baixo) — não serve
 * para marcar um vídeo como estragado.
 */
export async function inspectPost(id, mediaIndex = 0) {
  const res = await fetchTweet(id);
  if (res.kind === 'missing') return fail('missing');
  if (res.kind === 'error') return fail('error', true);

  const tweet = res.data;
  if (tweet.__typename === 'TweetTombstone' || tweet.tombstone) {
    return fail('login_required');
  }

  // Se o post não tem vídeo mas cita um post que tem, usa esse.
  let source = tweet;
  let media = pickMedia(tweet, mediaIndex);
  if (!media && tweet.quoted_tweet) {
    media = pickMedia(tweet.quoted_tweet, 0);
    if (media) source = tweet.quoted_tweet;
  }
  if (!media) return fail('no_video');

  const streams = (media.video_info.variants || [])
    .filter(v => v.content_type === 'video/mp4' && v.url)
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))
    .map(v => ({ url: v.url, bitrate: v.bitrate || 0 }));
  if (!streams.length) return fail('no_stream');

  return {
    ok: true,
    meta: {
      author_name: source.user?.name || null,
      author_handle: source.user?.screen_name || null,
      text: cleanText(source.text),
      thumbnail_url: media.media_url_https || null,
      duration_ms: media.video_info.duration_millis || null,
      is_gif: media.type === 'animated_gif',
    },
    streams,
  };
}

function fail(code, transient = false) {
  return { ok: false, code, reason: REASONS[code], transient };
}
