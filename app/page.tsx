"use client";

import { useState } from "react";
import { FrameworkManager } from "@/components/framework-manager";
import { JobForm } from "@/components/job-form";
import { JobList } from "@/components/job-list";
import { SettingsPanel } from "@/components/settings-panel";

export default function HomePage() {
  const [frameworkId, setFrameworkId] = useState("");

  return (
    <main className="page">
      <header className="header">
        <div>
          <h1 className="title">Image Automation Workbench</h1>
          <p className="subtitle">
            Vague prompt + ordered references -&gt; detailed prompt -&gt; Gemini generation in parallel.
          </p>
        </div>
        <span className="pill">single-user v1</span>
      </header>

      <section className="grid">
        <div className="stack">
          <SettingsPanel />
          <FrameworkManager onSelect={setFrameworkId} />
        </div>
        <div className="stack">
          <JobForm selectedFrameworkId={frameworkId} onSubmitted={() => undefined} />
        </div>
      </section>

      <section className="stack" style={{ marginTop: "1rem" }}>
        <JobList />
      </section>
    </main>
  );
}
