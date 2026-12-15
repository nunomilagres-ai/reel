// GET  /api/collections        → lista de coleções (com contagem, duração e capa)
// POST /api/collections {name} → cria uma coleção
import { withUser, json, badRequest, readJson } from '../../_lib/auth.js';
import { newId, now } from '../../_lib/db.js';

export const onRequestGet = withUser(async ({ env, user }) => {
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.name, c.created_at, c.updated_at,
       COUNT(v.id) AS count,
       SUM(CASE WHEN v.status IN ('ok', 'login') THEN 1 ELSE 0 END) AS playable,
       SUM(CASE WHEN v.status = 'ok' THEN COALESCE(v.duration_ms, 0) ELSE 0 END) AS duration_ms,
       (SELECT v2.thumbnail_url FROM collection_items i2
          JOIN videos v2 ON v2.id = i2.video_id
         WHERE i2.collection_id = c.id AND v2.thumbnail_url IS NOT NULL
         ORDER BY i2.position LIMIT 1) AS cover_url
     FROM collections c
     LEFT JOIN collection_items i ON i.collection_id = c.id
     LEFT JOIN videos v ON v.id = i.video_id
     WHERE c.user_id = ?
     GROUP BY c.id
     ORDER BY c.updated_at DESC`
  ).bind(user.id).all();
  return json(results ?? []);
});

export const onRequestPost = withUser(async ({ request, env, user }) => {
  const { name } = await readJson(request);
  const clean = String(name || '').trim().slice(0, 120);
  if (!clean) return badRequest('A coleção precisa de um nome.');
  const id = newId();
  const ts = now();
  await env.DB.prepare(
    'INSERT INTO collections (id, user_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
  ).bind(id, user.id, clean, ts, ts).run();
  return json({ id, name: clean, created_at: ts, updated_at: ts, count: 0, playable: 0, duration_ms: 0 }, 201);
});
