import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

const FILES = ['manifest.json', 'background.js', 'content-reel.js', 'content-x.js', 'README.md'];

test('o zip para descarga corresponde à pasta extension/ (correr scripts/pack-extension.sh)', () => {
  for (const f of FILES) {
    const inZip = execFileSync('unzip', ['-p', 'public/reel-extension.zip', f]).toString();
    assert.equal(inZip, readFileSync(`extension/${f}`, 'utf8'), `${f} desatualizado no zip`);
  }
  const listed = execFileSync('unzip', ['-Z1', 'public/reel-extension.zip']).toString().trim().split('\n').sort();
  assert.deepEqual(listed, [...FILES].sort());
  assert.deepEqual(readdirSync('extension').sort(), [...FILES].sort(), 'ficheiro novo na pasta sem entrar no zip');
});

test('a extensão só atua nos sítios certos e não pede permissões a mais', () => {
  const m = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
  assert.equal(m.manifest_version, 3);
  assert.deepEqual(m.permissions, ['storage']);
  assert.equal(m.host_permissions, undefined);
  const hosts = m.content_scripts.flatMap(c => c.matches);
  assert.deepEqual(hosts.sort(), ['http://localhost:5173/*', 'https://reel.bynuno.com/*', 'https://twitter.com/*', 'https://x.com/*']);
});
