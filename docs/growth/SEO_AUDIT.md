# SEO + GEO audit (13 Dec 2026)

Scope: namore-landing-astro (whole site since the Cloudflare move 30 Nov). Checked in the repo and, where marked, live.

## Architecture
- Astro 4 static build, `build.format: 'file'` (no trailing slash). Cloudflare Pages auto-deploys `main` (~20 min). Build reads `public.names` with the server key set in Cloudflare; fails under 1,000 names.
- _Solved 24 Dec 2026, see CLOUDFLARE-PAGES.md "Name pages":_ **20,000-file limit per deployment** (Cloudflare Pages free). ~18.6k name pages + hubs + ~250 public files sit close to it. Consequence: new value must come from few pages or client-side tools, not new programmatic page sets. Any programmatic collection needs a file budget first (see backlog).
- Server code only in `functions/` (/go, /mcp, R2 proxies). Everything else is static HTML: fully crawlable without JS. Tools hydrate client-side but their explanations, FAQ and headings are in the HTML.

## Indexing + sitemaps
- robots.txt allows all, declares `sitemap.xml` (marketing) and `sitemap-index.xml`.
- `sitemap-index.xml` runs in crawl-budget mode: advertises `sitemap-top.xml` (top names + hubs) and `sitemap-blog.xml` (blog, de/blog, fr/blog, de/vornamen, now tools + de/tools). Full catalogue chunks are written but not submitted (`FULL_CATALOG_SITEMAP=1` to change).
- GSC (8 Dec handoff): 17.3K indexed, 3.36K not; 404s = removed catalogue names (correct).

## On-page
- Name pages: meaning-first titles (since 6 Dec), BreadcrumbList + DefinedTerm JSON-LD, 5 related names (origin/gender/trend/tag overlap), up-links to origin + letter hubs, swipe deck, store CTA with utm_content=slug.
- Blog: Article + FAQPage JSON-LD, disclosure blocks, quoted competitor claims with dates. hreflang only on the comparison hubs and the new growth pages.
- Gap: no content for informational parent questions before PR #24 (all blog pages are app-discovery or comparisons).
- Gap: related names ignore sound (phonetic_key, syllables) and popularity band; "similar names" intent ("names like Olivia") is only weakly served.

## AI crawlers + GEO
- llms.txt is detailed, dated and versioned (12 Dec). /ai page and /mcp exist.
- Cloudflare AI Crawl Control (Julian screenshots 12 Dec): Anthropic, Perplexity, Google, Amazon crawling; OpenAI status open, handled in old thread.
- Documented (checked 13 Dec 2026):
  - Google: "Google's Guide to Optimizing for Generative AI Features" (developers.google.com/search/docs/fundamentals/ai-optimization-guide, replaced "AI features and your website"): normal SEO best practice applies; unique valuable content, clean technical structure; explicitly calls special AI markup and content chunking myths; measure in Search Console.
  - OpenAI (developers.openai.com/api/docs/bots): OAI-SearchBot decides inclusion in ChatGPT search answers (allow it in robots.txt and its IP ranges); GPTBot = training only; ChatGPT-User = user-triggered fetches, not used to decide search inclusion.
- Speculative: llms.txt (community proposal, no documented ranking effect), "AI-optimized" chunking, prompt-style text. We keep llms.txt as a cheap, dated fact sheet only.
- Implication: blocking OAI-SearchBot at Cloudflare would remove namore.app from ChatGPT search answers; that check is with Julian in the old thread.

## Consistency issues found
- Store texts said 15,000+/16,700+ names (fixed on web + Play submitted 12 Dec; iOS with 1.0.18).
- Free tier wording differs: ConsensusCta says "100 swipes a day each", llms.txt says "100 swipes per partner, then free refills". Check app code and align (backlog B7).

## Measurement
- PostHog via /analytics.js on every page: landing_view, $pageview, store_click (+ attribution), data-cta-location on store buttons. New tool events from PR #24. iOS installs are not attributable to web pages; Android via Play referrer.
