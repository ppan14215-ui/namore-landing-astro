// GET /names/<slug>
//
// The best-known names are normal static files and pass straight through. All
// other name pages sit in pack files, because Cloudflare Pages allows only
// 20,000 files per deployment (see src/lib/name-pack.mjs). Same address, same
// HTML, same headers as a static page, so neither visitors nor Google can tell.
import { PACK_DIR, packId, readPage } from '../../src/lib/name-pack.mjs';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function onRequest(context) {
  const { request, env, next } = context;
  const res = await next();
  if (request.method !== 'GET' && request.method !== 'HEAD') return res;
  // Pages keeps answering with files of earlier deployments for up to a week
  // (docs: "Asset retention"; they carry s-maxage, current files do not). A page
  // that has moved into a pack must not show such an old copy.
  const retained = (res.headers.get('cache-control') || '').includes('s-maxage');
  if (res.status !== 404 && !retained) return res;

  const url = new URL(request.url);
  const raw = url.pathname.slice('/names/'.length);
  const slug = raw.replace(/\/$/, '').replace(/\.html$/, '');
  if (!SLUG.test(slug)) return res;

  const packUrl = new URL(`/${PACK_DIR}/${packId(slug)}.bin`, url);
  const packRes = await env.ASSETS.fetch(new Request(packUrl));
  if (packRes.status !== 200) return res;
  const page = readPage(new Uint8Array(await packRes.arrayBuffer()), slug);
  if (!page) return res;

  // Static pages answer /names/x/ and /names/x.html with a redirect to /names/x.
  if (raw !== slug) return new Response(null, { status: 308, headers: { location: `/names/${slug}${url.search}` } });

  const etag = `"${page.etag}"`;
  // _headers does not apply to answers a Function builds, so repeat them here.
  const headers = {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'public, max-age=0, must-revalidate',
    'access-control-allow-origin': '*',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-content-type-options': 'nosniff',
    'x-robots-tag': 'all',
    etag,
  };
  const known = (request.headers.get('if-none-match') || '').split(',').map((t) => t.trim().replace(/^W\//, ''));
  if (known.includes(etag)) return new Response(null, { status: 304, headers });
  return new Response(request.method === 'HEAD' ? null : page.bytes, { status: 200, headers });
}
