import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { NotificationType, PlagiarismCheckStatus, SettingType } from "@prisma/client";
import prisma from "../config/database";
import { AppError } from "../utils/AppError";
import {
  generateStorageKey,
  storageService,
} from "../storage";
import type { ManagedUploadInput } from "../storage/managed-upload";
import { saveFinalManuscriptForStrike } from "../repositories/manuscript-review.repository";
import {
  AdminStrikeQueueFilter,
  PlagiarismRepository,
  ThesisWithPlagiarismContext,
} from "../repositories/plagiarism.repository";
import {
  factorToPercentage,
  isValidExternalDocumentId,
  StrikeConnectionStatus,
  StrikePlagiarismClient,
} from "./strike-plagiarism.client";
import {
  isExactFinalManuscriptStrikeEligible,
  loadStrikeConfigFromDb,
  STRIKE_SETTING_KEYS,
  type StrikeConfig,
} from "./strike-policy";
import { normalizeManuscriptTitle } from "./manuscript-title.rules";

export interface PlagiarismAttemptDto {
  id: string;
  thesisId: string;
  thesisDocumentId: string | null;
  documentFilename: string | null;
  documentTitle: string | null;
  documentChecksumSha256: string | null;
  matchesCurrentManuscript: boolean;
  externalDocumentId: string | null;
  status: PlagiarismCheckStatus;
  similarityPercentage: number;
  factor1: number | null;
  factor2: number | null;
  aiDetectionFactor: number | null;
  aiContentIndicator: number | null;
  aiDetectionPercentage: number | null;
  aiContentPercentage: number | null;
  aiAdvisoryFlagged: boolean;
  similarityThreshold: number;
  isEligible: boolean;
  hasSimilarityReport: boolean;
  reportMimeType: string | null;
  similarityReportUrl: string | null;
  hasAiReport: boolean;
  aiReportUrl: string | null;
  canOpenInteractiveReport: boolean;
  submittedAt: string;
  completedAt: string | null;
  failureReason: string | null;
  submittedBy: {
    id: string;
    name: string;
    role: string;
  } | null;
}

export interface ThesisPlagiarismStatusDto {
  thesisId: string;
  officialTitle: string | null;
  student: {
    id: string;
    userId: string;
    name: string;
    studentNumber: string | null;
    programCode: string | null;
    programName: string | null;
    programType: string | null;
  };
  adviser: {
    id: string;
    name: string;
  } | null;
  policy: {
    requireStrikeBeforeFinal: boolean;
    similarityThreshold: number;
    aiAdvisoryThreshold: number;
    apiEnabled: boolean;
    apiConfigured: boolean;
  };
  proposalStageComplete: boolean;
  currentFinalManuscript: {
    documentId: string;
    manuscriptTitle: string | null;
    originalFilename: string | null;
    uploadedAt: string | null;
    sizeBytes: number | null;
    checksum: string | null;
    documentUrl: string;
  } | null;
  allowance: {
    allowedChecks: number;
    completedChecks: number;
    remainingChecks: number;
    isLocked: boolean;
  };
  hasInFlightCheck: boolean;
  currentManuscriptCleared: boolean;
  currentManuscriptCheckedAlready: boolean;
  canUploadManuscript: boolean;
  canSubmitCheck: boolean;
  submitBlockedReason: string | null;
  latestResult: PlagiarismAttemptDto | null;
  history: PlagiarismAttemptDto[];
}

export interface StrikeSettingsUpdateInput {
  requireStrikeBeforeFinal?: boolean;
  similarityThreshold?: number;
  aiAdvisoryThreshold?: number;
}

function constantTimeSecretMatches(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function toNumberOrNull(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function computeSha256(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export class PlagiarismService {
  private readonly repo: PlagiarismRepository;
  private readonly client: StrikePlagiarismClient;

  constructor(
    deps: {
      repo?: PlagiarismRepository;
      client?: StrikePlagiarismClient;
    } = {},
  ) {
    this.repo = deps.repo ?? new PlagiarismRepository();
    this.client = deps.client ?? new StrikePlagiarismClient();
  }

  /**
   * Strict RBAC / IDOR guard:
   * - ADMIN: all theses
   * - STUDENT: own thesis only
   * - PANELIST: active assigned Adviser of the thesis student only
   */
  private assertThesisAccess(
    thesis: ThesisWithPlagiarismContext,
    actorUserId: string,
    actorRole: string,
    mode: "read" | "submit" | "upload" | "admin",
  ): void {
    const role = String(actorRole || "").toUpperCase();
    const isAdmin = role === "ADMIN";
    const isOwnerStudent =
      role === "STUDENT" && thesis.student.userId === actorUserId;
    const isAssignedAdviser =
      (role === "PANELIST" || role === "FACULTY") &&
      thesis.student.adviserAssignments.some(
        (a) => a.isActive && a.adviserId === actorUserId,
      );

    if (mode === "admin") {
      if (!isAdmin) {
        throw new AppError(
          "Only Graduate School Administrators can perform this STRIKE action.",
          403,
        );
      }
      return;
    }

    if (mode === "upload") {
      if (!isOwnerStudent && !isAdmin) {
        throw new AppError(
          "Only the thesis owner can upload the Final Manuscript for STRIKE verification.",
          403,
        );
      }
      return;
    }

    if (mode === "submit") {
      if (!isOwnerStudent && !isAdmin) {
        throw new AppError(
          "Only the thesis owner or a Graduate School Administrator can submit a STRIKE check.",
          403,
        );
      }
      return;
    }

    if (!isAdmin && !isOwnerStudent && !isAssignedAdviser) {
      throw new AppError(
        "Forbidden: you do not have access to this thesis STRIKE record.",
        403,
      );
    }
  }

  private async storeReportBuffer(
    buffer: Buffer,
    prefix: string,
    ext: string,
  ): Promise<string> {
    const provider = storageService.getProvider();
    const tempDirName = `strike-${crypto.randomBytes(12).toString("hex")}`;
    const tempDir = await provider.ensureTemporaryDirectory(tempDirName);
    const tempPath = path.join(tempDir, `report${ext}`);
    try {
      await fs.writeFile(tempPath, buffer);
      const storageKey = generateStorageKey(prefix);
      await provider.promoteTemporaryFile(tempPath, storageKey);
      return storageKey;
    } finally {
      await provider.removeTemporaryDir(tempDir);
    }
  }

  private async writeAuditLog(params: {
    actorId: string | null;
    actionType: string;
    targetTable: string;
    targetId: string;
    oldValue?: unknown;
    newValue?: unknown;
    description: string;
    ipAddress?: string | null;
  }): Promise<void> {
    try {
      await prisma.auditLog.create({
        data: {
          actorId: params.actorId,
          actionType: params.actionType,
          targetTable: params.targetTable,
          targetId: params.targetId,
          oldValue:
            params.oldValue !== undefined
              ? JSON.stringify(params.oldValue)
              : null,
          newValue:
            params.newValue !== undefined
              ? JSON.stringify(params.newValue)
              : null,
          description: params.description,
          ipAddress: params.ipAddress ?? null,
        },
      });
    } catch (err) {
      console.error("[STRIKE] Failed to record AuditLog:", err);
    }
  }

  private async dispatchPlagiarismNotifications(params: {
    thesis: ThesisWithPlagiarismContext;
    resultId: string;
    title: string;
    message: string;
    includeAdviser?: boolean;
  }): Promise<void> {
    try {
      const recipients = new Set<string>([params.thesis.student.userId]);
      if (params.includeAdviser) {
        for (const a of params.thesis.student.adviserAssignments) {
          if (a.isActive && a.adviserId) recipients.add(a.adviserId);
        }
      }
      await prisma.notification.createMany({
        data: Array.from(recipients).map((userId) => ({
          userId,
          title: params.title,
          message: params.message,
          type: NotificationType.PLAGIARISM_RESULT,
          relatedRecordType: "PlagiarismResult",
          relatedRecordId: params.resultId,
        })),
      });
    } catch (err) {
      console.error("[STRIKE] Failed to dispatch notifications:", err);
    }
  }

  private mapAttemptDto(
    row: ThesisWithPlagiarismContext["plagiarismResults"][number],
    currentFinalDocId: string | null,
    config: StrikeConfig,
  ): PlagiarismAttemptDto {
    const similarityPercentage = Number(row.similarityPercentage ?? 0);
    const factor1 = toNumberOrNull(row.factor1);
    const factor2 = toNumberOrNull(row.factor2);
    const aiDetectionFactor = toNumberOrNull(row.aiDetectionFactor);
    const aiContentIndicator = toNumberOrNull(row.aiContentIndicator);
    const aiDetectionPercentage = factorToPercentage(aiDetectionFactor);
    const aiContentPercentage = factorToPercentage(aiContentIndicator);
    const aiMaxPct = Math.max(
      aiDetectionPercentage ?? 0,
      aiContentPercentage ?? 0,
    );
    const hasAiSignal =
      aiDetectionPercentage !== null || aiContentPercentage !== null;

    const hasSimilarityReport = Boolean(row.reportStorageKey || row.filePath);
    const hasAiReport = Boolean(row.aiReportStorageKey || row.aiReportFilePath);

    return {
      id: row.id,
      thesisId: row.thesisId,
      thesisDocumentId: row.thesisDocumentId,
      documentFilename: row.thesisDocument?.originalFilename ?? null,
      documentTitle: row.thesisDocument?.manuscriptTitle ?? null,
      documentChecksumSha256: row.documentChecksumSha256,
      matchesCurrentManuscript:
        !!currentFinalDocId &&
        (!row.thesisDocumentId || row.thesisDocumentId === currentFinalDocId),
      externalDocumentId: row.externalDocumentId,
      status: row.status,
      similarityPercentage,
      factor1,
      factor2,
      aiDetectionFactor,
      aiContentIndicator,
      aiDetectionPercentage,
      aiContentPercentage,
      aiAdvisoryFlagged:
        hasAiSignal && aiMaxPct >= config.aiAdvisoryThreshold,
      similarityThreshold: Number(
        row.similarityThreshold ?? config.similarityThreshold,
      ),
      isEligible: row.isEligible,
      hasSimilarityReport,
      reportMimeType: row.reportMimeType,
      similarityReportUrl: hasSimilarityReport
        ? `/api/documents/plagiarism-result/${row.id}/file`
        : null,
      hasAiReport,
      aiReportUrl: hasAiReport
        ? `/api/documents/plagiarism-ai-report/${row.id}/file`
        : null,
      canOpenInteractiveReport:
        row.status === PlagiarismCheckStatus.COMPLETED &&
        isValidExternalDocumentId(row.externalDocumentId) &&
        config.apiConfigured,
      submittedAt: row.submittedAt.toISOString(),
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
      failureReason: row.failureReason,
      submittedBy: row.submittedBy
        ? {
            id: row.submittedBy.id,
            name: `${row.submittedBy.firstName} ${row.submittedBy.lastName}`.trim(),
            role: row.submittedBy.role,
          }
        : null,
    };
  }

  private async buildStatusDto(
    thesis: ThesisWithPlagiarismContext,
  ): Promise<ThesisPlagiarismStatusDto> {
    const [config, proposalStageComplete] = await Promise.all([
      loadStrikeConfigFromDb(),
      this.repo.isProposalStageComplete(thesis.id),
    ]);

    const currentFinalDoc =
      thesis.thesisDocuments.find((d) => d.isCurrent) ??
      thesis.thesisDocuments[0] ??
      null;

    const history = thesis.plagiarismResults.map((r) =>
      this.mapAttemptDto(r, currentFinalDoc?.id ?? null, config),
    );
    const latestResult = history[0] ?? null;

    const completedChecks = thesis.plagiarismResults.filter(
      (r) => r.status === PlagiarismCheckStatus.COMPLETED,
    ).length;
    const allowedChecks = Math.max(1, thesis.strikeAllowedChecks ?? 1);
    const remainingChecks = Math.max(0, allowedChecks - completedChecks);
    const isLocked = remainingChecks <= 0;

    const hasInFlightCheck = thesis.plagiarismResults.some(
      (r) =>
        r.status === PlagiarismCheckStatus.SUBMITTED ||
        r.status === PlagiarismCheckStatus.PROCESSING,
    );

    const currentManuscriptCleared = isExactFinalManuscriptStrikeEligible(
      thesis.plagiarismResults,
      currentFinalDoc?.id ?? null,
    );

    const currentChecksum = currentFinalDoc?.checksum ?? null;
    const currentManuscriptCheckedAlready =
      !!currentChecksum &&
      thesis.plagiarismResults.some(
        (r) =>
          r.documentChecksumSha256 === currentChecksum &&
          r.status !== PlagiarismCheckStatus.FAILED,
      );

    let submitBlockedReason: string | null = null;
    if (!proposalStageComplete) {
      submitBlockedReason =
        "Proposal Defense must be formally PASSED with a finalized Proposal RAP before STRIKE verification.";
    } else if (!config.apiConfigured) {
      submitBlockedReason =
        "STRIKE Plagiarism API is not currently active on this server. Contact the Graduate School Office.";
    } else if (hasInFlightCheck) {
      submitBlockedReason =
        "A STRIKE plagiarism & AI check is already in progress for this thesis.";
    } else if (isLocked) {
      submitBlockedReason = currentManuscriptCleared
        ? "Your 1-to-1 STRIKE check is complete and cleared for Final Defense."
        : "Your 1-to-1 STRIKE check allowance has been used. Revise your manuscript and request Graduate School Office approval for a re-check.";
    } else if (!currentFinalDoc) {
      submitBlockedReason =
        "Upload your Chapters 1–5 Final Manuscript PDF first before running STRIKE verification.";
    } else if (currentManuscriptCheckedAlready) {
      submitBlockedReason =
        "This exact PDF file was already checked. Upload a newly revised Final Manuscript PDF before running your granted re-check.";
    }

    const canUploadManuscript =
      proposalStageComplete && !hasInFlightCheck && (!currentManuscriptCleared || !isLocked);

    const activeAdviser = thesis.student.adviserAssignments[0]?.adviser ?? null;
    const officialTitle =
      currentFinalDoc?.manuscriptTitle ??
      thesis.thesisTitles[0]?.titleText ??
      null;

    return {
      thesisId: thesis.id,
      officialTitle,
      student: {
        id: thesis.student.id,
        userId: thesis.student.userId,
        name: `${thesis.student.user.firstName} ${thesis.student.user.lastName}`.trim(),
        studentNumber: thesis.student.studentNumber,
        programCode: thesis.student.program?.programCode ?? null,
        programName: thesis.student.program?.programName ?? null,
        programType: thesis.student.program?.programType ?? null,
      },
      adviser: activeAdviser
        ? {
            id: activeAdviser.id,
            name: `${activeAdviser.firstName} ${activeAdviser.lastName}`.trim(),
          }
        : null,
      policy: {
        requireStrikeBeforeFinal: config.required,
        similarityThreshold: config.similarityThreshold,
        aiAdvisoryThreshold: config.aiAdvisoryThreshold,
        apiEnabled: config.apiEnabled,
        apiConfigured: config.apiConfigured,
      },
      proposalStageComplete,
      currentFinalManuscript: currentFinalDoc
        ? {
            documentId: currentFinalDoc.id,
            manuscriptTitle: currentFinalDoc.manuscriptTitle,
            originalFilename: currentFinalDoc.originalFilename,
            uploadedAt: currentFinalDoc.uploadedAt
              ? currentFinalDoc.uploadedAt.toISOString()
              : null,
            sizeBytes: currentFinalDoc.sizeBytes,
            checksum: currentFinalDoc.checksum,
            documentUrl: `/api/documents/thesis-document/${currentFinalDoc.id}/file`,
          }
        : null,
      allowance: {
        allowedChecks,
        completedChecks,
        remainingChecks,
        isLocked,
      },
      hasInFlightCheck,
      currentManuscriptCleared,
      currentManuscriptCheckedAlready,
      canUploadManuscript,
      canSubmitCheck: submitBlockedReason === null,
      submitBlockedReason,
      latestResult,
      history,
    };
  }

  async getHealthStatus(): Promise<StrikeConnectionStatus> {
    return this.client.testConnection();
  }

  async getMyStatus(studentUserId: string): Promise<{
    hasActiveThesis: boolean;
    status: ThesisPlagiarismStatusDto | null;
    policy: StrikeConfig;
  }> {
    const config = await loadStrikeConfigFromDb();
    const student = await this.repo.findStudentByUserId(studentUserId);
    if (!student) {
      throw new AppError("Student profile not found.", 404);
    }
    const thesis = await this.repo.findActiveThesisByStudentId(student.id);
    if (!thesis) {
      return {
        hasActiveThesis: false,
        status: null,
        policy: config,
      };
    }
    return {
      hasActiveThesis: true,
      status: await this.buildStatusDto(thesis),
      policy: config,
    };
  }

  async getThesisStatus(
    thesisId: string,
    actorUserId: string,
    actorRole: string,
  ): Promise<ThesisPlagiarismStatusDto> {
    const thesis = await this.repo.findThesisById(thesisId);
    if (!thesis) {
      throw new AppError("Thesis record not found.", 404);
    }
    this.assertThesisAccess(thesis, actorUserId, actorRole, "read");
    return this.buildStatusDto(thesis);
  }

  async uploadFinalManuscript(params: {
    thesisId: string;
    actorUserId: string;
    actorRole: string;
    upload: ManagedUploadInput;
    manuscriptTitle?: unknown;
    ipAddress?: string | null;
  }): Promise<ThesisPlagiarismStatusDto> {
    const thesis = await this.repo.findThesisById(params.thesisId);
    if (!thesis) {
      throw new AppError("Thesis record not found.", 404);
    }
    this.assertThesisAccess(thesis, params.actorUserId, params.actorRole, "upload");

    const proposalComplete = await this.repo.isProposalStageComplete(thesis.id);
    if (!proposalComplete) {
      throw new AppError(
        "Proposal Defense must be formally PASSED with a finalized Proposal RAP before uploading your Final Manuscript for STRIKE verification.",
        400,
      );
    }

    const inFlight = await this.repo.findActiveInFlightResult(thesis.id);
    if (inFlight) {
      throw new AppError(
        "Cannot replace your Final Manuscript while a STRIKE check is currently in progress. Wait for the current check to complete.",
        409,
      );
    }

    const rawTitle =
      typeof params.manuscriptTitle === "string" &&
      params.manuscriptTitle.trim().length > 0
        ? params.manuscriptTitle
        : thesis.thesisTitles[0]?.titleText ||
          params.upload.originalFilename ||
          "Final Manuscript";

    const normalizedTitle = normalizeManuscriptTitle(rawTitle);

    const saved = await saveFinalManuscriptForStrike({
      thesisId: thesis.id,
      manuscriptTitle: normalizedTitle,
      upload: {
        ...params.upload,
        uploadedById: params.upload.uploadedById ?? params.actorUserId,
      },
    });

    await this.writeAuditLog({
      actorId: params.actorUserId,
      actionType: "STRIKE_MANUSCRIPT_UPLOADED",
      targetTable: "thesis_documents",
      targetId: saved.documentId,
      newValue: {
        thesisId: thesis.id,
        originalFilename: params.upload.originalFilename,
        checksum: params.upload.checksum,
      },
      description: `Uploaded Chapters 1–5 Final Manuscript for STRIKE verification (${params.upload.originalFilename || "PDF"}).`,
      ipAddress: params.ipAddress,
    });

    const refreshed = await this.repo.findThesisById(thesis.id);
    return this.buildStatusDto(refreshed!);
  }

  async submitCheck(params: {
    thesisId: string;
    actorUserId: string;
    actorRole: string;
    ipAddress?: string | null;
  }): Promise<ThesisPlagiarismStatusDto> {
    const thesis = await this.repo.findThesisById(params.thesisId);
    if (!thesis) {
      throw new AppError("Thesis record not found.", 404);
    }
    this.assertThesisAccess(thesis, params.actorUserId, params.actorRole, "submit");

    const config = await loadStrikeConfigFromDb();
    if (!config.apiConfigured) {
      throw new AppError(
        "STRIKE Plagiarism API is not enabled or configured on this server.",
        503,
      );
    }

    const proposalComplete = await this.repo.isProposalStageComplete(thesis.id);
    if (!proposalComplete) {
      throw new AppError(
        "Proposal Defense must be formally PASSED with a finalized Proposal RAP before submitting for STRIKE verification.",
        400,
      );
    }

    const currentFinalDoc =
      thesis.thesisDocuments.find((d) => d.isCurrent) ?? null;
    if (!currentFinalDoc) {
      throw new AppError(
        "Please upload your Chapters 1–5 Final Manuscript PDF before running STRIKE verification.",
        400,
      );
    }

    const inFlight = await this.repo.findActiveInFlightResult(thesis.id);
    if (inFlight) {
      throw new AppError(
        "A STRIKE plagiarism & AI check is already in progress for this thesis. Click 'Check Status' instead of re-submitting.",
        409,
      );
    }

    const completedCount = await this.repo.countCompletedResults(thesis.id);
    const allowedChecks = Math.max(1, thesis.strikeAllowedChecks ?? 1);
    if (completedCount >= allowedChecks) {
      throw new AppError(
        `Strict 1-to-1 STRIKE policy: you have already used ${completedCount} of ${allowedChecks} allowed check(s). Please revise your manuscript and request Graduate School Office approval for a re-check.`,
        409,
      );
    }

    // Resolve managed storage file bytes & compute/verify SHA-256
    const readPath = await storageService.resolveReadPath({
      storageKey: currentFinalDoc.storageKey,
      filePath: currentFinalDoc.filePath,
    });
    const fileBuffer = await fs.readFile(readPath);
    const checksumSha256 = currentFinalDoc.checksum || computeSha256(fileBuffer);

    const duplicate = await this.repo.findDuplicateChecksumResult(
      thesis.id,
      checksumSha256,
    );
    if (duplicate) {
      throw new AppError(
        "This exact Final Manuscript PDF was already submitted to STRIKE. Upload a newly revised PDF before running another check.",
        409,
      );
    }

    const authorName =
      `${thesis.student.user.firstName} ${thesis.student.user.lastName}`.trim() ||
      "Graduate Student";
    const activeAdviser = thesis.student.adviserAssignments[0]?.adviser;
    const coordinatorName = activeAdviser
      ? `${activeAdviser.firstName} ${activeAdviser.lastName}`.trim()
      : "EARIST Graduate School";
    const docKind: "1" | "2" =
      thesis.student.program?.programType === "DOCTORAL" ? "1" : "2";
    const title =
      currentFinalDoc.manuscriptTitle ||
      thesis.thesisTitles[0]?.titleText ||
      currentFinalDoc.originalFilename ||
      "Graduate School Final Manuscript";

    const webhookBase = (process.env.STRIKE_WEBHOOK_PUBLIC_URL || "").trim().replace(/\/+$/, "");
    const webhookSecret = (process.env.STRIKE_WEBHOOK_SECRET || "").trim();
    const callbackUrl =
      webhookBase && webhookSecret
        ? `${webhookBase}/api/thesis/plagiarism/webhook?token=${encodeURIComponent(webhookSecret)}`
        : undefined;

    try {
      const uploaded = await this.client.uploadDocument({
        fileBuffer,
        filename: currentFinalDoc.originalFilename || "final-manuscript.pdf",
        title,
        author: authorName,
        coordinator: coordinatorName,
        documentKind: docKind,
        faculty: "Graduate School",
        unitName:
          thesis.student.program?.programName ||
          thesis.student.program?.programCode ||
          undefined,
        userId: thesis.student.studentNumber || thesis.student.userId,
        callbackUrl,
        aiDetection: true,
      });

      const created = await this.repo.createResult({
        thesisId: thesis.id,
        thesisDocumentId: currentFinalDoc.id,
        documentChecksumSha256: checksumSha256,
        externalDocumentId: uploaded.externalDocumentId,
        status: PlagiarismCheckStatus.SUBMITTED,
        filePath: "",
        similarityPercentage: 0,
        similarityThreshold: config.similarityThreshold,
        isEligible: false,
        submittedById: params.actorUserId,
        submittedAt: new Date(),
      });

      await this.writeAuditLog({
        actorId: params.actorUserId,
        actionType: "PLAGIARISM_CHECK_SUBMITTED",
        targetTable: "plagiarism_results",
        targetId: created.id,
        newValue: {
          thesisId: thesis.id,
          thesisDocumentId: currentFinalDoc.id,
          externalDocumentId: uploaded.externalDocumentId,
          checksumSha256,
          documentKind: docKind,
        },
        description: `Submitted Final Manuscript to StrikePlagiarism (Plagiarism + AI Detection). External ID: ${uploaded.externalDocumentId}`,
        ipAddress: params.ipAddress,
      });
    } catch (err: any) {
      // Record FAILED attempt for auditability — does NOT consume the 1:1 completed allowance!
      await this.repo.createResult({
        thesisId: thesis.id,
        thesisDocumentId: currentFinalDoc.id,
        documentChecksumSha256: checksumSha256,
        externalDocumentId: null,
        status: PlagiarismCheckStatus.FAILED,
        filePath: "",
        similarityPercentage: 0,
        similarityThreshold: config.similarityThreshold,
        isEligible: false,
        submittedById: params.actorUserId,
        submittedAt: new Date(),
        failureReason: String(err?.message || "Upstream submission failed").slice(0, 480),
      });
      throw err;
    }

    const refreshed = await this.repo.findThesisById(thesis.id);
    return this.buildStatusDto(refreshed!);
  }

  /**
   * Polls Plagiat.pl using the server-stored externalDocumentId from MySQL.
   * Never trusts a client-supplied documentId.
   */
  async syncThesisCheck(params: {
    thesisId: string;
    actorUserId: string;
    actorRole: string;
    ipAddress?: string | null;
  }): Promise<ThesisPlagiarismStatusDto> {
    const thesis = await this.repo.findThesisById(params.thesisId);
    if (!thesis) {
      throw new AppError("Thesis record not found.", 404);
    }
    this.assertThesisAccess(thesis, params.actorUserId, params.actorRole, "read");

    const target =
      thesis.plagiarismResults.find(
        (r) =>
          (r.status === PlagiarismCheckStatus.SUBMITTED ||
            r.status === PlagiarismCheckStatus.PROCESSING) &&
          isValidExternalDocumentId(r.externalDocumentId),
      ) ??
      thesis.plagiarismResults.find((r) =>
        isValidExternalDocumentId(r.externalDocumentId),
      );

    if (!target || !target.externalDocumentId) {
      throw new AppError(
        "No STRIKE submission is available to sync for this thesis.",
        404,
      );
    }

    await this.syncResultRow(thesis, target.id, target.externalDocumentId, params.actorUserId, params.ipAddress);

    const refreshed = await this.repo.findThesisById(thesis.id);
    return this.buildStatusDto(refreshed!);
  }

  private async syncResultRow(
    thesis: ThesisWithPlagiarismContext,
    resultId: string,
    externalDocumentId: string,
    actorUserId: string | null,
    ipAddress?: string | null,
  ): Promise<void> {
    const config = await loadStrikeConfigFromDb();
    const metadata = await this.client.getDocumentMetadata(externalDocumentId);

    if (!metadata.reportReady) {
      await this.repo.updateResult(resultId, {
        status: PlagiarismCheckStatus.PROCESSING,
      });
      return;
    }

    // Download official Similarity PDF report
    const similarityReport = await this.client.downloadReportPdf(
      externalDocumentId,
      { short: false },
    );

    let reportStorageKey: string | null = null;
    let reportMimeType: string | null = null;
    if (similarityReport) {
      const ext = similarityReport.isPdf ? ".pdf" : ".html";
      reportStorageKey = await this.storeReportBuffer(
        similarityReport.buffer,
        "plagiarism-reports",
        ext,
      );
      reportMimeType = similarityReport.mimeType;
    }

    // Best-effort download of dedicated AI Content Detection PDF report
    const aiReport = await this.client.downloadReportPdf(externalDocumentId, {
      ai: true,
    });
    let aiReportStorageKey: string | null = null;
    if (aiReport && aiReport.isPdf) {
      aiReportStorageKey = await this.storeReportBuffer(
        aiReport.buffer,
        "plagiarism-reports",
        ".pdf",
      );
    }

    const factor1Pct = factorToPercentage(metadata.factor1) ?? 0;
    const factor2Pct = factorToPercentage(metadata.factor2) ?? 0;
    const similarityPercentage = Math.round(Math.max(factor1Pct, factor2Pct) * 100) / 100;
    const threshold = config.similarityThreshold;
    const isEligible = similarityPercentage < threshold;

    const existingRow = await this.repo.findResultById(resultId);
    const wasAlreadyCompleted =
      existingRow?.status === PlagiarismCheckStatus.COMPLETED;

    await this.repo.updateResult(resultId, {
      status: PlagiarismCheckStatus.COMPLETED,
      factor1: metadata.factor1,
      factor2: metadata.factor2,
      similarityPercentage,
      aiDetectionFactor: metadata.aiDetectionFactor,
      aiContentIndicator: metadata.aiContentIndicator,
      similarityThreshold: threshold,
      isEligible,
      reportStorageKey: reportStorageKey ?? existingRow?.reportStorageKey ?? null,
      reportMimeType: reportMimeType ?? existingRow?.reportMimeType ?? null,
      filePath: reportStorageKey ?? existingRow?.filePath ?? "",
      aiReportStorageKey:
        aiReportStorageKey ?? existingRow?.aiReportStorageKey ?? null,
      aiReportFilePath:
        aiReportStorageKey ?? existingRow?.aiReportFilePath ?? null,
      completedAt: existingRow?.completedAt ?? new Date(),
      failureReason: null,
    });

    if (!wasAlreadyCompleted) {
      await this.writeAuditLog({
        actorId: actorUserId,
        actionType: "PLAGIARISM_CHECK_COMPLETED",
        targetTable: "plagiarism_results",
        targetId: resultId,
        newValue: {
          thesisId: thesis.id,
          externalDocumentId,
          similarityPercentage,
          similarityThreshold: threshold,
          isEligible,
          aiDetectionFactor: metadata.aiDetectionFactor,
          aiContentIndicator: metadata.aiContentIndicator,
          hasSimilarityPdf: !!reportStorageKey,
          hasAiPdf: !!aiReportStorageKey,
        },
        description: `STRIKE verification completed: ${similarityPercentage.toFixed(1)}% similarity (${isEligible ? "Eligible" : "Above Threshold >= " + threshold + "%"}).`,
        ipAddress,
      });

      const outcomeLabel = isEligible
        ? `Cleared (${similarityPercentage.toFixed(1)}% < ${threshold}%)`
        : `Above Threshold (${similarityPercentage.toFixed(1)}% >= ${threshold}%) — Revision & Admin Re-Check Approval Required`;

      await this.dispatchPlagiarismNotifications({
        thesis,
        resultId,
        title: isEligible
          ? "STRIKE Plagiarism & AI Check Cleared"
          : "STRIKE Plagiarism Check Exceeded Threshold",
        message: `Your Final Manuscript STRIKE report is ready: ${outcomeLabel}. Open your Thesis Journey to view the Similarity and AI reports.`,
        includeAdviser: true,
      });
    }
  }

  /**
   * Generates a short-lived view-only hosted Interactive Report URL
   * via POST /report/api/token (never exposes APIKEY to client).
   */
  async getInteractiveReportUrl(params: {
    thesisId: string;
    resultId?: string;
    actorUserId: string;
    actorRole: string;
    actorName: string;
  }): Promise<{ url: string }> {
    const thesis = await this.repo.findThesisById(params.thesisId);
    if (!thesis) {
      throw new AppError("Thesis record not found.", 404);
    }
    this.assertThesisAccess(thesis, params.actorUserId, params.actorRole, "read");

    const target = params.resultId
      ? thesis.plagiarismResults.find((r) => r.id === params.resultId)
      : thesis.plagiarismResults.find(
          (r) =>
            r.status === PlagiarismCheckStatus.COMPLETED &&
            isValidExternalDocumentId(r.externalDocumentId),
        );

    if (!target || !isValidExternalDocumentId(target.externalDocumentId)) {
      throw new AppError(
        "Interactive report is not available for this STRIKE result.",
        404,
      );
    }

    const tokenResp = await this.client.createInteractiveReportToken({
      externalDocumentId: target.externalDocumentId,
      userId: params.actorUserId,
      userName: params.actorName || "EARIST Graduate School User",
      viewOnly: true,
    });

    return { url: tokenResp.url };
  }

  /**
   * Admin-only audited re-check grant (+1 allowance) under the strict 1-to-1 policy.
   */
  async grantRecheck(params: {
    thesisId: string;
    adminUserId: string;
    adminRole: string;
    reason: string;
    ipAddress?: string | null;
  }): Promise<ThesisPlagiarismStatusDto> {
    const thesis = await this.repo.findThesisById(params.thesisId);
    if (!thesis) {
      throw new AppError("Thesis record not found.", 404);
    }
    this.assertThesisAccess(thesis, params.adminUserId, params.adminRole, "admin");

    const cleanReason = String(params.reason || "").trim();
    if (cleanReason.length < 5) {
      throw new AppError(
        "Please provide an institutional reason (at least 5 characters) before granting a STRIKE re-check.",
        400,
      );
    }

    const previousAllowed = Math.max(1, thesis.strikeAllowedChecks ?? 1);
    const updated = await this.repo.incrementAllowedChecks(thesis.id);

    await this.writeAuditLog({
      actorId: params.adminUserId,
      actionType: "PLAGIARISM_RECHECK_GRANTED",
      targetTable: "thesis_records",
      targetId: thesis.id,
      oldValue: { strikeAllowedChecks: previousAllowed },
      newValue: {
        strikeAllowedChecks: updated.strikeAllowedChecks,
        reason: cleanReason,
      },
      description: `Graduate School Office granted +1 STRIKE re-check allowance (${previousAllowed} -> ${updated.strikeAllowedChecks}). Reason: ${cleanReason}`,
      ipAddress: params.ipAddress,
    });

    await this.dispatchPlagiarismNotifications({
      thesis,
      resultId: thesis.plagiarismResults[0]?.id ?? thesis.id,
      title: "STRIKE Re-Check Approved by Graduate School Office",
      message: `The Graduate School Office granted you +1 STRIKE re-check allowance. Please upload your newly revised Chapters 1–5 Final Manuscript PDF and submit it for verification. Remarks: ${cleanReason}`,
      includeAdviser: true,
    });

    const refreshed = await this.repo.findThesisById(thesis.id);
    return this.buildStatusDto(refreshed!);
  }

  /**
   * Secret-verified Plagiat.pl webhook handler (multipart/form-data with field `id`).
   * Fails closed if STRIKE_WEBHOOK_SECRET is unset or mismatches.
   */
  async handleWebhook(params: {
    providedToken: string;
    externalDocumentId: string;
    ipAddress?: string | null;
  }): Promise<{ status: string; message: string }> {
    const expectedSecret = (process.env.STRIKE_WEBHOOK_SECRET || "").trim();
    if (!expectedSecret) {
      throw new AppError(
        "STRIKE webhook endpoint is disabled because STRIKE_WEBHOOK_SECRET is not configured.",
        503,
      );
    }
    if (!constantTimeSecretMatches(params.providedToken, expectedSecret)) {
      throw new AppError("Invalid webhook token.", 401);
    }

    const extId = String(params.externalDocumentId || "").trim();
    if (!isValidExternalDocumentId(extId)) {
      throw new AppError("Invalid document id in webhook payload.", 400);
    }

    const resultRow = await this.repo.findResultByExternalDocumentId(extId);
    if (!resultRow) {
      // Do not leak internal IDs; acknowledge cleanly if unknown
      return { status: "new", message: "Notification received" };
    }

    const thesis = await this.repo.findThesisById(resultRow.thesisId);
    if (thesis) {
      await this.syncResultRow(thesis, resultRow.id, extId, null, params.ipAddress);
    }

    return { status: "new", message: "Notification received" };
  }

  /**
   * Admin STRIKE Monitoring Queue (/admin/thesis/strike).
   */
  async getAdminQueue(params: {
    page?: number;
    pageSize?: number;
    filter?: string;
    search?: string;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(params.pageSize) || 15));
    const allowedFilters: AdminStrikeQueueFilter[] = [
      "ALL",
      "ABOVE_THRESHOLD",
      "PROCESSING",
      "CLEARED",
      "RECHECK_GRANTED",
    ];
    const upper = String(params.filter || "ALL").toUpperCase() as AdminStrikeQueueFilter;
    const filter: AdminStrikeQueueFilter = allowedFilters.includes(upper)
      ? upper
      : "ALL";

    const [config, queue] = await Promise.all([
      loadStrikeConfigFromDb(),
      this.repo.listAdminQueue({
        page,
        pageSize,
        filter,
        search: params.search,
      }),
    ]);

    return {
      policy: config,
      summary: queue.summary,
      pagination: queue.pagination,
      items: queue.items.map((row) => {
        const latestDto = row.latest
          ? this.mapAttemptDto(row.latest, row.currentFinal?.id ?? null, config)
          : null;
        const allowed = Math.max(1, row.thesis.strikeAllowedChecks ?? 1);
        const remaining = Math.max(0, allowed - row.completedCount);
        const adviser = row.thesis.student.adviserAssignments[0]?.adviser ?? null;

        return {
          thesisId: row.thesis.id,
          officialTitle:
            row.currentFinal?.manuscriptTitle ??
            row.thesis.thesisTitles[0]?.titleText ??
            null,
          stage: row.thesis.stage,
          student: {
            id: row.thesis.student.id,
            name: `${row.thesis.student.user.firstName} ${row.thesis.student.user.lastName}`.trim(),
            studentNumber: row.thesis.student.studentNumber,
            programCode: row.thesis.student.program?.programCode ?? null,
            programName: row.thesis.student.program?.programName ?? null,
          },
          adviserName: adviser
            ? `${adviser.firstName} ${adviser.lastName}`.trim()
            : null,
          currentFinalManuscript: row.currentFinal
            ? {
                documentId: row.currentFinal.id,
                originalFilename: row.currentFinal.originalFilename,
                manuscriptTitle: row.currentFinal.manuscriptTitle,
                uploadedAt: row.currentFinal.uploadedAt
                  ? row.currentFinal.uploadedAt.toISOString()
                  : null,
              }
            : null,
          allowance: {
            allowedChecks: allowed,
            completedChecks: row.completedCount,
            remainingChecks: remaining,
            isLocked: remaining <= 0,
          },
          statusBadge: row.isProcessing
            ? "PROCESSING"
            : row.isClearedCurrent
              ? "CLEARED"
              : row.isAboveThreshold
                ? "ABOVE_THRESHOLD"
                : "NOT_CHECKED",
          latestResult: latestDto,
        };
      }),
    };
  }

  async getStrikeSettings(): Promise<StrikeConfig> {
    return loadStrikeConfigFromDb();
  }

  async updateStrikeSettings(
    input: StrikeSettingsUpdateInput,
    adminUserId: string,
    ipAddress?: string | null,
  ): Promise<StrikeConfig> {
    const before = await loadStrikeConfigFromDb();
    const updates: Array<{
      key: string;
      value: string;
      type: SettingType;
      label: string;
      description: string;
    }> = [];

    if (typeof input.requireStrikeBeforeFinal === "boolean") {
      updates.push({
        key: STRIKE_SETTING_KEYS.BEFORE_FINAL_REQUIRED,
        value: input.requireStrikeBeforeFinal ? "true" : "false",
        type: SettingType.BOOLEAN,
        label: "Require STRIKE Before Final Defense",
        description:
          "Require STRIKE Plagiarism clearance before Final Defense review, application, and scheduling.",
      });
    }

    if (input.similarityThreshold !== undefined) {
      const n = Number(input.similarityThreshold);
      if (!Number.isFinite(n) || n < 1 || n > 50) {
        throw new AppError(
          "Similarity threshold must be between 1% and 50%.",
          400,
        );
      }
      updates.push({
        key: STRIKE_SETTING_KEYS.SIMILARITY_THRESHOLD,
        value: String(Math.round(n * 100) / 100),
        type: SettingType.NUMBER,
        label: "STRIKE Max Similarity Threshold (%)",
        description:
          "Maximum allowed STRIKE similarity percentage (strictly below this value is eligible).",
      });
    }

    if (input.aiAdvisoryThreshold !== undefined) {
      const n = Number(input.aiAdvisoryThreshold);
      if (!Number.isFinite(n) || n < 1 || n > 100) {
        throw new AppError(
          "AI advisory threshold must be between 1% and 100%.",
          400,
        );
      }
      updates.push({
        key: STRIKE_SETTING_KEYS.AI_ADVISORY_THRESHOLD,
        value: String(Math.round(n * 100) / 100),
        type: SettingType.NUMBER,
        label: "STRIKE AI Advisory Highlight Threshold (%)",
        description:
          "Advisory highlight threshold for StrikePlagiarism AI-generated content indicators (guides Adviser/Admin human judgment).",
      });
    }

    for (const u of updates) {
      await prisma.systemSetting.upsert({
        where: { settingKey: u.key },
        update: {
          settingValue: u.value,
          label: u.label,
          description: u.description,
          lastModifiedById: adminUserId,
        },
        create: {
          settingKey: u.key,
          settingValue: u.value,
          settingType: u.type,
          label: u.label,
          description: u.description,
          lastModifiedById: adminUserId,
        },
      });
    }

    const after = await loadStrikeConfigFromDb();

    if (updates.length > 0) {
      await this.writeAuditLog({
        actorId: adminUserId,
        actionType: "STRIKE_SETTINGS_UPDATED",
        targetTable: "system_settings",
        targetId: STRIKE_SETTING_KEYS.BEFORE_FINAL_REQUIRED,
        oldValue: before,
        newValue: after,
        description: `Updated STRIKE Plagiarism & AI Policy settings (Require Before Final: ${after.required}, Similarity Threshold: <${after.similarityThreshold}%, AI Advisory: >=${after.aiAdvisoryThreshold}%).`,
        ipAddress,
      });
    }

    return after;
  }
}
