# Implementation backlog (ranked)

Score = evidence x unique value x conversion closeness / effort. Status as of 13 Dec 2026.

| # | Item | Why | Effort | Status |
|---|---|---|---|---|
| B1 | Shortlist ranker for two EN/DE + "can't agree" guides | forums-only SERPs, core USP | M | PR #24, waiting merge |
| B2 | Similar names v2 on name pages: groups "Sounds like", "Also <origin>", "Same feel, different roots", "Other spellings", each with its reason | 18.6k pages get better internal links + "names like X" intent, no new files | S | in PR #24 (logic tested on synthetic set; real-data check after deploy) |
| B3 | Baby name style quiz EN/DE (pick between real names, result = style + 10 names from catalogue) | DE discovery SERPs are quizzes/generators | M | planned |
| B4 | Surname fit check EN/DE (syllables, ending/initial clash, alliteration, length rhythm; explains the rules) | "passt zum Nachnamen" + Julian's 5th query | M | planned |
| B5 | Guide "How to choose a baby name" EN/DE linking B3/B4/B1 | general discovery queries 0/5 | S | planned |
| B6 | Sibling name ideas (reuse B2 similarity with style match, different first letter) | sibling cluster | S after B2 | planned |
| B7 | Align free-tier wording across site/llms.txt/stores with app code | consistent facts for AI answers | XS | open |
| B8 | Monthly manual GEO check in Julian's Chrome (Perplexity, Gemini, Claude), 10 prompts | measurement without API cost | S | planned |
| B9 | GSC read 20 Dec incl. new URLs | measurement | XS | planned |
| B10 | International name finder | multilingual families | M | later |
| B11 | Couples generator (two taste profiles -> overlap) | strong USP but close to the app itself; may cannibalise app | M | later, decide |
| B12 | Outreach to listicles/editors with the ranker as hook | citations; needs Julian's go (external mail) | S | needs go |
| B13 | Original research from aggregated swipe data | citable data; privacy review + Julian's go | L | needs go |
