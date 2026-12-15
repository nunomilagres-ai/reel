import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseXUrl, syndicationToken, inspectPost } from '../functions/_lib/x.js';
import { tweetWithVideo, mockFetch } from './fixtures.js';

test('reconhece os vários formatos de link do X', () => {
  const id = '1790000000000000001';
  for (const url of [
    `https://x.com/alguem/status/${id}`,
    `https://twitter.com/alguem/status/${id}?s=20`,
    `x.com/alguem/status/${id}`,
    `https://mobile.twitter.com/alguem/status/${id}`,
    `https://x.com/i/status/${id}`,
    `https://x.com/i/web/status/${id}`,
    `https://fxtwitter.com/alguem/status/${id}`,
  ]) {
    const r = parseXUrl(url);
    assert.equal(r.id, id, url); assert.equal(r.mediaIndex, 0, url);
  }
  assert.equal(parseXUrl(`https://x.com/alguem/status/${id}`).handle, 'alguem');
  assert.equal(parseXUrl(`https://x.com/i/status/${id}`).handle, null);
  assert.deepEqual(parseXUrl(`https://x.com/a/status/${id}/video/2`), { handle: 'a', id, mediaIndex: 1 });
  assert.equal(parseXUrl('https://youtube.com/watch?v=abc'), null);
  assert.equal(parseXUrl('https://x.com/alguem'), null);
});

test('token de incorporação é derivado do id, sem zeros nem ponto', () => {
  const t = syndicationToken('1790000000000000001');
  assert.match(t, /^[1-9a-z]+$/);
});

test('post com vídeo: devolve metadados e variantes mp4 da melhor para a pior', async () => {
  mockFetch({ '111': tweetWithVideo('111') });
  const r = await inspectPost('111');
  assert.equal(r.ok, true);
  assert.equal(r.meta.author_handle, 'autor');
  assert.equal(r.meta.text, 'Um vídeo fixe');
  assert.equal(r.meta.duration_ms, 42000);
  assert.deepEqual(r.streams.map(s => s.bitrate), [2176000, 832000]);
});

test('post apagado, privado, sem vídeo, citação e X em baixo', async () => {
  mockFetch({
    '404': null,
    'tomb': { __typename: 'TweetTombstone', tombstone: { text: { text: 'Conta protegida.' } } },
    'novid': { __typename: 'Tweet', text: 'só texto', user: { name: 'A', screen_name: 'a' }, mediaDetails: [] },
    'quote': { __typename: 'Tweet', text: 'olha isto', user: { name: 'B', screen_name: 'b' }, quoted_tweet: tweetWithVideo('q') },
    'down': 500,
  });
  assert.equal((await inspectPost('404')).code, 'missing');
  const t = await inspectPost('tomb');
  assert.equal(t.code, 'login_required'); assert.match(t.reason, /sessão iniciada no X/);
  assert.equal((await inspectPost('novid')).code, 'no_video');
  const q = await inspectPost('quote');
  assert.equal(q.ok, true); assert.equal(q.meta.author_handle, 'autor');
  const d = await inspectPost('down');
  assert.equal(d.code, 'error'); assert.equal(d.transient, true);
});
