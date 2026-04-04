# Deployment Runbook (Low-Ops)

## 1) Managed services

1. Create a Supabase project.
2. In Supabase SQL editor, run `supabase/schema.sql`.
3. For existing projects with production data, also run `supabase/performance-hotfix.sql` once.
4. Create buckets:
   - `references` (private)
   - `generated` (private)
5. Create an Upstash Redis database and copy the Redis URL.

## 2) Keys

Collect:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `REDIS_URL`
- `OPENAI_API_KEY`
- `GEMINI_API_KEY`
- one random strong `APP_MASTER_SECRET`

## 3) Vercel app service

1. Push this repo to GitHub.
2. Import repo into Vercel.
3. Set all env vars from `.env.example`.
4. Deploy.

Use `vercel.json` to schedule retention cron via `/api/cron/retention`.

## 4) Worker service

Use Railway/Render/Fly (one background service):

1. Same repo.
2. Install command: `npm install`.
3. Start command: `npm run worker`.
4. Set same env vars as app.

Render one-click can be done with `render.yaml` (web + worker).

## 5) Retention cron

Create a daily scheduled job in worker platform:

- Command: `npm run retention`

Alternative: use Vercel cron (`vercel.json`) with `CRON_SECRET`.

## 6) Smoke test

1. Open app.
2. Save OpenAI/Gemini keys in Settings.
3. Create a framework template.
4. Submit 2-3 jobs with references.
5. Verify statuses progress to `completed`.
6. Verify generated images appear and open.

## Railway

Create two services from same repo:

1. Web service using `railway.web.json`.
2. Worker service using `railway.worker.json`.
