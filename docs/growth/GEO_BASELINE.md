# GEO / organic baseline

Rule: every number has source, window and method. Nothing here is a Google ranking unless it says GSC.

## Website sessions by channel (PostHog project 174924, `sessions` table, entry URL on namore.app, NOT bot-filtered)
Query run 2026-12-13. Weeks start Monday.

| Week | Organic Search | Direct | Referral | Organic Social | ChatGPT (referrer or utm) |
|---|---|---|---|---|---|
| 19 Oct | 215 | 634 | 47 | 299 | 41 |
| 26 Oct | 216 | 523 | 27 | 339 | 26 |
| 2 Nov | 319 | 547 | 67 | 622 | 24 |
| 9 Nov | 392 | 770 | 81 | 1,369 | 26 |
| 16 Nov | 647 | 577 | 115 | 779 | 19 |
| 23 Nov | 718 | 1,228 | 155 | 348 | 10 |
| 30 Nov | 926 | 890 | 253 | 232 | <5 |
| 7 Dec | 1,211 | 1,889 | 299 | 239 | 6 |

Reading: Google sessions grew ~5.6x in 7 weeks (name pages + hubs). ChatGPT referrals collapsed from ~25-40/week to single digits since late November (see memory note ki-sichtbarkeit-2026-12-12; Cloudflare move 30 Nov is a suspect, unverified). Direct is inflated by bots (spikes on /names with one pageview).

## Search Console (property https://www.namore.app/, from handoff 8 Dec)
1-7 Dec vs 24-30 Nov: clicks 1,009 vs 688, impressions 383K vs 272K, CTR 0.26% vs 0.25%, avg position 10.4. Next read: 20 Dec (handoff seo.md).

## Julian's ChatGPT web benchmark (12 Dec, his own run)
30 queries x top 8: visible 9/30, top 3 2/30, #1 1/30; App Store result 7/30, website 2/30, Play 0/30. Five German "Wie finde ich den Namen ..." queries: 0/5.

## Web SERP spot checks (Firecrawl search, 12-13 Dec, US/DE, top 10)
| Query | Namore | Who ranks |
|---|---|---|
| we can't agree on a baby name | no | reddit r/Mommit, BabyCenter, SheKnows, Mumsnet, Quora, Bounty, whattoexpect forum |
| how to narrow down baby name list with partner | no | reddit r/namenerds, nameberry forum, Quora, babycenter.ca, OhioHealth, babynametogether.com (#9), NPR |
| Wir können uns nicht auf einen Babynamen einigen | no | reddit r/schwanger, hipp forum, fr.de, urbia, anwaltonline, rund-ums-baby, momcozy, familienleben.ch |
| Wie finden wir den richtigen Namen für unser Kind | no | rossmann Namensgenerator, reddit, babelli generator, dm Ratgeber, hans-natur, bebafamily tool, familienleben test, familie.de quiz |
| best baby name app for couples (EN), beste Babynamen App für Paare (DE), FR | no | from 12 Dec check (memory) |
| ES equivalent | #6 namore.app/es | from 12 Dec check |

Pattern: decision/conflict queries are served by forums (no product, no method); German discovery queries by retailer **tools** (generators, quizzes). Both are open for a genuinely useful tool.

## Planned repeatable GEO benchmark (no new recurring cost)
- Use Julian's existing Friday ChatGPT run as the ChatGPT web source of truth.
- Add, monthly and manually in Julian's Chrome (free tiers, no API spend): Perplexity, Gemini, Claude with the same 10 informational prompts (5 EN, 5 DE) from KEYWORD_MAP.csv `geo_prompt=yes`, fresh chat, no brand words, record mention / recommended / position / cited URL.
- API-based automation across vendors would add recurring cost: needs Julian's go first.
