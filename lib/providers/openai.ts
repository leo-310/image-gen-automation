import { config } from "@/lib/config";
import { buildFallbackPromptPackage, frameworkInstructionsFromTemplate } from "@/lib/frameworks";
import { fetchWithTimeout } from "@/lib/network";
import type { ProductContext, PromptPackage } from "@/lib/types";

type BuildPromptInput = {
  vaguePrompt: string;
  framework: Record<string, unknown> | null;
  references: { role: string; url: string }[];
  productContext: ProductContext | null;
  openAiApiKey: string;
};

type InferVariantCountInput = {
  vaguePrompt: string;
  openAiApiKey: string;
  maxVariants?: number;
};

const variantNumberWords: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20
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

function safeJsonObjectParse(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Ignore parsing errors and fall back to object extraction below.
  }

  const objectMatch = raw.match(/\{[\s\S]*\}/);
  if (!objectMatch) return null;

  try {
    const parsed = JSON.parse(objectMatch[0]) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function normalizePrompt(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").replace(/[^\w\s]/g, "").trim();
}

function clampVariantCount(value: number, maxVariants: number): number {
  return Math.max(1, Math.min(maxVariants, Math.floor(value)));
}

function parseVariantToken(token: string): number | null {
  const normalized = token.trim().toLowerCase();
  if (!normalized) return null;

  if (/^\d+$/.test(normalized)) {
    const numeric = Number(normalized);
    return Number.isFinite(numeric) ? numeric : null;
  }

  return variantNumberWords[normalized] ?? null;
}

function inferVariantCountWithRegex(vaguePrompt: string, maxVariants: number): number {
  const normalizedPrompt = vaguePrompt.toLowerCase();
  const patterns = [
    /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:different\s+|distinct\s+)?(?:color\s+|colour\s+)?(?:variations?|variants?|versions?|options?|alternatives?|outputs?|generations?|images?|renders?|colorways?)\b/,
    /\b(?:create|generate|make|produce)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/,
    /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:different\s+|distinct\s+)?(?:takes|looks)\b/
  ];

  for (const pattern of patterns) {
    const match = normalizedPrompt.match(pattern);
    const parsed = match?.[1] ? parseVariantToken(match[1]) : null;
    if (parsed && parsed > 1) return clampVariantCount(parsed, maxVariants);
  }

  return 1;
}

function parseVariantCountResponse(raw: string, maxVariants: number): number | null {
  const parsed = safeJsonObjectParse(raw);
  const rawCount = parsed?.variantCount;
  const count =
    typeof rawCount === "number"
      ? rawCount
      : typeof rawCount === "string"
        ? Number(rawCount)
        : Number.NaN;

  if (!Number.isFinite(count)) return null;
  return clampVariantCount(count, maxVariants);
}

export async function inferVariantCountFromPrompt(input: InferVariantCountInput): Promise<number> {
  const maxVariants = Math.max(1, Math.min(20, input.maxVariants ?? 20));
  const regexFallback = inferVariantCountWithRegex(input.vaguePrompt, maxVariants);
  if (regexFallback > 1) return regexFallback;
  if (!input.openAiApiKey) return regexFallback;

  const payload = {
    model: config.openAiModel,
    input: [
      {
        role: "system",
        content: [
          {
            type: "input_text",
            text:
              "You extract how many distinct variant outputs the user explicitly requested from an image prompt." +
              " Return strict JSON only with keys variantCount and reason." +
              " Use variantCount=1 when no explicit count for alternatives/variants is requested." +
              ` Never return variantCount above ${maxVariants}.`
          }
        ]
      },
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text: [
              "Read the prompt and determine the intended number of distinct variant generations.",
              "Prompt:",
              input.vaguePrompt
            ].join("\n")
          }
        ]
      }
    ]
  };

  try {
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
      "OpenAI variant count request",
      10_000
    );

    if (!response.ok) return regexFallback;

    const json = (await response.json()) as { output_text?: string };
    const count = parseVariantCountResponse(json.output_text ?? "", maxVariants);
    if (count && count > 1) return count;
    return regexFallback;
  } catch {
    return regexFallback;
  }
}

export async function buildDetailedPrompt(input: BuildPromptInput): Promise<PromptPackage> {
  if (!input.openAiApiKey) {
    throw new Error("OpenAI API key is missing. Save it in settings before running jobs.");
  }

  const contextLines = input.references.map(
    (ref, index) => `${index + 1}. role=${ref.role}, url=${ref.url}`
  );
  const productContextLines = input.productContext
    ? [
        `Source URL: ${input.productContext.productUrl}`,
        `Product title: ${input.productContext.title}`,
        input.productContext.type ? `Product type: ${input.productContext.type}` : "",
        input.productContext.vendor ? `Brand: ${input.productContext.vendor}` : "",
        input.productContext.description ? `Description: ${input.productContext.description}` : "",
        `Gallery image count: ${input.productContext.galleryCount}`,
        input.productContext.selectedImages.length
          ? `Selected product gallery images:\n${input.productContext.selectedImages
              .map((image) => `- #${image.position}: ${image.alt || "Doctor Towels product image"}`)
              .join("\n")}`
          : "Selected product gallery images: none"
      ].filter(Boolean)
    : [];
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
              productContextLines.length ? `Doctor Towels product context:\n${productContextLines.join("\n")}` : "",
              `Ordered references:\n${contextLines.join("\n")}`,
              "Generate one production-grade prompt optimized for high quality visuals.",
              "Think through the framework layers internally and assemble the final prompt in the framework's stated order.",
              "Use negativePrompt for things that should be avoided.",
              "Use generationParams only for lightweight structured hints when they add value.",
              "If Doctor Towels product context is provided, keep the prompt grounded in that product's material, silhouette, and claims instead of inventing a different product."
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
