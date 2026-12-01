// Esquema da base de dados (D1).
//
// Tal como nas outras apps byNuno, não corremos migrações à mão contra a base de
// produção: as tabelas são garantidas à chegada do primeiro pedido de cada
// instância. CREATE ... IF NOT EXISTS torna isto seguro de repetir.
//
// Nota de princípio: não guardamos vídeos nem endereços de ficheiros de vídeo.
// Guardamos o link do post e os dados para o mostrar numa lista (autor, texto,
// miniatura, duração). O endereço do vídeo é pedido ao X no momento de ver.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT,
    avatar_url TEXT,
    created_date TEXT,
    updated_date TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS collections (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_collections_user ON collections(user_id)`,
  // Um vídeo por post e por utilizador — o mesmo vídeo pode estar em várias
  // coleções sem ser duplicado.
  `CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    source TEXT NOT NULL,
    source_id TEXT NOT NULL,
    media_index INTEGER NOT NULL DEFAULT 0,
    url TEXT NOT NULL,
    author_name TEXT,
    author_handle TEXT,
    text TEXT,
    thumbnail_url TEXT,
    duration_ms INTEGER,
    status TEXT NOT NULL,
    status_reason TEXT,
    checked_at TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (user_id, source, source_id, media_index)
  )`,
  `CREATE TABLE IF NOT EXISTS collection_items (
    id TEXT PRIMARY KEY,
    collection_id TEXT NOT NULL,
    video_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    added_at TEXT NOT NULL,
    UNIQUE (collection_id, video_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_items_collection ON collection_items(collection_id, position)`,
];

let ready = null;

export function ensureSchema(db) {
  if (!ready) {
    ready = db.batch(SCHEMA.map(sql => db.prepare(sql))).catch(err => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

export function newId() {
  return crypto.randomUUID();
}

export function now() {
  return new Date().toISOString();
}

// Corre `fn` sobre `items` com no máximo `limit` pedidos em simultâneo — para não
// disparar dezenas de pedidos ao X de uma vez quando se colam muitos links.
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}
