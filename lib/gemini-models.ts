export const GEMINI_IMAGE_MODELS = [
  "gemini-2.5-flash-image",
  "gemini-3-pro-image-preview"
] as const;

export type GeminiImageModel = (typeof GEMINI_IMAGE_MODELS)[number];

export const DEFAULT_GEMINI_IMAGE_MODEL: GeminiImageModel = "gemini-2.5-flash-image";

const GEMINI_IMAGE_MODEL_ALIASES: Record<string, GeminiImageModel> = {
  "gemini-2.5-flash-image": "gemini-2.5-flash-image",
  "gemini-3-pro-image-preview": "gemini-3-pro-image-preview",
  "gemini-3.1-flash-image-preview": "gemini-3-pro-image-preview",
  "nano-banana": "gemini-2.5-flash-image",
  "nano-banana-flash": "gemini-2.5-flash-image",
  "nano-banana-2.5-flash": "gemini-2.5-flash-image",
  "nano-banana-2.5-flash-image": "gemini-2.5-flash-image",
  "nano-banana-3.0-flash": "gemini-2.5-flash-image",
  "nano-banana-3.1-flash": "gemini-2.5-flash-image",
  "nano-banana-3.1-flash-image": "gemini-2.5-flash-image",
  "nano-banana-pro": "gemini-3-pro-image-preview",
  "nano-banana-2.5-pro": "gemini-3-pro-image-preview",
  "nano-banana-3.0-pro": "gemini-3-pro-image-preview",
  "nano-banana-3.1-pro": "gemini-3-pro-image-preview",
  "nano-banana-3.1-pro-image": "gemini-3-pro-image-preview"
};

export function normalizeGeminiImageModel(value: string | null | undefined): GeminiImageModel | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  return GEMINI_IMAGE_MODEL_ALIASES[normalized] ?? null;
}

export function isGeminiImageModel(value: string | null | undefined): value is GeminiImageModel {
  return normalizeGeminiImageModel(value) !== null;
}
