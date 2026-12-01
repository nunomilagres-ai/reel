// GET    /api/collections/:id         → coleção com os vídeos, pela ordem
// PATCH  /api/collections/:id {name}  → muda o nome
// DELETE /api/collections/:id         → apaga a coleção (os vídeos que não
//                                       estejam noutras coleções também)
import { withUser, json, notFound, badRequest, readJson } from '../../../_lib/auth.js';
import { now } from '../../../_lib/db.js';
import { loadCollection, loadItems } from '../../../_lib/collections.js';

export const onRequestGet = withUser(async ({ env, user, params }) => {
  const c = await loadCollection(env.DB, user.id, params.id);
  if (!c) return notFound('Coleção não encontrada');
  return json({ ...c, items: await loadItems(env.DB, c.id) });
});

export const onRequestPatch = withUser(async ({ request, env, user, params }) => {
  const c = await loadCollection(env.DB, user.id, params.id);
  if (!c) return notFound('Coleção não encontrada');
  const { name } = await readJson(request);
  const clean = String(name || '').trim().slice(0, 120);
  if (!clean) return badRequest('A coleção precisa de um nome.');
  await env.DB.prepare('UPDATE collections SET name = ?, updated_at = ? WHERE id = ?')
    .bind(clean, now(), c.id).run();
  return json({ ...c, name: clean });
});

export const onRequestDelete = withUser(async ({ env, user, params }) => {
  const c = await loadCollection(env.DB, user.id, params.id);
  if (!c) return notFound('Coleção não encontrada');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM collection_items WHERE collection_id = ?').bind(c.id),
    env.DB.prepare('DELETE FROM collections WHERE id = ?').bind(c.id),
    env.DB.prepare(
      'DELETE FROM videos WHERE user_id = ? AND id NOT IN (SELECT video_id FROM collection_items)'
    ).bind(user.id),
  ]);
  return json({ ok: true });
});
