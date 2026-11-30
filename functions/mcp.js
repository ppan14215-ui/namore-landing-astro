// /mcp -> Supabase Edge Function namore-mcp (was a vercel.json rewrite until 2026-11-30).
// Passes method, headers and body through and streams the answer back (MCP uses SSE).
const UPSTREAM = "https://uonadiozmdtrrgicsvyu.supabase.co/functions/v1/namore-mcp";

export async function onRequest({ request }) {
  const url = new URL(request.url);
  const target = UPSTREAM + url.search;
  const headers = new Headers(request.headers);
  headers.delete("host");
  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
  const res = await fetch(target, init);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
}
