"use client";

import { useEffect, useState } from "react";

type Job = {
  id: string;
  vague_prompt: string;
  mode: "auto" | "approval";
  status: string;
  error_message: string | null;
  detailed_prompt: string | null;
  updated_at: string;
  created_at: string;
  generated_assets?: Array<{ id: string; public_url: string | null }>;
};

const ACTIVE_STATUSES = new Set(["queued", "processing_prompt", "awaiting_approval", "generating_image"]);

const statusMeta: Record<string, { label: string; hint: string }> = {
  queued: { label: "Queued", hint: "Waiting to start" },
  processing_prompt: { label: "Building prompt", hint: "Expanding your request" },
  awaiting_approval: { label: "Needs review", hint: "Prompt ready for approval" },
  generating_image: { label: "Generating", hint: "Creating image outputs" },
  completed: { label: "Completed", hint: "Outputs are ready" },
  failed: { label: "Failed", hint: "This run needs attention" },
  canceled: { label: "Canceled", hint: "Stopped before completion" }
};

function formatElapsed(startIso: string, endIso?: string): string {
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const diff = Math.max(0, Math.floor((end - start) / 1000));
  const minutes = Math.floor(diff / 60);
  const seconds = diff % 60;

  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const remMinutes = minutes % 60;
    return `${hours}h ${remMinutes}m`;
  }

  return minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

export function JobList() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [, setNow] = useState(Date.now());

  const load = async () => {
    setLoading(true);
    const res = await fetch("/api/jobs");
    const json = (await res.json()) as { data?: Job[] };
    setJobs(json.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    const pollTimer = setInterval(load, 3000);
    const clockTimer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(pollTimer);
      clearInterval(clockTimer);
    };
  }, []);

  const action = async (id: string, endpoint: "retry" | "cancel" | "approve") => {
    await fetch(`/api/jobs/${id}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    });
    await load();
  };

  const remove = async (id: string) => {
    const confirmed = window.confirm("Delete this job and its saved outputs?");
    if (!confirmed) return;

    const previousJobs = jobs;
    setJobs((current) => current.filter((job) => job.id !== id));
    const res = await fetch(`/api/jobs/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setJobs(previousJobs);
      await load();
    }
  };

  const downloadAsset = async (url: string, filename: string, assetId: string) => {
    try {
      setDownloadingId(assetId);
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Download failed with status ${response.status}`);
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <section className="panel panel-elevated results-panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Results</span>
          <h2>Live batch activity</h2>
        </div>
        <span className="tiny">{loading ? "Refreshing..." : "Auto-refresh every 3s"}</span>
      </div>

      <div className="list" style={{ marginTop: 12 }}>
        {jobs.map((job) => {
          const meta = statusMeta[job.status] ?? { label: job.status, hint: "" };
          const active = ACTIVE_STATUSES.has(job.status);
          const elapsed = formatElapsed(job.created_at, active ? undefined : job.updated_at);

          return (
            <article key={job.id} className={`job ${active ? "job-active" : ""}`}>
              <div className="job-top">
                <div>
                  <div className="meta">{job.id.slice(0, 8)}</div>
                  <div className="job-prompt">{job.vague_prompt}</div>
                </div>
                <span className={`status ${job.status}`}>{meta.label}</span>
              </div>

              <div className="job-submeta">
                <span>{meta.hint}</span>
                <span>{active ? `Running ${elapsed}` : `Took ${elapsed}`}</span>
              </div>

              {active ? (
                <div className="job-progress" aria-hidden="true">
                  <span />
                </div>
              ) : null}

              {job.error_message ? (
                <div className="tiny" style={{ color: "var(--error)", marginTop: 8 }}>
                  {job.error_message}
                </div>
              ) : null}

              {job.detailed_prompt ? (
                <details style={{ marginTop: 10 }}>
                  <summary className="tiny">Expanded prompt</summary>
                  <pre className="tiny prompt-preview">{job.detailed_prompt}</pre>
                </details>
              ) : null}

              <div className="actions" style={{ marginTop: 10 }}>
                {job.status === "awaiting_approval" ? (
                  <button className="primary" onClick={() => action(job.id, "approve")}>
                    Approve prompt
                  </button>
                ) : null}
                {job.status === "failed" ? (
                  <button onClick={() => action(job.id, "retry")}>Retry batch</button>
                ) : null}
                {["queued", "processing_prompt", "generating_image"].includes(job.status) ? (
                  <button className="warn" onClick={() => action(job.id, "cancel")}>
                    Cancel
                  </button>
                ) : null}
                <button
                  type="button"
                  className="subtle-link"
                  onClick={() => {
                    void remove(job.id);
                  }}
                >
                  Delete
                </button>
              </div>

              {job.generated_assets?.length ? (
                <div className="asset-grid">
                  {job.generated_assets.map((asset, index) =>
                    asset.public_url ? (
                      <div key={asset.id} className="asset-card">
                        <a href={asset.public_url} target="_blank" rel="noreferrer">
                          <img src={asset.public_url} alt={`Generated output ${index + 1}`} />
                        </a>
                        <button
                          type="button"
                          className="download-link"
                          onClick={() =>
                            downloadAsset(
                              asset.public_url!,
                              `job-${job.id.slice(0, 8)}-${index + 1}.png`,
                              asset.id
                            )
                          }
                        >
                          {downloadingId === asset.id ? "Downloading..." : "Download"}
                        </button>
                      </div>
                    ) : null
                  )}
                </div>
              ) : null}
            </article>
          );
        })}

        {!jobs.length ? (
          <div className="empty-state">
            <strong>No jobs yet</strong>
            <span>Your submitted batches will appear here with progress, elapsed time, and outputs.</span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
