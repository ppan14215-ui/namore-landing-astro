#!/usr/bin/env node
/**
 * Works out which name pages are new, before the sitemap is written.
 *
 * The database keeps no "added on" date, so the live site is the memory: every
 * page in this build that the live site does not have yet counts as added today.
 * The dates of earlier additions are carried over from the live
 * /data/name-additions.json. Until that file is online for the first time, the
 * list starts from src/data/name-additions-seed.json.
 *
 * Output: dist/data/name-additions.json  { "2026-12-11": ["abdulmalik", ...] }
 *
 * A live site that does not answer must not block a deploy (the deploy may be
 * the repair), so that case only warns and adds nothing.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { slugify } from './slugify.mjs';

const LIVE = process.env.LIVE_SITE || 'https://www.namore.app';
const DIST = process.env.DIST || 'dist';
const KEEP_DAYS = 90;
const today = new Date().toISOString().slice(0, 10);

/** @returns parsed JSON, or null when the live site says the file does not exist */
async function live(path) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(LIVE + path, { signal: AbortSignal.timeout(30_000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (attempt === 4) throw new Error(`${path}: ${e.message}`);
      await new Promise((r) => setTimeout(r, attempt * 3000));
    }
  }
}

export function mergeAdditions({ current, liveSlugs, earlier, today, keepDays = KEEP_DAYS }) {
  const oldest = new Date(Date.parse(today) - keepDays * 86_400_000).toISOString().slice(0, 10);
  const here = new Set(current);
  const dated = new Set();
  const out = {};
  for (const day of Object.keys(earlier).sort()) {
    const kept = earlier[day].filter((s) => here.has(s) && !dated.has(s));
    kept.forEach((s) => dated.add(s));
    if (day >= oldest && kept.length) out[day] = kept;
  }
  const added = liveSlugs ? current.filter((s) => !liveSlugs.has(s) && !dated.has(s)) : [];
  if (added.length) out[today] = [...(out[today] ?? []), ...added].sort();
  return { additions: out, added };
}

async function main() {
  const current = readdirSync(join(DIST, 'names'))
    .filter((f) => f.endsWith('.html'))
    .map((f) => f.slice(0, -5))
    .filter((s) => !['girls', 'boys', 'popular'].includes(s));
  const seed = existsSync('src/data/name-additions-seed.json')
    ? JSON.parse(readFileSync('src/data/name-additions-seed.json', 'utf8'))
    : {};
  let liveSlugs = null;
  let earlier = seed;
  try {
    const lite = await live('/data/names-lite.json');
    if (lite) liveSlugs = new Set(lite.rows.map((r) => slugify(r[0])));
    earlier = (await live('/data/name-additions.json')) ?? seed;
  } catch (e) {
    console.warn(`[additions] live site not readable (${e.message}), no names marked as new in this build`);
    liveSlugs = null;
  }
  const { additions, added } = mergeAdditions({ current, liveSlugs, earlier, today });
  writeFileSync(join(DIST, 'data', 'name-additions.json'), JSON.stringify(additions));
  console.log(`[additions] ${added.length} new since the live build${added.length ? `: ${added.slice(0, 8).join(', ')}` : ''}`);
}

if (process.argv[1]?.endsWith('name-additions.mjs')) await main();
