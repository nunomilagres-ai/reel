// DELETE /api/collections/:id/items/:itemId → tira o vídeo da coleção
import { withUser, json, notFound } from '../../../../_lib/auth.js';
import { now } from '../../../../_lib/db.js';
import { loadCollection } from '../../../../_lib/collections.js';

export const onRequestDelete = withUser(async ({ env, user, params }) => {
  const c = await loadCollection(env.DB, user.id, params.id);
  if (!c) return notFound('Coleção não encontrada');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM collection_items WHERE id = ? AND collection_id = ?').bind(params.itemId, c.id),
    env.DB.prepare('UPDATE collections SET updated_at = ? WHERE id = ?').bind(now(), c.id),
    // Um vídeo que já não está em coleção nenhuma deixa de ter razão para existir.
    env.DB.prepare(
      'DELETE FROM videos WHERE user_id = ? AND id NOT IN (SELECT video_id FROM collection_items)'
    ).bind(user.id),
  ]);
  return json({ ok: true });
});
