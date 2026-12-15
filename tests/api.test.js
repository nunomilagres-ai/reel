import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createD1 } from './d1-shim.js';
import { tweetWithVideo, mockFetch } from './fixtures.js';
import * as collections from '../functions/api/collections/index.js';
import * as collection from '../functions/api/collections/[id]/index.js';
import * as items from '../functions/api/collections/[id]/items/index.js';
import * as item from '../functions/api/collections/[id]/items/[itemId].js';
import * as order from '../functions/api/collections/[id]/order.js';
import * as revalidate from '../functions/api/collections/[id]/revalidate.js';
import * as stream from '../functions/api/videos/[id]/stream.js';
import * as validate from '../functions/api/validate.js';

const env = { DB: createD1() };
const call = async (handler, { params = {}, body, cookie = 'session_id=abc' } = {}) => {
  const request = new Request('https://reel.test/api', {
    method: body ? 'POST' : 'GET',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const r = await handler({ request, env, params });
  return { status: r.status, data: await r.json() };
};

const tweets = {
  '11001': tweetWithVideo('11001'),
  '11002': tweetWithVideo('11002'),
  '11003': tweetWithVideo('11003'),
  '12000': { __typename: 'Tweet', text: 'sem vídeo', user: { name: 'S', screen_name: 's' }, mediaDetails: [] },
};
mockFetch(tweets);

test('sem sessão → 401', async () => {
  const r = await call(collections.onRequestGet, { cookie: '' });
  assert.equal(r.status, 401);
});

test('percurso completo de uma coleção', async () => {
  const created = await call(collections.onRequestPost, { body: { name: '  Música  ' } });
  assert.equal(created.status, 201);
  assert.equal(created.data.name, 'Música');
  const id = created.data.id;

  // Validador isolado: não grava nada.
  const v = await call(validate.onRequestPost, { body: { urls: ['https://x.com/a/status/11001', 'lixo'] } });
  assert.deepEqual(v.data.results.map(r => r.ok), [true, false]);
  assert.equal(v.data.results[0].streams, undefined, 'o validador não expõe endereços de vídeo');

  const add = await call(items.onRequestPost, { params: { id }, body: { urls: [
    'https://x.com/a/status/11001', 'https://twitter.com/a/status/11002?s=20', 'https://x.com/a/status/12000',
    'https://x.com/a/status/19999', 'https://x.com/a/status/11001/video/1', 'https://x.com/a/status/11003',
  ] } });
  assert.deepEqual(add.data.results.map(r => r.added), [true, true, false, false, false, true]);
  assert.equal(add.data.results[2].code, 'no_video');
  assert.equal(add.data.results[3].code, 'missing');
  assert.equal(add.data.results[4].duplicate, true);

  let c = (await call(collection.onRequestGet, { params: { id } })).data;
  assert.deepEqual(c.items.map(i => i.source_id), ['11001', '11002', '11003']);
  assert.ok(!JSON.stringify(c).includes('.mp4'), 'nenhum endereço de vídeo fica guardado');

  const list = (await call(collections.onRequestGet)).data;
  assert.equal(list[0].count, 3);
  assert.equal(list[0].duration_ms, 126000);
  assert.match(list[0].cover_url, /11001/);

  // Reordenar: último passa a primeiro.
  const ids = c.items.map(i => i.item_id);
  await call(order.onRequestPut, { params: { id }, body: { item_ids: [ids[2], ids[0], ids[1]] } });
  c = (await call(collection.onRequestGet, { params: { id } })).data;
  assert.deepEqual(c.items.map(i => i.source_id), ['11003', '11001', '11002']);

  // Pedir o vídeo para reproduzir: vem a melhor qualidade primeiro.
  const s = await call(stream.onRequestGet, { params: { id: c.items[0].id } });
  assert.equal(s.data.ok, true);
  assert.match(s.data.streams[0].url, /1280x720/);

  // O post 11002 é apagado no X; o X fica em baixo para o 11003 (falha passageira).
  delete tweets['11002'];
  tweets['11003'] = 503;
  c = (await call(revalidate.onRequestPost, { params: { id } })).data;
  const st = Object.fromEntries(c.items.map(i => [i.source_id, i.status]));
  assert.deepEqual(st, { '11003': 'ok', '11001': 'ok', '11002': 'fail' });
  assert.equal(c.items.find(i => i.source_id === '11002').status_reason, 'O post não existe ou foi apagado.');

  const list2 = (await call(collections.onRequestGet)).data;
  assert.equal(list2[0].playable, 2);

  // Tirar um vídeo e mudar o nome.
  await call(item.onRequestDelete, { params: { id, itemId: c.items[0].item_id } });
  await call(collection.onRequestPatch, { params: { id }, body: { name: 'Favoritos' } });
  c = (await call(collection.onRequestGet, { params: { id } })).data;
  assert.equal(c.name, 'Favoritos');
  assert.equal(c.items.length, 2);

  // Apagar a coleção limpa os vídeos que ficaram órfãos.
  await call(collection.onRequestDelete, { params: { id } });
  const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM videos').first();
  assert.equal(left.n, 0);
  assert.equal((await call(collection.onRequestGet, { params: { id } })).status, 404);
});

test('não se mexe em coleções de outro utilizador', async () => {
  const mine = (await call(collections.onRequestPost, { body: { name: 'Minha' } })).data;
  mockFetch(tweets, { user: { id: 'u2', email: 'outro@x.y', name: 'Outro', avatar_url: null } });
  assert.equal((await call(collection.onRequestGet, { params: { id: mine.id } })).status, 404);
  assert.equal((await call(items.onRequestPost, { params: { id: mine.id }, body: { urls: ['https://x.com/a/status/11001'] } })).status, 404);
  mockFetch(tweets);
});

test('posts que exigem login entram na coleção, marcados, e deixam de entrar como falhados', async () => {
  const tomb = { __typename: 'TweetTombstone', tombstone: { text: { text: 'Esta publicação exige login.' } } };
  const t = { ...tweets, 33001: tomb, 33002: tweetWithVideo('33002') };
  mockFetch(t);
  const id = (await call(collections.onRequestPost, { body: { name: 'Mista' } })).data.id;

  const add = await call(items.onRequestPost, { params: { id }, body: { urls: [
    'https://x.com/alguem/status/33001', 'https://x.com/a/status/33002', 'https://twitter.com/alguem/status/33001?s=20',
  ] } });
  const [login, ok, dup] = add.data.results;
  assert.equal(login.added, true); assert.equal(login.restricted, true);
  assert.equal(ok.added, true); assert.equal(ok.restricted, false);
  assert.equal(dup.added, false); assert.equal(dup.duplicate, true);

  let c = (await call(collection.onRequestGet, { params: { id } })).data;
  const row = c.items.find(i => i.source_id === '33001');
  assert.equal(row.status, 'login');
  assert.equal(row.author_handle, 'alguem');
  assert.equal(row.url, 'https://x.com/alguem/status/33001');

  const list = (await call(collections.onRequestGet)).data.find(x => x.id === id);
  assert.equal(list.count, 2);
  assert.equal(list.playable, 2, 'os restritos contam como reproduzíveis (na janela do X)');
  assert.equal(list.duration_ms, 42000, 'e não contam para a duração, que é desconhecida');

  // Voltar a verificar: continua restrito (não passa a "falhado") e, se o X o
  // tornar público, passa a normal.
  c = (await call(revalidate.onRequestPost, { params: { id } })).data;
  assert.equal(c.items.find(i => i.source_id === '33001').status, 'login');
  t[33001] = tweetWithVideo('33001');
  c = (await call(revalidate.onRequestPost, { params: { id } })).data;
  assert.equal(c.items.find(i => i.source_id === '33001').status, 'ok');
  mockFetch(tweets);
});
