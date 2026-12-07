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
