# namore.app on Cloudflare Pages (since 2026-11-30)

Vercel Hobby paused the whole team on 2026-11-29 after namore.app passed the
free 1M edge requests/month (traffic doubled in November, ~40% bots, and every
/names request was counted twice through the landing → astro proxy). Julian
chose a free move instead of a Vercel Pro subscription.

## What lives where
- **This repo builds the whole site.** The static landing pages from
  `namore-landing` (allowlist from its `.vercelignore`, main @ 7e8e48f) now
  live in `public/`. Change the homepage, legal pages, `llms.txt`, robots,
  `.well-known` etc. **here**, not in `namore-landing`.
- `public/_redirects` – short links (/f/*, /fb*, /r/*, /go, /ig, …) and the
  /join/:code + /auth/callback rewrites. First match wins.
- `public/_headers` – AASA/assetlinks content types, robots + cache headers.
- `functions/` – the only server code: `/go/<tag>` (store redirect + PostHog
  `store_redirect`), `/mcp` (proxy to Supabase namore-mcp), `/card-backdrops/*`
  and `/ig-assets/*` (proxies to the public R2 buckets).
  `public/_routes.json` limits Functions to exactly these paths, so every other
  request is a free static asset (no request limit).
- Apex `namore.app` → `www` is a Cloudflare Redirect Rule on the zone that
  skips `/.well-known/*` (iOS universal links read the AASA on the apex).

## Build settings (Cloudflare Pages, Git integration)
- Build command `npm run build`, output `dist`, Node from `.nvmrc`.
- Env: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (the public anon key is
  enough: RLS exposes `catalog_status=public` names).
- `build.format: 'file'` in `astro.config.mjs` keeps URLs without trailing
  slash (`/names/olivia`). Do not switch back to `directory`.

## Limits to watch
- Free plan: 500 builds/month, **20,000 files per deployment** (~16k names
  today). A failed build never takes the live site down; the last good
  deploy stays.
- Functions: 100k requests/day free (only the four paths above).
- `_redirects`: 2,000 static + 100 dynamic rules.
- Single file max 25 MiB.
