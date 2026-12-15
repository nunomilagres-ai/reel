// POST /api/collections/:id/items { urls: string[] }
// Valida cada link e adiciona à coleção os que vão funcionar. Os posts que
// exigem login entram marcados (tocam na janela do X, com a extensão). Devolve,
// para cada link, o que aconteceu — os que falham ficam de fora, com o motivo.
import { withUser, json, notFound, badRequest, readJson } from '../../../../_lib/auth.js';
import { mapLimit, newId, now } from '../../../../_lib/db.js';
import { checkLink, upsertRestricted, upsertVideo } from '../../../../_lib/videos.js';
import { loadCollection, splitUrls } from '../../../../_lib/collections.js';

export const onRequestPost = withUser(async ({ request, env, user, params }) => {
  const c = await loadCollection(env.DB, user.id, params.id);
  if (!c) return notFound('Coleção não encontrada');

  const body = await readJson(request);
  const urls = splitUrls(body.urls ?? body.url);
  if (!urls.length) return badRequest('Indica pelo menos um link.');
  if (urls.length > 50) return badRequest('No máximo 50 links de cada vez.');

  const checks = await mapLimit(urls, 4, checkLink);

  const last = await env.DB.prepare(
    'SELECT COALESCE(MAX(position), -1) AS p FROM collection_items WHERE collection_id = ?'
  ).bind(c.id).first();
  let position = last.p + 1;

  // Gravação em série, pela ordem em que os links foram colados.
  const results = [];
  const seen = new Set();
  for (const check of checks) {
    const restricted = !check.ok && check.code === 'login_required';
    if (!check.ok && !restricted) { results.push({ ...check, added: false }); continue; }

    const videoId = restricted
      ? await upsertRestricted(env.DB, user.id, check)
      : await upsertVideo(env.DB, user.id, check);
    const already = seen.has(videoId) || await env.DB.prepare(
      'SELECT 1 FROM collection_items WHERE collection_id = ? AND video_id = ?'
    ).bind(c.id, videoId).first();
    seen.add(videoId);

    if (already) {
      results.push({ ...check, added: false, duplicate: true, reason: 'Já está nesta coleção.' });
      continue;
    }
    await env.DB.prepare(
      'INSERT INTO collection_items (id, collection_id, video_id, position, added_at) VALUES (?, ?, ?, ?, ?)'
    ).bind(newId(), c.id, videoId, position++, now()).run();
    results.push({ ...check, added: true, restricted, video_id: videoId });
  }

  await env.DB.prepare('UPDATE collections SET updated_at = ? WHERE id = ?').bind(now(), c.id).run();
  return json({ results });
});
