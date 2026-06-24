-- Supabase schema for the AI Visibility Prospecting Engine (CLAUDE.md §7).
-- Run in the Supabase SQL editor before using DRY_RUN=false.

create table if not exists prospects (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz default now(),
  source           text,        -- 'show_hn' | 'reddit_saas' | ...
  source_url       text,        -- the launch post
  founder_handle   text,
  product_name     text,
  site_url         text unique, -- upsert key
  region           text,        -- inferred (US/DE/GB/EU/...)
  segment          text,        -- 'saas' | 'dtc' | 'other'
  score            int,         -- 0-100, lower = hotter lead
  checks           jsonb,       -- per-check pass/fail breakdown
  visibility_proof jsonb,       -- Stage 2: AI omission capture
  status           text default 'new',  -- new|scored|proofed|contacted|won|dead
  contacted_at     timestamptz
);

-- Worst-first lookups.
create index if not exists prospects_score_idx on prospects (score asc);
create index if not exists prospects_region_idx on prospects (region);

-- RLS on; service key (server-side only) bypasses it. No public/anon access.
alter table prospects enable row level security;
