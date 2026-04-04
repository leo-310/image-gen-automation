import type { ProductContext, ProductImage, ResolvedProductSource } from "@/lib/types";

type ShopifyMediaImage = {
  alt?: string | null;
  media_type?: string;
  position?: number;
  src?: string;
};

type ShopifyProductJson = {
  title?: string;
  handle?: string;
  description?: string;
  vendor?: string;
  type?: string;
  url?: string;
  featured_image?: string | null;
  media?: ShopifyMediaImage[];
  images?: string[];
};

const ORDINAL_WORDS = new Map<string, number>([
  ["first", 1],
  ["second", 2],
  ["third", 3],
  ["fourth", 4],
  ["fifth", 5],
  ["sixth", 6],
  ["seventh", 7],
  ["eighth", 8],
  ["ninth", 9],
  ["tenth", 10],
  ["eleventh", 11],
  ["twelfth", 12],
  ["thirteenth", 13],
  ["fourteenth", 14],
  ["fifteenth", 15],
  ["sixteenth", 16],
  ["seventeenth", 17],
  ["eighteenth", 18],
  ["nineteenth", 19],
  ["twentieth", 20]
]);

function decodeHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function toAbsoluteUrl(raw: string): string {
  if (!raw) return raw;
  if (raw.startsWith("//")) return `https:${raw}`;
  return raw;
}

export function normalizeDoctorTowelsProductUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Enter a valid Doctor Towels product URL.");
  }

  const host = parsed.hostname.toLowerCase();
  if (!host.endsWith("doctortowels.com")) {
    throw new Error("Only Doctor Towels product links are supported in this section.");
  }

  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parts[0] !== "products" || !parts[1]) {
    throw new Error("Use a Doctor Towels product page URL, not a collection or homepage link.");
  }

  parsed.pathname = `/products/${parts[1]}`;
  parsed.search = "";
  parsed.hash = "";
  return parsed;
}

export function buildDoctorTowelsProductJsonUrl(rawUrl: string): string {
  const normalized = normalizeDoctorTowelsProductUrl(rawUrl);
  return `${normalized.origin}${normalized.pathname}.js`;
}

export function mapDoctorTowelsProduct(
  rawSourceUrl: string,
  payload: ShopifyProductJson
): ResolvedProductSource {
  const normalized = normalizeDoctorTowelsProductUrl(rawSourceUrl);
  const images = new Map<string, ProductImage>();

  for (const media of payload.media ?? []) {
    if (media.media_type && media.media_type !== "image") continue;
    const src = toAbsoluteUrl(media.src ?? "");
    if (!src) continue;

    images.set(src, {
      position: Number(media.position ?? images.size + 1),
      url: src,
      alt: String(media.alt ?? "").trim()
    });
  }

  for (const image of payload.images ?? []) {
    const src = toAbsoluteUrl(image);
    if (!src || images.has(src)) continue;

    images.set(src, {
      position: images.size + 1,
      url: src,
      alt: ""
    });
  }

  const orderedImages = Array.from(images.values()).sort((left, right) => left.position - right.position);

  return {
    sourceUrl: rawSourceUrl.trim(),
    productUrl: `${normalized.origin}${normalized.pathname}`,
    handle: String(payload.handle ?? normalized.pathname.split("/").pop() ?? "").trim(),
    title: String(payload.title ?? "").trim(),
    description: decodeHtml(String(payload.description ?? "")),
    vendor: String(payload.vendor ?? "").trim(),
    type: String(payload.type ?? "").trim(),
    featuredImageUrl: payload.featured_image ? toAbsoluteUrl(payload.featured_image) : orderedImages[0]?.url ?? null,
    images: orderedImages,
    selectedImagePositions: []
  };
}

function parseOrdinalToken(token: string): number | null {
  const normalized = token.toLowerCase().trim();
  if (!normalized) return null;

  if (ORDINAL_WORDS.has(normalized)) {
    return ORDINAL_WORDS.get(normalized) ?? null;
  }

  const numeric = normalized.match(/^(\d{1,2})(?:st|nd|rd|th)?$/);
  if (!numeric) return null;

  const value = Number(numeric[1]);
  return Number.isFinite(value) ? value : null;
}

export function mergeProductImagePositions(...lists: number[][]): number[] {
  const merged = new Set<number>();

  for (const list of lists) {
    for (const position of list) {
      if (Number.isInteger(position) && position > 0) {
        merged.add(position);
      }
    }
  }

  return Array.from(merged).sort((left, right) => left - right);
}

export function selectProductImagePositionsFromPrompt(prompt: string, maxImageCount: number): number[] {
  if (!prompt.trim() || maxImageCount < 1) return [];

  const matches = new Set<number>();
  const boundedAdd = (value: number | null) => {
    if (!value) return;
    if (value >= 1 && value <= maxImageCount) {
      matches.add(value);
    }
  };

  const singleBefore = /\b([a-z0-9]+(?:st|nd|rd|th)?)\s+product image\b/gi;
  const singleAfter = /\bproduct image\s*(?:#|number\s*)?([a-z0-9]+(?:st|nd|rd|th)?)\b/gi;
  const multiAfter = /\bproduct images?\s+([a-z0-9,\sand#-]+)/gi;

  for (const pattern of [singleBefore, singleAfter]) {
    for (const match of prompt.matchAll(pattern)) {
      boundedAdd(parseOrdinalToken(match[1] ?? ""));
    }
  }

  for (const match of prompt.matchAll(multiAfter)) {
    const group = match[1] ?? "";
    const tokens = group.match(/[a-z0-9]+(?:st|nd|rd|th)?/gi) ?? [];
    for (const token of tokens) {
      boundedAdd(parseOrdinalToken(token));
    }
  }

  return Array.from(matches).sort((left, right) => left - right);
}

export function buildProductContext(
  product: ResolvedProductSource,
  selectedImagePositions: number[]
): ProductContext {
  const normalizedSelections = mergeProductImagePositions(selectedImagePositions);
  const selected = normalizedSelections
    .map((position) => product.images.find((image) => image.position === position))
    .filter((image): image is ProductImage => Boolean(image));

  return {
    sourceUrl: product.sourceUrl,
    productUrl: product.productUrl,
    handle: product.handle,
    title: product.title,
    description: product.description,
    vendor: product.vendor,
    type: product.type,
    featuredImageUrl: product.featuredImageUrl,
    galleryCount: product.images.length,
    selectedImagePositions: normalizedSelections,
    selectedImages: selected
  };
}

export function parseProductContext(input: unknown): ProductContext | null {
  if (!input || typeof input !== "object") return null;

  const raw = input as Partial<ProductContext>;
  if (!raw.productUrl || !raw.title || !Array.isArray(raw.selectedImages)) {
    return null;
  }

  return {
    sourceUrl: String(raw.sourceUrl ?? ""),
    productUrl: String(raw.productUrl),
    handle: String(raw.handle ?? ""),
    title: String(raw.title),
    description: String(raw.description ?? ""),
    vendor: String(raw.vendor ?? ""),
    type: String(raw.type ?? ""),
    featuredImageUrl: raw.featuredImageUrl ? String(raw.featuredImageUrl) : null,
    galleryCount: Number(raw.galleryCount ?? 0),
    selectedImagePositions: Array.isArray(raw.selectedImagePositions)
      ? raw.selectedImagePositions.map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0)
      : [],
    selectedImages: raw.selectedImages
      .map((image) => ({
        position: Number(image.position ?? 0),
        url: String(image.url ?? ""),
        alt: String(image.alt ?? "")
      }))
      .filter((image) => image.position > 0 && image.url)
  };
}
