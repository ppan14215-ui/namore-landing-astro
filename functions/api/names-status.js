// GET /api/names-status
//
// Does the website show every name the app has? Returns
//   { ok, db, site, inSync, stamp, builtAt, static, packed, files }
//   db    public names in the database right now
//   site  public names in the database when this website was built
// scripts/name-watch.mjs (GitHub Actions, every two hours) rebuilds the site
// when the two differ. Only counts leave this function; the key stays here.
// Answers are cached (five minutes, failures one minute), so nobody can use this
// address to load the database.

const FALLBACK_URL = 'https://uonadiozmdtrrgicsvyu.supabase.co';

function json(body, maxAge) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${maxAge}`,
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

  const answer = (body, maxAge) => {
    const res = json(body, maxAge);
    if (cache) waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  };
  const fail = (why) => answer({ ok: false, why }, 60);

  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return fail('no_key');
  try {
    const [dbRes, siteRes] = await Promise.all([
      fetch(`${env.SUPABASE_URL || FALLBACK_URL}/rest/v1/names?select=id&catalog_status=eq.public`, {
        method: 'HEAD',
        headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'count=exact', Range: '0-0' },
      }),
      env.ASSETS.fetch(new Request(`${origin}/data/names-build.json`)),
    ]);
    if (!dbRes.ok) return fail('http_' + dbRes.status);
    if (siteRes.status !== 200) return fail('no_build_info');
    const total = (dbRes.headers.get('content-range') || '').match(/\/(\d+)$/);
    if (!total) return fail('no_count');
    const build = await siteRes.json();
    const db = Number(total[1]);
    return answer({
      ok: true,
      db,
      site: build.rows,
      inSync: db === build.rows,
      stamp: build.stamp,
      builtAt: build.builtAt,
      static: build.static,
      packed: build.packed,
      files: build.files,
    }, 300);
  } catch {
    return fail('error');
  }
}
