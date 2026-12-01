// Resposta do serviço de incorporação do X, no formato real (resumido).
export function tweetWithVideo(id) {
  return {
    __typename: 'Tweet', id_str: id, text: 'Um vídeo fixe https://t.co/AbC123',
    user: { name: 'Autor', screen_name: 'autor' },
    mediaDetails: [{
      type: 'video', media_url_https: `https://pbs.twimg.com/ext_tw_video_thumb/${id}/pu/img/x.jpg`,
      video_info: {
        duration_millis: 42000,
        variants: [
          { content_type: 'application/x-mpegURL', url: `https://video.twimg.com/${id}/pl.m3u8` },
          { bitrate: 832000, content_type: 'video/mp4', url: `https://video.twimg.com/${id}/640x360.mp4` },
          { bitrate: 2176000, content_type: 'video/mp4', url: `https://video.twimg.com/${id}/1280x720.mp4` },
        ],
      },
    }],
  };
}

/** Substitui o fetch global: o Hub devolve um utilizador; o X devolve `tweets[id]`. */
export function mockFetch(tweets, { user = { id: 'u1', email: 'a@b.c', name: 'Teste', avatar_url: null } } = {}) {
  globalThis.fetch = async (url) => {
    url = String(url);
    if (url.startsWith('https://bynuno.com/api/auth/me')) return Response.json(user);
    const m = url.match(/tweet-result\?id=([^&]+)/);
    if (m) {
      const t = tweets[m[1]];
      if (t === undefined || t === null) return new Response('', { status: 404 });
      if (typeof t === 'number') return new Response('x', { status: t });
      return Response.json(t);
    }
    throw new Error('fetch inesperado: ' + url);
  };
}
