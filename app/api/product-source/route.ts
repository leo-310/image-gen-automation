import { NextResponse } from "next/server";
import { buildDoctorTowelsProductJsonUrl, mapDoctorTowelsProduct } from "@/lib/product-source";
import { fetchWithTimeout } from "@/lib/network";

export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { url?: string };
  const url = String(body.url ?? "").trim();

  if (!url) {
    return NextResponse.json({ error: "A Doctor Towels product URL is required." }, { status: 400 });
  }

  try {
    const productJsonUrl = buildDoctorTowelsProductJsonUrl(url);
    const response = await fetchWithTimeout(
      productJsonUrl,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "DoctorTowels-Automation/1.0"
        }
      },
      "Doctor Towels product lookup",
      20_000
    );

    if (!response.ok) {
      return NextResponse.json(
        { error: `Doctor Towels returned ${response.status} while loading that product.` },
        { status: response.status }
      );
    }

    const product = mapDoctorTowelsProduct(url, (await response.json()) as Record<string, unknown>);
    if (!product.title || !product.images.length) {
      return NextResponse.json(
        { error: "The product was found, but its gallery could not be resolved." },
        { status: 422 }
      );
    }

    return NextResponse.json({ data: product });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected product lookup failure.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
