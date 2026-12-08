// Mirror for the pronunciation clips in the public R2 bucket (same URL layout as
// card-backdrops). The app tries r2.dev first and falls back to www.namore.app when a
// network blocks the shared r2.dev domain (src/lib/assetHost.ts).
// /pronunciation/* -> R2 bucket namore-app-assets (prefix pronunciation/).
export async function onRequest(context) {
  const { request, params } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }
  const parts = Array.isArray(params.path) ? params.path : [params.path || ""];
  const path = parts.map(encodeURIComponent).join("/");
  if (!path) return new Response("Not found", { status: 404 });
  const res = await fetch(
    "https://pub-f62185669f5542099176ce1886566a0f.r2.dev/pronunciation/" + path,
    { method: request.method, cf: { cacheEverything: true, cacheTtl: 3600 } },
  );
  const headers = new Headers(res.headers);
  // The index changes when names are added; clips never change under the same file name.
  if (res.ok) headers.set("Cache-Control", path.endsWith(".json") ? "public, max-age=3600" : "public, max-age=2592000");
  return new Response(res.body, { status: res.status, headers });
}
