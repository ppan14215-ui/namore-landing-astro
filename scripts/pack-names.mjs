#!/usr/bin/env node
/**
 * Last build step: moves the less known name pages out of single files and into
 * pack files, so the deployment stays under Cloudflare Pages' 20,000-file cap
 * no matter how many names the catalogue has. See src/lib/name-pack.mjs.
 *
 * The STATIC_NAMES best-known names stay normal files. If the free daily quota
 * for Functions ever runs out, Pages can still serve those without the function.
 *
 * Runs after the sitemap step, which finds pages by walking dist/names.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PACK_DIR, encodePack, packId, readPage } from '../src/lib/name-pack.mjs';
import { slugify } from './slugify.mjs';

const DIST = process.env.DIST || 'dist';
const NAMES = join(DIST, 'names');
const STATIC_NAMES = Number(process.env.STATIC_NAMES || 12000);
const MAX_FILES = 19_500; // Cloudflare refuses 20,000; stop earlier with a clear message
const HUBS = new Set(['girls', 'boys', 'popular']);

const slugs = readdirSync(NAMES)
  .filter((f) => f.endsWith('.html'))
  .map((f) => f.slice(0, -5))
  .filter((s) => !HUBS.has(s));

// Best known first: names Google already ranks (link test), then the names in a
// national top list, then by how widely a name is used, then A-Z.
const order = new Map();
const add = (list) => list.forEach((s) => order.has(s) || order.set(s, order.size));
add(JSON.parse(readFileSync('src/data/link-test.json', 'utf8')).ranked);
add(JSON.parse(readFileSync('src/data/top-names.json', 'utf8')).map(slugify));
const used = new Map(JSON.parse(readFileSync(join(DIST, 'data', 'names-lite.json'), 'utf8')).rows.map((r) => [slugify(r[0]), r[5]]));
const rank = (s) => order.get(s) ?? Infinity;
slugs.sort((a, b) => {
  const ra = rank(a), rb = rank(b);
  if (ra !== rb) return ra - rb;
  return (used.get(b) ?? 0) - (used.get(a) ?? 0) || (a < b ? -1 : 1);
});

const packs = new Map();
for (const slug of slugs.slice(STATIC_NAMES)) {
  const id = packId(slug);
  if (!packs.has(id)) packs.set(id, []);
  packs.get(id).push(slug);
}

const packDir = join(DIST, PACK_DIR);
rmSync(packDir, { recursive: true, force: true });
mkdirSync(packDir, { recursive: true });
let packed = 0;
for (const [id, members] of packs) {
  members.sort();
  const pages = members.map((slug) => {
    const bytes = readFileSync(join(NAMES, `${slug}.html`));
    return { slug, bytes, etag: createHash('sha256').update(bytes).digest('hex').slice(0, 24) };
  });
  const file = join(packDir, `${id}.bin`);
  writeFileSync(file, encodePack(pages));
  // Read every page back the way the function does before its own file goes.
  const written = new Uint8Array(readFileSync(file));
  for (const p of pages) {
    const got = readPage(written, p.slug);
    if (!got || Buffer.compare(Buffer.from(got.bytes), p.bytes) !== 0) throw new Error(`[pack] ${p.slug} does not read back from ${file}`);
    rmSync(join(NAMES, `${p.slug}.html`));
    packed++;
  }
}

const files = readdirSync(DIST, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).length;
const infoFile = join(DIST, 'data', 'names-build.json');
if (existsSync(infoFile)) {
  const info = JSON.parse(readFileSync(infoFile, 'utf8'));
  writeFileSync(infoFile, JSON.stringify({ ...info, static: slugs.length - packed, packed, files }));
}
console.log(`[pack] ${slugs.length - packed} name pages as files, ${packed} in ${packs.size} packs, ${files} files in total`);
if (files > MAX_FILES) {
  console.error(`[pack] ${files} files is too close to Cloudflare Pages' limit of 20,000. Lower STATIC_NAMES in scripts/pack-names.mjs.`);
  process.exit(1);
}
