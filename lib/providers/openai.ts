import { config } from "@/lib/config";
import { buildFallbackPromptPackage, frameworkInstructionsFromTemplate } from "@/lib/frameworks";
import { fetchWithTimeout } from "@/lib/network";
import type { PromptPackage } from "@/lib/types";

type BuildPromptInput = {
  vaguePrompt: string;
  framework: Record<string, unknown> | null;
  references: { role: string; url: string }[];
  openAiApiKey: string;
};

function safeJsonParse(raw: string): PromptPackage | null {
  try {
    const parsed = JSON.parse(raw) as {
      detailedPrompt?: string;
      negativePrompt?: string;
      generationParams?: Record<string, unknown>;
      traceNotes?: string;
    };
    if (!parsed.detailedPrompt) return null;
    return {
      detailedPrompt: parsed.detailedPrompt,
      negativePrompt: parsed.negativePrompt,
      generationParams: parsed.generationParams ?? {},
      traceNotes: parsed.traceNotes
    };
  } catch {
    return null;
  }
}

function normalizePrompt(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").replace(/[^\w\s]/g, "").trim();
}

export async function buildDetailedPrompt(input: BuildPromptInput): Promise<PromptPackage> {
  if (!input.openAiApiKey) {
    throw new Error("OpenAI API key is missing. Save it in settings before running jobs.");
  }

  const contextLines = input.references.map(
    (ref, index) => `${index + 1}. role=${ref.role}, url=${ref.url}`
  );
  const frameworkInstructions = frameworkInstructionsFromTemplate(input.framework);

  const payload = {
    model: config.openAiModel,
    input: [
      {
        role: "system",
        content: [
          {
            type: "input_text",
            text:
              "You are a prompt engineering specialist for image generation." +
              " Follow the provided framework as a strict transformation spec." +
              " Preserve explicit user intent, use clear natural language, and avoid generic AI buzzwords." +
              " Return strict JSON only with keys: detailedPrompt, negativePrompt, generationParams, traceNotes."
          }
        ]
      },
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text: [
              `Vague prompt: ${input.vaguePrompt}`,
              `Framework instructions:\n${frameworkInstructions}`,
              `Ordered references:\n${contextLines.join("\n")}`,
              "Generate one production-grade prompt optimized for high quality visuals.",
              "Think through the framework layers internally and assemble the final prompt in the framework's stated order.",
              "Use negativePrompt for things that should be avoided.",
              "Use generationParams only for lightweight structured hints when they add value."
            ].join("\n\n")
          },
          ...input.references.map((ref) => ({
            type: "input_image",
            image_url: ref.url
          }))
        ]
      }
    ]
  };

  const response = await fetchWithTimeout(
    "https://api.openai.com/v1/responses",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.openAiApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    },
    "OpenAI prompt build request"
  );

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`OpenAI prompt build failed: ${response.status} ${body}`);
  }

  const json = (await response.json()) as { output_text?: string };
  const text = json.output_text ?? "";
  const parsed = safeJsonParse(text);
  if (parsed && normalizePrompt(parsed.detailedPrompt) !== normalizePrompt(input.vaguePrompt)) {
    return parsed;
  }

  return buildFallbackPromptPackage(input.vaguePrompt, input.framework, input.references);
}
