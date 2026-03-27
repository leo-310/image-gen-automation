"use client";

import { useMemo, useState } from "react";
import type { ReferenceRole } from "@/lib/types";

type Props = {
  selectedFrameworkId: string;
  onSubmitted: () => void;
};

const roles: ReferenceRole[] = [
  "base_product",
  "target_style",
  "color_reference",
  "composition_reference",
  "background_reference",
  "other"
];

export function JobForm({ selectedFrameworkId, onSubmitted }: Props) {
  const [vaguePrompt, setVaguePrompt] = useState("");
  const [mode, setMode] = useState<"auto" | "approval">("auto");
  const [batchSize, setBatchSize] = useState(1);
  const [files, setFiles] = useState<File[]>([]);
  const [fileRoles, setFileRoles] = useState<ReferenceRole[]>([]);
  const [urlRows, setUrlRows] = useState<Array<{ url: string; role: ReferenceRole }>>([{ url: "", role: "other" }]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  const filledUrls = useMemo(() => urlRows.filter((r) => r.url.trim()), [urlRows]);

  const submit = async () => {
    setSubmitting(true);
    setMessage("");

    const form = new FormData();
    form.append("vaguePrompt", vaguePrompt);
    form.append("frameworkId", selectedFrameworkId);
    form.append("mode", mode);
    form.append("batchSize", String(batchSize));
    form.append("urlRefs", JSON.stringify(filledUrls));
    form.append("fileRoles", JSON.stringify(fileRoles));
    files.forEach((file) => form.append("files", file));

    const res = await fetch("/api/jobs", { method: "POST", body: form });
    const raw = await res.text();
    let json: { error?: string; jobIds?: string[] } = {};
    try {
      json = raw ? (JSON.parse(raw) as { error?: string; jobIds?: string[] }) : {};
    } catch {
      json = { error: raw || "Unexpected response while creating job." };
    }
    setSubmitting(false);
    if (!res.ok || json.error) {
      setMessage(`Error: ${json.error ?? `Request failed with status ${res.status}.`}`);
      return;
    }

    setVaguePrompt("");
    setFiles([]);
    setFileRoles([]);
    setUrlRows([{ url: "", role: "other" }]);
    setMessage(`Submitted ${json.jobIds?.length ?? 0} job(s).`);
    onSubmitted();
  };

  return (
    <section className="panel">
      <h2>Generate Images</h2>

      <div>
        <label className="label">Vague prompt</label>
        <textarea
          value={vaguePrompt}
          onChange={(e) => setVaguePrompt(e.target.value)}
          placeholder="Example: Make this towel deep navy and style it in a premium bathroom setup."
        />
      </div>

      <div className="row" style={{ marginTop: 10 }}>
        <div>
          <label className="label">Mode</label>
          <select value={mode} onChange={(e) => setMode(e.target.value as "auto" | "approval")}>
            <option value="auto">Auto-run</option>
            <option value="approval">Preview approval</option>
          </select>
        </div>
        <div>
          <label className="label">Batch size</label>
          <input
            type="number"
            min={1}
            max={20}
            value={batchSize}
            onChange={(e) => setBatchSize(Number(e.target.value))}
          />
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <label className="label">Upload reference images (ordered)</label>
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            const nextFiles = Array.from(e.target.files ?? []);
            setFiles(nextFiles);
            setFileRoles(nextFiles.map(() => "other"));
          }}
        />
      </div>

      {files.length ? (
        <div className="list" style={{ marginTop: 10 }}>
          {files.map((file, idx) => (
            <div key={`${file.name}-${idx}`} className="row">
              <div className="tiny">
                {idx + 1}. {file.name}
              </div>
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
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      ) : null}

      <div style={{ marginTop: 12 }}>
        <label className="label">Reference image URLs (ordered)</label>
        <div className="list">
          {urlRows.map((row, idx) => (
            <div key={`url-row-${idx}`} className="row">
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
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <div className="actions" style={{ marginTop: 8 }}>
          <button
            onClick={() => setUrlRows((prev) => [...prev, { url: "", role: "other" }])}
            type="button"
          >
            Add URL Reference
          </button>
        </div>
      </div>

      <div className="actions" style={{ marginTop: 12 }}>
        <button className="primary" onClick={submit} disabled={submitting || !vaguePrompt.trim()}>
          {submitting ? "Submitting..." : "Run Batch"}
        </button>
        {message ? <span className="tiny">{message}</span> : null}
      </div>
    </section>
  );
}
