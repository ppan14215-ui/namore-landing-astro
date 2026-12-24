// GET /api/names-status
//
// Does the website show every name the app has? Returns
//   { ok, db, site, inSync, stamp, builtAt, static, packed, files }
//   db    public names in the database right now
//   site  public names in the database when this website was built
// scripts/name-watch.mjs (GitHub Actions, every two hours) rebuilds the site
// when the two differ. Only counts leave this function; the key stays here.
// The answer is cached for five minutes, so nobody can use it to load the database.

const FALLBACK_URL = 'https://uonadiozmdtrrgicsvyu.supabase.co';

function json(body, maxAge) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
      'x-robots-tag': 'noindex',
    },
  });
}

export async function onRequestGet({ request, env, waitUntil }) {
  const origin = new URL(request.url).origin;
  const cacheKey = new Request(`${origin}/api/names-status`);
  const cache = globalThis.caches?.default;
  const hit = await cache?.match(cacheKey);
  if (hit) return hit;

  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return json({ ok: false, why: 'no_key' });
  try {
    const [dbRes, siteRes] = await Promise.all([
      fetch(`${env.SUPABASE_URL || FALLBACK_URL}/rest/v1/names?select=id&catalog_status=eq.public`, {
        method: 'HEAD',
        headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'count=exact', Range: '0-0' },
      }),
      env.ASSETS.fetch(new Request(`${origin}/data/names-build.json`)),
    ]);
    if (!dbRes.ok) return json({ ok: false, why: 'http_' + dbRes.status });
    if (siteRes.status !== 200) return json({ ok: false, why: 'no_build_info' });
    const total = (dbRes.headers.get('content-range') || '').match(/\/(\d+)$/);
    if (!total) return json({ ok: false, why: 'no_count' });
    const build = await siteRes.json();
    const db = Number(total[1]);
    const body = {
      ok: true,
      db,
      site: build.rows,
      inSync: db === build.rows,
      stamp: build.stamp,
      builtAt: build.builtAt,
      static: build.static,
      packed: build.packed,
      files: build.files,
    };
    const res = json(body, 300);
    if (cache) waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  } catch {
    return json({ ok: false, why: 'error' });
  }
}
