import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { PlagiarismCheckStatus } from "@prisma/client";
import {
  factorToPercentage,
  isValidExternalDocumentId,
  StrikePlagiarismClient,
} from "../../../src/services/strike-plagiarism.client";
import { isExactFinalManuscriptStrikeEligible } from "../../../src/services/strike-policy";
import { PlagiarismService } from "../../../src/services/plagiarism.service";
import prisma from "../../../src/config/database";
import { storageService } from "../../../src/storage";
import fs from "fs/promises";

describe("StrikePlagiarismClient (Plagiat.pl API v3.0.39 — Mocked Fetch)", () => {
  it("normalizes Plagiat.pl factor ratios and percentages cleanly", () => {
    expect(factorToPercentage(0.154)).toBe(15.4);
    expect(factorToPercentage(0.0)).toBe(0);
    expect(factorToPercentage(1.0)).toBe(100);
    expect(factorToPercentage(24.5)).toBe(24.5);
    expect(factorToPercentage(null)).toBeNull();
    expect(factorToPercentage(undefined)).toBeNull();
  });

  it("validates external document IDs strictly to prevent traversal", () => {
    expect(isValidExternalDocumentId("a1b2c3d4-e5f6-7890-abcd-ef1234567890")).toBe(true);
    expect(isValidExternalDocumentId("../etc/passwd")).toBe(false);
    expect(isValidExternalDocumentId("doc/../../secret")).toBe(false);
    expect(isValidExternalDocumentId("")).toBe(false);
  });

  it("testConnection treats HTTP 400 (missing id) as valid active key and 403 as invalid", async () => {
    const okFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Document not found" }), { status: 400 }),
    );
    const clientOk = new StrikePlagiarismClient({
      enabled: true,
      apiKey: "TEST_VALID_KEY",
      apiUrl: "https://lmsapi.plagiat.pl",
      fetchImpl: okFetch as unknown as typeof fetch,
    });
    const statusOk = await clientOk.testConnection();
    expect(statusOk.reachable).toBe(true);
    expect(statusOk.httpStatus).toBe(400);

    const badFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Forbidden" }), { status: 403 }),
    );
    const clientBad = new StrikePlagiarismClient({
      enabled: true,
      apiKey: "INVALID_KEY",
      apiUrl: "https://lmsapi.plagiat.pl",
      fetchImpl: badFetch as unknown as typeof fetch,
    });
    const statusBad = await clientBad.testConnection();
    expect(statusBad.reachable).toBe(false);
    expect(statusBad.httpStatus).toBe(403);
  });

  it("uploadDocument sends multipart/form-data with aiDetection=true and documentKind", async () => {
    let capturedBody: FormData | undefined;
    const mockFetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      capturedBody = init?.body as FormData;
      return new Response(
        JSON.stringify({
          status: "new",
          message: "New document has been added",
          id: "guid-doc-12345",
        }),
        { status: 200 },
      );
    });

    const client = new StrikePlagiarismClient({
      enabled: true,
      apiKey: "SECRET_KEY",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const resp = await client.uploadDocument({
      fileBuffer: Buffer.from("%PDF-1.4 fake manuscript"),
      filename: "chapters-1-5.pdf",
      title: "Graduate Thesis Title",
      author: "Juan Dela Cruz",
      coordinator: "Dr. Maria Santos",
      documentKind: "2",
      faculty: "Graduate School",
      unitName: "MSIT",
      aiDetection: true,
    });

    expect(resp.externalDocumentId).toBe("guid-doc-12345");
    expect(capturedBody?.get("APIKEY")).toBe("SECRET_KEY");
    expect(capturedBody?.get("action")).toBe("check");
    expect(capturedBody?.get("aiDetection")).toBe("true");
    expect(capturedBody?.get("documentKind")).toBe("2");
    expect(capturedBody?.get("faculty")).toBe("Graduate School");
  });

  it("getDocumentMetadata parses similarity factors and AI detection indicators", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          "report-ready": true,
          status: "report-ready",
          factor1: 0.142,
          factor2: 0.085,
          aiDetectionFactor: 0.11,
          aiContentIndicator: 0.18,
          "foreign-alphabet-alert": false,
          md5sum: "abc123",
        }),
        { status: 200 },
      ),
    );
    const client = new StrikePlagiarismClient({
      enabled: true,
      apiKey: "SECRET_KEY",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const meta = await client.getDocumentMetadata("guid-doc-12345");
    expect(meta.reportReady).toBe(true);
    expect(meta.factor1).toBe(0.142);
    expect(meta.factor2).toBe(0.085);
    expect(meta.aiDetectionFactor).toBe(0.11);
    expect(meta.aiContentIndicator).toBe(0.18);
  });

  it("downloadReportPdf retrieves official PDF and gracefully returns null for unavailable AI PDF", async () => {
    const pdfBytes = Buffer.from("%PDF-1.7\n%similarity-report");
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(pdfBytes, {
          status: 200,
          headers: { "content-type": "application/pdf" },
        }),
      )
      .mockResolvedValueOnce(new Response("Not enabled", { status: 404 }));

    const client = new StrikePlagiarismClient({
      enabled: true,
      apiKey: "SECRET_KEY",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const sim = await client.downloadReportPdf("guid-doc-12345", { short: false });
    expect(sim?.isPdf).toBe(true);
    expect(sim?.mimeType).toBe("application/pdf");

    const ai = await client.downloadReportPdf("guid-doc-12345", { ai: true });
    expect(ai).toBeNull();
  });

  it("createInteractiveReportToken requests viewOnly JWT and builds hosted viewer URL", async () => {
    let sentPayload: Record<string, unknown> = {};
    const mockFetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      sentPayload = JSON.parse(String(init?.body || "{}"));
      return new Response("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig", {
        status: 200,
        headers: { "content-type": "text/html; charset=UTF-8" },
      });
    });

    const client = new StrikePlagiarismClient({
      enabled: true,
      apiKey: "SECRET_KEY",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const tokenRes = await client.createInteractiveReportToken({
      externalDocumentId: "guid-doc-12345",
      userId: "user-1",
      userName: "Dr. Adviser",
      viewOnly: true,
    });

    expect(sentPayload.viewOnly).toBe(true);
    expect(sentPayload.documentId).toBe("guid-doc-12345");
    expect(tokenRes.url).toContain("https://lmsapi.plagiat.pl/report/?auth=");
  });
});

describe("Exact FINAL_MANUSCRIPT STRIKE Clearance Binding", () => {
  it("requires a COMPLETED eligible check matching the exact current FINAL_MANUSCRIPT", () => {
    const results = [
      {
        status: PlagiarismCheckStatus.COMPLETED,
        isEligible: true,
        thesisDocumentId: "doc-v1",
      },
    ];
    expect(isExactFinalManuscriptStrikeEligible(results, "doc-v1")).toBe(true);
    // Uploading a newer revision doc-v2 invalidates old clearance
    expect(isExactFinalManuscriptStrikeEligible(results, "doc-v2")).toBe(false);
    // In-flight or failed checks never clear
    expect(
      isExactFinalManuscriptStrikeEligible(
        [{ status: PlagiarismCheckStatus.PROCESSING, isEligible: true, thesisDocumentId: "doc-v2" }],
        "doc-v2",
      ),
    ).toBe(false);
  });
});

describe("PlagiarismService — Strict 1-to-1 Policy, IDOR Defense, and Webhook Security", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.STRIKE_PLAGIARISM_ENABLED = "true";
    process.env.STRIKE_PLAGIARISM_API_KEY = "UNIT_TEST_KEY";
    process.env.STRIKE_WEBHOOK_SECRET = "super-secret-webhook-token";

    vi.spyOn(prisma.systemSetting, "findMany").mockResolvedValue([] as any);
    vi.spyOn(prisma.auditLog, "create").mockResolvedValue({ id: "audit-1" } as any);
    vi.spyOn(prisma.notification, "createMany").mockResolvedValue({ count: 1 } as any);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  function makeThesisContext(overrides: Partial<any> = {}): any {
    return {
      id: "thesis-1",
      studentId: "student-1",
      stage: "FINAL",
      status: "APPROVED",
      strikeAllowedChecks: 1,
      createdAt: new Date(),
      student: {
        id: "student-1",
        studentNumber: "2026-0001",
        userId: "user-student-1",
        programId: "prog-1",
        user: {
          id: "user-student-1",
          firstName: "Maria",
          lastName: "Clara",
          email: "maria@earist.edu.ph",
        },
        program: {
          id: "prog-1",
          programCode: "MSIT",
          programName: "Master of Science in IT",
          programType: "MASTERS",
        },
        adviserAssignments: [
          {
            isActive: true,
            adviserId: "user-adviser-1",
            adviser: {
              id: "user-adviser-1",
              firstName: "Jose",
              lastName: "Rizal",
              email: "adviser@earist.edu.ph",
            },
          },
        ],
      },
      thesisTitles: [{ titleText: "AI-Assisted Graduate School System" }],
      thesisDocuments: [
        {
          id: "doc-final-1",
          thesisId: "thesis-1",
          docType: "FINAL_MANUSCRIPT",
          defenseStage: "FINAL",
          filePath: "final-1.pdf",
          storageKey: "final-manuscript/abc123",
          originalFilename: "chapters-1-5.pdf",
          manuscriptTitle: "AI-Assisted Graduate School System",
          checksum: "sha256-checksum-v1",
          sizeBytes: 102400,
          isCurrent: true,
          uploadedAt: new Date(),
        },
      ],
      plagiarismResults: [],
      ...overrides,
    };
  }

  it("blocks IDOR: another Student or unassigned Panelist gets 403 Forbidden", async () => {
    const repo = {
      findThesisById: vi.fn().mockResolvedValue(makeThesisContext()),
      isProposalStageComplete: vi.fn().mockResolvedValue(true),
    } as any;

    const service = new PlagiarismService({ repo });

    await expect(
      service.getThesisStatus("thesis-1", "user-student-OTHER", "STUDENT"),
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      service.getThesisStatus("thesis-1", "user-panelist-UNASSIGNED", "PANELIST"),
    ).rejects.toMatchObject({ statusCode: 403 });

    // Assigned active adviser IS allowed to read
    const adviserView = await service.getThesisStatus(
      "thesis-1",
      "user-adviser-1",
      "PANELIST",
    );
    expect(adviserView.thesisId).toBe("thesis-1");
    expect(adviserView.currentFinalManuscript?.documentUrl).toBe(
      "/api/documents/thesis-document/doc-final-1/file",
    );

    // Assigned adviser CANNOT grant re-check (Admin only)
    await expect(
      service.grantRecheck({
        thesisId: "thesis-1",
        adminUserId: "user-adviser-1",
        adminRole: "PANELIST",
        reason: "Adviser trying to grant recheck",
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("enforces Strict 1-to-1 allowance and blocks duplicate SHA-256 after Admin re-check grant", async () => {
    const thesisLocked = makeThesisContext({
      strikeAllowedChecks: 1,
      plagiarismResults: [
        {
          id: "res-1",
          thesisId: "thesis-1",
          thesisDocumentId: "doc-final-1",
          documentChecksumSha256: "sha256-checksum-v1",
          externalDocumentId: "ext-doc-1",
          status: PlagiarismCheckStatus.COMPLETED,
          similarityPercentage: 24.5,
          similarityThreshold: 20,
          isEligible: false,
          filePath: "",
          reportStorageKey: "plagiarism-reports/r1",
          reportMimeType: "application/pdf",
          aiReportFilePath: null,
          aiReportStorageKey: null,
          factor1: 0.245,
          factor2: 0.12,
          aiDetectionFactor: 0.15,
          aiContentIndicator: 0.18,
          submittedAt: new Date(),
          completedAt: new Date(),
          failureReason: null,
          thesisDocument: null,
          submittedBy: null,
        },
      ],
    });

    const repo = {
      findThesisById: vi.fn().mockResolvedValue(thesisLocked),
      isProposalStageComplete: vi.fn().mockResolvedValue(true),
      findActiveInFlightResult: vi.fn().mockResolvedValue(null),
      countCompletedResults: vi.fn().mockResolvedValue(1),
      findDuplicateChecksumResult: vi.fn().mockResolvedValue({ id: "res-1" }),
      incrementAllowedChecks: vi.fn().mockResolvedValue({ id: "thesis-1", strikeAllowedChecks: 2 }),
    } as any;

    const service = new PlagiarismService({ repo });

    // 1. Student self-submit is locked at 1/1 completed
    await expect(
      service.submitCheck({
        thesisId: "thesis-1",
        actorUserId: "user-student-1",
        actorRole: "STUDENT",
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    // 2. Admin grants re-check (+1) with mandatory reason
    await expect(
      service.grantRecheck({
        thesisId: "thesis-1",
        adminUserId: "user-admin-1",
        adminRole: "ADMIN",
        reason: "ok", // too short
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    await service.grantRecheck({
      thesisId: "thesis-1",
      adminUserId: "user-admin-1",
      adminRole: "ADMIN",
      reason: "Student revised Chapters 2 and 4 per Adviser guidance.",
    });
    expect(repo.incrementAllowedChecks).toHaveBeenCalledWith("thesis-1");

    // 3. Even after allowance becomes 2, submitting the SAME SHA-256 file is blocked (409)
    repo.findThesisById.mockResolvedValueOnce(
      makeThesisContext({ strikeAllowedChecks: 2 }),
    );
    vi.spyOn(storageService, "resolveReadPath").mockResolvedValue("/fake/path.pdf");
    vi.spyOn(fs, "readFile").mockResolvedValue(Buffer.from("%PDF-1.4 same content"));

    await expect(
      service.submitCheck({
        thesisId: "thesis-1",
        actorUserId: "user-student-1",
        actorRole: "STUDENT",
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("fails closed on webhook without secret or with wrong token", async () => {
    const repo = {
      findResultByExternalDocumentId: vi.fn().mockResolvedValue(null),
    } as any;
    const service = new PlagiarismService({ repo });

    // Wrong token -> 401
    await expect(
      service.handleWebhook({
        providedToken: "wrong-token",
        externalDocumentId: "guid-doc-12345",
      }),
    ).rejects.toMatchObject({ statusCode: 401 });

    // Valid token -> 200 ack
    const ok = await service.handleWebhook({
      providedToken: "super-secret-webhook-token",
      externalDocumentId: "guid-doc-12345",
    });
    expect(ok).toEqual({ status: "new", message: "Notification received" });

    // Unset secret -> 503 fail closed
    delete process.env.STRIKE_WEBHOOK_SECRET;
    await expect(
      service.handleWebhook({
        providedToken: "anything",
        externalDocumentId: "guid-doc-12345",
      }),
    ).rejects.toMatchObject({ statusCode: 503 });
  });
});
