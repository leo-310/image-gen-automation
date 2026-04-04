import { config } from "@/lib/config";

type NotionRequestInit = {
  method?: string;
  body?: unknown;
};

type FileUploadResponse = {
  id: string;
  upload_url?: string;
  status?: string;
};

function notionHeaders(): HeadersInit {
  if (!config.notionApiToken) {
    throw new Error("NOTION_API_TOKEN is not configured.");
  }

  return {
    Authorization: `Bearer ${config.notionApiToken}`,
    "Content-Type": "application/json",
    "Notion-Version": config.notionApiVersion
  };
}

async function notionRequest<T>(path: string, init: NotionRequestInit = {}): Promise<T> {
  const response = await fetch(`https://api.notion.com/v1${path}`, {
    method: init.method ?? "POST",
    headers: notionHeaders(),
    body: init.body == null ? undefined : JSON.stringify(init.body),
    cache: "no-store"
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Notion API ${path} failed: ${response.status} ${message}`);
  }

  return (await response.json()) as T;
}

export async function notionQueryDatabase<T>(
  databaseId: string,
  body: Record<string, unknown>
): Promise<T> {
  return notionRequest<T>(`/databases/${databaseId}/query`, { body });
}

export async function notionCreatePage<T>(body: Record<string, unknown>): Promise<T> {
  return notionRequest<T>("/pages", { body });
}

export async function notionUpdatePage<T>(
  pageId: string,
  body: Record<string, unknown>
): Promise<T> {
  return notionRequest<T>(`/pages/${pageId}`, { method: "PATCH", body });
}

export async function notionRetrievePage<T>(pageId: string): Promise<T> {
  return notionRequest<T>(`/pages/${pageId}`, { method: "GET" });
}

export async function notionRetrieveBlockChildren<T>(blockId: string, startCursor?: string): Promise<T> {
  const search = startCursor ? `?start_cursor=${encodeURIComponent(startCursor)}` : "";
  return notionRequest<T>(`/blocks/${blockId}/children${search}`, { method: "GET" });
}

export async function notionAppendBlockChildren<T>(
  blockId: string,
  children: Record<string, unknown>[]
): Promise<T> {
  return notionRequest<T>(`/blocks/${blockId}/children`, {
    method: "PATCH",
    body: { children }
  });
}

export async function notionCreateDatabase<T>(body: Record<string, unknown>): Promise<T> {
  return notionRequest<T>("/databases", { body });
}

export async function notionCreateFileUpload(): Promise<FileUploadResponse> {
  return notionRequest<FileUploadResponse>("/file_uploads", { body: {} });
}

export async function notionSendFileUpload(fileUploadId: string, file: Blob, filename: string): Promise<FileUploadResponse> {
  const form = new FormData();
  form.append("file", file, filename);

  const response = await fetch(`https://api.notion.com/v1/file_uploads/${fileUploadId}/send`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.notionApiToken}`,
      "Notion-Version": config.notionApiVersion
    },
    body: form,
    cache: "no-store"
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Notion API /file_uploads/${fileUploadId}/send failed: ${response.status} ${message}`);
  }

  return (await response.json()) as FileUploadResponse;
}
