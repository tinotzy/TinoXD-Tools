// Integration tests for the Film route with mocked Plex responses; no network.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { webcrypto } from 'node:crypto';

globalThis.crypto ||= webcrypto;
let source = await readFile(new URL('../app/api/film/route.js', import.meta.url), 'utf8');
for (const name of ['plex', 'imageProxy']) {
  source = source.replace(`"../../lib/${name}"`, JSON.stringify(pathToFileURL(resolve(`app/lib/${name}.js`)).href));
}
const { GET } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const movie = { type: 'movie', slug: 'silent-hill-2006', title: 'Silent Hill', year: 2006, ratingKey: 'abc', thumb: 'https://metadata-static.plex.tv/poster.jpg' };
const show = { type: 'show', slug: 'the-samurai-1962', title: 'The Samurai', year: 1962 };
const calls = [];
let mode = 'ok';
const manyMovies = Array.from({ length: 28 }, (_, i) => ({ ...movie, slug: `movie-${i}`, title: `Movie ${i}` }));
globalThis.fetch = async (input) => {
  const url = new URL(String(input));
  calls.push(url);
  if (url.hostname === 'clients.plex.tv') return Response.json({ authToken: 'test-token' });
  if (url.hostname === 'vod.provider.plex.tv') {
    const media = mode === 'drm' ? [{ drm: true, Part: [{ key: '/library/parts/protected-hls.m3u8' }] }] : mode === 'no-stream' ? [] : [{ Part: [{ key: '/library/parts/test-hls.m3u8' }] }];
    return Response.json({ MediaContainer: { Metadata: [{ title: 'Silent Hill', Media: media }] } });
  }
  assert.equal(url.hostname, 'discover.provider.plex.tv');
  if (mode === 'error') return new Response('', { status: 500 });
  if (url.pathname === '/library/search') {
    assert.equal(url.searchParams.get('searchProviders'), 'discover');
    assert.equal(url.searchParams.get('searchTypes'), 'movies,tv');
    assert.equal(url.searchParams.get('query'), 'samurai & friends');
    return Response.json({ MediaContainer: { SearchResults: [{ SearchResult: [movie, show, movie, { type: 'channel', slug: 'bad-channel', title: 'Channel' }, { type: 'placeholder', slug: 'ad', title: 'Ad' }].map(Metadata => ({ Metadata })) }] } });
  }
  assert.ok(url.pathname === '/hubs/sections/home/trending-plex' || /^\/library\/categories\/[a-z-]+\/on-plex$/.test(url.pathname));
  return Response.json({ MediaContainer: { Metadata: [movie, movie, show, ...manyMovies, { type: 'placeholder', title: 'Ad', slug: 'ad' }] } });
};
const get = async (query) => {
  const res = await GET(new Request(`https://example.test/api/film?${query}`));
  return { status: res.status, body: await res.json() };
};
let result = await get('action=category&id=horror');
assert.equal(result.status, 200);
assert.equal(result.body.via, 'discover');
assert.equal(result.body.data.items.length, 30);
assert.equal(result.body.data.items[0].free, true);
assert.deepEqual({ id: result.body.data.items[0].id, title: result.body.data.items[0].title, year: result.body.data.items[0].year, ratingKey: result.body.data.items[0].ratingKey }, { id: 'movie/silent-hill-2006', title: 'Silent Hill', year: 2006, ratingKey: 'abc' });
assert.match(result.body.data.items[0].poster, /^\/api\/film\?action=image/);
result = await get('action=home');
assert.equal(result.body.data.shelves.length, 9);
assert.equal(result.body.data.shelves[0].items.length, 30);
assert.equal(result.body.data.shelves[0].items[0].title, 'Silent Hill');
result = await get(`action=search&q=${encodeURIComponent('samurai & friends')}`);
assert.deepEqual(result.body.data.items.map(i => i.id), ['movie/silent-hill-2006', 'show/the-samurai-1962']);
assert.equal((await get('action=category&id=../bad')).status, 400);
assert.equal((await get('action=search&q=%20')).status, 400);
for (const action of ['debug', 'debug-hops', 'debug-anchors', 'debug-ctx', 'probe', 'probe-discover']) {
  assert.equal((await get(`action=${action}`)).status, 400);
}
result = await get('action=stream&key=abcdef1234');
assert.equal(result.status, 200);
assert.match(result.body.data.url, /test-hls\.m3u8/);
mode = 'drm';
assert.equal((await get('action=stream&key=abcdef1234')).status, 451);
mode = 'no-stream';
assert.equal((await get('action=stream&key=abcdef1234')).status, 404);
mode = 'error';
assert.equal((await get('action=category&id=horror')).status, 502);
assert.equal((await get('action=home')).status, 502);
assert.equal((await get('action=search&q=samurai')).status, 502);
assert.ok(calls.length > 0);
console.log('✓ Film Discover: category, home, search, filtering, errors, and removed diagnostics');
