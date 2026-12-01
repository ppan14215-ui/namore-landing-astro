// /go/<tag> store redirect — Cloudflare Pages Function.
// Ported 1:1 from namore-landing/api/go.js (Vercel Edge Function) on 2026-11-30.
// Exact /go (TikTok bio shortlink) stays a redirect in public/_redirects.
// Counts toward the free 100k Functions requests/day; static pages do not.

const DEFAULT_POSTHOG_KEY = "phc_yK5hjiKAj644TyvuzwaVSFhvMQwVUai2YPoJTBEBBxUA";
const POSTHOG_HOST = "https://eu.i.posthog.com";
const TAG = /^[A-Za-z0-9_]{1,40}$/;

function storeFor(ua) {
  const s = (ua || "").toLowerCase();
  if (/iphone|ipad|ipod/.test(s)) return "app_store";
  if (/android/.test(s) && !/windows/.test(s)) return "google_play";
  return "desktop";
}

function storeUrls(tag) {
  const ct = tag.slice(0, 40);
  const app = "https://apps.apple.com/app/id6766572995?ct=" + encodeURIComponent(ct);
  const referrer = "utm_source=facebook&utm_medium=reel&utm_campaign=" + encodeURIComponent(tag);
  const play = "https://play.google.com/store/apps/details?id=com.julian.namore&referrer=" + encodeURIComponent(referrer);
  return { app, play };
}

async function capture(request, props, key) {
  if (!key || key.indexOf("phc_") !== 0) return;
  const cookie = request.headers.get("cookie") || "";
  const m = cookie.match(/(?:^|;\s*)ph_phc_[^=]+=([^;]+)/);
  let distinct = "anon-" + Date.now();
  try { if (m) distinct = decodeURIComponent(m[1]).slice(0, 200); } catch (e) {}
  const body = JSON.stringify({
    api_key: key,
    event: "store_redirect",
    properties: Object.assign({
      distinct_id: distinct,
      variant: "B",
      $current_url: request.url
    }, props)
  });
  try {
    await fetch(POSTHOG_HOST.replace(/\/$/, "") + "/i/v0/e/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body
    });
  } catch (e) {}
}

function fallbackHtml(urls) {
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Get Namore</title>
<style>
  body { margin:0; background:#F5EFE6; color:#2A2622; font-family:Inter,-apple-system,system-ui,sans-serif; padding:32px 20px; }
  .wrap { max-width:420px; margin:0 auto; }
  h1 { font-family:Fraunces,Georgia,serif; font-weight:400; font-size:34px; letter-spacing:-1px; margin:0 0 12px; }
  p { color:#5A5148; line-height:1.5; }
  a.btn { display:block; text-align:center; background:#1F1B17; color:#FBF7F0; text-decoration:none; border-radius:16px; padding:16px 18px; font-weight:600; margin:10px 0; }
</style>
</head><body>
<div class="wrap">
  <h1>Get Namore</h1>
  <p>The full list is inside the app — swipe it with your partner. Open the store for your phone.</p>
  <a class="btn" href="${urls.app}">Download on the App Store</a>
  <a class="btn" href="${urls.play}">Get it on Google Play</a>
</div>
<script src="/analytics.js" defer></script>
</body></html>`;
}

export async function onRequest(context) {
  const { request, params, env } = context;
  const tag = String(params.tag || "");
  if (!TAG.test(tag)) {
    return new Response("Not found", { status: 404 });
  }
  const key = (env && env.POSTHOG_PROJECT_KEY) || DEFAULT_POSTHOG_KEY;
  const store = storeFor(request.headers.get("user-agent"));
  const urls = storeUrls(tag);
  // Fire the event without holding the redirect: waitUntil keeps it alive after the response.
  context.waitUntil(capture(request, { tag, store, utm_campaign: tag, utm_source: "facebook", utm_medium: "reel" }, key));
  if (store === "app_store") {
    return new Response(null, { status: 302, headers: { Location: urls.app, "cache-control": "no-store" } });
  }
  if (store === "google_play") {
    return new Response(null, { status: 302, headers: { Location: urls.play, "cache-control": "no-store" } });
  }
  return new Response(fallbackHtml(urls), {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }
  });
}
