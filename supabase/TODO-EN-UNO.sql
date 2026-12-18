-- Pegá TODO este archivo en Supabase SQL Editor y tocá Run UNA vez.
-- Accumulating job pool: every job any search fetches is stored here, so the
-- pool grows day by day instead of resetting to each board's newest ~100.
-- Run ONCE in Supabase → SQL Editor → New query → paste → Run.

create table if not exists job_pool (
  url          text primary key,
  source       text not null default '',
  title        text not null default '',
  company      text not null default '',
  description  text not null default '',
  location     text not null default '',
  "remoteType" text not null default 'unknown',
  eligibility  text not null default 'unknown',
  "salaryText" text,
  "postedAt"   text,
  "firstSeen"  timestamptz not null default now(),
  "lastSeen"   timestamptz not null default now()
);

create index if not exists job_pool_last_seen on job_pool ("lastSeen" desc);
-- Daily usage counters for the AI endpoints (cost protection).
-- Run ONCE in Supabase → SQL Editor → New query → paste → Run.

create table if not exists usage_daily (
  identity text not null,          -- userId, or 'ip:<address>' for anonymous
  day      date not null,
  kind     text not null,          -- 'match' | 'generate' | 'roles'
  count    integer not null default 0,
  primary key (identity, day, kind)
);
-- Apply queue: jobs the user asked DAMIELI to apply to. A local/remote worker
-- (agent) drains it, fills the no-account form, submits, and writes status back.
-- Run ONCE in Supabase → SQL Editor.

create table if not exists apply_queue (
  id         text primary key,
  "userId"   text not null,
  url        text not null,
  title      text not null default '',
  company    text not null default '',
  platform   text not null default '',
  status     text not null default 'queued',  -- queued|filling|ready_to_submit|applied|failed
  note       text,
  "receiptUrl" text,                            -- screenshot of the submitted form
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create index if not exists apply_queue_user on apply_queue ("userId", "createdAt" desc);
create index if not exists apply_queue_status on apply_queue (status);
