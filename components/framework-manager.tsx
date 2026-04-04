"use client";

import { useEffect, useState } from "react";
import {
  defaultFrameworkInstructions,
  frameworkInstructionsFromTemplate,
  frameworkSummaryFromTemplate
} from "@/lib/frameworks";

type Framework = {
  id: string;
  name: string;
  template_json: Record<string, unknown>;
};

type Props = {
  onSelect: (frameworkId: string) => void;
};

function ChevronIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M5.2 7.2a1 1 0 0 1 1.4 0L10 10.6l3.4-3.4a1 1 0 1 1 1.4 1.4l-4.1 4.1a1 1 0 0 1-1.4 0L5.2 8.6a1 1 0 0 1 0-1.4Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function FrameworkManager({ onSelect }: Props) {
  const [frameworks, setFrameworks] = useState<Framework[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [name, setName] = useState("API Prompt Expansion");
  const [templateText, setTemplateText] = useState(defaultFrameworkInstructions);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  const activeFramework = frameworks.find((item) => item.id === selectedId) ?? null;

  const applyDraft = (framework?: Framework | null) => {
    if (!framework) {
      setEditingId(null);
      setSelectedId("");
      setName("API Prompt Expansion");
      setTemplateText(defaultFrameworkInstructions);
      onSelect("");
      return;
    }

    setEditingId(framework.id);
    setSelectedId(framework.id);
    setName(framework.name);
    setTemplateText(frameworkInstructionsFromTemplate(framework.template_json));
    onSelect(framework.id);
  };

  const load = async (preferredId?: string) => {
    const res = await fetch("/api/frameworks");
    const json = (await res.json()) as { data?: Framework[]; error?: string };

    if (json.error) {
      setMessage(json.error);
      return;
    }

    const nextFrameworks = json.data ?? [];
    setFrameworks(nextFrameworks);

    const activeFramework =
      nextFrameworks.find((item) => item.id === preferredId) ??
      nextFrameworks.find((item) => item.id === selectedId) ??
      nextFrameworks[0] ??
      null;

    applyDraft(activeFramework);
  };

  useEffect(() => {
    void load();
  }, []);

  const save = async () => {
    if (!name.trim()) {
      setMessage("Give this framework a name first.");
      return;
    }

    if (!templateText.trim()) {
      setMessage("Add plain-language instructions for the framework.");
      return;
    }

    setSaving(true);
    setMessage("");

    const endpoint = editingId ? `/api/frameworks/${editingId}` : "/api/frameworks";
    const method = editingId ? "PUT" : "POST";
    const res = await fetch(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, templateText })
    });
    const json = (await res.json()) as { data?: Framework; error?: string };

    setSaving(false);
    if (!res.ok || json.error) {
      setMessage(json.error ?? "Failed to save framework.");
      return;
    }

    const nextId = json.data?.id ?? editingId ?? "";
    await load(nextId);
    setMessage(editingId ? "Framework updated." : "Framework created.");
  };

  const remove = async (framework: Framework) => {
    const confirmed = window.confirm(`Delete framework "${framework.name}"?`);
    if (!confirmed) return;

    const previousFrameworks = frameworks;
    const nextFrameworks = frameworks.filter((item) => item.id !== framework.id);
    setFrameworks(nextFrameworks);

    if (framework.id === selectedId) {
      const nextActive = nextFrameworks[0] ?? null;
      applyDraft(nextActive);
    }

    setMessage("Deleting framework...");
    const res = await fetch(`/api/frameworks/${framework.id}`, { method: "DELETE" });
    const json = (await res.json()) as { error?: string };
    if (!res.ok || json.error) {
      setFrameworks(previousFrameworks);
      const original = previousFrameworks.find((item) => item.id === selectedId) ?? framework;
      applyDraft(original);
      setMessage(json.error ?? "Failed to delete framework.");
      return;
    }

    setMessage("Framework deleted.");
  };

  return (
    <>
      <section className="panel panel-elevated framework-panel">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Frameworks</span>
            <h2>Prompt recipes in plain language</h2>
          </div>
          <div className="framework-header-actions">
            <button
              type="button"
              className="ghost-button compact-button"
              onClick={() => {
                setMessage("");
                applyDraft(null);
                setPanelCollapsed(false);
              }}
            >
              New framework
            </button>
            <button
              type="button"
              className="ghost-button compact-button framework-toggle"
              aria-expanded={!panelCollapsed}
              aria-label={panelCollapsed ? "Expand frameworks panel" : "Collapse frameworks panel"}
              onClick={() => setPanelCollapsed((prev) => !prev)}
            >
              <ChevronIcon />
            </button>
          </div>
        </div>

        {panelCollapsed ? (
          <div className="framework-collapsed">
            <button
              type="button"
              className="framework-collapsed-summary"
              onClick={() => setPanelCollapsed(false)}
            >
              <span className="tiny">Active framework</span>
              <strong>{activeFramework?.name || name || "New framework draft"}</strong>
              <span>
                {activeFramework
                  ? frameworkSummaryFromTemplate(activeFramework.template_json)
                  : "Expand to edit or switch frameworks."}
              </span>
            </button>
          </div>
        ) : (
          <div className="framework-layout">
            <div className="framework-list">
              {frameworks.length ? (
                frameworks.map((framework) => (
                  <div
                    key={framework.id}
                    className={`framework-card ${selectedId === framework.id ? "selected" : ""}`}
                  >
                    <button
                      type="button"
                      className="framework-select"
                      onClick={() => {
                        setMessage("");
                        applyDraft(framework);
                        setPanelCollapsed(false);
                      }}
                    >
                      <strong>{framework.name}</strong>
                      <span>{frameworkSummaryFromTemplate(framework.template_json)}</span>
                    </button>
                    {selectedId === framework.id ? (
                      <button
                        type="button"
                        className="subtle-link"
                        onClick={() => {
                          void remove(framework);
                        }}
                      >
                        Delete framework
                      </button>
                    ) : null}
                  </div>
                ))
              ) : (
                <div className="empty-state">
                  <strong>No saved frameworks yet</strong>
                  <span>Start with the default prompt-expansion framework and tailor it to your workflow.</span>
                </div>
              )}
            </div>

            <div className="framework-editor">
              <div>
                <label className="label">Framework name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Example: Product editorial expansion"
                />
              </div>

              <div>
                <div className="label-row">
                  <label className="label">Framework instructions</label>
                  <button type="button" className="ghost-button compact-button" onClick={() => setEditorOpen(true)}>
                    Expand editor
                  </button>
                </div>
                <textarea
                  className="framework-textarea compact"
                  value={templateText}
                  onChange={(e) => setTemplateText(e.target.value)}
                  placeholder="Explain how the prompt should be expanded, what layers matter, and what to avoid."
                />
              </div>

              <div className="actions">
                <button className="primary" onClick={save} disabled={saving}>
                  {saving ? "Saving..." : editingId ? "Save changes" : "Create framework"}
                </button>
                {editingId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setSelectedId("");
                      setName(`${name} copy`);
                      onSelect("");
                      setMessage("Creating a new copy from the current framework.");
                      setPanelCollapsed(false);
                    }}
                  >
                    Duplicate as new
                  </button>
                ) : null}
                {message ? <span className="tiny">{message}</span> : null}
              </div>
            </div>
          </div>
        )}
      </section>

      {editorOpen ? (
        <div className="settings-overlay" role="dialog" aria-modal="true">
          <div className="settings-backdrop" onClick={() => setEditorOpen(false)} />
          <div className="settings-drawer framework-modal">
            <section className="settings-sheet">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">Framework editor</span>
                  <h2>{name || "Framework instructions"}</h2>
                </div>
                <button type="button" className="ghost-button" onClick={() => setEditorOpen(false)}>
                  Close
                </button>
              </div>
              <div style={{ marginTop: 12 }}>
                <textarea
                  className="framework-textarea modal"
                  value={templateText}
                  onChange={(e) => setTemplateText(e.target.value)}
                />
              </div>
            </section>
          </div>
        </div>
      ) : null}
    </>
  );
}
