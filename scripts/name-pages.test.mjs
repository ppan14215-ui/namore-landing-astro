import test from 'node:test';
import assert from 'node:assert/strict';
import { encodePack, packId, readPage, PACK_COUNT } from '../src/lib/name-pack.mjs';
import { onRequest } from '../functions/names/[slug].js';
import { decide } from './name-watch.mjs';
import { mergeAdditions, tooManyGone } from './name-additions.mjs';
import { slugify } from './slugify.mjs';

const bytes = (s) => new TextEncoder().encode(s);
const text = (b) => new TextDecoder().decode(b);

test('a pack gives back every page byte for byte, umlauts and newlines included', () => {
  const pages = [
    { slug: 'zoe', etag: 'a1', bytes: bytes('<h1>Zoë</h1>\nzwei\n') },
    { slug: 'mary-jane', etag: 'b2', bytes: bytes('') },
    { slug: 'thando', etag: 'c3', bytes: bytes('😀 love') },
  ];
  const pack = encodePack(pages);
  for (const p of pages) {
    const got = readPage(pack, p.slug);
    assert.equal(text(got.bytes), text(p.bytes));
    assert.equal(got.etag, p.etag);
  }
  assert.equal(readPage(pack, 'nobody'), null);
  assert.equal(readPage(pack, 'constructor'), null);
  assert.equal(readPage(bytes('broken'), 'zoe'), null);
});

test('names spread over the packs', () => {
  const ids = new Set(Array.from({ length: 20000 }, (_, i) => packId('name' + i)));
  assert.equal(ids.size, PACK_COUNT);
});

function call(path, { method = 'GET', headers = {}, staticFiles = {}, retained = false } = {}) {
  const page = { slug: 'thando', etag: 'e7', bytes: bytes('<h1>Thando</h1>') };
  const assets = { [`/name-packs/${packId('thando')}.bin`]: encodePack([page]) };
  const asked = [];
  return onRequest({
    request: new Request('https://www.namore.app' + path, { method, headers }),
    next: async () => (staticFiles[path] ? new Response(staticFiles[path], { headers: { 'cache-control': retained ? 'public, s-maxage=604800' : 'public, max-age=0, must-revalidate' } }) : new Response('404 page', { status: 404 })),
    env: {
      ASSETS: {
        fetch: async (r) => {
          const p = new URL(r.url).pathname;
          asked.push(p);
          return assets[p] ? new Response(assets[p]) : new Response('404 page', { status: 404 });
        },
      },
    },
  }).then((res) => Object.assign(res, { asked }));
}

test('function: packed page, static page, unknown name', async () => {
  const packed = await call('/names/thando');
  assert.equal(packed.status, 200);
  assert.equal(await packed.text(), '<h1>Thando</h1>');
  assert.equal(packed.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(packed.headers.get('x-robots-tag'), 'all');

  const file = await call('/names/olivia', { staticFiles: { '/names/olivia': 'static olivia' } });
  assert.equal(await file.text(), 'static olivia');
  assert.deepEqual(file.asked, []);

  const none = await call('/names/xyzqwertz');
  assert.equal(none.status, 404);
  assert.equal(await none.text(), '404 page');
});

test('function: a copy kept from an earlier deployment does not hide the current page', async () => {
  const moved = await call('/names/thando', { staticFiles: { '/names/thando': 'old text' }, retained: true });
  assert.equal(await moved.text(), '<h1>Thando</h1>');
  assert.equal(moved.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
  // A name that is gone everywhere is left to Pages.
  const gone = await call('/names/bye', { staticFiles: { '/names/bye': 'old text' }, retained: true });
  assert.equal(await gone.text(), 'old text');
});

test('function: same redirects, HEAD and 304 as a static page', async () => {
  for (const p of ['/names/thando/', '/names/thando.html']) {
    const r = await call(p + '?utm_source=x');
    assert.equal(r.status, 308);
    assert.equal(r.headers.get('location'), '/names/thando?utm_source=x');
  }
  const head = await call('/names/thando', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const cached = await call('/names/thando', { headers: { 'if-none-match': 'W/"e7"' } });
  assert.equal(cached.status, 304);
  assert.equal((await call('/names/thando', { method: 'POST' })).status, 404);
});

test('function: odd paths never reach a pack', async () => {
  for (const p of ['/names/', '/names/Thando', '/names/a%2Fb', '/names/..%2f..', '/names/__proto__']) {
    const r = await call(p);
    assert.equal(r.status, 404, p);
    assert.deepEqual(r.asked, [], p);
  }
});

test('watcher: when it rebuilds and when it does not', () => {
  const now = Date.parse('2026-12-27T10:00:00Z');
  const old = { at: '2026-12-20T00:00:00Z', db: 18846 };
  const base = { db: 18846, site: 18846, stamp: old, now, mode: 'count' };
  assert.equal(decide(base).build, false);
  assert.equal(decide({ ...base, db: 20267 }).build, true);
  assert.equal(decide({ ...base, db: 18840 }).build, true);
  assert.equal(decide({ ...base, mode: 'nightly' }).build, true);
  // Same request again within 20 hours = that build failed; do not loop.
  const tried = { at: '2026-12-27T06:00:00Z', db: 20267 };
  assert.equal(decide({ ...base, db: 20267, stamp: tried }).build, false);
  assert.equal(decide({ ...base, db: 20267, stamp: tried, mode: 'nightly' }).build, true);
  assert.equal(decide({ ...base, db: 20300, stamp: tried }).build, true);
  // Two rebuilds are at least four hours apart.
  assert.equal(decide({ ...base, db: 20300, stamp: { at: '2026-12-27T08:00:00Z', db: 20267 } }).build, false);
  // Names vanishing by the hundred is an accident until somebody says otherwise.
  assert.match(decide({ ...base, db: 12000 }).error, /drop of more than 1 %/);
  assert.match(decide({ ...base, db: 18846 - 400 }).error, /drop/);
  assert.equal(decide({ ...base, db: 18846 - 60 }).build, true);
  assert.match(decide({ ...base, db: 12000, mode: 'nightly' }).error, /drop/);
  assert.equal(decide({ ...base, db: 12000, mode: 'force' }).build, true);
});

test('additions: dates survive, removed names leave, a silent live site adds nothing', () => {
  const earlier = { '2026-12-11': ['enara', 'gone'], '2026-08-01': ['old'] };
  const current = ['enara', 'mbali', 'old', 'olivia', 'thando'];
  const liveSlugs = new Set(['enara', 'gone', 'old', 'olivia']);
  const a = mergeAdditions({ current, liveSlugs, earlier, today: '2026-12-27' });
  assert.deepEqual(a.additions, { '2026-12-11': ['enara'], '2026-12-27': ['mbali', 'thando'] });
  // Second batch on the same day joins the first.
  const b = mergeAdditions({ current: [...current, 'dineo'], liveSlugs: new Set(current), earlier: a.additions, today: '2026-12-27' });
  assert.deepEqual(b.additions['2026-12-27'], ['dineo', 'mbali', 'thando']);
  const silent = mergeAdditions({ current, liveSlugs: null, earlier, today: '2026-12-27' });
  assert.deepEqual(silent.added, []);
});

test('build guard: a few names may go, a hundred of 5,000 may not', () => {
  const live = new Set(Array.from({ length: 5000 }, (_, i) => 'n' + i));
  assert.equal(tooManyGone([...live].slice(30), live), null);
  assert.equal(tooManyGone([...live].slice(100), live).length, 100);
});

test('slugs match nameToSlug() in src/lib/types.ts', () => {
  assert.equal(slugify("D'Andre"), 'dandre');
  assert.equal(slugify('Zoë'), 'zoe');
  assert.equal(slugify('Mary Jane'), 'mary-jane');
});
