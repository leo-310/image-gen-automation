"use client";

import { useEffect, useState } from "react";

type Framework = {
  id: string;
  name: string;
  template_json: Record<string, unknown>;
};

type Props = {
  onSelect: (frameworkId: string) => void;
};

const starterTemplate = {
  subject: "",
  action: "",
  environment: "",
  art_style: "",
  lighting: "",
  details: "",
  constraints: ""
};

export function FrameworkManager({ onSelect }: Props) {
  const [frameworks, setFrameworks] = useState<Framework[]>([]);
  const [name, setName] = useState("Product Refinement");
  const [templateText, setTemplateText] = useState(JSON.stringify(starterTemplate, null, 2));
  const [message, setMessage] = useState("");

  const load = async () => {
    const res = await fetch("/api/frameworks");
    const json = (await res.json()) as { data?: Framework[]; error?: string };
    if (json.data) {
      setFrameworks(json.data);
      if (json.data[0]) onSelect(json.data[0].id);
    }
    if (json.error) setMessage(json.error);
  };

  useEffect(() => {
    void load();
  }, []);

  const create = async () => {
    setMessage("");
    try {
      const parsed = JSON.parse(templateText) as Record<string, unknown>;
      const res = await fetch("/api/frameworks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, templateJson: parsed })
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok || json.error) {
        setMessage(json.error ?? "Failed to save framework.");
        return;
      }
      await load();
      setMessage("Framework saved.");
    } catch {
      setMessage("Template JSON is invalid.");
    }
  };

  return (
    <section className="panel">
      <h2>Framework Templates</h2>

      <div>
        <label className="label">Saved frameworks</label>
        <select onChange={(e) => onSelect(e.target.value)}>
          {frameworks.map((fw) => (
            <option key={fw.id} value={fw.id}>
              {fw.name}
            </option>
          ))}
        </select>
      </div>

      <div style={{ marginTop: 10 }}>
        <label className="label">Template name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </div>

      <div style={{ marginTop: 10 }}>
        <label className="label">Template JSON</label>
        <textarea value={templateText} onChange={(e) => setTemplateText(e.target.value)} />
      </div>

      <div className="actions" style={{ marginTop: 12 }}>
        <button onClick={create}>Save Framework</button>
        {message ? <span className="tiny">{message}</span> : null}
      </div>
    </section>
  );
}
