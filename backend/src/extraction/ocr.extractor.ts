import fsp from "fs/promises";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { createWorker } from "tesseract.js";
import type {
  ExtractedPage,
  ExtractedPositionalItem,
  NativePdfExtraction,
} from "./cor-extraction.types";
import { MAX_EXTRACTED_TEXT_CHARS, MAX_ITEMS_PER_PAGE } from "./native-pdf.extractor";

/**
 * DL-4 / COR-OCR: OCR strategy boundary and production Tesseract implementation.
 *
 * Supports both:
 *   1. Uploaded COR images (`image/jpeg`, `image/png`)
 *   2. Scanned / image-only PDFs (`application/pdf`) via PDF.js page rasterization
 *      onto `@napi-rs/canvas` + grayscale contrast normalization before running
 *      `tesseract.js` (`eng`).
 */
export const TESSERACT_OCR_EXTRACTOR_VERSION = "tesseract.js@7.0.0:ocr-1";

/** Maximum pages rasterized for a scanned COR PDF (CORs are 1-page documents). */
export const MAX_OCR_PDF_PAGES = 2;

/** Minimum target width in pixels for clean OCR recognition. */
const MIN_OCR_WIDTH_PX = 1800;

export interface OcrExtractionInput {
  filePath: string;
  mimeType: string | null;
}

export interface OcrExtractor {
  readonly method: "OCR";
  readonly version?: string;
  isAvailable(): boolean;
  extract(input: OcrExtractionInput): Promise<NativePdfExtraction>;
}

/**
 * Legacy/test boundary: OCR disabled stub (retained for deterministic fallback
 * unit tests that explicitly verify the disabled OCR boundary).
 */
export class UnavailableOcrExtractor implements OcrExtractor {
  readonly method = "OCR" as const;
  readonly version = null as unknown as string;

  isAvailable(): boolean {
    return false;
  }

  async extract(): Promise<NativePdfExtraction> {
    throw new Error("OCR extraction is not available in this configuration.");
  }
}

interface PdfJsViewport {
  width: number;
  height: number;
}

interface PdfJsPage {
  getViewport(params: { scale: number }): PdfJsViewport;
  render(params: {
    canvasContext: unknown;
    viewport: PdfJsViewport;
    canvas?: unknown;
  }): { promise: Promise<void> };
}

interface PdfJsDocument {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfJsPage>;
  canvasFactory?: {
    create(
      width: number,
      height: number,
    ): {
      canvas: { toBuffer(mime: "image/png"): Buffer };
      context: unknown;
    };
  };
}

interface PdfJsLoadingTask {
  promise: Promise<PdfJsDocument>;
  destroy(): Promise<void>;
}

interface PdfJsModule {
  getDocument(input: Record<string, unknown>): PdfJsLoadingTask;
}

const PDFJS_MODULE_SPECIFIER = "pdfjs-dist/legacy/build/pdf.mjs";
let pdfjsPromise: Promise<PdfJsModule> | null = null;

function loadPdfjs(): Promise<PdfJsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = (
      import(PDFJS_MODULE_SPECIFIER) as Promise<unknown>
    ).then((mod) => mod as PdfJsModule);
  }
  return pdfjsPromise;
}

function clampText(text: string): string {
  return text.length > MAX_EXTRACTED_TEXT_CHARS
    ? text.slice(0, MAX_EXTRACTED_TEXT_CHARS)
    : text;
}

/**
 * Preprocesses an image buffer (PNG/JPEG) on an offscreen canvas:
 *   - Upscales small images to at least `MIN_OCR_WIDTH_PX` for legible glyph edges
 *   - Fills transparent backgrounds with solid white
 *   - Applies clean grayscale luminance normalization (preserving anti-aliased
 *     character strokes so Tesseract's internal Otsu thresholding does not merge
 *     adjacent thin letters like "ll" or drop punctuation)
 */
export async function preprocessImageForOcr(imageBytes: Buffer): Promise<Buffer> {
  const img = await loadImage(imageBytes);
  const srcWidth = Math.max(1, img.width);
  const srcHeight = Math.max(1, img.height);

  const scale = srcWidth < MIN_OCR_WIDTH_PX ? MIN_OCR_WIDTH_PX / srcWidth : 1;
  const targetWidth = Math.round(srcWidth * scale);
  const targetHeight = Math.round(srcHeight * scale);

  const canvas = createCanvas(targetWidth, targetHeight);
  const ctx = canvas.getContext("2d");

  // White paper background for any transparent PNG regions
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const data = imageData.data;

  // True grayscale conversion with gentle background whitening (>240 -> 255)
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const luma = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    const norm = luma >= 242 ? 255 : luma;
    data[i] = norm;
    data[i + 1] = norm;
    data[i + 2] = norm;
    data[i + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toBuffer("image/png");
}

/**
 * Rasterizes the first `MAX_OCR_PDF_PAGES` of a PDF into high-DPI PNG buffers
 * suitable for OCR when native PDF text extraction finds no embedded text layer.
 */
export async function rasterizePdfForOcr(
  pdfBytes: Buffer,
  scale = 3.0,
): Promise<{ totalPageCount: number; pageImages: Buffer[] }> {
  const pdfjs = await loadPdfjs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(pdfBytes),
    useWorkerFetch: false,
    isEvalSupported: false,
    disableFontFace: true,
    verbosity: 0,
  });

  try {
    const pdf = await loadingTask.promise;
    const pagesToRender = Math.min(pdf.numPages, MAX_OCR_PDF_PAGES);
    const pageImages: Buffer[] = [];

    for (let pageNumber = 1; pageNumber <= pagesToRender; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale });
      const width = Math.max(1, Math.ceil(viewport.width));
      const height = Math.max(1, Math.ceil(viewport.height));

      if (pdf.canvasFactory) {
        const target = pdf.canvasFactory.create(width, height);
        await page.render({
          canvasContext: target.context,
          viewport,
          canvas: target.canvas,
        }).promise;
        pageImages.push(target.canvas.toBuffer("image/png"));
      } else {
        const canvas = createCanvas(width, height);
        const context = canvas.getContext("2d");
        await page.render({
          canvasContext: context,
          viewport,
          canvas,
        }).promise;
        pageImages.push(canvas.toBuffer("image/png"));
      }
    }

    return { totalPageCount: pdf.numPages, pageImages };
  } finally {
    await loadingTask.destroy().catch(() => {
      // best-effort cleanup
    });
  }
}

export interface OcrRecognizerPageOutput {
  text: string;
  confidence: number | null;
  items: ExtractedPositionalItem[];
}

export type OcrBufferRecognizer = (
  pngBuffer: Buffer,
  pageNumber: number,
) => Promise<OcrRecognizerPageOutput>;

/**
 * Default recognizer powered by `tesseract.js` v7 (`eng`).
 */
export async function recognizeBufferWithTesseract(
  pngBuffer: Buffer,
  pageNumber: number,
): Promise<OcrRecognizerPageOutput> {
  const worker = await createWorker("eng");
  try {
    const result = await worker.recognize(pngBuffer);
    const rawConfidence = result?.data?.confidence;
    const confidence =
      typeof rawConfidence === "number" && Number.isFinite(rawConfidence)
        ? Math.round(Math.min(100, Math.max(0, rawConfidence)))
        : null;

    const text = String(result?.data?.text ?? "").trim();
    const items: ExtractedPositionalItem[] = [];

    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    for (let idx = 0; idx < lines.length && items.length < MAX_ITEMS_PER_PAGE; idx++) {
      items.push({
        text: lines[idx].trim(),
        page: pageNumber,
        x: 0,
        y: idx * 20,
        width: 0,
        height: 16,
      });
    }

    return { text, confidence, items };
  } finally {
    await worker.terminate().catch(() => {
      // best-effort worker termination
    });
  }
}

/**
 * Production OCR extractor supporting scanned PDFs and JPEG/PNG COR images.
 */
export class TesseractOcrExtractor implements OcrExtractor {
  readonly method = "OCR" as const;

  constructor(
    private readonly recognizer: OcrBufferRecognizer = recognizeBufferWithTesseract,
  ) {}

  get version(): string {
    return TESSERACT_OCR_EXTRACTOR_VERSION;
  }

  isAvailable(): boolean {
    return true;
  }

  async extract(input: OcrExtractionInput): Promise<NativePdfExtraction> {
    const rawBytes = await fsp.readFile(input.filePath);
    const mime = (input.mimeType ?? "").toLowerCase();

    let totalPageCount = 1;
    let rawPageBuffers: Buffer[];

    if (mime === "application/pdf") {
      const rasterized = await rasterizePdfForOcr(rawBytes);
      totalPageCount = rasterized.totalPageCount;
      rawPageBuffers = rasterized.pageImages;
    } else {
      rawPageBuffers = [rawBytes];
    }

    const pages: ExtractedPage[] = [];
    const confidences: number[] = [];

    for (let i = 0; i < rawPageBuffers.length; i++) {
      const pageNumber = i + 1;
      const preprocessed = await preprocessImageForOcr(rawPageBuffers[i]);
      const recognized = await this.recognizer(preprocessed, pageNumber);

      if (typeof recognized.confidence === "number") {
        confidences.push(recognized.confidence);
      }

      pages.push({
        page: pageNumber,
        text: recognized.text,
        items: recognized.items,
        confidence: recognized.confidence,
      });
    }

    const overallConfidence =
      confidences.length > 0
        ? Math.round(
            confidences.reduce((sum, val) => sum + val, 0) / confidences.length,
          )
        : null;

    const text = clampText(
      pages
        .map((p) => p.text)
        .filter((t) => t.length > 0)
        .join("\n"),
    );

    return {
      pageCount: totalPageCount,
      text,
      pages,
      confidence: overallConfidence,
    };
  }
}

/**
 * Helper to format or parse the OCR confidence score embedded in `extractorVersion`
 * or `pages` JSON so existing schema columns surface `confidence` without a DB migration.
 */
export function formatOcrExtractorVersion(
  baseVersion: string,
  confidence: number | null | undefined,
): string {
  if (typeof confidence === "number" && Number.isFinite(confidence)) {
    const clamped = Math.round(Math.min(100, Math.max(0, confidence)));
    return `${baseVersion}:conf=${clamped}`;
  }
  return baseVersion;
}

export function resolveExtractionConfidence(extraction: {
  method?: string | null;
  extractorVersion?: string | null;
  pages?: unknown;
}): number | null {
  if (!extraction) return null;
  const versionMatch = /:conf=(\d{1,3})\b/.exec(
    String(extraction.extractorVersion ?? ""),
  );
  if (versionMatch) {
    return Math.min(100, Math.max(0, Number(versionMatch[1])));
  }
  if (Array.isArray(extraction.pages)) {
    const pageConfs = extraction.pages
      .map((p) =>
        p && typeof p === "object" && typeof (p as { confidence?: unknown }).confidence === "number"
          ? ((p as { confidence: number }).confidence)
          : null,
      )
      .filter((c): c is number => c !== null && Number.isFinite(c));
    if (pageConfs.length > 0) {
      return Math.round(
        pageConfs.reduce((a, b) => a + b, 0) / pageConfs.length,
      );
    }
  }
  return null;
}
