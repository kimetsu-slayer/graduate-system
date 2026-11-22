import { storageService } from "../storage";
import type { StorageService } from "../storage/storage.service";
import { CorRepository } from "../repositories/cor.repository";
import { CorExtractionRepository } from "../repositories/cor-extraction.repository";
import {
  NativePdfTextExtractor,
  hasUsefulNativeText,
} from "./native-pdf.extractor";
import {
  TESSERACT_OCR_EXTRACTOR_VERSION,
  TesseractOcrExtractor,
  formatOcrExtractorVersion,
  type OcrExtractor,
} from "./ocr.extractor";
import { boundExtractionPages, capExtractedText } from "./extraction-bounds";
import type { CorExtractionResult } from "./cor-extraction.types";
import {
  EARIST_COR_PARSER_VERSION,
  parseEaristCorText,
} from "./earist-cor.parser";

const PDF_MIME = "application/pdf";
const IMAGE_MIMES = new Set(["image/jpeg", "image/png"]);

/**
 * DL-4 / COR-OCR: controlled, client-safe extraction diagnostics.
 *
 * Only these values are ever persisted and surfaced to Admin DTOs/UI. Raw
 * `Error.message` values are never persisted because Node filesystem errors can
 * embed absolute private storage paths; parser errors can embed implementation
 * detail. Internal technical errors are intentionally not persisted.
 */
const DIAGNOSTIC = {
  NON_PDF:
    "Native PDF extraction does not apply to this upload; manual review required.",
  NO_USEFUL_TEXT:
    "No useful native text found; manual review required.",
  NO_USEFUL_OCR_TEXT:
    "No readable text could be extracted via OCR; manual review required.",
  READ_FAILED: "Unable to read stored COR document.",
  PARSE_FAILED: "Native PDF parsing failed.",
  OCR_FAILED: "OCR processing failed; manual review required.",
} as const;

const READ_ERROR_CODES = new Set(["ENOENT", "EACCES", "EPERM", "EISDIR"]);

/**
 * DL-4 / Objective 7: hybrid COR extraction orchestrator.
 *
 * 1. For `application/pdf`, attempts fast deterministic native text extraction
 *    first (`NATIVE_PDF`). If the PDF contains no useful embedded text (e.g. a
 *    scanned/image-only PDF) and an active `OcrExtractor` is available,
 *    automatically falls back to page rasterization + OCR (`OCR`).
 * 2. For `image/jpeg` and `image/png`, runs the `OcrExtractor` (`OCR`) when
 *    available, or falls back to `MANUAL_REQUIRED` when OCR is disabled.
 *
 * Extraction is assistive only. It never verifies a COR, never writes
 * Admin-confirmed `CorRecord` values, and never touches enrollment, Student
 * Number, or User role.
 */
export class CorExtractionService {
  constructor(
    private readonly native: NativePdfTextExtractor = new NativePdfTextExtractor(),
    private readonly ocr: OcrExtractor = new TesseractOcrExtractor(),
    private readonly corRepository: CorRepository = new CorRepository(),
    private readonly extractionRepository: CorExtractionRepository = new CorExtractionRepository(),
    private readonly storage: StorageService = storageService,
  ) {}

  private terminal(
    partial: Omit<CorExtractionResult, "processedAt">,
  ): CorExtractionResult {
    return { ...partial, processedAt: new Date() };
  }

  private async persist(
    corUploadId: string,
    result: CorExtractionResult,
  ): Promise<CorExtractionResult> {
    await this.extractionRepository.upsertResult(corUploadId, result);
    return result;
  }

  /** Maps an internal error to a controlled, path-free persisted diagnostic. */
  private sanitizeDiagnostic(error: unknown, isOcr = false): string {
    const code = (error as { code?: string } | null)?.code;
    if (code && READ_ERROR_CODES.has(code)) {
      return DIAGNOSTIC.READ_FAILED;
    }
    return isOcr ? DIAGNOSTIC.OCR_FAILED : DIAGNOSTIC.PARSE_FAILED;
  }

  private ocrBaseVersion(): string {
    return this.ocr.version || TESSERACT_OCR_EXTRACTOR_VERSION;
  }

  private async runOcrExtraction(
    corUploadId: string,
    localPath: string,
    mime: string | null,
    fallbackPageCount: number | null = null,
    isPdfFallback = false,
  ): Promise<CorExtractionResult> {
    try {
      const ocrResult = await this.ocr.extract({
        filePath: localPath,
        mimeType: mime,
      });

      const confidence =
        typeof ocrResult.confidence === "number" &&
        Number.isFinite(ocrResult.confidence)
          ? Math.round(Math.min(100, Math.max(0, ocrResult.confidence)))
          : null;

      const extractorVersion = formatOcrExtractorVersion(
        this.ocrBaseVersion(),
        confidence,
      );

      if (hasUsefulNativeText(ocrResult.text)) {
        const suggestions = parseEaristCorText(ocrResult.text);
        return this.persist(
          corUploadId,
          this.terminal({
            status: "COMPLETED",
            method: "OCR",
            extractorVersion,
            parserVersion: EARIST_COR_PARSER_VERSION,
            pageCount: ocrResult.pageCount,
            text: capExtractedText(ocrResult.text),
            pages: boundExtractionPages(ocrResult.pages),
            suggestions,
            confidence,
            diagnostic: null,
          }),
        );
      }

      // If this was a blank/image-only PDF and OCR also found no text, preserve
      // the canonical NO_USEFUL_TEXT diagnostic contract.
      return this.persist(
        corUploadId,
        this.terminal({
          status: "MANUAL_REQUIRED",
          method: isPdfFallback ? "NATIVE_PDF" : "OCR",
          extractorVersion: isPdfFallback
            ? this.native.version
            : extractorVersion,
          parserVersion: null,
          pageCount: fallbackPageCount ?? ocrResult.pageCount,
          text: null,
          pages: null,
          suggestions: null,
          confidence: isPdfFallback ? null : confidence,
          diagnostic: isPdfFallback
            ? DIAGNOSTIC.NO_USEFUL_TEXT
            : DIAGNOSTIC.NO_USEFUL_OCR_TEXT,
        }),
      );
    } catch (error) {
      if (isPdfFallback) {
        return this.persist(
          corUploadId,
          this.terminal({
            status: "MANUAL_REQUIRED",
            method: "NATIVE_PDF",
            extractorVersion: this.native.version,
            parserVersion: null,
            pageCount: fallbackPageCount,
            text: null,
            pages: null,
            suggestions: null,
            confidence: null,
            diagnostic: DIAGNOSTIC.NO_USEFUL_TEXT,
          }),
        );
      }

      return this.persist(
        corUploadId,
        this.terminal({
          status: "FAILED",
          method: "OCR",
          extractorVersion: this.ocrBaseVersion(),
          parserVersion: null,
          pageCount: null,
          text: null,
          pages: null,
          suggestions: null,
          confidence: null,
          diagnostic: this.sanitizeDiagnostic(error, true),
        }),
      );
    }
  }

  async processUpload(corUploadId: string): Promise<CorExtractionResult> {
    const source = await this.corRepository.getExtractionSource(corUploadId);
    if (!source) {
      throw new Error("CorUpload not found for extraction.");
    }

    const mime = source.detectedMimeType ?? null;

    // Non-PDF (JPEG/PNG) — route to OCR when available, or MANUAL_REQUIRED when disabled.
    if (mime !== PDF_MIME) {
      if (!mime || !IMAGE_MIMES.has(mime) || !this.ocr.isAvailable()) {
        return this.persist(
          corUploadId,
          this.terminal({
            status: "MANUAL_REQUIRED",
            method: "MANUAL",
            extractorVersion: null,
            parserVersion: null,
            pageCount: null,
            text: null,
            pages: null,
            suggestions: null,
            confidence: null,
            diagnostic: DIAGNOSTIC.NON_PDF,
          }),
        );
      }

      await this.persist(corUploadId, {
        status: "PROCESSING",
        method: "OCR",
        extractorVersion: this.ocrBaseVersion(),
        parserVersion: null,
        pageCount: null,
        text: null,
        pages: null,
        suggestions: null,
        confidence: null,
        diagnostic: null,
        processedAt: null,
      });

      let imagePath: string;
      try {
        imagePath = await this.storage.resolveReadPath({
          storageKey: source.storageKey,
          filePath: source.filePath,
        });
      } catch {
        return this.persist(
          corUploadId,
          this.terminal({
            status: "FAILED",
            method: "OCR",
            extractorVersion: this.ocrBaseVersion(),
            parserVersion: null,
            pageCount: null,
            text: null,
            pages: null,
            suggestions: null,
            confidence: null,
            diagnostic: DIAGNOSTIC.READ_FAILED,
          }),
        );
      }

      return this.runOcrExtraction(corUploadId, imagePath, mime, 1, false);
    }

    await this.persist(corUploadId, {
      status: "PROCESSING",
      method: "NATIVE_PDF",
      extractorVersion: this.native.version,
      parserVersion: null,
      pageCount: null,
      text: null,
      pages: null,
      suggestions: null,
      confidence: null,
      diagnostic: null,
      processedAt: null,
    });

    let localPath: string;
    try {
      localPath = await this.storage.resolveReadPath({
        storageKey: source.storageKey,
        filePath: source.filePath,
      });
    } catch {
      return this.persist(
        corUploadId,
        this.terminal({
          status: "FAILED",
          method: "NATIVE_PDF",
          extractorVersion: this.native.version,
          parserVersion: null,
          pageCount: null,
          text: null,
          pages: null,
          suggestions: null,
          confidence: null,
          diagnostic: DIAGNOSTIC.READ_FAILED,
        }),
      );
    }

    try {
      const native = await this.native.extract(localPath);

      if (hasUsefulNativeText(native.text)) {
        // COR-2: typed, bounded parser suggestions for Admin review. Missing
        // fields yield partial suggestions; they never fail the extraction.
        const suggestions = parseEaristCorText(native.text);
        return this.persist(
          corUploadId,
          this.terminal({
            status: "COMPLETED",
            method: "NATIVE_PDF",
            extractorVersion: this.native.version,
            parserVersion: EARIST_COR_PARSER_VERSION,
            pageCount: native.pageCount,
            text: capExtractedText(native.text),
            pages: boundExtractionPages(native.pages),
            suggestions,
            confidence: null,
            diagnostic: null,
          }),
        );
      }

      // Scanned / image-only PDF fallback: rasterize and run OCR when available.
      if (this.ocr.isAvailable()) {
        return await this.runOcrExtraction(
          corUploadId,
          localPath,
          mime,
          native.pageCount,
          true,
        );
      }

      return this.persist(
        corUploadId,
        this.terminal({
          status: "MANUAL_REQUIRED",
          method: "NATIVE_PDF",
          extractorVersion: this.native.version,
          parserVersion: null,
          pageCount: native.pageCount,
          text: null,
          pages: null,
          suggestions: null,
          confidence: null,
          diagnostic: DIAGNOSTIC.NO_USEFUL_TEXT,
        }),
      );
    } catch (error) {
      return this.persist(
        corUploadId,
        this.terminal({
          status: "FAILED",
          method: "NATIVE_PDF",
          extractorVersion: this.native.version,
          parserVersion: null,
          pageCount: null,
          text: null,
          pages: null,
          suggestions: null,
          confidence: null,
          diagnostic: this.sanitizeDiagnostic(error, false),
        }),
      );
    }
  }
}
