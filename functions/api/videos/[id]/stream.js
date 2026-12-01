// GET /api/videos/:id/stream
// Pede ao X, neste momento, o endereço do vídeo para o browser o reproduzir em
// streaming. Não fica guardado em lado nenhum: na próxima vez volta a perguntar.
// Aproveita para atualizar o estado do vídeo (se o post desapareceu, fica ❌).
import { withUser, json, notFound } from '../../../_lib/auth.js';
import { inspectPost } from '../../../_lib/x.js';
import { recordCheck, VIDEO_COLUMNS } from '../../../_lib/videos.js';

export const onRequestGet = withUser(async ({ env, user, params }) => {
  const video = await env.DB.prepare(`SELECT ${VIDEO_COLUMNS} FROM videos WHERE id = ? AND user_id = ?`)
    .bind(params.id, user.id).first();
  if (!video) return notFound('Vídeo não encontrado');

  const result = await inspectPost(video.source_id, video.media_index);
  const state = await recordCheck(env.DB, video, result);

  if (!result.ok) {
    return json({ ok: false, reason: result.reason, transient: result.transient, ...state }, 200);
  }
  return new Response(JSON.stringify({
    ok: true,
    streams: result.streams,
    poster: result.meta.thumbnail_url,
    duration_ms: result.meta.duration_ms,
    is_gif: result.meta.is_gif,
  }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
});
