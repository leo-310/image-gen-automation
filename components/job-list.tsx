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
  generated_assets?: Array<{ id: string; public_url: string | null }>;
};

export function JobList() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    const res = await fetch("/api/jobs");
    const json = (await res.json()) as { data?: Job[] };
    setJobs(json.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, []);

  const action = async (id: string, endpoint: "retry" | "cancel" | "approve") => {
    await fetch(`/api/jobs/${id}/${endpoint}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    await load();
  };

  return (
    <section className="panel">
      <h2>Live Jobs</h2>
      <div className="tiny">{loading ? "Refreshing..." : "Auto-refresh every 3s"}</div>
      <div className="list" style={{ marginTop: 10 }}>
        {jobs.map((job) => (
          <article key={job.id} className="job">
            <div className="job-top">
              <div className="meta">{job.id.slice(0, 8)}</div>
              <span className={`status ${job.status}`}>{job.status}</span>
            </div>
            <div style={{ marginTop: 6 }}>{job.vague_prompt}</div>
            {job.error_message ? <div className="tiny" style={{ color: "var(--error)" }}>{job.error_message}</div> : null}
            {job.detailed_prompt ? (
              <details style={{ marginTop: 6 }}>
                <summary className="tiny">Detailed prompt</summary>
                <pre className="tiny" style={{ whiteSpace: "pre-wrap" }}>{job.detailed_prompt}</pre>
              </details>
            ) : null}
            <div className="actions" style={{ marginTop: 8 }}>
              {job.status === "awaiting_approval" ? (
                <button className="primary" onClick={() => action(job.id, "approve")}>
                  Approve
                </button>
              ) : null}
              {job.status === "failed" ? (
                <button onClick={() => action(job.id, "retry")}>Retry</button>
              ) : null}
              {["queued", "processing_prompt", "generating_image"].includes(job.status) ? (
                <button className="warn" onClick={() => action(job.id, "cancel")}>
                  Cancel
                </button>
              ) : null}
            </div>
            {job.generated_assets?.length ? (
              <div className="asset-grid">
                {job.generated_assets.map((asset) =>
                  asset.public_url ? (
                    <a href={asset.public_url} key={asset.id} target="_blank" rel="noreferrer">
                      <img src={asset.public_url} alt="Generated output" />
                    </a>
                  ) : null
                )}
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
