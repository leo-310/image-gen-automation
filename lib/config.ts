const toNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value == null) return fallback;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
};

export const config = {
  appName: process.env.NEXT_PUBLIC_APP_NAME ?? "Image Automation Workbench",
  supabaseUrl: process.env.SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  referencesBucket: process.env.SUPABASE_REFERENCES_BUCKET ?? "references",
  outputsBucket: process.env.SUPABASE_OUTPUTS_BUCKET ?? "generated",
  redisUrl: process.env.REDIS_URL ?? "",
  distributedQueueEnabled: toBoolean(process.env.ENABLE_DISTRIBUTED_QUEUE, false),
  queueName: process.env.QUEUE_NAME ?? "image-generation-jobs",
  queueConcurrency: toNumber(process.env.QUEUE_CONCURRENCY, 10),
  openAiApiKey: process.env.OPENAI_API_KEY ?? "",
  openAiModel: process.env.OPENAI_MODEL ?? "gpt-4.1",
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-2.5-flash-image",
  masterSecret: process.env.APP_MASTER_SECRET ?? "dev-only-secret-change-me",
  defaultDailyCapUsd: toNumber(process.env.DEFAULT_DAILY_CAP_USD, 25),
  defaultBatchCapUsd: toNumber(process.env.DEFAULT_BATCH_CAP_USD, 5),
  defaultSoftThresholdPercent: toNumber(process.env.DEFAULT_SOFT_THRESHOLD_PERCENT, 80),
  defaultEstimatedJobCostUsd: toNumber(process.env.DEFAULT_ESTIMATED_JOB_COST_USD, 0.15)
};
