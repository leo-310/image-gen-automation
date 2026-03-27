"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import type { ReferenceRole } from "@/lib/types";

type Props = {
  selectedFrameworkId: string;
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

const roles: Array<{ value: ReferenceRole; label: string }> = [
  { value: "base_product", label: "Main product" },
  { value: "target_style", label: "Style direction" },
  { value: "color_reference", label: "Color cue" },
  { value: "composition_reference", label: "Layout idea" },
  { value: "background_reference", label: "Background or setting" },
  { value: "other", label: "Other" }
];

export function JobForm({ selectedFrameworkId, onSubmitted }: Props) {
  const [vaguePrompt, setVaguePrompt] = useState("");
  const [mode, setMode] = useState<"auto" | "approval">("auto");
  const [batchSize, setBatchSize] = useState(1);
  const [previewFiles, setPreviewFiles] = useState<PreviewFile[]>([]);
  const [fileRoles, setFileRoles] = useState<ReferenceRole[]>([]);
  const [urlRows, setUrlRows] = useState<Array<{ url: string; role: ReferenceRole }>>([
    { url: "", role: "other" }
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const previewFilesRef = useRef<PreviewFile[]>([]);

  const files = useMemo(() => previewFiles.map((entry) => entry.file), [previewFiles]);
  const filledUrls = useMemo(() => urlRows.filter((row) => row.url.trim()), [urlRows]);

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
    let signRes: Response;
    try {
      signRes = await fetch("/api/media/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, folder: "incoming" })
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown network error";
      throw new Error(`Failed to request upload URL: ${message}`);
    }
    const signJson = (await signRes.json()) as {
      error?: string;
      data?: { signedUrl?: string; path?: string };
    };
    if (!signRes.ok || !signJson.data?.signedUrl || !signJson.data.path) {
      throw new Error(signJson.error ?? "Failed to prepare reference upload.");
    }

    let uploadRes: Response;
    try {
      uploadRes = await fetch(signJson.data.signedUrl, {
        method: "PUT",
        headers: {
          "content-type": file.type || "application/octet-stream",
          "x-upsert": "false"
        },
        body: file
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown network error";
      throw new Error(`Failed to upload ${file.name}: ${message}`);
    }
    if (!uploadRes.ok) {
      throw new Error(`Reference upload failed with status ${uploadRes.status}.`);
    }

    return signJson.data.path;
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

    try {
      setMessage(previewFiles.length ? "Uploading references..." : "Submitting...");
      const uploadedRefs = await uploadReferences();

      const form = new FormData();
      form.append("vaguePrompt", vaguePrompt);
      form.append("frameworkId", selectedFrameworkId);
      form.append("mode", mode);
      form.append("batchSize", String(batchSize));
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
      onSubmitted();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unexpected submission failure.";
      setMessage(`Error: ${message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const onDragEnter = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragActive(true);
  };

  const onDragOver = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragActive(true);
  };

  const onDragLeave = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDragActive(false);
  };

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragActive(false);
    addFiles(Array.from(event.dataTransfer.files ?? []).filter((file) => file.type.startsWith("image/")));
  };

  return (
    <section className="panel panel-elevated form-panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Create</span>
          <h2>Start a new image batch</h2>
        </div>
        <span className="tiny">
          {selectedFrameworkId ? "Framework selected" : "Using built-in defaults until you pick a framework"}
        </span>
      </div>

      <div>
        <textarea
          value={vaguePrompt}
          onChange={(e) => setVaguePrompt(e.target.value)}
          placeholder="Example: Turn this towel into a premium spa product shot with calm natural light and a believable bathroom setting."
        />
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        <div>
          <label className="label">Run mode</label>
          <select value={mode} onChange={(e) => setMode(e.target.value as "auto" | "approval")}>
            <option value="auto">Generate immediately</option>
            <option value="approval">Let me review the prompt first</option>
          </select>
        </div>
        <div>
          <label className="label">How many variations?</label>
          <input
            type="number"
            min={1}
            max={20}
            value={batchSize}
            onChange={(e) => setBatchSize(Number(e.target.value))}
          />
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        <label className="label">Reference images</label>
        <label
          className={`dropzone ${dragActive ? "drag-active" : ""}`}
          onDragEnter={onDragEnter}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
        >
          <input type="file" accept="image/*" multiple onChange={onFileInput} />
          <strong>{dragActive ? "Drop images here" : "Drag and drop images here"}</strong>
          <span>or click to browse. Images keep their order from left to right.</span>
        </label>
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
