"use client";

import { useEffect, useState } from "react";

type SettingsState = {
  openAiApiKey: string;
  geminiApiKey: string;
  dailyCapUsd: number;
  batchCapUsd: number;
  softThresholdPercent: number;
};

const defaults: SettingsState = {
  openAiApiKey: "",
  geminiApiKey: "",
  dailyCapUsd: 25,
  batchCapUsd: 5,
  softThresholdPercent: 80
};

export function SettingsPanel() {
  const [state, setState] = useState<SettingsState>(defaults);
  const [hasOpenAiKey, setHasOpenAiKey] = useState(false);
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const load = async () => {
      const res = await fetch("/api/settings");
      const json = (await res.json()) as {
        error?: string;
        data?: {
          hasOpenAiKey?: boolean;
          hasGeminiKey?: boolean;
          dailyCapUsd?: number;
          batchCapUsd?: number;
          softThresholdPercent?: number;
        };
      };

      if (!res.ok || json.error || !json.data) {
        if (json.error) setMessage(`Error: ${json.error}`);
        return;
      }

      setHasOpenAiKey(Boolean(json.data.hasOpenAiKey));
      setHasGeminiKey(Boolean(json.data.hasGeminiKey));
      setState((prev) => ({
        ...prev,
        dailyCapUsd: Number(json.data?.dailyCapUsd ?? prev.dailyCapUsd),
        batchCapUsd: Number(json.data?.batchCapUsd ?? prev.batchCapUsd),
        softThresholdPercent: Number(json.data?.softThresholdPercent ?? prev.softThresholdPercent)
      }));
    };

    void load();
  }, []);

  const update = (key: keyof SettingsState, value: string) => {
    const parsed = Number(value);
    setState((prev) => ({
      ...prev,
      [key]: Number.isFinite(parsed) && key !== "openAiApiKey" && key !== "geminiApiKey" ? parsed : value
    }));
  };

  const save = async () => {
    setSaving(true);
    setMessage("");
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state)
    });
    const json = (await res.json()) as { error?: string };
    setSaving(false);
    setMessage(json.error ? `Error: ${json.error}` : "Saved.");
  };

  return (
    <section className="panel">
      <h2>Provider Keys & Spend Guards</h2>
      <div className="row">
        <div>
          <label className="label">OpenAI API key</label>
          <input
            type="password"
            value={state.openAiApiKey}
            onChange={(e) => update("openAiApiKey", e.target.value)}
            placeholder={hasOpenAiKey ? "Saved key on file" : "sk-..."}
          />
        </div>
        <div>
          <label className="label">Gemini API key</label>
          <input
            type="password"
            value={state.geminiApiKey}
            onChange={(e) => update("geminiApiKey", e.target.value)}
            placeholder={hasGeminiKey ? "Saved key on file" : "AIza..."}
          />
        </div>
      </div>

      <div className="row" style={{ marginTop: 10 }}>
        <div>
          <label className="label">Daily cap (USD)</label>
          <input
            type="number"
            value={state.dailyCapUsd}
            onChange={(e) => update("dailyCapUsd", e.target.value)}
          />
        </div>
        <div>
          <label className="label">Batch cap (USD)</label>
          <input
            type="number"
            value={state.batchCapUsd}
            onChange={(e) => update("batchCapUsd", e.target.value)}
          />
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <label className="label">Soft warning threshold (%)</label>
        <input
          type="number"
          value={state.softThresholdPercent}
          onChange={(e) => update("softThresholdPercent", e.target.value)}
        />
      </div>

      <div className="actions" style={{ marginTop: 12 }}>
        <button className="primary" onClick={save} disabled={saving}>
          {saving ? "Saving..." : "Save Settings"}
        </button>
        {message ? <span className="tiny">{message}</span> : null}
      </div>
    </section>
  );
}
