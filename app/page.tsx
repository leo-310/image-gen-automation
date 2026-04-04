"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { ResolvedProductSource } from "@/lib/types";

const FrameworkManager = dynamic(
  () => import("@/components/framework-manager").then((mod) => mod.FrameworkManager),
  { ssr: false, loading: () => <PanelSkeleton variant="framework" /> }
);
const ProductSourcePanel = dynamic(
  () => import("@/components/product-source-panel").then((mod) => mod.ProductSourcePanel),
  { ssr: false, loading: () => <PanelSkeleton variant="product" /> }
);
const JobForm = dynamic(() => import("@/components/job-form").then((mod) => mod.JobForm), {
  ssr: false,
  loading: () => <PanelSkeleton variant="jobForm" />
});
const JobList = dynamic(() => import("@/components/job-list").then((mod) => mod.JobList), {
  ssr: false,
  loading: () => <PanelSkeleton variant="results" />
});
const SettingsPanel = dynamic(() => import("@/components/settings-panel").then((mod) => mod.SettingsPanel), {
  ssr: false,
  loading: () => <PanelSkeleton variant="settings" />
});

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M10.9 2.4a1 1 0 0 1 1.95 0l.33 1.7a7.98 7.98 0 0 1 1.83.76l1.5-.9a1 1 0 0 1 1.37.36l.98 1.7a1 1 0 0 1-.25 1.3l-1.35 1.06c.1.41.15.84.15 1.27s-.05.86-.15 1.28l1.35 1.05a1 1 0 0 1 .25 1.31l-.98 1.7a1 1 0 0 1-1.37.36l-1.5-.9a7.98 7.98 0 0 1-1.83.76l-.33 1.7a1 1 0 0 1-1.95 0l-.33-1.7a7.98 7.98 0 0 1-1.83-.76l-1.5.9a1 1 0 0 1-1.37-.36l-.98-1.7a1 1 0 0 1 .25-1.31l1.35-1.05A5.52 5.52 0 0 1 6.9 10c0-.43.05-.86.15-1.27L5.7 7.67a1 1 0 0 1-.25-1.3l.98-1.7a1 1 0 0 1 1.37-.36l1.5.9c.58-.33 1.19-.58 1.83-.76l.33-1.7ZM12 15.1a3.1 3.1 0 1 0 0-6.2 3.1 3.1 0 0 0 0 6.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

type SkeletonVariant = "framework" | "product" | "jobForm" | "results" | "settings";

function PanelSkeleton({ variant }: { variant: SkeletonVariant }) {
  if (variant === "results") {
    return (
      <section className="panel panel-elevated results-panel skeleton-shell" aria-hidden="true">
        <div className="skeleton-row">
          <div className="skeleton-block skeleton-eyebrow" />
          <div className="skeleton-block skeleton-chip" />
        </div>
        <div className="skeleton-block skeleton-heading" />
        <div className="skeleton-job-list">
          <div className="skeleton-job" />
          <div className="skeleton-job" />
        </div>
      </section>
    );
  }

  if (variant === "settings") {
    return (
      <section className="settings-sheet skeleton-shell" aria-hidden="true">
        <div className="skeleton-row">
          <div className="skeleton-block skeleton-heading" style={{ marginTop: 0 }} />
          <div className="skeleton-block skeleton-button ghost" />
        </div>
        <div className="skeleton-block skeleton-line" />
        <div className="skeleton-block skeleton-line short" />
        <div className="skeleton-row" style={{ marginTop: 12 }}>
          <div className="skeleton-block skeleton-input wide" />
          <div className="skeleton-block skeleton-input wide" />
        </div>
        <div className="skeleton-row" style={{ marginTop: 10 }}>
          <div className="skeleton-block skeleton-input wide" />
          <div className="skeleton-block skeleton-input wide" />
        </div>
        <div className="skeleton-block skeleton-button" style={{ marginTop: 14 }} />
      </section>
    );
  }

  if (variant === "framework") {
    return (
      <section className="panel panel-elevated skeleton-shell" aria-hidden="true">
        <div className="skeleton-row">
          <div className="skeleton-block skeleton-eyebrow" />
          <div className="skeleton-block skeleton-chip" />
        </div>
        <div className="skeleton-block skeleton-heading" />
        <div className="skeleton-block skeleton-line" />
        <div className="skeleton-block skeleton-line short" />
        <div className="skeleton-layout">
          <div className="skeleton-list">
            <div className="skeleton-block skeleton-card" />
            <div className="skeleton-block skeleton-card" />
          </div>
          <div className="skeleton-editor">
            <div className="skeleton-block skeleton-input" />
            <div className="skeleton-block skeleton-textarea" />
            <div className="skeleton-block skeleton-button" />
          </div>
        </div>
      </section>
    );
  }

  if (variant === "product") {
    return (
      <section className="panel panel-elevated skeleton-shell" aria-hidden="true">
        <div className="skeleton-row">
          <div className="skeleton-block skeleton-eyebrow" />
          <div className="skeleton-block skeleton-chip" />
        </div>
        <div className="skeleton-block skeleton-heading" />
        <div className="skeleton-block skeleton-line" />
        <div className="skeleton-product-row">
          <div className="skeleton-block skeleton-input wide" />
          <div className="skeleton-block skeleton-button" />
          <div className="skeleton-block skeleton-button ghost" />
        </div>
      </section>
    );
  }

  return (
    <section className="panel panel-elevated skeleton-shell" aria-hidden="true">
      <div className="skeleton-row">
        <div className="skeleton-block skeleton-eyebrow" />
        <div className="skeleton-block skeleton-chip" />
      </div>
      <div className="skeleton-block skeleton-heading" />
      <div className="skeleton-block skeleton-textarea tall" />
      <div className="skeleton-row">
        <div className="skeleton-block skeleton-input" />
        <div className="skeleton-block skeleton-input" />
      </div>
      <div className="skeleton-block skeleton-dropzone" />
      <div className="skeleton-block skeleton-button" />
    </section>
  );
}

export default function HomePage() {
  const [frameworkId, setFrameworkId] = useState("");
  const [productSource, setProductSource] = useState<ResolvedProductSource | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void import("@/components/settings-panel");
    }, 1200);

    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="page">
      <section className="hero-shell">
        <header className="hero">
          <div className="hero-bar">
            <h1 className="hero-title">Image Automation Studio</h1>
            <button
              type="button"
              className="icon-button"
              onClick={() => setSettingsOpen((current) => !current)}
              aria-expanded={settingsOpen}
              aria-label="Open settings"
            >
              <SettingsIcon />
              <span>Settings</span>
            </button>
          </div>
        </header>
      </section>

      {settingsOpen ? (
        <div className="settings-overlay" role="dialog" aria-modal="true">
          <div className="settings-backdrop" onClick={() => setSettingsOpen(false)} />
          <div className="settings-drawer">
            <SettingsPanel onClose={() => setSettingsOpen(false)} />
          </div>
        </div>
      ) : null}

      <section className="workspace-grid">
        <div className="stack">
          <FrameworkManager onSelect={setFrameworkId} />
          <ProductSourcePanel value={productSource} onChange={setProductSource} />
          <JobForm
            selectedFrameworkId={frameworkId}
            productSource={productSource}
            onSubmitted={() => undefined}
          />
        </div>
        <div className="stack sticky-rail">
          <JobList />
        </div>
      </section>
    </main>
  );
}
