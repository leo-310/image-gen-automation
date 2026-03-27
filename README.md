# Image Automation Workbench

Single-user image generation productivity app that automates:

1. vague prompt + image references -> OpenAI detailed prompt
2. detailed prompt + references -> Gemini image generation
3. parallel execution with queueing, retries, and spend guards

## What Is Implemented

- Next.js TypeScript app with operator-focused UI
- Framework template management
- Settings for API keys and spend caps (encrypted at rest)
- Job submission with:
  - vague prompt
  - upload references
  - URL references
  - reference role assignment
  - batch size and mode (auto vs approval)
- Job lifecycle APIs: create, read, approve, retry, cancel
- BullMQ queue integration for parallel jobs (target concurrency = 10)
- OpenAI prompt-expansion integration
- Gemini generation integration
- Supabase storage integration for references + outputs
- 30-day retention cleanup script
- Supabase SQL schema

## Project Structure

- `app/` Next.js UI and API routes
- `components/` reusable UI blocks
- `lib/` queue, providers, job processing, crypto, config
- `worker/` background queue processor
- `scripts/` maintenance utilities
- `supabase/schema.sql` DB schema

## Prerequisites

- Node.js 20+
- npm 10+
- Supabase project (database + storage)
- Upstash Redis (or any Redis compatible with BullMQ)
- OpenAI API key
- Gemini API key

## Setup

1. Copy env file:

```bash
cp .env.example .env.local
```

2. Fill `.env.local`.

3. Apply database schema in Supabase SQL editor:
   - run `supabase/schema.sql`

4. Create storage buckets in Supabase:
   - `references` (private recommended)
   - `generated` (private recommended)

5. Install dependencies:

```bash
npm install
```

6. Run app:

```bash
npm run dev
```

7. Run worker in a second terminal:

```bash
npm run worker
```

8. Optional retention cron:

```bash
npm run retention
```

## Docker (Local)

Run app + worker + Redis:

```bash
docker compose up --build
```

## One-Click Deploy Files

- Vercel web + cron: `vercel.json`
- Render web + worker blueprint: `render.yaml`
- Railway service configs:
  - `railway.web.json`
  - `railway.worker.json`

## API Endpoints

- `GET /api/frameworks`
- `POST /api/frameworks`
- `PUT /api/frameworks/:id`
- `GET /api/settings`
- `PUT /api/settings`
- `GET /api/jobs`
- `POST /api/jobs`
- `GET /api/jobs/:id`
- `POST /api/jobs/:id/approve`
- `POST /api/jobs/:id/retry`
- `POST /api/jobs/:id/cancel`
- `POST /api/media/upload-url`
- `GET /api/jobs/stream`

## Notes

- Jobs run inline by default. Set `ENABLE_DISTRIBUTED_QUEUE=true` with `REDIS_URL` only when a worker process is running.
- OpenAI/Gemini response formats may evolve; adapters are isolated in:
  - `lib/providers/openai.ts`
  - `lib/providers/gemini.ts`
- Keep API keys in Settings page after boot. They are encrypted before DB storage.
