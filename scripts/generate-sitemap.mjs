#!/usr/bin/env node
/**
 * Custom sitemap generator — runs as a postbuild step after `astro build`.
 *
 * Why custom: `@astrojs/sitemap` 3.2.x crashes against Astro 4.16+ in its
 * `astro:build:done` hook (`Cannot read properties of undefined (reading
 * 'reduce')`). Rather than wait for a fix, we generate the sitemap by
 * walking the `dist/names/` directory after the build completes.
 *
 * Output shape (matches what @astrojs/sitemap would have produced):
 *   - `dist/sitemap-index.xml`   ← references each chunk
 *   - `dist/sitemap-0.xml`       ← first 2K URLs
 *   - `dist/sitemap-1.xml`       ← next 2K URLs
 *   - ... etc.
 *
 * Why 2K-URL chunks: Google accepts up to 50K URLs per sitemap file but
 * smaller chunks make Search Console monitoring + re-submission painless.
 * At 15K+ names this produces 8 chunks; a 100-name test batch produces
 * 1 chunk + the index.
 *
 * The script walks `dist/names/` (`<slug>.html` or `<slug>/index.html`) and
 * emits a `<url>` entry per page found. No database access needed — by the time we
 * run, Astro has already materialised every URL on disk.
 */

import { readdirSync, statSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { slugify } from './slugify.mjs';

const SITE = 'https://www.namore.app';
const DIST = 'dist';
const NAMES_DIR = join(DIST, 'names');
const CHUNK_SIZE = 2000;
// The site now rebuilds by itself every night (24 Dec 2026), so "today" would
// claim that every page changed. Pages carry no lastmod; only new names do,
// with the real day they went online (see name-additions.mjs).

// --- Priority weighting -----------------------------------------------------
// Google discovered thousands of URLs but crawls almost none ("Discovered –
// currently not indexed"). Priority is a hint, not a command, but it helps a
// rationed crawl budget focus on the pages worth indexing. We load a curated
// list of the most globally popular names and give them (and the hub pages)
// high priority; the long tail gets low priority. We also emit a focused
// sitemap-top.xml so the signal isn't drowned in the full firehose.
let topSlugs = new Set();
try {
  const topNames = JSON.parse(readFileSync('src/data/top-names.json', 'utf8'));
  topSlugs = new Set(topNames.map(slugify));
  console.log(`[sitemap] loaded ${topSlugs.size} top-name slugs for prioritisation`);
} catch (e) {
  console.warn(`[sitemap] no top-names.json (${e.message}) — using flat priority`);
}
function isHub(slug) {
  return slug === '' || slug === 'girls' || slug === 'boys' || slug === 'popular'
    || slug.startsWith('starting-with/') || slug.startsWith('origin/');
}
function priorityFor(slug) {
  if (isHub(slug) || topSlugs.has(slug)) return '0.9';
  return '0.4';
}
function changefreqFor(slug) {
  return (isHub(slug) || topSlugs.has(slug)) ? 'weekly' : 'monthly';
}

if (!existsSync(NAMES_DIR)) {
  console.error(`[sitemap] ${NAMES_DIR} does not exist — did the build run?`);
  process.exit(1);
}

// Recursively find every page under dist/names/. Works with both Astro
// output formats: file format (`names/olivia.html`, used since the move to
// Cloudflare Pages on 2026-11-30) and directory format (`names/olivia/index.html`).
// Covers the per-name pages AND the hub pages (the /names index, /names/girls,
// /names/boys, /names/starting-with/<letter>, /names/origin/<slug>). Returns
// URL paths relative to /names — '' is the /names index page itself.
function findPagePaths(dir) {
  const out = new Set();
  if (existsSync(join(dir, 'index.html'))) {
    out.add(relative(NAMES_DIR, dir).split(sep).join('/')); // '' for NAMES_DIR
  }
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      for (const p of findPagePaths(full)) out.add(p);
    } else if (entry.endsWith('.html') && entry !== 'index.html') {
      out.add(relative(NAMES_DIR, full.slice(0, -5)).split(sep).join('/'));
    }
  }
  return [...out];
}

const slugSet = new Set(findPagePaths(NAMES_DIR));
if (existsSync(join(DIST, 'names.html'))) slugSet.add(''); // file-format /names index
const slugs = [...slugSet].sort(); // deterministic ordering

console.log(`[sitemap] found ${slugs.length} pages under ${NAMES_DIR}`);

if (slugs.length === 0) {
  console.warn('[sitemap] no pages to index — skipping sitemap generation');
  process.exit(0);
}

// Split into chunks of CHUNK_SIZE URLs each.
const chunks = [];
for (let i = 0; i < slugs.length; i += CHUNK_SIZE) {
  chunks.push(slugs.slice(i, i + CHUNK_SIZE));
}

// Write per-chunk sitemap-N.xml files.
chunks.forEach((chunk, idx) => {
  const urls = chunk
    .map(
      (slug) => `  <url>
    <loc>${SITE}/names${slug ? '/' + slug : ''}</loc>
    <changefreq>${changefreqFor(slug)}</changefreq>
    <priority>${priorityFor(slug)}</priority>
  </url>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

  const file = join(DIST, `sitemap-${idx}.xml`);
  writeFileSync(file, xml, 'utf8');
  console.log(`[sitemap] wrote ${file} (${chunk.length} URLs)`);
});

// Focused top-names sitemap — only the curated popular names that actually
// built to disk. Submit this separately in Search Console; a short, curated
// sitemap gets crawled far more aggressively than the full-catalog firehose.
// Hubs ride in the curated sitemap too (2026-11-23): origin/letter/gender
// hubs were the most-entered Google pages under /names but were missing here,
// because this filter only matched top-name slugs.
const topOnDisk = slugs.filter((slug) => topSlugs.has(slug) || isHub(slug));
let extraIndexEntry = '';
if (topOnDisk.length > 0) {
  const topUrls = topOnDisk
    .map(
      (slug) => `  <url>
    <loc>${SITE}/names${slug ? '/' + slug : ''}</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>`,
    )
    .join('\n');
  const topXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${topUrls}
</urlset>
`;
  writeFileSync(join(DIST, 'sitemap-top.xml'), topXml, 'utf8');
  console.log(`[sitemap] wrote ${join(DIST, 'sitemap-top.xml')} (${topOnDisk.length} top URLs)`);
  extraIndexEntry = `  <sitemap>
    <loc>${SITE}/sitemap-top.xml</loc>
  </sitemap>
`;
}

// --- Newly added names --------------------------------------------------------
// Every name that went online in the last NEW_DAYS days, with that day as
// lastmod. This is the one list that tells Google about new name pages, since
// the full catalogue is not submitted (crawl-budget gate below).
const NEW_DAYS = 45;
let newIndexEntry = '';
const additionsFile = join(DIST, 'data', 'name-additions.json');
if (existsSync(additionsFile)) {
  const since = new Date(Date.now() - NEW_DAYS * 86_400_000).toISOString().slice(0, 10);
  const fresh = Object.entries(JSON.parse(readFileSync(additionsFile, 'utf8')))
    .filter(([day]) => day >= since)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .flatMap(([day, list]) => list.filter((slug) => slugSet.has(slug)).map((slug) => ({ day, slug })));
  if (fresh.length > 0) {
    writeFileSync(
      join(DIST, 'sitemap-new.xml'),
      `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${fresh.map(({ day, slug }) => `  <url>
    <loc>${SITE}/names/${slug}</loc>
    <lastmod>${day}</lastmod>
  </url>`).join('\n')}
</urlset>
`,
      'utf8',
    );
    newIndexEntry = `  <sitemap>
    <loc>${SITE}/sitemap-new.xml</loc>
    <lastmod>${fresh[0].day}</lastmod>
  </sitemap>
`;
    console.log(`[sitemap] wrote ${join(DIST, 'sitemap-new.xml')} (${fresh.length} names since ${since})`);
  }
}

// --- Blog pages -------------------------------------------------------------
// Walked separately from dist/names because findPagePaths() is rooted at
// NAMES_DIR. Blog articles build to dist/blog/<slug>/ and dist/de/blog/<slug>/
// and would otherwise appear in no sitemap at all.
// fr/blog added 2026-09-27 when FR_LIVE went on (src/data/fr-live.ts).
// de/vornamen added 2026-11-23: German list pages (src/lib/de-lists.ts).
// tools + de/tools added 2026-12-13 (shortlist ranker for two, docs/growth/).
const BLOG_DIRS = [join(DIST, 'blog'), join(DIST, 'de', 'blog'), join(DIST, 'fr', 'blog'), join(DIST, 'de', 'vornamen'), join(DIST, 'tools'), join(DIST, 'de', 'tools')];
const blogUrls = [];
if (existsSync(join(DIST, 'de', 'vornamen', 'index.html')) || existsSync(join(DIST, 'de', 'vornamen.html'))) {
  blogUrls.push(`${SITE}/de/vornamen`);
}
// Tool hubs /tools + /de/tools (2026-12-13): they build to dist/tools.html,
// next to the dist/tools/ folder, so the folder scan below misses them.
// Fact sheets /facts + /de/fakten (2026-12-31) build to single .html files too.
for (const hub of ['tools', 'de/tools', 'facts', 'de/fakten']) {
  if (existsSync(join(DIST, ...hub.split('/')) + '.html') || existsSync(join(DIST, ...hub.split('/'), 'index.html'))) blogUrls.push(`${SITE}/${hub}`);
}
for (const dir of BLOG_DIRS) {
  if (!existsSync(dir)) continue;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    let page = null;
    if (existsSync(join(full, 'index.html'))) page = full; // directory format
    else if (entry.endsWith('.html') && entry !== 'index.html') page = full.slice(0, -5); // file format
    if (page) blogUrls.push(`${SITE}/${relative(DIST, page).split(sep).join('/')}`);
  }
}
let blogIndexEntry = '';
if (blogUrls.length > 0) {
  const blogXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${blogUrls
  .map(
    (u) => `  <url>
    <loc>${u}</loc>
    <changefreq>monthly</changefreq>
    <priority>0.9</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`;
  writeFileSync(join(DIST, 'sitemap-blog.xml'), blogXml, 'utf8');
  blogIndexEntry = `  <sitemap>
    <loc>${SITE}/sitemap-blog.xml</loc>
  </sitemap>
`;
  console.log(`[sitemap] wrote ${join(DIST, 'sitemap-blog.xml')} (${blogUrls.length} blog URLs)`);
}

// Write the sitemap index.
//
// Crawl-budget gate (2026-08-16). Search Console showed 7,932 URLs stuck at
// "Discovered - currently not indexed" against only 233 "Crawled - currently
// not indexed". That ratio means Google is not *rejecting* these pages on
// quality — it has never fetched them. On a young domain with almost no
// inbound links, asking for 16K URLs starves the few hundred that matter.
//
// So by default the index advertises only sitemap-top.xml (curated popular
// names + hubs) and sitemap-blog.xml. The full per-chunk catalog is still
// WRITTEN to disk and still reachable by crawl and internal links — it is
// just not submitted. Nothing is lost: those URLs were not being crawled.
//
// Re-enable once the indexed count on the curated set is healthy and the
// domain has earned more links:  FULL_CATALOG_SITEMAP=1 npm run sitemap
const FULL_CATALOG_SITEMAP = process.env.FULL_CATALOG_SITEMAP === '1';
const indexEntries = FULL_CATALOG_SITEMAP
  ? chunks
      .map(
        (_, idx) => `  <sitemap>
    <loc>${SITE}/sitemap-${idx}.xml</loc>
  </sitemap>`,
      )
      .join('\n')
  : '';
if (!FULL_CATALOG_SITEMAP) {
  console.log(
    `[sitemap] crawl-budget mode: index advertises sitemap-top.xml, sitemap-new.xml and sitemap-blog.xml only ` +
      `(${chunks.length} full-catalog chunk(s) written but not submitted). ` +
      `Set FULL_CATALOG_SITEMAP=1 to submit everything.`,
  );
}

const indexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${extraIndexEntry}${newIndexEntry}${blogIndexEntry}${indexEntries}
</sitemapindex>
`;

writeFileSync(join(DIST, 'sitemap-index.xml'), indexXml, 'utf8');
console.log(`[sitemap] wrote ${join(DIST, 'sitemap-index.xml')} (${chunks.length} chunks)`);
console.log(`[sitemap] done — ${slugs.length} URLs across ${chunks.length} chunk(s)`);
