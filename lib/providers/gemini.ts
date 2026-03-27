import { config } from "@/lib/config";
import { fetchWithTimeout } from "@/lib/network";

type GenerateInput = {
  prompt: string;
  negativePrompt?: string;
  references: { url: string }[];
  geminiApiKey: string;
};

const fallbackModels = ["gemini-3.1-flash-image-preview", "gemini-2.5-flash-image"];

async function urlToInlineData(url: string): Promise<{ mimeType: string; data: string }> {
  const res = await fetchWithTimeout(url, undefined, `Reference image download (${url})`, 30_000);
  if (!res.ok) throw new Error(`Failed to fetch reference image: ${url}`);

  const mimeType = res.headers.get("content-type") ?? "image/jpeg";
  const bytes = Buffer.from(await res.arrayBuffer());
  return { mimeType, data: bytes.toString("base64") };
}

export async function generateWithGemini(input: GenerateInput): Promise<Buffer[]> {
  if (!input.geminiApiKey) {
    throw new Error("Gemini API key is missing. Save it in settings before running jobs.");
  }

  const inlineRefs = await Promise.all(input.references.map((ref) => urlToInlineData(ref.url)));
  const contents = [
    {
      role: "user",
      parts: [
        {
          text: `${input.prompt}\n\nNegative constraints: ${input.negativePrompt ?? "none"}`
        },
        ...inlineRefs.map((ref) => ({ inlineData: ref }))
      ]
    }
  ];

  const modelCandidates = Array.from(new Set([config.geminiModel, ...fallbackModels].filter(Boolean)));

  let response: Response | null = null;
  let lastError: string | null = null;
  for (const model of modelCandidates) {
    response = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(input.geminiApiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents })
      },
      `Gemini image generation request (${model})`
    );

    if (response.ok) {
      break;
    }

    const body = await response.text();
    lastError = `Gemini generation failed for ${model}: ${response.status} ${body}`;
    if (response.status !== 404) {
      throw new Error(lastError);
    }
  }

  if (!response?.ok) {
    throw new Error(lastError ?? "Gemini generation failed.");
  }

  const json = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ inlineData?: { data?: string } }> };
    }>;
  };

  const buffers: Buffer[] = [];
  for (const candidate of json.candidates ?? []) {
    for (const part of candidate.content?.parts ?? []) {
      const b64 = part.inlineData?.data;
      if (b64) buffers.push(Buffer.from(b64, "base64"));
    }
  }

  if (!buffers.length) {
    throw new Error("Gemini returned no image bytes.");
  }

  return buffers;
}
