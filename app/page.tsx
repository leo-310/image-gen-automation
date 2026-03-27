"use client";

import { useState } from "react";
import { FrameworkManager } from "@/components/framework-manager";
import { JobForm } from "@/components/job-form";
import { JobList } from "@/components/job-list";
import { SettingsPanel } from "@/components/settings-panel";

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

export default function HomePage() {
  const [frameworkId, setFrameworkId] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);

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
          <JobForm selectedFrameworkId={frameworkId} onSubmitted={() => undefined} />
        </div>
        <div className="stack sticky-rail">
          <JobList />
        </div>
      </section>
    </main>
  );
}
