"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";

type Job = {
  id: string;
  vague_prompt: string;
  generation_params?: Record<string, unknown> | null;
  mode: "auto" | "approval";
  status: string;
  error_message: string | null;
  detailed_prompt: string | null;
  updated_at: string;
  created_at: string;
  generated_assets?: Array<{ id: string; public_url: string | null }>;
  reference_previews?: Array<{ id: string; preview_url: string | null; role: string }>;
  optimistic?: boolean;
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

const JOBS_CACHE_KEY = "image-automation-jobs-cache-v1";
const ACTIVE_POLL_MS = 5000;
const IDLE_POLL_MS = 5000;
const FULL_SYNC_EVERY_POLLS = 4;
const OPTIMISTIC_EVENT = "jobs:optimistic-create";
const OPTIMISTIC_DONE_EVENT = "jobs:optimistic-complete";
const OPTIMISTIC_FAIL_EVENT = "jobs:optimistic-fail";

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

function DownloadIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 3.5a.75.75 0 0 1 .75.75v6.19l1.97-1.97a.75.75 0 1 1 1.06 1.06l-3.25 3.25a.75.75 0 0 1-1.06 0L6.22 9.53a.75.75 0 0 1 1.06-1.06l1.97 1.97V4.25A.75.75 0 0 1 10 3.5ZM5 14.75A.75.75 0 0 1 5.75 14h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1-.75-.75Z" fill="currentColor" />
    </svg>
  );
}

function SparkIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10.62 2.78a.75.75 0 0 0-1.24 0L7.6 5.52 4.86 7.3a.75.75 0 0 0 0 1.24L7.6 10.32l1.78 2.74a.75.75 0 0 0 1.24 0l1.78-2.74 2.74-1.78a.75.75 0 0 0 0-1.24L12.4 5.52l-1.78-2.74ZM4.75 12.75a.75.75 0 0 1 .7.48l.57 1.42 1.42.57a.75.75 0 0 1 0 1.4l-1.42.57-.57 1.42a.75.75 0 0 1-1.4 0l-.57-1.42-1.42-.57a.75.75 0 0 1 0-1.4l1.42-.57.57-1.42a.75.75 0 0 1 .7-.48Zm10.5.5a.75.75 0 0 1 .7.48l.35.87.87.35a.75.75 0 0 1 0 1.4l-.87.35-.35.87a.75.75 0 0 1-1.4 0l-.35-.87-.87-.35a.75.75 0 0 1 0-1.4l.87-.35.35-.87a.75.75 0 0 1 .7-.48Z" fill="currentColor" />
    </svg>
  );
}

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

type AssetSelection = {
  assetId: string;
  assetUrl: string;
  index: number;
  job: Job;
};

type PreviewFile = {
  file: File;
  previewUrl: string;
};

export function JobList() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSuccessfulLoad, setHasSuccessfulLoad] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [requestStartedAt, setRequestStartedAt] = useState<number | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<AssetSelection | null>(null);
  const [improviseAsset, setImproviseAsset] = useState<AssetSelection | null>(null);
  const [improviseText, setImproviseText] = useState("");
  const [improviseFiles, setImproviseFiles] = useState<PreviewFile[]>([]);
  const [improviseDragActive, setImproviseDragActive] = useState(false);
  const [submittingImprovise, setSubmittingImprovise] = useState<string | null>(null);
  const [portalReady, setPortalReady] = useState(false);
  const [, setNow] = useState(Date.now());
  const improviseInputRef = useRef<HTMLInputElement | null>(null);
  const improviseFilesRef = useRef<PreviewFile[]>([]);
  const inFlightRef = useRef(false);
  const jobsRef = useRef<Job[]>([]);

  const mergeOptimisticJobs = (nextJobs: Job[]): Job[] => {
    const optimisticJobs = jobsRef.current.filter((job) => job.optimistic);
    const nextIds = new Set(nextJobs.map((job) => job.id));
    return [...optimisticJobs.filter((job) => !nextIds.has(job.id)), ...nextJobs];
  };

  const load = async (includeRefs = false): Promise<Job[] | null> => {
    if (inFlightRef.current) return null;
    inFlightRef.current = true;
    setLoading(true);
    setRequestStartedAt(Date.now());

    try {
      const query = includeRefs
        ? "includeRefs=1&includePrompts=1&limit=50"
        : "includeRefs=0&includePrompts=0&limit=20";
      const res = await fetch(`/api/jobs?${query}`, { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }

      const json = (await res.json()) as { data?: Job[] };
      const nextJobs = json.data ?? [];
      const existingById = new Map(jobsRef.current.map((job) => [job.id, job]));
      const mergedJobs = nextJobs.map((job) => {
        if (job.detailed_prompt) return job;
        const previous = existingById.get(job.id);
        return previous?.detailed_prompt ? { ...job, detailed_prompt: previous.detailed_prompt } : job;
      });
      setJobs(mergeOptimisticJobs(mergedJobs));
      setHasSuccessfulLoad(true);
      setLoadError(null);
      try {
        window.localStorage.setItem(JOBS_CACHE_KEY, JSON.stringify(mergedJobs));
      } catch {
        // Ignore cache write errors.
      }
      return mergedJobs;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load jobs.";
      setLoadError(message);
      return null;
    } finally {
      setLoading(false);
      setRequestStartedAt(null);
      inFlightRef.current = false;
    }
  };

  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);

  useEffect(() => {
    const onOptimisticCreate = (event: Event) => {
      const detail = (event as CustomEvent<{ jobs: Job[] }>).detail;
      if (!detail?.jobs?.length) return;
      setJobs((current) => [...detail.jobs, ...current]);
    };

    const onOptimisticComplete = (event: Event) => {
      const detail = (event as CustomEvent<{ ids: string[] }>).detail;
      const ids = new Set(detail?.ids ?? []);
      if (!ids.size) return;
      setJobs((current) => current.filter((job) => !ids.has(job.id)));
      void load(true);
    };

    const onOptimisticFail = (event: Event) => {
      const detail = (event as CustomEvent<{ ids: string[] }>).detail;
      const ids = new Set(detail?.ids ?? []);
      if (!ids.size) return;
      setJobs((current) => current.filter((job) => !ids.has(job.id)));
    };

    window.addEventListener(OPTIMISTIC_EVENT, onOptimisticCreate as EventListener);
    window.addEventListener(OPTIMISTIC_DONE_EVENT, onOptimisticComplete as EventListener);
    window.addEventListener(OPTIMISTIC_FAIL_EVENT, onOptimisticFail as EventListener);

    return () => {
      window.removeEventListener(OPTIMISTIC_EVENT, onOptimisticCreate as EventListener);
      window.removeEventListener(OPTIMISTIC_DONE_EVENT, onOptimisticComplete as EventListener);
      window.removeEventListener(OPTIMISTIC_FAIL_EVENT, onOptimisticFail as EventListener);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let nextPollTimer: ReturnType<typeof setTimeout> | null = null;
    let pollCount = 0;

    const scheduleNextPoll = (delayMs: number) => {
      if (cancelled) return;
      nextPollTimer = setTimeout(() => {
        void runPollCycle();
      }, delayMs);
    };

    const runPollCycle = async () => {
      if (cancelled) return;
      pollCount += 1;
      const includeRefs = pollCount % FULL_SYNC_EVERY_POLLS === 0;
      const latestJobs = (await load(includeRefs)) ?? jobsRef.current;
      const hasActiveJobs = latestJobs.some((job) => ACTIVE_STATUSES.has(job.status));
      scheduleNextPoll(hasActiveJobs ? ACTIVE_POLL_MS : IDLE_POLL_MS);
    };

    try {
      const cached = window.localStorage.getItem(JOBS_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as Job[];
        if (Array.isArray(parsed) && parsed.length) {
          setJobs(parsed);
        }
      }
    } catch {
      // Ignore cache read errors.
    }

    void load(false).then(async () => {
      const syncedJobs = await load(true);
      const latestJobs = syncedJobs ?? jobsRef.current;
      const hasActiveJobs = latestJobs.some((job) => ACTIVE_STATUSES.has(job.status));
      scheduleNextPoll(hasActiveJobs ? ACTIVE_POLL_MS : IDLE_POLL_MS);
    });

    const clockTimer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      cancelled = true;
      if (nextPollTimer) clearTimeout(nextPollTimer);
      clearInterval(clockTimer);
    };
  }, []);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    improviseFilesRef.current = improviseFiles;
  }, [improviseFiles]);

  useEffect(() => {
    return () => {
      for (const entry of improviseFilesRef.current) {
        URL.revokeObjectURL(entry.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (!previewAsset) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPreviewAsset(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewAsset]);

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

  const clearImproviseComposer = () => {
    for (const entry of improviseFilesRef.current) {
      URL.revokeObjectURL(entry.previewUrl);
    }
    improviseFilesRef.current = [];
    setImproviseAsset(null);
    setImproviseText("");
    setImproviseFiles([]);
    setImproviseDragActive(false);
    if (improviseInputRef.current) {
      improviseInputRef.current.value = "";
    }
  };

  const setImproviseTarget = (selection: AssetSelection | null) => {
    if (!selection) {
      clearImproviseComposer();
      return;
    }

    if (improviseAsset?.assetId === selection.assetId) {
      clearImproviseComposer();
      return;
    }

    for (const entry of improviseFilesRef.current) {
      URL.revokeObjectURL(entry.previewUrl);
    }
    improviseFilesRef.current = [];
    setImproviseAsset(selection);
    setImproviseText("");
    setImproviseFiles([]);
    setImproviseDragActive(false);
    if (improviseInputRef.current) {
      improviseInputRef.current.value = "";
    }
  };

  const addImproviseFiles = (incoming: File[]) => {
    const imageFiles = incoming.filter((file) => file.type.startsWith("image/"));
    if (!imageFiles.length) return;

    setImproviseFiles((prev) => [
      ...prev,
      ...imageFiles.map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file)
      }))
    ]);
  };

  const removeImproviseFile = (index: number) => {
    setImproviseFiles((prev) => {
      const next = [...prev];
      const removed = next.splice(index, 1)[0];
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return next;
    });
  };

  const uploadImproviseFile = async (file: File): Promise<string> => {
    const body = new FormData();
    body.append("file", file);
    body.append("folder", "incoming");

    const res = await fetch("/api/media/upload-url", {
      method: "POST",
      body
    });
    const json = (await res.json()) as {
      error?: string;
      data?: { path?: string };
    };
    if (!res.ok || !json.data?.path) {
      throw new Error(json.error ?? "Failed to prepare improvise reference upload.");
    }

    return json.data.path;
  };

  const submitImprovise = async (job: Job, assetUrl: string) => {
    if (!improviseText.trim()) return;

    setSubmittingImprovise(job.id);
    try {
      const uploadedRefs = await Promise.all(
        improviseFiles.map(async (entry) => ({
          path: await uploadImproviseFile(entry.file),
          role: "other" as const
        }))
      );

      const res = await fetch(`/api/jobs/${job.id}/improvise`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changes: improviseText, assetUrl, uploadedRefs })
      });

      if (!res.ok) return;

      clearImproviseComposer();
      await load();
    } finally {
      setSubmittingImprovise(null);
    }
  };

  const onImproviseInput = (event: ChangeEvent<HTMLInputElement>) => {
    addImproviseFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  };

  const onImproviseDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setImproviseDragActive(true);
  };

  const onImproviseDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setImproviseDragActive(true);
  };

  const onImproviseDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setImproviseDragActive(false);
  };

  const onImproviseDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setImproviseDragActive(false);
    addImproviseFiles(Array.from(event.dataTransfer.files ?? []));
  };

  const requestAgeSeconds = requestStartedAt ? Math.max(0, Math.floor((Date.now() - requestStartedAt) / 1000)) : 0;
  const statusText = loading
    ? requestAgeSeconds >= 4
      ? `Loading from API... ${requestAgeSeconds}s`
      : "Refreshing..."
    : loadError
      ? "Refresh issue. Retrying..."
      : "Adaptive refresh (5s active, 15s idle)";

  return (
    <section className="panel panel-elevated results-panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Results</span>
          <h2>Live batch activity</h2>
        </div>
        <span className="tiny">{statusText}</span>
      </div>

      <div className="list" style={{ marginTop: 12 }}>
        {jobs.map((job) => {
          const meta = statusMeta[job.status] ?? { label: job.status, hint: "" };
          const active = ACTIVE_STATUSES.has(job.status);
          const elapsed = formatElapsed(job.created_at, active ? undefined : job.updated_at);
          const displayPrompt =
            typeof job.generation_params?.displayPrompt === "string" && job.generation_params.displayPrompt.trim()
              ? job.generation_params.displayPrompt.trim()
              : job.vague_prompt;
          const promptLineCount = displayPrompt.split(/\r?\n/).length;
          const shouldCollapsePrompt = promptLineCount > 2;
          const generationModelCandidate =
            job.generation_params?.geminiModel ?? job.generation_params?.imageModel ?? job.generation_params?.model;
          const generationModel =
            typeof generationModelCandidate === "string" && generationModelCandidate.trim()
              ? generationModelCandidate.trim()
              : null;
          const hideExpandedPrompt = Boolean(job.generation_params?.hideExpandedPrompt);

          return (
            <article key={job.id} className={`job ${active ? "job-active" : ""}`}>
              <div className="job-top">
                <div>
                  <div className="job-meta-row">
                    <div className="meta">{job.id.slice(0, 8)}</div>
                    {generationModel ? <span className="job-model-tag tiny">Model: {generationModel}</span> : null}
                  </div>
                  {shouldCollapsePrompt ? (
                    <details className="job-prompt-details">
                      <summary className="tiny">Prompt ({promptLineCount} lines)</summary>
                      <pre className="job-prompt prompt-preview">{displayPrompt}</pre>
                    </details>
                  ) : (
                    <div className="job-prompt">{displayPrompt}</div>
                  )}
                </div>
                <span className={`status ${job.status}`}>{meta.label}</span>
              </div>

              <div className="job-submeta">
                <span>{meta.hint}</span>
                <span>{active ? `Running ${elapsed}` : `Took ${elapsed}`}</span>
              </div>

              {job.reference_previews?.length ? (
                <div className="input-previews">
                  {job.reference_previews.slice(0, 5).map((ref, index) =>
                    ref.preview_url ? (
                      <div key={ref.id} className="input-thumb" title={ref.role}>
                        <img src={ref.preview_url} alt={`Input reference ${index + 1}`} />
                      </div>
                    ) : null
                  )}
                </div>
              ) : null}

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

              {job.detailed_prompt && !hideExpandedPrompt ? (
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
                <>
                  <div className="asset-grid">
                    {job.generated_assets.map((asset, index) =>
                      asset.public_url ? (
                        <div key={asset.id} className="asset-card">
                          <div className="generated-image-wrap">
                            <button
                              type="button"
                              className="asset-preview-trigger"
                              onClick={() =>
                                setPreviewAsset({
                                  assetId: asset.id,
                                  assetUrl: asset.public_url!,
                                  index,
                                  job
                                })
                              }
                              title="Open image preview"
                            >
                              <img src={asset.public_url} alt={`Generated output ${index + 1}`} />
                            </button>
                            <button
                              type="button"
                              className="overlay-icon top"
                              onClick={() =>
                                downloadAsset(
                                  asset.public_url!,
                                  `job-${job.id.slice(0, 8)}-${index + 1}.png`,
                                  asset.id
                                )
                              }
                              title="Download image"
                            >
                              <DownloadIcon />
                            </button>
                            <button
                              type="button"
                              className="overlay-icon bottom"
                              onClick={() => {
                                setImproviseTarget({
                                  assetId: asset.id,
                                  assetUrl: asset.public_url!,
                                  index,
                                  job
                                });
                              }}
                              title="Improvise from this image"
                            >
                              <SparkIcon />
                            </button>
                          </div>
                        </div>
                      ) : null
                    )}
                  </div>

                  {improviseAsset?.job.id === job.id ? (
                    <div className="improvise-box job-improvise-box">
                      <div
                        className={`improvise-input-row ${improviseDragActive ? "drag-active" : ""}`}
                        onDragEnter={onImproviseDragEnter}
                        onDragOver={onImproviseDragOver}
                        onDragLeave={onImproviseDragLeave}
                        onDrop={onImproviseDrop}
                      >
                        <textarea
                          value={improviseText}
                          onChange={(e) => setImproviseText(e.target.value)}
                          placeholder="Describe the changes you want while keeping the quality high."
                        />
                        <button
                          type="button"
                          className="improvise-attach-button"
                          title="Attach or drag reference images"
                          aria-label="Attach or drag reference images"
                          onClick={() => improviseInputRef.current?.click()}
                        >
                          <ImageIcon />
                        </button>
                      </div>
                      {improviseFiles.length ? (
                        <div className="improvise-reference-list">
                          {improviseFiles.map((entry, index) => (
                            <div key={`${entry.file.name}-${index}`} className="improvise-reference-chip">
                              <span className="improvise-reference-order">{index + 1}</span>
                              <img src={entry.previewUrl} alt={entry.file.name} />
                              <span title={entry.file.name}>{entry.file.name}</span>
                              <button type="button" onClick={() => removeImproviseFile(index)}>
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : null}
                      <div className="actions">
                        <button
                          className="primary"
                          type="button"
                          disabled={submittingImprovise === job.id || !improviseText.trim()}
                          onClick={() => {
                            void submitImprovise(job, improviseAsset.assetUrl);
                          }}
                        >
                          {submittingImprovise === job.id ? "Submitting..." : "Create improvised job"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            clearImproviseComposer();
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                </>
              ) : null}
            </article>
          );
        })}

        {!jobs.length && !hasSuccessfulLoad ? (
          <div className="empty-state">
            <strong>Loading previous jobs...</strong>
            <span>
              {loadError
                ? `Still trying to reach the API (${loadError}).`
                : "Fetching your recent generations and queue activity."}
            </span>
          </div>
        ) : null}

        {!jobs.length && hasSuccessfulLoad ? (
          <div className="empty-state">
            <strong>No jobs yet</strong>
            <span>Your submitted batches will appear here with progress, elapsed time, and outputs.</span>
          </div>
        ) : null}
      </div>

      {previewAsset && portalReady
        ? createPortal(
            <div className="settings-overlay" role="dialog" aria-modal="true" aria-label="Generated image preview">
              <button
                type="button"
                className="settings-backdrop"
                aria-label="Close image preview"
                onClick={() => setPreviewAsset(null)}
              />
              <div className="settings-drawer asset-preview-modal-shell">
                <div className="settings-sheet asset-preview-modal">
                  <div className="asset-preview-header">
                    <div>
                      <span className="eyebrow">Preview</span>
                      <h3>{`Generated output ${previewAsset.index + 1}`}</h3>
                    </div>
                    <div className="asset-preview-actions">
                      <button
                        type="button"
                        className="overlay-icon preview"
                        onClick={() =>
                          downloadAsset(
                            previewAsset.assetUrl,
                            `job-${previewAsset.job.id.slice(0, 8)}-${previewAsset.index + 1}.png`,
                            previewAsset.assetId
                          )
                        }
                        title="Download image"
                      >
                        <DownloadIcon />
                      </button>
                      <button
                        type="button"
                        className="overlay-icon preview"
                        onClick={() => {
                          setImproviseTarget(previewAsset);
                        }}
                        title="Improvise from this image"
                      >
                        <SparkIcon />
                      </button>
                      <button type="button" className="compact-button" onClick={() => setPreviewAsset(null)}>
                        Close
                      </button>
                    </div>
                  </div>

                  <div className="asset-preview-frame">
                    <img src={previewAsset.assetUrl} alt={`Generated output ${previewAsset.index + 1}`} />
                  </div>

                  {improviseAsset?.assetId === previewAsset.assetId ? (
                    <div className="improvise-box asset-preview-improvise">
                      <div
                        className={`improvise-input-row ${improviseDragActive ? "drag-active" : ""}`}
                        onDragEnter={onImproviseDragEnter}
                        onDragOver={onImproviseDragOver}
                        onDragLeave={onImproviseDragLeave}
                        onDrop={onImproviseDrop}
                      >
                        <textarea
                          value={improviseText}
                          onChange={(e) => setImproviseText(e.target.value)}
                          placeholder="Describe the changes you want while keeping the quality high."
                        />
                        <button
                          type="button"
                          className="improvise-attach-button"
                          title="Attach or drag reference images"
                          aria-label="Attach or drag reference images"
                          onClick={() => improviseInputRef.current?.click()}
                        >
                          <ImageIcon />
                        </button>
                      </div>
                      {improviseFiles.length ? (
                        <div className="improvise-reference-list">
                          {improviseFiles.map((entry, index) => (
                            <div key={`${entry.file.name}-${index}`} className="improvise-reference-chip">
                              <span className="improvise-reference-order">{index + 1}</span>
                              <img src={entry.previewUrl} alt={entry.file.name} />
                              <span title={entry.file.name}>{entry.file.name}</span>
                              <button type="button" onClick={() => removeImproviseFile(index)}>
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : null}
                      <div className="actions">
                        <button
                          className="primary"
                          type="button"
                          disabled={submittingImprovise === previewAsset.job.id || !improviseText.trim()}
                          onClick={() => {
                            void submitImprovise(previewAsset.job, previewAsset.assetUrl);
                          }}
                        >
                          {submittingImprovise === previewAsset.job.id ? "Submitting..." : "Create improvised job"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            clearImproviseComposer();
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
      <input
        ref={improviseInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={onImproviseInput}
        style={{ display: "none" }}
      />
    </section>
  );
}
