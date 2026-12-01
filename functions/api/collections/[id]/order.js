// PUT /api/collections/:id/order { item_ids: string[] } → nova ordem dos vídeos
import { withUser, json, notFound, badRequest, readJson } from '../../../_lib/auth.js';
import { now } from '../../../_lib/db.js';
import { loadCollection } from '../../../_lib/collections.js';

export const onRequestPut = withUser(async ({ request, env, user, params }) => {
  const c = await loadCollection(env.DB, user.id, params.id);
  if (!c) return notFound('Coleção não encontrada');
  const { item_ids } = await readJson(request);
  if (!Array.isArray(item_ids)) return badRequest('Falta a nova ordem.');

  await env.DB.batch([
    ...item_ids.map((itemId, position) =>
      env.DB.prepare('UPDATE collection_items SET position = ? WHERE id = ? AND collection_id = ?')
        .bind(position, String(itemId), c.id)
    ),
    env.DB.prepare('UPDATE collections SET updated_at = ? WHERE id = ?').bind(now(), c.id),
  ]);
  return json({ ok: true });
});
