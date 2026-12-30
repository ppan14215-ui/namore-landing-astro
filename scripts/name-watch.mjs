#!/usr/bin/env node
/**
 * Keeps the name pages on namore.app up to date without anybody doing anything.
 * Runs in GitHub Actions (.github/workflows/name-pages.yml).
 *
 *   node scripts/name-watch.mjs check    Did the catalogue change? If so, write a
 *                                        new src/data/names-stamp.json. The workflow
 *                                        commits it, and Cloudflare Pages rebuilds.
 *   node scripts/name-watch.mjs verify   Wait until that rebuild is online, open the
 *                                        new pages, then report them to IndexNow
 *                                        (Bing and others). Google has no such call for
 *                                        normal pages; it reads sitemap-new.xml.
 *
 * MODE=count   (every two hours) rebuild when the number of names changed, or when
 *              the last rebuild is over 26 hours old (GitHub left out the nightly run)
 * MODE=nightly rebuild in any case, so corrected texts go online too
 * MODE=force   like nightly, and also accepts that many names are gone
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = process.env.LIVE_SITE || 'https://www.namore.app';
const STAMP = 'src/data/names-stamp.json';
const INDEXNOW_KEY = 'ef34ea2aa313715884a7e4b841ad1bf5'; // public by design, see public/<key>.txt
const HOUR = 3_600_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Pure decision, tested in name-pages.test.mjs. */
export function decide({ db, site, stamp, now, mode }) {
  if (mode !== 'force' && db < site * 0.99) {
    return { error: `The database has ${db} public names, the website ${site}. That is a drop of more than 1 %, so nothing was rebuilt. If it is intended, run the workflow by hand with "force".` };
  }
  if (mode === 'nightly' || mode === 'force') return { build: true, reason: db === site ? 'nightly refresh' : `${site} -> ${db} names` };
  if (db === site) {
    // GitHub starts timed runs late and leaves some out, the nightly one too.
    if (now - Date.parse(stamp.at) > 26 * HOUR) return { build: true, reason: 'nightly refresh, caught up' };
    return { build: false, reason: `in sync at ${db} names` };
  }
  if (stamp.db === db && now - Date.parse(stamp.at) < 20 * HOUR) {
    return { build: false, reason: `${db} names were already requested at ${stamp.at}; the nightly run tries again` };
  }
  // Names added all day long must not eat the 500 builds a month.
  if (now - Date.parse(stamp.at) < 4 * HOUR) return { build: false, reason: `${site} -> ${db} names, waiting: the last rebuild was asked for at ${stamp.at}` };
  return { build: true, reason: `${site} -> ${db} names` };
}

async function getJson(path) {
  const res = await fetch(`${SITE}${path}`, { signal: AbortSignal.timeout(30_000), headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  return res.json();
}

async function check() {
  let status;
  for (let attempt = 1; ; attempt++) {
    status = await getJson('/api/names-status').catch((e) => ({ ok: false, why: e.message }));
    if (status.ok) break;
    if (attempt === 4) throw new Error(`names-status not available: ${status.why}`);
    await sleep(attempt * 20_000);
  }
  const result = decide({
    db: status.db,
    site: status.site,
    stamp: JSON.parse(readFileSync(STAMP, 'utf8')),
    now: Date.now(),
    mode: process.env.MODE || 'count',
  });
  if (result.error) throw new Error(result.error);
  console.log(result.reason);
  if (result.build) writeFileSync(STAMP, JSON.stringify({ at: new Date().toISOString(), db: status.db, reason: result.reason, force: process.env.MODE === 'force' || undefined }) + '\n');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `build=${result.build}\nreason=${result.reason}\n`);
}

async function verify() {
  const wanted = JSON.parse(readFileSync(STAMP, 'utf8')).at;
  const until = Date.now() + Number(process.env.WAIT_MINUTES || 50) * 60_000;
  let build;
  for (;;) {
    build = await getJson('/data/names-build.json').catch(() => null);
    if (build && build.stamp >= wanted) break;
    if (Date.now() > until) throw new Error(`The rebuild from ${wanted} is not online. Look at the Cloudflare Pages build log. The old version stays online.`);
    await sleep(60_000);
  }
  console.log(`online: ${build.pages} name pages (${build.static} files, ${build.packed} packed), ${build.files} files`);

  const additions = await getJson('/data/name-additions.json');
  // From the day before on, so names that went online with somebody else's push
  // are reported by the nightly run. Reporting a page twice does no harm.
  const since = new Date(Date.parse(wanted) - 24 * HOUR).toISOString().slice(0, 10);
  const added = Object.entries(additions).filter(([day]) => day >= since).flatMap(([, list]) => list);
  const lite = await getJson('/data/names-lite.json');
  const { slugify } = await import('./slugify.mjs');
  const all = lite.rows.map((r) => slugify(r[0]));
  // Every new page up to 200, plus 40 spread over the whole catalogue.
  const step = Math.max(1, Math.floor(all.length / 40));
  const sample = [...new Set([...added.slice(0, 200), ...all.filter((_, i) => i % step === 0)])];
  const broken = [];
  for (let i = 0; i < sample.length; i += 8) {
    await Promise.all(sample.slice(i, i + 8).map(async (slug) => {
      const res = await fetch(`${SITE}/names/${slug}`).catch(() => null);
      const html = res?.status === 200 ? await res.text() : '';
      if (!html.includes(`<link rel="canonical" href="https://www.namore.app/names/${slug}"`)) broken.push(`${slug} (${res?.status ?? 'no answer'})`);
    }));
  }
  if (broken.length) throw new Error(`${broken.length} of ${sample.length} name pages are broken: ${broken.slice(0, 10).join(', ')}`);
  console.log(`checked ${sample.length} name pages, all fine`);

  if (!added.length) return console.log('no new names to report');
  if (SITE !== 'https://www.namore.app') return console.log(`${added.length} new names; only the live site reports them`);
  for (let i = 0; i < added.length; i += 5000) {
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: 'www.namore.app',
        key: INDEXNOW_KEY,
        keyLocation: `https://www.namore.app/${INDEXNOW_KEY}.txt`,
        urlList: added.slice(i, i + 5000).map((slug) => `https://www.namore.app/names/${slug}`),
      }),
    });
    if (res.status !== 200 && res.status !== 202) throw new Error(`IndexNow answered ${res.status}`);
  }
  console.log(`reported ${added.length} new pages to IndexNow`);
}

if (process.argv[1]?.endsWith('name-watch.mjs')) {
  const run = { check, verify }[process.argv[2]];
  if (!run) throw new Error('usage: name-watch.mjs check|verify');
  await run().catch((e) => {
    console.error(process.env.GITHUB_ACTIONS ? `::error::${e.message}` : e.message);
    process.exit(1);
  });
}
