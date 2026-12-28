// Removed origin hubs -> 301 to the names index (Cloudflare Pages Function).
// Origin hub pages only exist for origins with 5+ names (src/lib/hubs.ts),
// and catalog cleanups rename origins, so Google keeps crawling hubs that
// no longer exist (Search Console "Not found (404)", Dec 2026). Existing hubs
// are served unchanged; only a 404 becomes a permanent redirect.
// The rest of /names/* is handled by functions/names/[slug].js.

export async function onRequest(context) {
  const res = await context.next();
  if (res.status !== 404) return res;
  return Response.redirect(new URL('/names', context.request.url).toString(), 301);
}
