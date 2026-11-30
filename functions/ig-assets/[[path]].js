// Proxy for media in a public R2 bucket (was a vercel.json rewrite until 2026-11-30).
// Same URL for the app and for already-booked Instagram posts; answers are cached at the edge.
async function proxyR2(context, base, cacheControl) {
  const { request, params } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }
  const parts = Array.isArray(params.path) ? params.path : [params.path || ""];
  const path = parts.map(encodeURIComponent).join("/");
  if (!path) return new Response("Not found", { status: 404 });
  const res = await fetch(base + path, {
    method: request.method,
    cf: { cacheEverything: true, cacheTtl: 86400 },
  });
  const headers = new Headers(res.headers);
  if (res.ok && cacheControl) headers.set("Cache-Control", cacheControl);
  return new Response(res.body, { status: res.status, headers });
}

// /ig-assets/* -> R2 bucket for Instagram media (old post URLs keep working).
export function onRequest(context) {
  return proxyR2(context, "https://pub-bf04c2664c9b4f1193a5a24f1dda7d8b.r2.dev/", null);
}
