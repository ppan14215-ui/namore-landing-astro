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
  Since 24 Dec 2026 also `/names/*` (see "Name pages" below) and `/api/*`.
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

## Name pages: automatic since 24 Dec 2026
Nobody has to do anything when names are added to the app.

1. `.github/workflows/name-pages.yml` asks `/api/names-status` every two hours
   whether the database and the website have the same number of names. If not, it
   commits `src/data/names-stamp.json` to `main`, and Cloudflare rebuilds the site.
   Once a night it rebuilds in any case, so corrected texts go online too. GitHub
   starts timed runs late and leaves some out, so a two-hourly run also rebuilds
   when the last rebuild is over 26 hours old.
2. The build renders one page per public name, as before. `scripts/name-additions.mjs`
   compares it with the live site and dates every new page. New names go into
   `sitemap-new.xml` (45 days, real `lastmod`), which `sitemap-index.xml` lists.
3. `scripts/pack-names.mjs` keeps the 12,000 best-known name pages as files and
   moves the rest into at most 1,024 pack files. `functions/names/[slug].js` serves
   a packed page under its normal address, byte for byte the same HTML.
4. The workflow waits until the rebuild is online, opens the new pages, and reports
   them to IndexNow (Bing and others). Google has no such call for normal pages; it
   finds them through `sitemap-new.xml` and the A-Z lists, in its own time.

Safety: if more than 1 % of the names disappear at once, nothing is rebuilt and the
run fails (run it by hand with `force` if that was intended). The build itself checks
the same against the live site, so a normal push cannot remove them either. New names
trigger a rebuild at most every four hours, plus the one at night, and a failed one is
repeated at night or after 20 hours at the earliest, so the 500 builds a month and the database traffic (about
18 MB per build) stay under control. The stamp commits land on `main`: run `git pull`
before you push. By hand: Actions > "Name pages" > Run workflow.

Branch previews fail unless the Preview environment also has the database key: the
build then reads 0 names and stops on purpose. To try something on a branch, build
from sample data (`USE_MOCK_DATA=1`).

## Limits to watch
- Free plan: 500 builds/month, **20 minutes per build**, **20,000 files per
  deployment** (the pack step stops the build at 19,500). A failed build never takes
  the live site down; the last good deploy stays.
- Build time: with 21,882 names Cloudflare took 12 to 13 minutes (25 Dec 2026,
  commits d632d6a and f4bdbfd, start of the build to the finished check). In a
  profile on a Mac, choosing the similar names was 86 % of the build. Since
  `src/lib/name-neighbours.mjs` the same build takes 20 seconds there instead of
  3.5 minutes, and 45 seconds with 40,000 names (partly invented test data).
  Anything that compares every name with every other name belongs in that file,
  not in a page; run `npm test` after a change to it.
- Functions: 100k requests/day free, and every `/names/<name>` view counts. If
  that runs out, Pages can still serve the 12,000 unpacked names, provided the project
  is set to "Fail open" (Settings > Runtime). Workers Paid ($5/month) removes the cap.
- `_redirects`: 2,000 static + 100 dynamic rules.
- Single file max 25 MiB.
