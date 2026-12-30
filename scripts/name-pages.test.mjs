import test from 'node:test';
import assert from 'node:assert/strict';
import { encodePack, packId, readPage, PACK_COUNT } from '../src/lib/name-pack.mjs';
import { onRequest } from '../functions/names/[slug].js';
import { decide } from './name-watch.mjs';
import { mergeAdditions, tooManyGone } from './name-additions.mjs';
import { slugify } from './slugify.mjs';
import { createNeighbours } from '../src/lib/name-neighbours.mjs';
import { readFileSync } from 'node:fs';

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
  assert.equal(decide({ ...base, stamp: { at: '2026-12-27T01:47:00Z', db: 18846 } }).build, false);
  // GitHub left out the nightly run: the next two-hourly one does its work, once.
  assert.equal(decide({ ...base, stamp: { at: '2026-12-26T08:01:00Z', db: 18846 } }).build, false);
  assert.equal(decide({ ...base, stamp: { at: '2026-12-26T07:59:00Z', db: 18846 } }).build, true);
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

// The rules in their plainest form: score everybody, sort, take the first ones.
// Written out here on purpose, nothing is borrowed from the code under test.
const splitTags = (s) => (s ?? '').replace(/[;|]/g, ',').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
const plain = (r) => r.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function syllables(r) {
  if (r.syllable_count != null) return r.syllable_count;
  let n = plain(r).replace(/[^a-z]/g, '');
  if (n.endsWith('e') && !'aeiouy'.includes(n.at(-2))) n = n.slice(0, -1); // Grace, Rose
  return n.split(/[^aeiouy]+/).filter(Boolean).length;
}
function plainNeighbours(row, all) {
  const others = all.filter((r) => r !== row);
  const az = (a, b) => a.name.localeCompare(b.name);
  const pop = (r) => (r.country_count ?? 0) * 1000 + (r.popularity_rank ? Math.max(0, 1000 - r.popularity_rank) : 0);
  const shared = (a, b) => a.filter((x) => b.includes(x)).length;
  const same = (k) => (r) => (r[k] && r[k] === row[k] ? 1 : 0);
  const top = (list, score, tie, count) =>
    list.map((r) => ({ r, s: score(r) })).filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || tie(a.r, b.r) || az(a.r, b.r)).slice(0, count).map((x) => x.r);
  const tags = (r) => [...new Set([...splitTags(r.style_tags), ...splitTags(r.vibe_tags)])];
  const me = plain(row);

  const related = top(others, (r) =>
    3 * same('origin')(r) + same('gender')(r) + same('trend_label')(r) +
    1.5 * shared(splitTags(r.vibe_tags), splitTags(row.vibe_tags)) +
    1.5 * shared(splitTags(r.style_tags), splitTags(row.style_tags)) +
    shared(splitTags(r.region_tags), splitTags(row.region_tags)), () => 0, 5);

  const known = (a, b) => pop(b) - pop(a);
  const twins = others.filter(same('phonetic_key'));
  const spellings = top(twins, (r) => (r.gender === row.gender || r.gender === 'U' || row.gender === 'U' ? 1 : 0), known, 4);
  let left = others.filter((r) => !twins.includes(r) && r.gender === row.gender);
  const sound = top(left.filter((r) => syllables(row) && syllables(r) === syllables(row)), (r) => {
    const n = plain(r);
    const s = (n.slice(-2) === me.slice(-2) ? 3 : n.slice(-1) === me.slice(-1) ? 1 : 0) +
      (n[0] === me[0] ? 1 : 0) + (Math.abs(n.length - me.length) <= 1 ? 1 : 0);
    return s >= 3 ? s : 0;
  }, known, 4);
  left = left.filter((r) => !sound.includes(r));
  const roots = top(left.filter(same('origin')), (r) => 1 + shared(tags(r), tags(row)), known, 4);
  left = left.filter((r) => !roots.includes(r) && !same('origin')(r));
  const feel = top(left, (r) => (shared(tags(r), tags(row)) >= 2 ? shared(tags(r), tags(row)) : 0), known, 4);
  return { related, spellings, sound, roots, feel };
}

test('neighbours: the fast search finds what comparing everybody with everybody finds', () => {
  const base = JSON.parse(readFileSync(new URL('../src/fixtures/names-mock.json', import.meta.url), 'utf8'));
  // The sample has only a few names, so make 600 out of it with mixed facts.
  let seed = 7;
  const any = (list) => list[(seed = (seed * 48271) % 2147483647) % list.length];
  const parts = ['ka', 'lo', 'mi', 'na', 'el', 'ra', 'to', 'va'];
  const tags = (kind, of) => Array.from({ length: any([1, 2, 3]) }, () => any([kind, kind.toUpperCase()]) + any([...Array(of).keys()])).join(any([', ', ';', ' | ']));
  const all = Array.from({ length: 600 }, (_, i) => ({
    ...any(base), id: `t${i}`, name: any(['A', 'E', 'M', 'Zo\u00eb']) + any(parts) + any(parts) + any(['', any(parts), 'ce', 'se', 'n\u00e9', 'ne']),
    gender: any(['F', 'F', 'M', 'M', 'U']), origin: any([any(base).origin, any(base).origin, null]),
    trend_label: any(base).trend_label, vibe_tags: tags('v', 8), style_tags: any([tags('s', 8), tags('v', 4), null]),
    region_tags: any(base).region_tags, phonetic_key: any([null, `k${any([...Array(40).keys()])}`]),
    syllable_count: any([null, null, 0, 2, 3]), country_count: any([0, 1, 1, 2, null]), popularity_rank: any([null, 5, 900]),
  }));
  const fast = createNeighbours(all);
  const names = (g) => Object.fromEntries(Object.entries(g).map(([k, list]) => [k, list.map((r) => r.name)]));
  const filled = { related: 0, spellings: 0, sound: 0, roots: 0, feel: 0 };
  for (const row of all) {
    const got = names({ related: fast.related(row), ...fast.similar(row) });
    assert.deepEqual(got, names(plainNeighbours(row, all)), row.name);
    for (const k in got) if (got[k].length) filled[k]++;
  }
  // Guards the test itself: groups that stay empty would prove nothing.
  for (const k in filled) assert.ok(filled[k] > 100, `${k} is filled for only ${filled[k]} of ${all.length} names`);
  assert.throws(() => fast.related({ ...all[0] }), /not in the catalogue/);
});
