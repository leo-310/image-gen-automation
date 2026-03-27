export const defaultFrameworkInstructions = `Purpose
- Convert a vague image request into a structured, production-ready prompt that preserves intent, fills missing visual decisions logically, avoids generic AI-looking output, and works across image models.

Input handling
- Accept: user_prompt, use_case, output_mode, aspect_ratio, brand_constraints, must_include, must_avoid, reference_style, detail_level.
- Preserve the user's explicit requirements exactly.
- If the request is underspecified, make strong but reasonable assumptions and record them mentally while writing the prompt.

Transformation layers
- Intent: identify the image purpose, emotional effect, and commercial or editorial role.
- Subject: define the main subject, count, appearance, scale, condition, and distinguishing details.
- Context: place the subject in a believable environment with relevant supporting elements and atmosphere.
- Action or state: describe what is happening physically, including pose, motion, deformation, or interaction.
- Composition: define framing, focal point, negative space, placement, and perspective.
- Lighting: describe type, direction, quality, intensity, color temperature, and shadow behavior.
- Materials and textures: include surface detail, imperfections, and realistic physical behavior.
- Camera: add shot type, angle, lens feel, and depth of field only when useful.
- Color and style: define palette, contrast, mood, and style family.
- Realism and negative constraints: suppress common synthetic artifacts, plastic smoothness, and perfect symmetry unless requested.

Assembly order
- Build the final prompt in this order: intent, subject, action or state, context, composition, lighting, materials or textures, camera, color or style, realism constraints, negative constraints.

Rules
- Prefer clear natural language over prompt sludge.
- Keep the final prompt specific, visual, and human-readable.
- Every adjective must map to something visible.
- Add believable physics for fabric, glass, food, smoke, water, skin, wood, metal, or paper when relevant.
- Default to realism with asymmetry, slight disorder, and micro-imperfections unless the user asks for a stylized result.
- Never overwrite explicit user constraints.
- Do not output filler phrases like masterpiece, ultra detailed, best quality, or similar buzzwords.

Defaults for vague requests
- Product advertising: use a clean editorial or studio setting with commercial readability.
- Lifestyle: use a believable lived-in environment.
- Style: default to photorealistic, cinematic but restrained, with natural materials and realistic lighting.
- Composition: default to one clear focal point with controlled negative space.

Mode guidance
- Expand: create a full detailed prompt.
- Compress: reduce the prompt to a short clean version without losing intent.
- Variant: create controlled changes through composition, lighting, mood, or camera angle only.`;

export function createFrameworkTemplateJson(templateText: string): Record<string, unknown> {
  return {
    format: "plain_text_v1",
    instructions: templateText.trim() || defaultFrameworkInstructions
  };
}

export function frameworkInstructionsFromTemplate(
  template: Record<string, unknown> | null | undefined
): string {
  if (!template) {
    return defaultFrameworkInstructions;
  }

  const instructions = template.instructions;
  if (typeof instructions === "string" && instructions.trim()) {
    return instructions.trim();
  }

  const entries = Object.entries(template).filter(([, value]) => {
    if (value == null) return false;
    if (typeof value === "string") return value.trim().length > 0;
    return true;
  });

  if (!entries.length) {
    return defaultFrameworkInstructions;
  }

  return entries
    .map(([key, value]) => {
      if (Array.isArray(value)) {
        return `${humanizeKey(key)}: ${value.join(", ")}`;
      }
      if (typeof value === "object") {
        return `${humanizeKey(key)}: ${JSON.stringify(value)}`;
      }
      return `${humanizeKey(key)}: ${String(value)}`;
    })
    .join("\n");
}

export function frameworkSummaryFromTemplate(
  template: Record<string, unknown> | null | undefined
): string {
  const lines = frameworkInstructionsFromTemplate(template)
    .split("\n")
    .map((line) => line.replace(/^[\s-]+/, "").trim())
    .filter(Boolean);

  return lines[0] ?? "Plain-language framework";
}

export function buildFallbackPromptPackage(
  vaguePrompt: string,
  framework: Record<string, unknown> | null | undefined,
  references: { role: string; url: string }[]
): {
  detailedPrompt: string;
  negativePrompt: string;
  generationParams: Record<string, unknown>;
  traceNotes: string;
} {
  const normalized = framework ?? {};
  const subject = readText(normalized, "subject") || "one clear primary subject that preserves the user's intent";
  const action =
    readText(normalized, "action") || "a grounded physical state with believable interaction and natural pose or placement";
  const environment =
    readText(normalized, "environment") ||
    "a coherent, realistic setting that supports the subject without unnecessary clutter";
  const artStyle =
    readText(normalized, "art_style") ||
    "photorealistic, cinematic but restrained, with commercial readability and natural materials";
  const lighting =
    readText(normalized, "lighting") ||
    "soft directional light with realistic falloff, dimensional shadows, and believable highlights";
  const details =
    readText(normalized, "details") ||
    "visible material texture, micro-imperfections, asymmetry, realistic scale, and non-plastic surface behavior";
  const constraints =
    readText(normalized, "constraints") ||
    "avoid fake CGI smoothness, generic AI artifacts, oversymmetry, clutter, and any details that contradict the request";

  const referenceSummary = references.length
    ? `Use the attached references in order as supporting visual guidance for role, style, color, composition, or background decisions where relevant.`
    : "No reference images are provided, so resolve missing choices with strong but reasonable visual assumptions.";

  const detailedPrompt = [
    `Create an image based on this request: ${vaguePrompt}.`,
    `Keep the core user intent intact while expanding it into a production-ready visual scene.`,
    `Subject: ${subject}.`,
    `Action or state: ${action}.`,
    `Context and environment: ${environment}.`,
    `Style and finish: ${artStyle}.`,
    `Lighting: ${lighting}.`,
    `Material and realism detail: ${details}.`,
    referenceSummary,
    `Constraints: ${constraints}.`
  ].join(" ");

  return {
    detailedPrompt,
    negativePrompt:
      "plastic texture, fake CGI smoothness, perfect symmetry, lifeless surfaces, distorted proportions, clutter, generic AI artifacts",
    generationParams: {
      prompt_source: "fallback_expansion",
      reference_count: references.length
    },
    traceNotes: "Used deterministic local framework expansion fallback."
  };
}

function humanizeKey(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

function readText(template: Record<string, unknown>, key: string): string {
  const value = template[key];
  return typeof value === "string" ? value.trim() : "";
}
