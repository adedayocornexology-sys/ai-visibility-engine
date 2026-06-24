# CLAUDE.md — AI Visibility Prospecting Engine

> **Mission:** Find freshly-launched websites, prove they're invisible to AI search
> (ChatGPT, Perplexity, Google AI), and rank the worst offenders as paying prospects
> for the **AI Visibility Fix** service.
>
> Built **Human-Led, Agent-Accelerated (HLAA)**. You (Claude Code) build and run the
> engine; the human reviews outputs and sends outreach. No grey-area scraping, ever.

---

## 1. What we sell (read this first — it shapes every output)

**Offer:** *AI Visibility Fix* — "I make your site readable and recommendable by
ChatGPT, Perplexity, and Google's AI, so you stop losing buyers to competitors who
show up first."

- **Price:** $350–500 one-time, payout via **Payoneer**.
- **Buyer:** solo / small founder who just launched, in a category where
  *"what's the best X for Y"* is a real buying question.
- **Deliverable:** the technical fixes **+ a before/after screenshot** of an AI tool
  answering their category query — proof they now appear. That screenshot is the
  conversion weapon and the shareable proof-of-work.

**The wound we sell to is present-tense:** not "agents can't read you someday," but
"AI is recommending your competitor *today*." Every output should move toward
producing or supporting that proof.

---

## 2. Today's objective (P0 — Definition of Done)

A single command sources real launches, scores them, and prints:

```
HARVEST REPORT <date>
Sourced:  N launches  (Show HN x, Reddit y)
Scored:   M reachable
Hot:      K prospects (score <= THRESHOLD)
Top 10 worst-first:  product | site | score | region
```

**The test passes when K is a real number on real sites you can read.** That answers
the human's question: *"how many prospects will it deliver?"*

Must run **today** with zero infra: support `DRY_RUN=true` to print the report to
console **without** needing Supabase wired. DB persistence comes right after.

---

## 3. Architecture — two stages, cheap before expensive

This is a hard rule. Never run the expensive stage on everything.

- **Stage 1 — Harvester (cheap, runs on everything):** source → ~12 fast HTTP checks →
  score 0–100 → store. Milliseconds per site. **This is all P0 needs today.**
- **Stage 2 — Scout / Visibility Proof (expensive, survivors only):** for prospects
  that already scored badly in a target region, run their category query through an
  AI and capture the omission. Optional geo-emulation (Chrome DevTools for agents) to
  test load/localization from the buyer's region. **P1 — not required for today's count.**

Rule: Stage 2 only ever touches sites Stage 1 already flagged. Never the full feed.

---

## 4. P0 build order (do these, in this order, today)

1. **Sourcer** — pull recent launches from warm feeds (Section 5).
2. **Extractor** — resolve each launch to the founder's actual `site_url` + handle.
3. **Scorer** — run the scorecard (Section 6), return score + per-check breakdown.
4. **Reporter** — print the HARVEST REPORT (Section 2). Works in `DRY_RUN`.
5. **Store** — upsert into Supabase `prospects` (Section 7) when `DRY_RUN=false`.

Stop after step 5 and **checkpoint with the human**. Do not build outreach or Stage 2
in the same session.

---

## 5. Sources (warm feeds only — people who raised their own hand)

Use **public APIs / public JSON only**. No Google scraping. No login-walled data.

- **Hacker News — Show HN** (free, no key):
  `http://hn.algolia.com/api/v1/search_by_date?tags=show_hn&hitsPerPage=100`
  Use fields: `title`, `url`, `author`, `objectID`, `created_at`.
  The `url` field is usually the founder's site directly.
- **Reddit** (public JSON, requires a descriptive `User-Agent`):
  `https://www.reddit.com/r/SaaS/new.json?limit=50`,
  also `r/SideProject`, `r/roastmystartup`, `r/startups`.
  Extract the first external link from `selftext`/`url`.
- **Product Hunt** — GraphQL API, needs an OAuth token. **Defer to P2.** Note it,
  don't block on it.

Bias sourcing toward the configured `TARGET_REGIONS` and `TARGET_SEGMENT`, but do it by
**filtering the warm feed**, not by building regional scrapers (Enrich-first — see §8).

---

## 6. The Scorecard — 12 checks, worst-first

Score = agent-readiness, **0–100, higher = more ready**. **Lower score = better lead**
(more broken = more to fix = stronger pitch). Rank prospects **ascending** (worst first).

Gate: if the site doesn't return HTTP 200, mark `status='dead'` and skip — can't pitch
a dead URL on this offer.

| # | Check | Pass condition | Pts |
|---|-------|----------------|-----|
| 1 | `<title>` | present, non-empty, descriptive | 8 |
| 2 | Meta description | present | 8 |
| 3 | Open Graph tags | `og:title` + `og:description` present | 8 |
| 4 | **JSON-LD structured data** | ≥1 `application/ld+json` block | 12 |
| 5 | `<h1>` | exactly one, meaningful | 6 |
| 6 | Semantic HTML | has `<main>`/`<article>`/`<nav>`/`<header>` | 8 |
| 7 | Form labels | every `<input>` has an associated `<label>` (skip if no forms → full pts) | 6 |
| 8 | `sitemap.xml` | reachable | 8 |
| 9 | `robots.txt` | exists | 4 |
| 10 | **robots allows AI bots** | does NOT `Disallow` GPTBot / ClaudeBot / PerplexityBot / Google-Extended | 12 |
| 11 | **`/llms.txt`** | reachable | 10 |
| 12 | **`/agents.json`** | reachable | 10 |

Store every check's pass/fail in `checks` (jsonb) — the breakdown *is* the scorecard
the human shows the client. **Bolded checks** carry the most weight because they map
most directly to AI readability.

**Environment note:** checks 9–12 + reachability are simple file/header fetches and run
anywhere. Checks 1–7 need raw HTML — fetch the page body directly (not a
markdown-stripped version) so structured data and tags are actually visible. On Railway
the network is open; rely on that for the full run.

---

## 7. Data model — Supabase `prospects`

```sql
create table if not exists prospects (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz default now(),
  source          text,        -- 'show_hn' | 'reddit_saas' | ...
  source_url      text,        -- the launch post
  founder_handle  text,
  product_name    text,
  site_url        text unique,
  region          text,        -- inferred (US/DE/GB/...)
  segment         text,        -- 'saas' | 'dtc' | 'other'
  score           int,         -- 0-100, lower = hotter lead
  checks          jsonb,       -- per-check pass/fail breakdown
  visibility_proof jsonb,      -- Stage 2: AI omission capture
  status          text default 'new',  -- new|scored|proofed|contacted|won|dead
  contacted_at    timestamptz
);
```

Upsert on `site_url` so re-runs don't duplicate. RLS on, service key server-side only.

---

## 8. Region enrichment (Enrich-first — decided, do not relitigate)

Warm feeds are already global and already in English. Reach US/DE/EU founders by
**filtering the harvest**, not by building country scrapers. Infer `region` from: HN
profile, site TLD, language, stated location. Tag it; let the human filter.

Build a dedicated regional source **only after** one closed deal points to a specific
hot market. Until then: enrich, don't discover.

---

## 9. Stage 2 — Visibility Proof (P1, survivors only)

For top worst-first prospects in target region:

1. Build the category query from the product: `"best {category} for {use_case}"`.
2. Run it through an AI (Claude API, or Perplexity if available). Capture the answer.
3. If the prospect is **omitted** and a **competitor appears**, store that as
   `visibility_proof` — this is the money shot for outreach.
4. (Optional) Chrome DevTools for agents: emulate the buyer's region/device to also
   capture load speed / localization failures.

Only screen prospects whose category AI *actually answers* — if the whole category is
invisible, the wound is soft; skip.

---

## 10. Outreach (P1 — human sends, you draft)

Hook template (leads with their pain, asks for a tiny yes):

> Hey {name} — congrats on launching {product}. Out of curiosity I asked Perplexity
> *"best {category} for {use_case}"* and you weren't in the answer — {competitor} was.
> There's a specific reason AI tools can't "see" you yet. Want the 2-min breakdown?

You draft; the human reviews and sends. **Never auto-send in v1.**

---

## 11. Config

`config.json` (or env):

```json
{
  "TARGET_SEGMENT": "saas",          // or "dtc" — sets category-query template
  "TARGET_REGIONS": ["US","DE","GB","EU"],
  "MAX_LEADS_PER_RUN": 100,
  "SCORE_THRESHOLD": 55,             // <= THRESHOLD counts as "hot"
  "DRY_RUN": true                    // true = console only, no DB
}
```

Secrets (env, never committed): `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`,
`ANTHROPIC_API_KEY`.

> **Open config decision for the human:** first batch — **DTC/e-commerce** (pain = lost
> sales, most visceral) or **SaaS** (buyers who grasp it faster)? Default is `saas`.
> Flip `TARGET_SEGMENT` to switch. This is the one choice worth making before the run.

---

## 12. Run & expected output

```bash
npm install
npm run harvest          # DRY_RUN=true → prints HARVEST REPORT, no DB needed
```

Expected: the report from §2 with a real **Hot prospect count** and a worst-first top
10 on real, current sites. That number is the test result.

Then wire Supabase, set `DRY_RUN=false`, re-run to persist.

---

## 13. Guardrails (non-negotiable)

- Public APIs / public JSON only. **No Google scraping. No login-walled data.**
- Descriptive `User-Agent`; rate-limit (cap concurrency, one polite pass per site).
- Store only public, business-level info (public handle, public site). No personal-data
  harvesting.
- **Real outputs only.** If a site can't be fetched, mark it `dead` — never invent a
  score. No inspection theater.

---

## 14. Verification Contract (run before declaring done)

- [ ] DoD (§2) stated and met — report prints a real Hot count.
- [ ] Scores come from real fetched sites, not fabricated.
- [ ] Worst-first ordering is correct (ascending score).
- [ ] `DRY_RUN` works with zero infra; DB path works when enabled.
- [ ] Fresh-eyes pass: pick one "hot" prospect, manually confirm the failed checks are
      actually missing on the live site.
- [ ] Checkpoint with human before building Stage 2 or outreach.

---

## 15. Out of scope for v1 (keep it narrow on purpose)

Outreach auto-sending · customer-facing report rendering · Lighthouse performance ·
Product Hunt source (needs token) · Chrome DevTools geo-emulation · the brokerage /
intermediary model (v1 = you are the **vendor**, not a marketplace).

---

*One job for today: source → score → store → print the count. Everything else waits.*
