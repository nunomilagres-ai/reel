// POST /api/validate  { urls: string[] }
// O validador: diz, para cada link, se o vídeo vai correr automaticamente.
// Não grava nada — serve para verificar antes de adicionar.
import { withUser, json, badRequest, readJson } from '../_lib/auth.js';
import { checkLink } from '../_lib/videos.js';
import { mapLimit } from '../_lib/db.js';
import { splitUrls } from '../_lib/collections.js';

export const onRequestPost = withUser(async ({ request }) => {
  const body = await readJson(request);
  const urls = splitUrls(body.urls ?? body.url);
  if (!urls.length) return badRequest('Indica pelo menos um link.');
  if (urls.length > 50) return badRequest('No máximo 50 links de cada vez.');
  const results = await mapLimit(urls, 4, checkLink);
  return json({ results });
});
