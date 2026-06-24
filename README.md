# ai-visibility-engine

Finds freshly-launched websites, proves they're invisible to AI search
(ChatGPT, Perplexity, Google AI), and ranks the worst offenders as paying
prospects for the **AI Visibility Fix** service.

Two stages, cheap-before-expensive (see `CLAUDE.md`):

- **Stage 1 — Harvester** (this repo, P0): source warm launch feeds → ~12 fast
  HTTP checks → score 0–100 → report worst-first → optionally persist.
- **Stage 2 — Visibility Proof** (P1, not built yet): run the prospect's
  category query through an AI and capture the omission.

## Quick start

```bash
npm install
npm run harvest          # DRY_RUN=true → prints the HARVEST REPORT, no DB needed
```

Expected output:

```
HARVEST REPORT <date>
Sourced:  N launches  (show_hn x, reddit_saas y, ...)
Scored:   M reachable   (D dead/unreachable)
Hot:      K prospects (score <= 55)

Top 10 worst-first:  product | site | score | region
...
```

Add `--verbose` for a per-check breakdown of the hottest prospect.

## How scoring works

Each reachable site is scored 0–100 on 12 agent-readiness checks
(`src/scorer.js`, weights in `CHECK_POINTS`). **Lower score = hotter lead**
(more broken = more to fix = stronger pitch). Sites that don't return HTTP 200
are marked `dead` and skipped. The full pass/fail breakdown is stored per
prospect in `checks`.

## Persisting to Supabase

```bash
# 1. create the table
#    run schema.sql in the Supabase SQL editor
# 2. set secrets (never commit these)
cp .env.example .env   # fill in SUPABASE_URL + SUPABASE_SERVICE_KEY
# 3. run live — upserts on site_url, no duplicates on re-run
npm run harvest:live
```

## Config

`config.json` (env vars override; see `.env.example`):

| key | default | meaning |
|-----|---------|---------|
| `TARGET_SEGMENT` | `saas` | `saas` or `dtc` — sets segment inference / query template |
| `TARGET_REGIONS` | `US,DE,GB,EU` | regions to bias toward (human filters on these) |
| `MAX_LEADS_PER_RUN` | `100` | cap on sites scored per run |
| `SCORE_THRESHOLD` | `55` | `score <= THRESHOLD` counts as a Hot prospect |
| `DRY_RUN` | `true` | `true` = console only, no DB |

## Tests

```bash
npm test   # spins up localhost fixture sites, verifies scoring + worst-first ordering
```

## Network requirement

The harvester fetches **public** feeds and then fetches each founder's site
directly. It needs outbound HTTPS to:

- `hn.algolia.com` (Show HN feed)
- `www.reddit.com` (subreddit JSON feeds)
- arbitrary founder domains (to score them)

In a restricted-egress environment these hosts must be allow-listed, or the
harvester will source 0 launches. The pipeline logic is covered by `npm test`,
which runs entirely against localhost.

## Guardrails

Public APIs / public JSON only. No Google scraping, no login-walled data.
Descriptive User-Agent, bounded concurrency, one polite pass per site. Real
outputs only — a site that can't be fetched is marked `dead`, never scored.
