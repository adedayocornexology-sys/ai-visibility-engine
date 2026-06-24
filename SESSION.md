# SESSION.md — read this first

> Handoff note. Last updated 2026-06-24. Read this, then `CLAUDE.md` for the full spec.

## What this project is
**AI Visibility Prospecting Engine** — sources freshly-launched sites, scores them on
AI-readability (0–100), and ranks the worst as paying prospects for the **AI Visibility
Fix** service ($350–500 one-time). Full spec in `CLAUDE.md`.

## Current state (works — tested 2026-06-24)
- Full engine merged into `main` (was on branch `claude/focused-euler-4atkyg`, PR #1).
- Ran in `DRY_RUN=true` and it WORKS. Real output:
  - Sourced 96 launches (all Show HN — Reddit returned nothing, likely IP rate-limit).
  - 41 reachable, 7 dead.
  - **18 hot prospects** (score <= 55). Worst: `bitvanes.com` (14), `hnhiring…` (20).
- Nothing persisted yet — DRY_RUN only, no DB wired.

## How to run it
```bash
npm run harvest          # DRY_RUN=true → prints HARVEST REPORT, no DB needed
```
**Windows env quirk:** bare `node`/`npm` hang in this shell. Call Node by full path:
`& "C:\Program Files\nodejs\node.exe" src/harvest.js`

## Next steps (not yet done — priority order)
1. **Deploy to Railway** with a daily cron so lead-gen runs hands-off (CLAUDE.md was
   written for Railway). This is the big unlock — do it in a focused sitting.
2. **Wire Supabase persistence** (`DRY_RUN=false`): create the `prospects` table from
   `schema.sql`, set `SUPABASE_URL` + `SUPABASE_SERVICE_KEY`, re-run to persist + dedupe.
3. **Scorecard breakdown** — surface which of the 12 checks each hot prospect failed
   (that breakdown IS the proof shown to a client).
4. Stage 2 / outreach drafting — P1, only after the above. See CLAUDE.md §9–10.

## How to continue on phone
Open **claude.ai/code** → this repo (`ai-visibility-engine`). It reads CLAUDE.md +
this file and picks up where we left off.
