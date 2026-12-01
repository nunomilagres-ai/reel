// Leitura de coleções — partilhada pelas várias rotas.

export async function loadCollection(db, userId, id) {
  return db.prepare('SELECT id, name, created_at, updated_at FROM collections WHERE id = ? AND user_id = ?')
    .bind(id, userId).first();
}

export async function loadItems(db, collectionId) {
  const { results } = await db.prepare(
    `SELECT i.id AS item_id, i.position, i.added_at,
       v.id, v.source, v.source_id, v.media_index, v.url, v.author_name, v.author_handle, v.text,
       v.thumbnail_url, v.duration_ms, v.status, v.status_reason, v.checked_at
     FROM collection_items i JOIN videos v ON v.id = i.video_id
     WHERE i.collection_id = ?
     ORDER BY i.position, i.added_at`
  ).bind(collectionId).all();
  return results ?? [];
}

/** Transforma o que o utilizador colou (texto ou lista) numa lista de links sem repetidos. */
export function splitUrls(value) {
  const list = Array.isArray(value) ? value : String(value || '').split(/\s+/);
  return [...new Set(list.map(s => String(s).trim()).filter(Boolean))];
}
