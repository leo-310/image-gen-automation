import type { FrameworkTemplate, GenerationJob, JobMode, JobStatus, ReferenceRole } from "@/lib/types";
import {
  notionAppendBlockChildren,
  notionCreateDatabase,
  notionCreateFileUpload,
  notionCreatePage,
  notionQueryDatabase,
  notionRetrieveBlockChildren,
  notionRetrievePage,
  notionSendFileUpload,
  notionUpdatePage
} from "@/lib/notion-api";
import { config } from "@/lib/config";
import { readMediaBuffer } from "@/lib/media-store";

type NotionRichText = {
  plain_text?: string;
  text?: { content?: string };
};

type NotionPropertyValue = {
  id?: string;
  type?: string;
  title?: NotionRichText[];
  rich_text?: NotionRichText[];
  select?: { name?: string | null } | null;
  number?: number | null;
  url?: string | null;
  files?: Array<{
    name?: string;
    type?: string;
    external?: { url?: string };
    file?: { url?: string };
  }>;
  multi_select?: Array<{ name?: string | null }>;
  created_time?: string;
  last_edited_time?: string;
};

type NotionPage = {
  id: string;
  created_time: string;
  last_edited_time: string;
  archived?: boolean;
  properties: Record<string, NotionPropertyValue>;
};

type NotionQueryResponse = {
  results: NotionPage[];
  has_more?: boolean;
  next_cursor?: string | null;
};

export type JobReferencePreview = {
  id: string;
  role: string;
  sort_order: number;
  preview_url: string | null;
};

export type GeneratedAsset = {
  id: string;
  public_url: string | null;
  storage_path?: string | null;
  metadata?: Record<string, unknown> | null;
};

export type StoredJob = GenerationJob & {
  queue_state?: string | null;
  generated_assets?: GeneratedAsset[];
  reference_previews?: JobReferencePreview[];
  events?: Array<Record<string, unknown>>;
};

type ReferenceLibraryItem = {
  id: string;
  title: string;
  url: string;
  role: ReferenceRole;
  tags: string[];
  notes: string;
};

const JOB_PROPS = {
  name: "Name",
  prompt: "Prompt",
  mode: "Mode",
  status: "Status",
  variantIndex: "Variant",
  frameworkId: "Framework ID",
  detailedPrompt: "Detailed Prompt",
  negativePrompt: "Negative Prompt",
  generationParams: "Generation Params",
  errorMessage: "Error Message",
  estimatedCostUsd: "Estimated Cost USD",
  queueState: "Queue State",
  controlSource: "Control Source",
  refsJson: "Reference JSON",
  assetsJson: "Assets JSON",
  eventsJson: "Events JSON",
  generatedImage: "Generated Image"
} as const;

const FRAMEWORK_PROPS = {
  name: "Name",
  templateJson: "Template JSON"
} as const;

const REFERENCE_PROPS = {
  name: "Name",
  url: "URL",
  role: "Role",
  tags: "Tags",
  notes: "Notes"
} as const;

function richTextContent(value: string | null | undefined): NotionRichText[] {
  const text = String(value ?? "").trim();
  return text ? [{ type: "text", text: { content: text.slice(0, 1900) } }] as unknown as NotionRichText[] : [];
}

function titleContent(value: string): NotionRichText[] {
  const text = value.trim() || "Untitled job";
  return [{ type: "text", text: { content: text.slice(0, 190) } }] as unknown as NotionRichText[];
}

function selectValue(name: string | null | undefined) {
  return name ? { name } : null;
}

function readPlainText(property: NotionPropertyValue | undefined): string {
  if (!property) return "";
  const list = property.title ?? property.rich_text ?? [];
  return list.map((item) => item.plain_text ?? item.text?.content ?? "").join("");
}

function readSelect(property: NotionPropertyValue | undefined): string {
  return property?.select?.name ?? "";
}

function readNumber(property: NotionPropertyValue | undefined): number | null {
  const value = property?.number;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readJson<T>(property: NotionPropertyValue | undefined, fallback: T): T {
  const text = readPlainText(property);
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

function briefTitleFromPrompt(prompt: string, variantIndex = 1): string {
  const base = prompt.trim().replace(/\s+/g, " ").slice(0, 90) || "Image job";
  return variantIndex > 1 ? `${base} v${variantIndex}` : base;
}

function jobPropertiesFromInput(input: {
  prompt: string;
  frameworkId?: string | null;
  mode: JobMode;
  status: JobStatus;
  variantIndex: number;
  detailedPrompt?: string | null;
  negativePrompt?: string | null;
  generationParams?: Record<string, unknown> | null;
  errorMessage?: string | null;
  estimatedCostUsd?: number | null;
  queueState?: "pending" | "dispatched" | null;
  controlSource?: string | null;
  refsJson?: JobReferencePreview[];
  assetsJson?: GeneratedAsset[];
  eventsJson?: Array<Record<string, unknown>>;
  generatedImageFiles?: Array<Record<string, unknown>>;
}): Record<string, unknown> {
  return {
    [JOB_PROPS.name]: { title: titleContent(briefTitleFromPrompt(input.prompt, input.variantIndex)) },
    [JOB_PROPS.prompt]: { rich_text: richTextContent(input.prompt) },
    [JOB_PROPS.mode]: { select: selectValue(input.mode) },
    [JOB_PROPS.status]: { select: selectValue(input.status) },
    [JOB_PROPS.variantIndex]: { number: input.variantIndex },
    [JOB_PROPS.frameworkId]: { rich_text: richTextContent(input.frameworkId) },
    [JOB_PROPS.detailedPrompt]: { rich_text: richTextContent(input.detailedPrompt) },
    [JOB_PROPS.negativePrompt]: { rich_text: richTextContent(input.negativePrompt) },
    [JOB_PROPS.generationParams]: { rich_text: richTextContent(JSON.stringify(input.generationParams ?? {})) },
    [JOB_PROPS.errorMessage]: { rich_text: richTextContent(input.errorMessage) },
    [JOB_PROPS.estimatedCostUsd]: { number: input.estimatedCostUsd ?? null },
    [JOB_PROPS.queueState]: { select: selectValue(input.queueState ?? null) },
    [JOB_PROPS.controlSource]: { select: selectValue(input.controlSource ?? "ui") },
    [JOB_PROPS.refsJson]: { rich_text: richTextContent(JSON.stringify(input.refsJson ?? [])) },
    [JOB_PROPS.assetsJson]: { rich_text: richTextContent(JSON.stringify(input.assetsJson ?? [])) },
    [JOB_PROPS.eventsJson]: { rich_text: richTextContent(JSON.stringify(input.eventsJson ?? [])) },
    ...(input.generatedImageFiles ? { [JOB_PROPS.generatedImage]: { files: input.generatedImageFiles } } : {})
  };
}

function assetFilesFromUploadIds(
  uploadIds: Array<{ name: string; id: string }>
): Array<{ name: string; type: "file_upload"; file_upload: { id: string } }> {
  return uploadIds.map((item) => ({
    name: item.name,
    type: "file_upload" as const,
    file_upload: { id: item.id }
  }));
}

function pageToJob(page: NotionPage): StoredJob {
  const props = page.properties;
  return {
    id: page.id,
    vague_prompt: readPlainText(props[JOB_PROPS.prompt]) || readPlainText(props[JOB_PROPS.name]),
    framework_id: readPlainText(props[JOB_PROPS.frameworkId]) || null,
    mode: (readSelect(props[JOB_PROPS.mode]) as JobMode) || "auto",
    variant_index: readNumber(props[JOB_PROPS.variantIndex]) ?? 1,
    status: (readSelect(props[JOB_PROPS.status]) as JobStatus) || "queued",
    detailed_prompt: readPlainText(props[JOB_PROPS.detailedPrompt]) || null,
    negative_prompt: readPlainText(props[JOB_PROPS.negativePrompt]) || null,
    generation_params: readJson<Record<string, unknown> | null>(props[JOB_PROPS.generationParams], {}),
    error_message: readPlainText(props[JOB_PROPS.errorMessage]) || null,
    estimated_cost_usd: readNumber(props[JOB_PROPS.estimatedCostUsd]),
    created_at: page.created_time,
    updated_at: page.last_edited_time,
    queue_state: readSelect(props[JOB_PROPS.queueState]) || null,
    generated_assets: readJson<GeneratedAsset[]>(props[JOB_PROPS.assetsJson], []),
    reference_previews: readJson<JobReferencePreview[]>(props[JOB_PROPS.refsJson], []),
    events: readJson<Array<Record<string, unknown>>>(props[JOB_PROPS.eventsJson], [])
  };
}

function pageToFramework(page: NotionPage): FrameworkTemplate {
  return {
    id: page.id,
    name: readPlainText(page.properties[FRAMEWORK_PROPS.name]) || "Untitled framework",
    template_json: readJson<Record<string, unknown>>(page.properties[FRAMEWORK_PROPS.templateJson], {}),
    created_at: page.created_time,
    updated_at: page.last_edited_time
  };
}

function pageToReferenceItem(page: NotionPage): ReferenceLibraryItem | null {
  const url = page.properties[REFERENCE_PROPS.url]?.url ?? "";
  if (!url) return null;
  return {
    id: page.id,
    title: readPlainText(page.properties[REFERENCE_PROPS.name]) || "Reference image",
    url,
    role: (readSelect(page.properties[REFERENCE_PROPS.role]) as ReferenceRole) || "other",
    tags: (page.properties[REFERENCE_PROPS.tags]?.multi_select ?? [])
      .map((item) => item.name ?? "")
      .filter(Boolean),
    notes: readPlainText(page.properties[REFERENCE_PROPS.notes])
  };
}

async function queryAllPages(databaseId: string, body: Record<string, unknown>): Promise<NotionPage[]> {
  const results: NotionPage[] = [];
  let startCursor: string | undefined;

  do {
    const response = await notionQueryDatabase<NotionQueryResponse>(databaseId, {
      ...body,
      ...(startCursor ? { start_cursor: startCursor } : {})
    });
    results.push(...response.results);
    startCursor = response.has_more ? response.next_cursor ?? undefined : undefined;
  } while (startCursor);

  return results;
}

async function retrieveAllChildren(blockId: string): Promise<Array<Record<string, unknown>>> {
  const children: Array<Record<string, unknown>> = [];
  let startCursor: string | undefined;

  do {
    const response = await notionRetrieveBlockChildren<{
      results: Array<Record<string, unknown>>;
      has_more?: boolean;
      next_cursor?: string | null;
    }>(blockId, startCursor);
    children.push(...response.results);
    startCursor = response.has_more ? response.next_cursor ?? undefined : undefined;
  } while (startCursor);

  return children;
}

function extractAttachmentUrls(children: Array<Record<string, unknown>>): string[] {
  const urls: string[] = [];
  for (const child of children) {
    const type = String(child.type ?? "");
    const payload = (child as Record<string, unknown>)[type] as Record<string, unknown> | undefined;
    if (!payload) continue;

    if (type === "heading_2") {
      const richText = Array.isArray(payload.rich_text) ? (payload.rich_text as NotionRichText[]) : [];
      const heading = richText.map((item) => item.plain_text ?? item.text?.content ?? "").join("").trim().toLowerCase();
      if (heading === "generated images") break;
    }

    if (type === "image" || type === "file") {
      const filePayload = payload.file as Record<string, unknown> | undefined;
      const externalPayload = payload.external as Record<string, unknown> | undefined;
      const url = String(filePayload?.url ?? externalPayload?.url ?? "");
      if (url) urls.push(url);
    }
  }
  return urls;
}

function scoreReference(prompt: string, item: ReferenceLibraryItem): number {
  const haystack = `${item.title} ${item.notes} ${item.tags.join(" ")}`.toLowerCase();
  const words = prompt
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 2);

  let score = 0;
  for (const word of words) {
    if (haystack.includes(word)) score += 1;
  }
  return score;
}

async function createJobPageBlocks(pageId: string, title: string, imageUrls: string[]): Promise<void> {
  const children: Record<string, unknown>[] = [
    {
      object: "block",
      type: "heading_2",
      heading_2: {
        rich_text: [{ type: "text", text: { content: title.slice(0, 180) } }]
      }
    }
  ];

  imageUrls.forEach((url, index) => {
    children.push({
      object: "block",
      type: "paragraph",
      paragraph: {
        rich_text: [{ type: "text", text: { content: `Image ${index + 1}` } }]
      }
    });
    children.push({
      object: "block",
      type: "image",
      image: {
        type: "external",
        external: { url }
      }
    });
  });

  await notionAppendBlockChildren(pageId, children);
}

export async function listJobs(input: {
  includeRefs: boolean;
  includePrompts: boolean;
  limit: number;
}): Promise<StoredJob[]> {
  const pages = await queryAllPages(config.notionJobsDatabaseId, {
    page_size: Math.min(100, input.limit),
    sorts: [{ timestamp: "last_edited_time", direction: "descending" }]
  });

  return pages
    .filter((page) => !page.archived)
    .slice(0, input.limit)
    .map(pageToJob)
    .map((job) => ({
      ...job,
      detailed_prompt: input.includePrompts ? job.detailed_prompt : null,
      reference_previews: input.includeRefs ? job.reference_previews : []
    }));
}

export async function getJob(jobId: string): Promise<StoredJob> {
  const page = await notionRetrievePage<NotionPage>(jobId);
  return pageToJob(page);
}

export async function createJob(input: {
  prompt: string;
  frameworkId?: string | null;
  mode: JobMode;
  variantIndex: number;
  generationParams?: Record<string, unknown> | null;
  controlSource?: string | null;
  refsJson?: JobReferencePreview[];
}): Promise<{ id: string }> {
  const created = await notionCreatePage<NotionPage>({
    parent: { database_id: config.notionJobsDatabaseId },
    properties: jobPropertiesFromInput({
      prompt: input.prompt,
      frameworkId: input.frameworkId,
      mode: input.mode,
      status: "queued",
      variantIndex: input.variantIndex,
      generationParams: input.generationParams,
      queueState: "pending",
      controlSource: input.controlSource ?? "ui",
      refsJson: input.refsJson ?? [],
      assetsJson: [],
      eventsJson: []
    })
  });

  return { id: created.id };
}

export async function updateJob(
  jobId: string,
  update: Partial<GenerationJob> & {
    queueState?: "pending" | "dispatched" | null;
    controlSource?: string | null;
    reference_previews?: JobReferencePreview[];
    generated_assets?: GeneratedAsset[];
    events?: Array<Record<string, unknown>>;
  }
): Promise<void> {
  const current = await getJob(jobId);
  await notionUpdatePage(jobId, {
    properties: jobPropertiesFromInput({
      prompt: update.vague_prompt ?? current.vague_prompt,
      frameworkId: update.framework_id ?? current.framework_id,
      mode: update.mode ?? current.mode,
      status: update.status ?? current.status,
      variantIndex: update.variant_index ?? current.variant_index,
      detailedPrompt: update.detailed_prompt ?? current.detailed_prompt,
      negativePrompt: update.negative_prompt ?? current.negative_prompt,
      generationParams: update.generation_params ?? current.generation_params,
      errorMessage: update.error_message ?? current.error_message,
      estimatedCostUsd: update.estimated_cost_usd ?? current.estimated_cost_usd,
      queueState: update.queueState ?? null,
      controlSource: update.controlSource ?? (current.generation_params?.controlSource as string | undefined) ?? "ui",
      refsJson: update.reference_previews ?? current.reference_previews ?? [],
      assetsJson: update.generated_assets ?? current.generated_assets ?? [],
      eventsJson: update.events ?? current.events ?? [],
      generatedImageFiles: []
    })
  });
}

export async function appendJobEvent(jobId: string, eventType: string, payload: Record<string, unknown>): Promise<void> {
  const current = await getJob(jobId);
  const nextEvents = [...(current.events ?? []), { at: new Date().toISOString(), eventType, payload }].slice(-50);
  await updateJob(jobId, { events: nextEvents });
}

export async function listQueuedJobsForDispatch(): Promise<StoredJob[]> {
  const pages = await queryAllPages(config.notionJobsDatabaseId, {
    sorts: [{ timestamp: "created_time", direction: "ascending" }],
    page_size: 100
  });

  return pages
    .filter((page) => !page.archived)
    .map(pageToJob)
    .filter((job) => job.status === "queued")
    .filter((job) => !job.queue_state || job.queue_state === "pending")
    .slice(0, 50);
}

export async function markJobDispatched(jobId: string): Promise<void> {
  await updateJob(jobId, { queueState: "dispatched" });
}

export async function deleteJob(jobId: string): Promise<void> {
  await notionUpdatePage(jobId, { archived: true });
}

export async function listFrameworks(): Promise<FrameworkTemplate[]> {
  const pages = await queryAllPages(config.notionFrameworksDatabaseId, {
    page_size: 100,
    sorts: [{ timestamp: "last_edited_time", direction: "descending" }]
  });
  return pages.filter((page) => !page.archived).map(pageToFramework);
}

export async function createFramework(input: {
  name: string;
  templateJson: Record<string, unknown>;
}): Promise<FrameworkTemplate> {
  const page = await notionCreatePage<NotionPage>({
    parent: { database_id: config.notionFrameworksDatabaseId },
    properties: {
      [FRAMEWORK_PROPS.name]: { title: titleContent(input.name) },
      [FRAMEWORK_PROPS.templateJson]: { rich_text: richTextContent(JSON.stringify(input.templateJson)) }
    }
  });
  return pageToFramework(page);
}

export async function updateFramework(
  id: string,
  input: { name?: string; templateJson?: Record<string, unknown> }
): Promise<FrameworkTemplate> {
  const page = await notionUpdatePage<NotionPage>(id, {
    properties: {
      ...(input.name ? { [FRAMEWORK_PROPS.name]: { title: titleContent(input.name) } } : {}),
      ...(input.templateJson
        ? { [FRAMEWORK_PROPS.templateJson]: { rich_text: richTextContent(JSON.stringify(input.templateJson)) } }
        : {})
    }
  });
  return pageToFramework(page);
}

export async function deleteFramework(id: string): Promise<void> {
  await notionUpdatePage(id, { archived: true });
}

export async function selectReferenceImagesFromNotion(prompt: string, maxCount = 4): Promise<JobReferencePreview[]> {
  const previews: JobReferencePreview[] = [];
  const pages = await queryAllPages(config.notionReferenceLibraryDatabaseId, { page_size: 100 });
  const ranked = pages
    .filter((page) => !page.archived)
    .map(pageToReferenceItem)
    .filter((item): item is ReferenceLibraryItem => Boolean(item))
    .map((item) => ({ item, score: scoreReference(prompt, item) }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, maxCount);

  ranked.forEach((entry, index) => {
    previews.push({
      id: entry.item.id,
      role: entry.item.role,
      sort_order: index,
      preview_url: entry.item.url
    });
  });

  return previews;
}

export async function getPageAttachmentReferences(pageId: string, offset = 0): Promise<JobReferencePreview[]> {
  const children = await retrieveAllChildren(pageId);
  const urls = extractAttachmentUrls(children);
  return urls.map((url, index) => ({
    id: `${pageId}-attachment-${index + 1}`,
    role: "other",
    sort_order: offset + index,
    preview_url: url
  }));
}

export async function mirrorAssetsToJobPage(jobId: string, assets: GeneratedAsset[]): Promise<void> {
  if (!assets.length) return;
  await createJobPageBlocks(jobId, "Generated Images", assets.map((asset) => asset.public_url ?? "").filter(Boolean));
}

export async function attachGeneratedImagesToJobProperty(jobId: string, assets: GeneratedAsset[]): Promise<void> {
  const uploadIds: Array<{ name: string; id: string }> = [];

  for (let index = 0; index < assets.length; index += 1) {
    const asset = assets[index];
    if (!asset.storage_path) continue;
    const bytes = await readMediaBuffer(asset.storage_path);
    const imageBytes = new Uint8Array(bytes);
    const fileUpload = await notionCreateFileUpload();
    await notionSendFileUpload(
      fileUpload.id,
      new Blob([imageBytes], { type: "image/png" }),
      `generated-image-${index + 1}.png`
    );
    uploadIds.push({ name: `Generated Image ${index + 1}`, id: fileUpload.id });
  }

  if (!uploadIds.length) return;

  await notionUpdatePage(jobId, {
    properties: {
      [JOB_PROPS.generatedImage]: {
        files: assetFilesFromUploadIds(uploadIds)
      }
    }
  });
}

export async function bootstrapNotionDatabases(): Promise<{
  jobsDatabaseId: string;
  frameworksDatabaseId: string;
  referenceLibraryDatabaseId: string;
}> {
  if (!config.notionParentPageId) {
    throw new Error("NOTION_PARENT_PAGE_ID is required to bootstrap Notion databases.");
  }

  const jobs = await notionCreateDatabase<{ id: string }>({
    parent: { type: "page_id", page_id: config.notionParentPageId },
    title: [{ type: "text", text: { content: "Image Jobs" } }],
    properties: {
      [JOB_PROPS.name]: { title: {} },
      [JOB_PROPS.prompt]: { rich_text: {} },
      [JOB_PROPS.mode]: { select: { options: [{ name: "auto" }, { name: "approval" }] } },
      [JOB_PROPS.status]: {
        select: {
          options: [
            { name: "queued" },
            { name: "processing_prompt" },
            { name: "awaiting_approval" },
            { name: "generating_image" },
            { name: "completed" },
            { name: "failed" },
            { name: "canceled" }
          ]
        }
      },
      [JOB_PROPS.variantIndex]: { number: { format: "number" } },
      [JOB_PROPS.frameworkId]: { rich_text: {} },
      [JOB_PROPS.detailedPrompt]: { rich_text: {} },
      [JOB_PROPS.negativePrompt]: { rich_text: {} },
      [JOB_PROPS.generationParams]: { rich_text: {} },
      [JOB_PROPS.errorMessage]: { rich_text: {} },
      [JOB_PROPS.estimatedCostUsd]: { number: { format: "dollar" } },
      [JOB_PROPS.queueState]: { select: { options: [{ name: "pending" }, { name: "dispatched" }] } },
      [JOB_PROPS.controlSource]: { select: { options: [{ name: "ui" }, { name: "notion_db" }, { name: "notion_page" }] } },
      [JOB_PROPS.refsJson]: { rich_text: {} },
      [JOB_PROPS.assetsJson]: { rich_text: {} },
      [JOB_PROPS.eventsJson]: { rich_text: {} },
      [JOB_PROPS.generatedImage]: { files: {} }
    }
  });

  const frameworks = await notionCreateDatabase<{ id: string }>({
    parent: { type: "page_id", page_id: config.notionParentPageId },
    title: [{ type: "text", text: { content: "Frameworks" } }],
    properties: {
      [FRAMEWORK_PROPS.name]: { title: {} },
      [FRAMEWORK_PROPS.templateJson]: { rich_text: {} }
    }
  });

  const references = await notionCreateDatabase<{ id: string }>({
    parent: { type: "page_id", page_id: config.notionParentPageId },
    title: [{ type: "text", text: { content: "Reference Library" } }],
    properties: {
      [REFERENCE_PROPS.name]: { title: {} },
      [REFERENCE_PROPS.url]: { url: {} },
      [REFERENCE_PROPS.role]: {
        select: {
          options: [
            { name: "base_product" },
            { name: "target_style" },
            { name: "color_reference" },
            { name: "composition_reference" },
            { name: "background_reference" },
            { name: "other" }
          ]
        }
      },
      [REFERENCE_PROPS.tags]: { multi_select: {} },
      [REFERENCE_PROPS.notes]: { rich_text: {} }
    }
  });

  return {
    jobsDatabaseId: jobs.id,
    frameworksDatabaseId: frameworks.id,
    referenceLibraryDatabaseId: references.id
  };
}
