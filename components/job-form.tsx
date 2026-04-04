"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { DEFAULT_GEMINI_IMAGE_MODEL, GEMINI_IMAGE_MODELS } from "@/lib/gemini-models";
import { buildProductContext, mergeProductImagePositions, selectProductImagePositionsFromPrompt } from "@/lib/product-source";
import type { GeminiImageModel } from "@/lib/gemini-models";
import type { ReferenceRole, ResolvedProductSource } from "@/lib/types";

type Props = {
  selectedFrameworkId: string;
  productSource: ResolvedProductSource | null;
  onSubmitted: () => void;
};

type PreviewFile = {
  file: File;
  previewUrl: string;
};

type UploadedReference = {
  path: string;
  role: ReferenceRole;
};

function ImageIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M4.75 3.5A2.25 2.25 0 0 0 2.5 5.75v8.5a2.25 2.25 0 0 0 2.25 2.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-8.5A2.25 2.25 0 0 0 15.25 3.5H4.75Zm0 1.5h10.5c.414 0 .75.336.75.75v5.095l-2.164-2.164a1.25 1.25 0 0 0-1.768 0l-3.14 3.14-1.25-1.25a1.25 1.25 0 0 0-1.768 0L4 12.482V5.75c0-.414.336-.75.75-.75Zm1.75 1.25a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Zm-1.75 8.75a.75.75 0 0 1-.53-.22l2.573-2.573a.25.25 0 0 1 .354 0l1.78 1.78a.75.75 0 0 0 1.06 0l3.67-3.67a.25.25 0 0 1 .354 0L16 13.432v.818a.75.75 0 0 1-.75.75H4.75Z"
        fill="currentColor"
      />
    </svg>
  );
}

const OPTIMISTIC_EVENT = "jobs:optimistic-create";
const OPTIMISTIC_DONE_EVENT = "jobs:optimistic-complete";
const OPTIMISTIC_FAIL_EVENT = "jobs:optimistic-fail";

const roles: Array<{ value: ReferenceRole; label: string }> = [
  { value: "base_product", label: "Main product" },
  { value: "target_style", label: "Style direction" },
  { value: "color_reference", label: "Color cue" },
  { value: "composition_reference", label: "Layout idea" },
  { value: "background_reference", label: "Background or setting" },
  { value: "other", label: "Other" }
];

const geminiModelLabels: Record<GeminiImageModel, string> = {
  "gemini-2.5-flash-image": "Gemini 2.5 Flash Image",
  "gemini-3-pro-image-preview": "Gemini 3 Pro Image Preview"
};

export function JobForm({ selectedFrameworkId, productSource, onSubmitted }: Props) {
  const [vaguePrompt, setVaguePrompt] = useState("");
  const [mode, setMode] = useState<"auto" | "approval">("auto");
  const [batchSize, setBatchSize] = useState(1);
  const [geminiModel, setGeminiModel] = useState<GeminiImageModel>(DEFAULT_GEMINI_IMAGE_MODEL);
  const [previewFiles, setPreviewFiles] = useState<PreviewFile[]>([]);
  const [fileRoles, setFileRoles] = useState<ReferenceRole[]>([]);
  const [urlRows, setUrlRows] = useState<Array<{ url: string; role: ReferenceRole }>>([
    { url: "", role: "other" }
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const previewFilesRef = useRef<PreviewFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filledUrls = useMemo(() => urlRows.filter((row) => row.url.trim()), [urlRows]);
  const detectedProductImagePositions = useMemo(
    () => selectProductImagePositionsFromPrompt(vaguePrompt, productSource?.images.length ?? 0),
    [vaguePrompt, productSource]
  );
  const selectedProductImagePositions = useMemo(
    () => mergeProductImagePositions(productSource?.selectedImagePositions ?? [], detectedProductImagePositions),
    [detectedProductImagePositions, productSource?.selectedImagePositions]
  );
  const selectedProductImages = useMemo(() => {
    if (!productSource) return [];
    return selectedProductImagePositions
      .map((position) => productSource.images.find((image) => image.position === position))
      .filter((image): image is NonNullable<typeof image> => Boolean(image));
  }, [productSource, selectedProductImagePositions]);

  useEffect(() => {
    previewFilesRef.current = previewFiles;
  }, [previewFiles]);

  useEffect(() => {
    return () => {
      for (const entry of previewFilesRef.current) {
        URL.revokeObjectURL(entry.previewUrl);
      }
    };
  }, []);

  const addFiles = (incoming: File[]) => {
    if (!incoming.length) return;

    setPreviewFiles((prev) => [
      ...prev,
      ...incoming.map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file)
      }))
    ]);
    setFileRoles((prev) => [...prev, ...incoming.map(() => "other" as const)]);
  };

  const onFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    addFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  };

  const removeFile = (index: number) => {
    setPreviewFiles((prev) => {
      const next = [...prev];
      const removed = next.splice(index, 1)[0];
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return next;
    });
    setFileRoles((prev) => prev.filter((_, itemIndex) => itemIndex !== index));
  };

  const uploadFile = async (file: File): Promise<string> => {
    const body = new FormData();
    body.append("file", file);
    body.append("folder", "incoming");

    let res: Response;
    try {
      res = await fetch("/api/media/upload-url", {
        method: "POST",
        body
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown network error";
      throw new Error(`Failed to upload ${file.name}: ${message}`);
    }

    const json = (await res.json()) as { error?: string; data?: { path?: string } };
    if (!res.ok || !json.data?.path) {
      throw new Error(json.error ?? "Failed to prepare reference upload.");
    }

    return json.data.path;
  };

  const uploadReferences = async (): Promise<UploadedReference[]> => {
    return Promise.all(
      previewFiles.map(async (entry, index) => ({
        path: await uploadFile(entry.file),
        role: fileRoles[index] ?? "other"
      }))
    );
  };

  const submit = async () => {
    setSubmitting(true);
    setMessage("");
    const optimisticIds = Array.from({ length: Math.max(1, batchSize) }, (_, index) => `temp-${Date.now()}-${index + 1}`);

    window.dispatchEvent(
      new CustomEvent(OPTIMISTIC_EVENT, {
        detail: {
          jobs: optimisticIds.map((id, index) => ({
            id,
            vague_prompt: batchSize === 1 ? vaguePrompt : `${vaguePrompt} (variant ${index + 1})`,
            generation_params: geminiModel ? { geminiModel } : null,
            mode,
            status: "queued",
            error_message: null,
            detailed_prompt: null,
            updated_at: new Date().toISOString(),
            created_at: new Date().toISOString(),
            generated_assets: [],
            reference_previews: [],
            optimistic: true
          }))
        }
      })
    );

    try {
      setMessage(previewFiles.length ? "Uploading references..." : "Submitting...");
      const uploadedRefs = await uploadReferences();
      const productRefs = selectedProductImages.map((image) => ({
        url: image.url,
        role: "base_product" as const,
        position: image.position
      }));
      const productContext = productSource
        ? buildProductContext(productSource, selectedProductImagePositions)
        : null;

      const form = new FormData();
      form.append("vaguePrompt", vaguePrompt);
      form.append("frameworkId", selectedFrameworkId);
      form.append("mode", mode);
      form.append("batchSize", String(batchSize));
      form.append("geminiModel", geminiModel);
      form.append("productRefs", JSON.stringify(productRefs));
      form.append("productContext", JSON.stringify(productContext));
      form.append("urlRefs", JSON.stringify(filledUrls));
      form.append("uploadedRefs", JSON.stringify(uploadedRefs));

      setMessage("Creating jobs...");
      let res: Response;
      try {
        res = await fetch("/api/jobs", { method: "POST", body: form });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown network error";
        throw new Error(`Failed to create job: ${message}`);
      }
      const raw = await res.text();
      let json: { error?: string; jobIds?: string[] } = {};
      try {
        json = raw ? (JSON.parse(raw) as { error?: string; jobIds?: string[] }) : {};
      } catch {
        json = { error: raw || "Unexpected response while creating job." };
      }
      if (!res.ok || json.error) {
        setMessage(`Error: ${json.error ?? `Request failed with status ${res.status}.`}`);
        return;
      }

      for (const entry of previewFiles) {
        URL.revokeObjectURL(entry.previewUrl);
      }

      setVaguePrompt("");
      setPreviewFiles([]);
      setFileRoles([]);
      setUrlRows([{ url: "", role: "other" }]);
      setMessage(`Submitted ${json.jobIds?.length ?? 0} job(s).`);
      window.dispatchEvent(new CustomEvent(OPTIMISTIC_DONE_EVENT, { detail: { ids: optimisticIds } }));
      onSubmitted();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unexpected submission failure.";
      window.dispatchEvent(new CustomEvent(OPTIMISTIC_FAIL_EVENT, { detail: { ids: optimisticIds } }));
      setMessage(`Error: ${message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const onPromptDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(true);
  };

  const onPromptDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(true);
  };

  const onPromptDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDragActive(false);
  };

  const onPromptDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    addFiles(Array.from(event.dataTransfer.files ?? []).filter((file) => file.type.startsWith("image/")));
  };

  return (
    <section className="panel panel-elevated form-panel">
      <div className="section-heading">
        <h2>Create Batch</h2>
      </div>

      <div
        className={`prompt-input-shell ${dragActive ? "drag-active" : ""}`}
        onDragEnter={onPromptDragEnter}
        onDragOver={onPromptDragOver}
        onDragLeave={onPromptDragLeave}
        onDrop={onPromptDrop}
      >
        <textarea
          value={vaguePrompt}
          onChange={(e) => setVaguePrompt(e.target.value)}
          onPaste={(event) => {
            const images = Array.from(event.clipboardData.items ?? [])
              .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
              .map((item) => item.getAsFile())
              .filter((file): file is File => Boolean(file));
            if (images.length) {
              event.preventDefault();
              addFiles(images);
            }
          }}
          placeholder="Example: Turn this towel into a premium spa product shot with calm natural light and a believable bathroom setting."
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={onFileInput}
          style={{ display: "none" }}
        />
        <div className="prompt-runmode-control">
          <select
            className="prompt-runmode-select"
            value={mode}
            onChange={(e) => setMode(e.target.value as "auto" | "approval")}
            aria-label="Run mode"
          >
            <option value="auto">Auto</option>
            <option value="approval">Review</option>
          </select>
        </div>
        <div className="prompt-controls">
          <select
            className="prompt-model-select"
            value={geminiModel}
            onChange={(e) => setGeminiModel(e.target.value as GeminiImageModel)}
            aria-label="Gemini image model"
          >
            {GEMINI_IMAGE_MODELS.map((model) => (
              <option key={model} value={model}>
                {geminiModelLabels[model]}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="prompt-attach-button"
            title="Attach reference images"
            aria-label="Attach reference images"
            onClick={() => fileInputRef.current?.click()}
          >
            <ImageIcon />
          </button>
        </div>
      </div>

      {productSource ? (
        <div className="product-batch-note">
          <strong>{productSource.title}</strong>
          <span>
            {selectedProductImages.length
              ? `Will attach product image${selectedProductImages.length === 1 ? "" : "s"} ${selectedProductImages.map((image) => `#${image.position}`).join(", ")} as live references.`
              : "No product images are pinned yet. Click images in the product section above or mention a numbered product image in the prompt."}
          </span>
        </div>
      ) : null}

      <div style={{ marginTop: 12 }}>
        <label className="label">How many variations?</label>
        <input
          type="number"
          min={1}
          max={20}
          value={batchSize}
          onChange={(e) => setBatchSize(Number(e.target.value))}
        />
      </div>

      {previewFiles.length ? (
        <div className="preview-grid">
          {previewFiles.map((entry, idx) => (
            <div key={`${entry.file.name}-${idx}`} className="preview-card">
              <div className="preview-image-wrap">
                <img src={entry.previewUrl} alt={entry.file.name} className="preview-image" />
                <span className="preview-order">#{idx + 1}</span>
              </div>
              <div className="preview-meta">
                <strong title={entry.file.name}>{entry.file.name}</strong>
                <select
                  value={fileRoles[idx] ?? "other"}
                  onChange={(e) => {
                    const role = e.target.value as ReferenceRole;
                    setFileRoles((prev) => {
                      const next = [...prev];
                      next[idx] = role;
                      return next;
                    });
                  }}
                >
                  {roles.map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </select>
                <button type="button" onClick={() => removeFile(idx)}>
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div style={{ marginTop: 14 }}>
        <label className="label">Reference image links</label>
        <div className="list">
          {urlRows.map((row, idx) => (
            <div key={`url-row-${idx}`} className="reference-row">
              <input
                placeholder="https://..."
                value={row.url}
                onChange={(e) =>
                  setUrlRows((prev) => {
                    const next = [...prev];
                    next[idx] = { ...next[idx], url: e.target.value };
                    return next;
                  })
                }
              />
              <select
                value={row.role}
                onChange={(e) =>
                  setUrlRows((prev) => {
                    const next = [...prev];
                    next[idx] = { ...next[idx], role: e.target.value as ReferenceRole };
                    return next;
                  })
                }
              >
                {roles.map((role) => (
                  <option key={role.value} value={role.value}>
                    {role.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <div className="actions" style={{ marginTop: 10 }}>
          <button
            onClick={() => setUrlRows((prev) => [...prev, { url: "", role: "other" }])}
            type="button"
          >
            Add another link
          </button>
        </div>
      </div>

      <div className="actions" style={{ marginTop: 16 }}>
        <button className="primary" onClick={submit} disabled={submitting || !vaguePrompt.trim()}>
          {submitting ? "Submitting..." : "Run image batch"}
        </button>
        {message ? <span className="tiny">{message}</span> : null}
      </div>
    </section>
  );
}
