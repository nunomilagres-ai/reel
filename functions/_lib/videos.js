// Validação de links e gravação de vídeos — partilhado pelo validador, pela
// adição a coleções e pela revalidação.
import { parseXUrl, inspectPost, canonicalUrl, REASONS } from './x.js';
import { newId, now } from './db.js';

export const VIDEO_COLUMNS =
  'id, source, source_id, media_index, url, author_name, author_handle, text, thumbnail_url, duration_ms, status, status_reason, checked_at';

/** Valida um link colado pelo utilizador. Não grava nada. */
export async function checkLink(input) {
  const url = String(input || '').trim();
  const parsed = parseXUrl(url);
  if (!parsed) {
    return { input: url, ok: false, code: 'invalid_url', reason: REASONS.invalid_url, transient: false };
  }
  const result = await inspectPost(parsed.id, parsed.mediaIndex);
  // Os endereços de streaming não saem daqui: o validador só diz se funciona.
  const { streams: _streams, ...rest } = result;
  return { input: url, source: 'x', ...parsed, ...rest, post_url: canonicalUrl(parsed.handle, parsed.id) };
}

/** Grava (ou atualiza) o vídeo de um link já validado com sucesso. */
export async function upsertVideo(db, userId, check) {
  const ts = now();
  const m = check.meta;
  const existing = await db.prepare(
    'SELECT id FROM videos WHERE user_id = ? AND source = ? AND source_id = ? AND media_index = ?'
  ).bind(userId, 'x', check.id, check.mediaIndex).first();

  if (existing) {
    await db.prepare(
      `UPDATE videos SET author_name=?, author_handle=?, text=?, thumbnail_url=?, duration_ms=?,
         status='ok', status_reason=NULL, checked_at=? WHERE id=?`
    ).bind(m.author_name, m.author_handle, m.text, m.thumbnail_url, m.duration_ms, ts, existing.id).run();
    return existing.id;
  }

  const id = newId();
  await db.prepare(
    `INSERT INTO videos (id, user_id, source, source_id, media_index, url, author_name, author_handle,
       text, thumbnail_url, duration_ms, status, status_reason, checked_at, created_at)
     VALUES (?, ?, 'x', ?, ?, ?, ?, ?, ?, ?, ?, 'ok', NULL, ?, ?)`
  ).bind(
    id, userId, check.id, check.mediaIndex, canonicalUrl(m.author_handle, check.id),
    m.author_name, m.author_handle, m.text, m.thumbnail_url, m.duration_ms, ts, ts
  ).run();
  return id;
}

/**
 * Atualiza o estado de um vídeo já gravado depois de o voltar a verificar.
 * Falhas passageiras (X em baixo, rede) não estragam um vídeo que funcionava.
 */
export async function recordCheck(db, video, result) {
  const ts = now();
  if (result.ok) {
    const m = result.meta;
    await db.prepare(
      `UPDATE videos SET author_name=?, author_handle=?, text=?, thumbnail_url=?, duration_ms=?,
         status='ok', status_reason=NULL, checked_at=? WHERE id=?`
    ).bind(m.author_name, m.author_handle, m.text, m.thumbnail_url, m.duration_ms, ts, video.id).run();
    return { status: 'ok', status_reason: null };
  }
  if (result.transient) return { status: video.status, status_reason: video.status_reason };
  if (result.code === 'login_required') {
    await db.prepare("UPDATE videos SET status='login', status_reason=?, checked_at=? WHERE id=?")
      .bind(result.reason, ts, video.id).run();
    return { status: 'login', status_reason: result.reason };
  }
  await db.prepare("UPDATE videos SET status='fail', status_reason=?, checked_at=? WHERE id=?")
    .bind(result.reason, ts, video.id).run();
  return { status: 'fail', status_reason: result.reason };
}

/**
 * Grava um post que exige login no X. Não há metadados (o X não os dá sem
 * sessão), por isso fica só com o link e o estado 'login': toca na janela do X
 * através da extensão do Reel, em vez de no leitor da app.
 */
export async function upsertRestricted(db, userId, check) {
  const existing = await db.prepare(
    'SELECT id FROM videos WHERE user_id = ? AND source = ? AND source_id = ? AND media_index = ?'
  ).bind(userId, 'x', check.id, check.mediaIndex).first();
  if (existing) return existing.id;

  const ts = now();
  const id = newId();
  await db.prepare(
    `INSERT INTO videos (id, user_id, source, source_id, media_index, url, author_name, author_handle,
       text, thumbnail_url, duration_ms, status, status_reason, checked_at, created_at)
     VALUES (?, ?, 'x', ?, ?, ?, NULL, ?, NULL, NULL, NULL, 'login', ?, ?, ?)`
  ).bind(
    id, userId, check.id, check.mediaIndex, canonicalUrl(check.handle, check.id),
    check.handle, REASONS.login_required, ts, ts
  ).run();
  return id;
}
