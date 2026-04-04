create extension if not exists "pgcrypto";

create table if not exists framework_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  template_json jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists app_settings (
  id int primary key default 1,
  openai_api_key_enc text,
  gemini_api_key_enc text,
  daily_cap_usd numeric(10,4) not null default 25,
  batch_cap_usd numeric(10,4) not null default 5,
  soft_threshold_percent numeric(5,2) not null default 80,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint app_settings_singleton check (id = 1)
);

insert into app_settings (id) values (1) on conflict (id) do nothing;

create table if not exists generation_jobs (
  id uuid primary key default gen_random_uuid(),
  vague_prompt text not null,
  framework_id uuid references framework_templates(id) on delete set null,
  mode text not null check (mode in ('auto', 'approval')),
  variant_index int not null default 1,
  status text not null check (status in (
    'queued',
    'processing_prompt',
    'awaiting_approval',
    'generating_image',
    'completed',
    'failed',
    'canceled'
  )),
  detailed_prompt text,
  negative_prompt text,
  generation_params jsonb,
  error_message text,
  estimated_cost_usd numeric(10,4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_generation_jobs_created_at_desc on generation_jobs(created_at desc);
create index if not exists idx_generation_jobs_updated_at_desc on generation_jobs(updated_at desc);
create index if not exists idx_generation_jobs_status_updated_at_desc on generation_jobs(status, updated_at desc);

create table if not exists job_reference_images (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references generation_jobs(id) on delete cascade,
  source_type text not null check (source_type in ('upload', 'url')),
  source_path text not null,
  source_url text,
  role text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_job_reference_images_job_id on job_reference_images(job_id);
create index if not exists idx_job_reference_images_job_id_sort_order on job_reference_images(job_id, sort_order);

create table if not exists generated_assets (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references generation_jobs(id) on delete cascade,
  storage_path text not null,
  public_url text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_generated_assets_job_id on generated_assets(job_id);

create table if not exists spend_ledger (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references generation_jobs(id) on delete set null,
  provider text not null,
  amount_usd numeric(10,4) not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_spend_ledger_created_at_desc on spend_ledger(created_at desc);

create table if not exists job_events (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references generation_jobs(id) on delete cascade,
  event_type text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_job_events_job_id on job_events(job_id);
create index if not exists idx_job_events_job_id_created_at on job_events(job_id, created_at);
