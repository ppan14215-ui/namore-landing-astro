# Growth: SEO, GEO and organic discovery (progress log)

Owner: Claude (mandate from Julian, 12 Dec 2026). Newest first. Each entry: what shipped, where, how to check.

## 2026-12-24
- **Name pages run by themselves:** new names in the app get a page, a sitemap entry with the real date (`sitemap-new.xml`) and an IndexNow report without anybody doing anything. How it works: CLOUDFLARE-PAGES.md, "Name pages".
- The 20,000-file cap no longer limits the catalogue (less known name pages are packed; same address, same HTML), so the internal-link test is not affected.
- Sitemaps no longer claim "changed today" for every page. `sitemap-top.xml` now holds all top names: the old query paged without a fixed order, so some rows came twice and others were skipped.

## 2026-12-13
- **Shipped (PR #24):** shortlist ranker for two, EN `/tools/baby-name-ranker`, DE `/de/tools/babynamen-ranking`; guides `/blog/how-to-agree-on-a-baby-name`, `/de/blog/babynamen-einigen`. hreflang pairs, sitemap-blog now includes `tools/`, footer + cluster links, llms.txt.
- Events (PostHog, counts only): `tool_started`, `tool_step` (`partner1_done`, `partner2_started`), `tool_completed` (`agreement_pct`, `n_names`), `tool_example_used`. Store clicks from the tool carry `utm_campaign=shortlist_ranker` and `data-cta-location=tool_shortlist_ranker`.
- Baseline written: GEO_BASELINE.md, SEO_AUDIT.md, KEYWORD_MAP.csv, COMPETITOR_ANALYSIS.md, CONTENT_STRATEGY.md, IMPLEMENTATION_BACKLOG.md, EXPERIMENT_LOG.md.

## Not done by this workstream (handled elsewhere)
- Cloudflare AI-crawler setting for OpenAI bots, IndexNow ping for PR #23, Play store text publish: old thread "SEO und KI-Sichtbarkeit".
- Julian's weekly ChatGPT benchmark (35 fixed + 5 rotating queries, Fridays): his automation, not duplicated here.
