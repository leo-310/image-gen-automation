"use client";

import { useEffect, useMemo, useState } from "react";
import { mergeProductImagePositions } from "@/lib/product-source";
import type { ResolvedProductSource } from "@/lib/types";

type Props = {
  value: ResolvedProductSource | null;
  onChange: (value: ResolvedProductSource | null) => void;
};

export function ProductSourcePanel({ value, onChange }: Props) {
  const [productUrl, setProductUrl] = useState(value?.sourceUrl ?? "");
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [message, setMessage] = useState("");

  const loadingLabels = useMemo(
    () => [
      "Fetching product details...",
      "Pulling product images...",
      "Reading the gallery order...",
      "Preparing product references..."
    ],
    []
  );

  useEffect(() => {
    setProductUrl(value?.sourceUrl ?? "");
  }, [value?.sourceUrl]);

  useEffect(() => {
    if (!loading) {
      setLoadingStep(0);
      return;
    }

    const timer = window.setInterval(() => {
      setLoadingStep((current) => (current + 1) % loadingLabels.length);
    }, 1400);

    return () => window.clearInterval(timer);
  }, [loading, loadingLabels]);

  const selectedCount = useMemo(
    () => mergeProductImagePositions(value?.selectedImagePositions ?? []).length,
    [value?.selectedImagePositions]
  );

  const loadProduct = async () => {
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch("/api/product-source", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: productUrl })
      });
      const json = (await response.json()) as { error?: string; data?: ResolvedProductSource };
      if (!response.ok || !json.data) {
        setMessage(json.error ?? "Could not load that Doctor Towels product.");
        return;
      }

      onChange(json.data);
      setMessage(`Loaded ${json.data.images.length} product image${json.data.images.length === 1 ? "" : "s"}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unexpected product lookup failure.");
    } finally {
      setLoading(false);
    }
  };

  const toggleImage = (position: number) => {
    if (!value) return;

    const isSelected = value.selectedImagePositions.includes(position);
    const nextPositions = isSelected
      ? value.selectedImagePositions.filter((item) => item !== position)
      : mergeProductImagePositions(value.selectedImagePositions, [position]);

    onChange({
      ...value,
      selectedImagePositions: nextPositions
    });
  };

  return (
    <section className="panel panel-elevated product-source-panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Product Source</span>
          <h2>Load a Doctor Towels product</h2>
        </div>
        <span className="tiny">
          {value ? `${selectedCount} pinned reference${selectedCount === 1 ? "" : "s"}` : "Live product gallery"}
        </span>
      </div>

      <p className="section-copy">
        Paste one Doctor Towels product link. The app will pull the live product page gallery so you can pin images
        here or reference them in the batch prompt with phrases like <code>first product image</code> or{" "}
        <code>product images 2 and 3</code>.
      </p>

      <div className="product-source-form">
        <input
          value={productUrl}
          onChange={(event) => setProductUrl(event.target.value)}
          placeholder="https://doctortowels.com/products/..."
          disabled={loading}
        />
        <button type="button" className="primary" onClick={loadProduct} disabled={loading || !productUrl.trim()}>
          {loading ? loadingLabels[loadingStep] : "Load product"}
        </button>
        {value ? (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setMessage("");
            }}
          >
            Clear
          </button>
        ) : null}
      </div>

      {message ? <div className="tiny product-source-message">{message}</div> : null}

      {value ? (
        <>
          <div className="product-source-summary">
            <div>
              <strong>{value.title}</strong>
              <span>{value.type || "Doctor Towels product"}</span>
            </div>
            <a href={value.productUrl} target="_blank" rel="noreferrer" className="tiny">
              Open product page
            </a>
          </div>

          {value.description ? <p className="tiny product-source-description">{value.description}</p> : null}

          <div className="product-source-gallery">
            {value.images.map((image) => {
              const selected = value.selectedImagePositions.includes(image.position);

              return (
                <button
                  type="button"
                  key={`${image.position}-${image.url}`}
                  className={`product-source-card ${selected ? "selected" : ""}`}
                  onClick={() => toggleImage(image.position)}
                  title={image.alt || `Product image ${image.position}`}
                >
                  <div className="product-source-image-wrap">
                    <img src={image.url} alt={image.alt || `Product image ${image.position}`} className="product-source-image" />
                    <span className="preview-order">#{image.position}</span>
                  </div>
                  <div className="product-source-meta">
                    <strong>{selected ? "Pinned for this batch" : "Click to pin as reference"}</strong>
                    <span>{image.alt || `Doctor Towels product image ${image.position}`}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      ) : null}
    </section>
  );
}
