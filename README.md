# Image Automation Workbench

Image generation workflow app with:

1. vague prompt + references -> OpenAI prompt expansion
2. expanded prompt + references -> Gemini image generation
3. Notion-backed jobs/frameworks/reference library
4. queue-based processing with approval, retry, cancel, and spend guards

## Runtime Model

- Notion databases are the primary app database.
- Runtime secrets and spend caps are stored locally in `APP_DATA_DIRECTORY` and encrypted at rest.
- Uploaded references and generated outputs are stored locally and served by the app.
- Generated outputs are mirrored into the corresponding Notion job page as image blocks.

## Required Env

Set these in `.env.local`:

```bash
NEXT_PUBLIC_APP_NAME="Image Automation Workbench"
APP_BASE_URL="http://127.0.0.1:3000"
APP_DATA_DIRECTORY=".data"

NOTION_API_TOKEN=""
NOTION_PARENT_PAGE_ID=""
NOTION_JOBS_DATABASE_ID=""
NOTION_FRAMEWORKS_DATABASE_ID=""
NOTION_REFERENCE_LIBRARY_DATABASE_ID=""

REDIS_URL=""
ENABLE_DISTRIBUTED_QUEUE="false"
QUEUE_NAME="image-generation-jobs"
QUEUE_CONCURRENCY="10"

OPENAI_API_KEY=""
OPENAI_MODEL="gpt-4.1"
GEMINI_API_KEY=""
GEMINI_MODEL="gemini-2.5-flash-image"

APP_MASTER_SECRET=""
CRON_SECRET=""
DEFAULT_DAILY_CAP_USD="25"
DEFAULT_BATCH_CAP_USD="5"
DEFAULT_SOFT_THRESHOLD_PERCENT="80"
DEFAULT_ESTIMATED_JOB_COST_USD="0.15"
```

## Notion Setup

1. Create a Notion integration and copy its internal token.
2. Share the target parent page with that integration.
3. Set `NOTION_PARENT_PAGE_ID`.
4. Run:

```bash
npm run notion:bootstrap
```

5. Copy the returned database IDs into:
   - `NOTION_JOBS_DATABASE_ID`
   - `NOTION_FRAMEWORKS_DATABASE_ID`
   - `NOTION_REFERENCE_LIBRARY_DATABASE_ID`

## Dev

```bash
npm install
npm run dev
```

If you use Redis queueing, run the worker in a second terminal:

```bash
npm run worker
```

## Notes

- Notion-created rows with `Status=queued` and `Queue State=pending` are auto-dispatched by the app/worker sync loop.
- Reference images can come from:
  - uploaded app references
  - URLs
  - Notion job-page attachments
  - the Notion reference library
- The current UI still works; it now reads and writes through the Notion-backed data layer.
