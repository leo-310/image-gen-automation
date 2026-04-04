-- Run this once in the Supabase SQL editor for existing projects.
-- It adds indexes for the current read/write patterns that were causing unnecessary disk IO.

create index concurrently if not exists idx_generation_jobs_updated_at_desc
  on public.generation_jobs(updated_at desc);

create index concurrently if not exists idx_generation_jobs_status_updated_at_desc
  on public.generation_jobs(status, updated_at desc);

create index concurrently if not exists idx_spend_ledger_created_at_desc
  on public.spend_ledger(created_at desc);

create index concurrently if not exists idx_job_events_job_id_created_at
  on public.job_events(job_id, created_at);
