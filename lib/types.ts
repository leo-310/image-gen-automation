export type JobStatus =
  | "queued"
  | "processing_prompt"
  | "awaiting_approval"
  | "generating_image"
  | "completed"
  | "failed"
  | "canceled";

export type JobMode = "auto" | "approval";

export type ReferenceRole =
  | "base_product"
  | "target_style"
  | "color_reference"
  | "composition_reference"
  | "background_reference"
  | "other";

export type ProductImage = {
  position: number;
  url: string;
  alt: string;
};

export type ResolvedProductSource = {
  sourceUrl: string;
  productUrl: string;
  handle: string;
  title: string;
  description: string;
  vendor: string;
  type: string;
  featuredImageUrl: string | null;
  images: ProductImage[];
  selectedImagePositions: number[];
};

export type ProductContext = {
  sourceUrl: string;
  productUrl: string;
  handle: string;
  title: string;
  description: string;
  vendor: string;
  type: string;
  featuredImageUrl: string | null;
  galleryCount: number;
  selectedImagePositions: number[];
  selectedImages: ProductImage[];
};

export type FrameworkTemplate = {
  id: string;
  name: string;
  template_json: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type PromptPackage = {
  detailedPrompt: string;
  negativePrompt?: string;
  generationParams?: Record<string, unknown>;
  traceNotes?: string;
};

export type JobReference = {
  id: string;
  source_type: "upload" | "url";
  source_path: string;
  source_url: string | null;
  role: ReferenceRole;
  sort_order: number;
};

export type GenerationJob = {
  id: string;
  vague_prompt: string;
  framework_id: string | null;
  mode: JobMode;
  variant_index: number;
  status: JobStatus;
  detailed_prompt: string | null;
  negative_prompt: string | null;
  generation_params: Record<string, unknown> | null;
  error_message: string | null;
  estimated_cost_usd: number | null;
  created_at: string;
  updated_at: string;
};
