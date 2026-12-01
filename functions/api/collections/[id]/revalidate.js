// POST /api/collections/:id/revalidate
// Volta a verificar todos os vídeos da coleção (posts apagados, contas que
// ficaram privadas…) e atualiza o estado de cada um.
import { withUser, json, notFound } from '../../../_lib/auth.js';
import { mapLimit } from '../../../_lib/db.js';
import { inspectPost } from '../../../_lib/x.js';
import { recordCheck } from '../../../_lib/videos.js';
import { loadCollection, loadItems } from '../../../_lib/collections.js';

export const onRequestPost = withUser(async ({ env, user, params }) => {
  const c = await loadCollection(env.DB, user.id, params.id);
  if (!c) return notFound('Coleção não encontrada');
  const items = await loadItems(env.DB, c.id);
  await mapLimit(items, 4, async (video) => {
    const result = await inspectPost(video.source_id, video.media_index);
    await recordCheck(env.DB, video, result);
  });
  return json({ ...c, items: await loadItems(env.DB, c.id) });
});
