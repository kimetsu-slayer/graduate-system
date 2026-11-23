import { AppError } from "../utils/AppError";

/**
 * Official Plagiat.pl / StrikePlagiarism API v3.0.39 HTTP Client
 * Base URL: https://lmsapi.plagiat.pl
 *
 * Covers both Plagiarism Similarity AND AI-Generated Content Detection
 * (factor1, factor2, aiDetectionFactor, aiContentIndicator, Similarity PDF,
 * AI PDF, and view-only Interactive Report JWT via /report/api/token).
 */

export interface StrikeClientOptions {
  apiKey?: string;
  apiUrl?: string;
  enabled?: boolean;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface StrikeConnectionStatus {
  enabled: boolean;
  configured: boolean;
  reachable: boolean;
  httpStatus: number | null;
  apiUrl: string;
  message: string;
}

export interface StrikeUploadParams {
  fileBuffer: Buffer;
  filename: string;
  title: string;
  author: string;
  coordinator: string;
  documentKind: "1" | "2"; // "1" = Doctoral thesis, "2" = Master's thesis
  faculty?: string;
  unitName?: string;
  userId?: string;
  callbackUrl?: string;
  aiDetection?: boolean;
}

export interface StrikeUploadResponse {
  externalDocumentId: string;
  status: string;
  message: string;
}

export interface StrikeDocumentMetadata {
  externalDocumentId: string;
  reportReady: boolean;
  status: string;
  factor1: number | null;
  factor2: number | null;
  internetSourcesFactor: number | null;
  localSourcesFactor: number | null;
  refbooksSourcesFactor: number | null;
  quotationsFactor: number | null;
  aiDetectionFactor: number | null;
  aiContentIndicator: number | null;
  foreignAlphabetAlert: boolean;
  whiteCharacterCount: number | null;
  microspaceCount: number | null;
  md5sum: string | null;
  indexed: boolean | null;
  title: string | null;
  author: string | null;
}

export interface StrikeDownloadedReport {
  buffer: Buffer;
  mimeType: string;
  isPdf: boolean;
}

export interface StrikeInteractiveTokenResponse {
  token: string;
  url: string;
}

const DEFAULT_API_URL = "https://lmsapi.plagiat.pl";
const DEFAULT_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 90_000;
const EXTERNAL_DOC_ID_RE = /^[A-Za-z0-9_-]{4,128}$/;

export function isValidExternalDocumentId(value: unknown): value is string {
  return typeof value === "string" && EXTERNAL_DOC_ID_RE.test(value.trim());
}

/**
 * Converts a Plagiat.pl factor (0..1 ratio or 0..100 percentage) into a
 * rounded 0..100 percentage with 2 decimal places.
 */
export function factorToPercentage(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  if (n <= 0) return 0;
  const pct = n <= 1 ? n * 100 : n;
  return Math.min(100, Math.round(pct * 100) / 100);
}

/**
 * Parses a numeric metric safely and clamps to Prisma Decimal(6,4) range.
 */
export function parseOptionalFactor(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(99.9999, Math.round(n * 10000) / 10000);
}

function parseOptionalInt(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function hasPdfMagicHeader(buf: Buffer): boolean {
  return (
    buf.length >= 5 &&
    buf[0] === 0x25 && // %
    buf[1] === 0x50 && // P
    buf[2] === 0x44 && // D
    buf[3] === 0x46 && // F
    buf[4] === 0x2d // -
  );
}

export class StrikePlagiarismClient {
  private readonly explicitApiKey?: string;
  private readonly explicitApiUrl?: string;
  private readonly explicitEnabled?: boolean;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: StrikeClientOptions = {}) {
    this.explicitApiKey = options.apiKey;
    this.explicitApiUrl = options.apiUrl;
    this.explicitEnabled = options.enabled;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  getApiKey(): string {
    return (this.explicitApiKey ?? process.env.STRIKE_PLAGIARISM_API_KEY ?? "").trim();
  }

  getApiUrl(): string {
    const raw = (
      this.explicitApiUrl ??
      process.env.STRIKE_PLAGIARISM_API_URL ??
      DEFAULT_API_URL
    ).trim();
    return raw.replace(/\/+$/, "") || DEFAULT_API_URL;
  }

  isEnabled(): boolean {
    if (this.explicitEnabled !== undefined) return this.explicitEnabled;
    return process.env.STRIKE_PLAGIARISM_ENABLED === "true";
  }

  isConfigured(): boolean {
    return this.isEnabled() && this.getApiKey().length > 0;
  }

  private assertReady(): { apiKey: string; apiUrl: string } {
    if (!this.isEnabled()) {
      throw new AppError(
        "STRIKE Plagiarism API integration is currently disabled on this server.",
        503,
      );
    }
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new AppError(
        "STRIKE Plagiarism API key is not configured on this server.",
        503,
      );
    }
    return { apiKey, apiUrl: this.getApiUrl() };
  }

  /**
   * Read-only diagnostic ping (consumes 0 credits).
   * Plagiat.pl returns HTTP 400 ("Document not found") when the API key is valid
   * and no document ID is supplied, and HTTP 401/403 when the API key is invalid.
   */
  async testConnection(): Promise<StrikeConnectionStatus> {
    const enabled = this.isEnabled();
    const apiKey = this.getApiKey();
    const apiUrl = this.getApiUrl();
    const configured = enabled && apiKey.length > 0;

    if (!enabled) {
      return {
        enabled: false,
        configured: false,
        reachable: false,
        httpStatus: null,
        apiUrl,
        message: "STRIKE integration is disabled (STRIKE_PLAGIARISM_ENABLED is not true).",
      };
    }

    if (!apiKey) {
      return {
        enabled: true,
        configured: false,
        reachable: false,
        httpStatus: null,
        apiUrl,
        message: "STRIKE API key is missing from server environment.",
      };
    }

    try {
      const url = `${apiUrl}/api/v2/documents?APIKEY=${encodeURIComponent(apiKey)}`;
      const res = await this.fetchImpl(url, {
        method: "GET",
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (res.status === 401 || res.status === 403) {
        return {
          enabled,
          configured,
          reachable: false,
          httpStatus: res.status,
          apiUrl,
          message: "StrikePlagiarism rejected the configured API key (HTTP 401/403).",
        };
      }

      if (res.status === 200 || res.status === 400 || res.status === 404) {
        return {
          enabled,
          configured,
          reachable: true,
          httpStatus: res.status,
          apiUrl,
          message: "StrikePlagiarism API key is valid and the service is reachable.",
        };
      }

      return {
        enabled,
        configured,
        reachable: false,
        httpStatus: res.status,
        apiUrl,
        message: `StrikePlagiarism responded with unexpected HTTP ${res.status}.`,
      };
    } catch (err: any) {
      return {
        enabled,
        configured,
        reachable: false,
        httpStatus: null,
        apiUrl,
        message: `Unable to reach StrikePlagiarism API: ${err?.message || "network error"}`,
      };
    }
  }

  /**
   * POST /api/v2/documents/add (multipart/form-data)
   * Submits manuscript for Plagiarism & AI-Generated Content analysis.
   */
  async uploadDocument(params: StrikeUploadParams): Promise<StrikeUploadResponse> {
    const { apiKey, apiUrl } = this.assertReady();

    const form = new FormData();
    form.append("APIKEY", apiKey);
    form.append("action", "check");
    form.append("title", params.title.slice(0, 250));
    form.append("author", params.author.slice(0, 150));
    form.append("coordinator", params.coordinator.slice(0, 150));
    form.append("documentKind", params.documentKind);
    form.append("faculty", (params.faculty || "Graduate School").slice(0, 150));
    form.append("aiDetection", params.aiDetection === false ? "false" : "true");

    if (params.unitName) {
      form.append("unitName", params.unitName.slice(0, 150));
    }
    if (params.userId) {
      form.append("userId", params.userId.slice(0, 100));
    }
    if (params.callbackUrl) {
      form.append("callback", params.callbackUrl);
    }

    const safeFilename = params.filename.replace(/[^\w.\-() ]+/g, "_") || "manuscript.pdf";
    const fileBlob = new Blob([new Uint8Array(params.fileBuffer)], {
      type: "application/octet-stream",
    });
    form.append("file", fileBlob, safeFilename);

    let res: Response;
    try {
      res = await this.fetchImpl(`${apiUrl}/api/v2/documents/add`, {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      });
    } catch (err: any) {
      throw new AppError(
        `Network error while uploading manuscript to StrikePlagiarism: ${err?.message || "timeout"}`,
        502,
      );
    }

    const bodyText = await res.text();
    let parsed: Record<string, any> = {};
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      parsed = { message: bodyText.slice(0, 300) };
    }

    if (!res.ok) {
      const upstreamMsg = parsed?.message || `HTTP ${res.status}`;
      throw new AppError(
        `StrikePlagiarism rejected the submission: ${upstreamMsg}`,
        res.status === 401 || res.status === 403 ? 502 : 502,
      );
    }

    const externalId = String(parsed.id ?? "").trim();
    if (!isValidExternalDocumentId(externalId)) {
      throw new AppError(
        "StrikePlagiarism returned an invalid document identifier.",
        502,
      );
    }

    return {
      externalDocumentId: externalId,
      status: String(parsed.status || "new"),
      message: String(parsed.message || "Document submitted for analysis."),
    };
  }

  /**
   * GET /api/v2/documents?APIKEY=<key>&id=<id>
   * Polls analysis status, similarity factors, and AI content detection metrics.
   */
  async getDocumentMetadata(externalDocumentId: string): Promise<StrikeDocumentMetadata> {
    const { apiKey, apiUrl } = this.assertReady();
    if (!isValidExternalDocumentId(externalDocumentId)) {
      throw new AppError("Invalid external STRIKE document identifier.", 400);
    }

    const url = `${apiUrl}/api/v2/documents?APIKEY=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(externalDocumentId)}`;

    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        method: "GET",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err: any) {
      throw new AppError(
        `Network error checking StrikePlagiarism document status: ${err?.message || "timeout"}`,
        502,
      );
    }

    const text = await res.text();
    if (!res.ok) {
      throw new AppError(
        `Failed to retrieve StrikePlagiarism status (HTTP ${res.status}).`,
        502,
      );
    }

    let parsed: Record<string, any>;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new AppError(
        "StrikePlagiarism returned an unreadable status payload.",
        502,
      );
    }

    return {
      externalDocumentId,
      reportReady: Boolean(parsed["report-ready"] ?? parsed.reportReady),
      status: String(parsed.status || "processing"),
      factor1: parseOptionalFactor(parsed.factor1),
      factor2: parseOptionalFactor(parsed.factor2),
      internetSourcesFactor: parseOptionalFactor(parsed.internetSourcesFactor),
      localSourcesFactor: parseOptionalFactor(parsed.localSourcesFactor),
      refbooksSourcesFactor: parseOptionalFactor(parsed.refbooksSourcesFactor),
      quotationsFactor: parseOptionalFactor(parsed.quotationsFactor),
      aiDetectionFactor: parseOptionalFactor(parsed.aiDetectionFactor),
      aiContentIndicator: parseOptionalFactor(parsed.aiContentIndicator),
      foreignAlphabetAlert: Boolean(parsed["foreign-alphabet-alert"]),
      whiteCharacterCount: parseOptionalInt(parsed.whiteCharacterCount),
      microspaceCount: parseOptionalInt(parsed.microspaceCount),
      md5sum: typeof parsed.md5sum === "string" ? parsed.md5sum : null,
      indexed:
        typeof parsed.indexed === "boolean" ? parsed.indexed : null,
      title: typeof parsed.title === "string" ? parsed.title : null,
      author: typeof parsed.author === "string" ? parsed.author : null,
    };
  }

  /**
   * GET /api/v2/documents/report?APIKEY=<key>&id=<id>&pdf=true&short=false
   * or &ai=true for the dedicated AI Content Detection PDF report.
   */
  async downloadReportPdf(
    externalDocumentId: string,
    options: { ai?: boolean; short?: boolean } = {},
  ): Promise<StrikeDownloadedReport | null> {
    const { apiKey, apiUrl } = this.assertReady();
    if (!isValidExternalDocumentId(externalDocumentId)) {
      throw new AppError("Invalid external STRIKE document identifier.", 400);
    }

    const qs = new URLSearchParams({
      APIKEY: apiKey,
      id: externalDocumentId,
      pdf: "true",
    });
    if (options.ai) {
      qs.set("ai", "true");
    } else {
      qs.set("short", options.short ? "true" : "false");
    }

    let res: Response;
    try {
      res = await this.fetchImpl(
        `${apiUrl}/api/v2/documents/report?${qs.toString()}`,
        {
          method: "GET",
          signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
        },
      );
    } catch (err: any) {
      if (options.ai) {
        return null; // AI PDF is optional depending on institutional license
      }
      throw new AppError(
        `Network error downloading StrikePlagiarism report: ${err?.message || "timeout"}`,
        502,
      );
    }

    if (!res.ok) {
      if (options.ai) {
        return null;
      }
      throw new AppError(
        `Failed to download StrikePlagiarism report (HTTP ${res.status}).`,
        502,
      );
    }

    const arrayBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (buffer.length === 0) {
      return null;
    }

    const contentTypeHeader = (res.headers.get("content-type") || "").toLowerCase();
    const isPdf = hasPdfMagicHeader(buffer) || contentTypeHeader.includes("application/pdf");

    if (options.ai && !isPdf) {
      // Do not store JSON error text as an AI PDF report
      return null;
    }

    const mimeType = isPdf
      ? "application/pdf"
      : contentTypeHeader.includes("text/html")
        ? "text/html"
        : "application/octet-stream";

    return { buffer, mimeType, isPdf };
  }

  /**
   * POST /report/api/token
   * Generates a 24-hour view-only JWT for Plagiat.pl's official hosted
   * Interactive Report viewer without exposing APIKEY to the browser.
   */
  async createInteractiveReportToken(params: {
    externalDocumentId: string;
    userId: string;
    userName: string;
    viewOnly?: boolean;
  }): Promise<StrikeInteractiveTokenResponse> {
    const { apiKey, apiUrl } = this.assertReady();
    if (!isValidExternalDocumentId(params.externalDocumentId)) {
      throw new AppError("Invalid external STRIKE document identifier.", 400);
    }

    let res: Response;
    try {
      res = await this.fetchImpl(`${apiUrl}/report/api/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: params.externalDocumentId,
          apiKey,
          viewOnly: params.viewOnly !== false,
          userId: params.userId,
          userName: params.userName.slice(0, 120),
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err: any) {
      throw new AppError(
        `Network error requesting StrikePlagiarism interactive report token: ${err?.message || "timeout"}`,
        502,
      );
    }

    const rawBody = (await res.text()).trim();
    if (!res.ok) {
      throw new AppError(
        `Failed to issue interactive report token (HTTP ${res.status}).`,
        502,
      );
    }

    // Plagiat.pl returns the raw JWT as text/html or JSON string
    let token = rawBody;
    if (token.startsWith("{")) {
      try {
        const parsed = JSON.parse(token);
        token = String(parsed.token || parsed.auth || parsed.jwt || "").trim();
      } catch {
        // leave as raw string
      }
    }
    token = token.replace(/^"+|"+$/g, "").trim();

    if (!token || token.length < 16) {
      throw new AppError(
        "StrikePlagiarism returned an empty interactive report token.",
        502,
      );
    }

    return {
      token,
      url: `${apiUrl}/report/?auth=${encodeURIComponent(token)}`,
    };
  }
}
