import {
  NotificationType,
  RepositoryReviewStatus,
  ResearchInstrumentType,
  UserRole,
} from "@prisma/client";
import prisma from "../config/database";
import { AppError } from "../utils/AppError";
import {
  DatabankArchiveRepository,
  type ArchiveRecord,
  type CreateArchiveInput,
  type ManagedArtifactSlotInput,
} from "../repositories/databank-archive.repository";
import type { SecureMulterFile } from "../storage/secure-upload";

const VALID_INSTRUMENT_TYPES = new Set<string>(
  Object.values(ResearchInstrumentType),
);

export interface ArchivalFiles {
  manuscript?: Express.Multer.File | SecureMulterFile;
  certifications?: Express.Multer.File | SecureMulterFile;
  instruments?: Express.Multer.File | SecureMulterFile;
  respondentData?: Express.Multer.File | SecureMulterFile;
}

export interface DatabankArchiveSummaryDto {
  id: string;
  officialTitle: string;
  abstract: string | null;
  keywords: string | null;
  registeredAt: string;
  updatedAt: string | null;
  reviewStatus: RepositoryReviewStatus;
  reviewRemarks: string | null;
  isPublic: boolean;
  publishedAt: string | null;
  instrumentTitle: string | null;
  instrumentType: ResearchInstrumentType | null;
  hasManuscript: boolean;
  manuscriptFilename: string | null;
  hasInstrument: boolean;
  instrumentFilename: string | null;
  hasCertification: boolean;
  certificationFilename: string | null;
  hasRespondentData: boolean;
  respondentDataFilename: string | null;
}

export const DATABANK_ELIGIBILITY_REASONS = {
  FINAL_DEFENSE_NOT_PASSED: "FINAL_DEFENSE_NOT_PASSED",
  FINAL_RAP_NOT_FINALIZED: "FINAL_RAP_NOT_FINALIZED",
  OFFICIAL_TITLE_MISSING: "OFFICIAL_TITLE_MISSING",
  RESEARCH_CONTEXT_MISSING: "RESEARCH_CONTEXT_MISSING",
  RESEARCH_CONTEXT_AMBIGUOUS: "RESEARCH_CONTEXT_AMBIGUOUS",
} as const;

export type DatabankEligibilityReason =
  (typeof DATABANK_ELIGIBILITY_REASONS)[keyof typeof DATABANK_ELIGIBILITY_REASONS];

export interface DatabankResearchContextDto {
  thesisId: string;
  officialTitle: string;
  programName: string | null;
  degreeLevel: string | null;
  adviserName: string | null;
  finalDefenseConcludedAt: string | null;
  finalRapFinalizedAt: string | null;
}

export interface DatabankArchiveContextDto {
  eligible: boolean;
  reasons: DatabankEligibilityReason[];
  researchContext: DatabankResearchContextDto | null;
  archive: DatabankArchiveSummaryDto | null;
  artifactPolicy: {
    archivalArtifactLinked: boolean;
    policyResolved: boolean;
  };
}

export interface RegisterArchiveMetadata {
  abstract?: unknown;
  keywords?: unknown;
  instrumentTitle?: unknown;
  instrumentType?: unknown;
}

interface ResolvedContext {
  thesisId: string;
  scheduleId: string;
  officialTitle: string;
  concludedAt: Date | null;
  rapFinalizedAt: Date | null;
}

type ResolveResult =
  | { eligible: true; context: ResolvedContext }
  | { eligible: false; reasons: DatabankEligibilityReason[] };

/** Trim and collapse empty values to null; never trust caller authority. */
function optionalText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseInstrumentType(
  value: unknown,
): ResearchInstrumentType | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") return null;
  const upper = value.trim().toUpperCase();
  if (!upper) return null;
  if (!VALID_INSTRUMENT_TYPES.has(upper)) {
    throw new AppError("Invalid research instrument type.", 400);
  }
  return upper as ResearchInstrumentType;
}

function extractSlotMeta(
  file: Express.Multer.File | SecureMulterFile | undefined,
): ManagedArtifactSlotInput | undefined {
  if (!file) return undefined;
  const sec = file as SecureMulterFile;
  return {
    storageKey: sec.storageMeta?.storageKey ?? null,
    filename: sec.storageMeta?.originalFilename ?? sec.originalname ?? null,
    mimeType: sec.storageMeta?.verifiedMimeType ?? sec.mimetype ?? null,
    sizeBytes: sec.storageMeta?.sizeBytes ?? sec.size ?? null,
  };
}

function buildThesisDocuments(
  userId: string,
  files?: ArchivalFiles,
): NonNullable<CreateArchiveInput["documents"]> {
  const documents: NonNullable<CreateArchiveInput["documents"]> = [];

  const manuscript = files?.manuscript as SecureMulterFile | undefined;
  if (manuscript) {
    documents.push({
      docType: "FINAL_MANUSCRIPT",
      defenseStage: "FINAL",
      filePath: manuscript.path,
      storageKey: manuscript.storageMeta?.storageKey ?? manuscript.filename,
      storageProvider: manuscript.storageMeta?.storageProvider ?? "local",
      originalFilename: manuscript.originalname,
      verifiedMimeType:
        manuscript.storageMeta?.verifiedMimeType ?? manuscript.mimetype,
      sizeBytes: manuscript.storageMeta?.sizeBytes ?? manuscript.size,
      checksum: manuscript.storageMeta?.checksum ?? null,
      checksumAlgorithm: manuscript.storageMeta?.checksumAlgorithm ?? null,
      uploadedById: userId,
    });
  }

  const instruments = files?.instruments as SecureMulterFile | undefined;
  if (instruments) {
    documents.push({
      docType: "INSTRUMENTS",
      defenseStage: "FINAL",
      filePath: instruments.path,
      storageKey: instruments.storageMeta?.storageKey ?? instruments.filename,
      storageProvider: instruments.storageMeta?.storageProvider ?? "local",
      originalFilename: instruments.originalname,
      verifiedMimeType:
        instruments.storageMeta?.verifiedMimeType ?? instruments.mimetype,
      sizeBytes: instruments.storageMeta?.sizeBytes ?? instruments.size,
      checksum: instruments.storageMeta?.checksum ?? null,
      checksumAlgorithm: instruments.storageMeta?.checksumAlgorithm ?? null,
      uploadedById: userId,
    });
  }

  const respondentData = files?.respondentData as SecureMulterFile | undefined;
  if (respondentData) {
    documents.push({
      docType: "RESPONDENT_DATA",
      defenseStage: "FINAL",
      filePath: respondentData.path,
      storageKey:
        respondentData.storageMeta?.storageKey ?? respondentData.filename,
      storageProvider: respondentData.storageMeta?.storageProvider ?? "local",
      originalFilename: respondentData.originalname,
      verifiedMimeType:
        respondentData.storageMeta?.verifiedMimeType ?? respondentData.mimetype,
      sizeBytes: respondentData.storageMeta?.sizeBytes ?? respondentData.size,
      checksum: respondentData.storageMeta?.checksum ?? null,
      checksumAlgorithm: respondentData.storageMeta?.checksumAlgorithm ?? null,
      uploadedById: userId,
    });
  }

  return documents;
}

function toArchiveDto(
  archive: ArchiveRecord,
  officialTitle: string,
): DatabankArchiveSummaryDto {
  const reviewStatus: RepositoryReviewStatus =
    archive.reviewStatus ??
    (archive.isPublic
      ? RepositoryReviewStatus.PUBLISHED
      : RepositoryReviewStatus.PENDING_REVIEW);

  return {
    id: archive.id,
    // Thesis/Title authority wins over the mutable ELibrary.title snapshot.
    officialTitle,
    abstract: archive.abstract ?? null,
    keywords: archive.keywords ?? null,
    registeredAt: archive.createdAt.toISOString(),
    updatedAt: archive.updatedAt ? archive.updatedAt.toISOString() : null,
    reviewStatus,
    reviewRemarks: archive.reviewRemarks ?? null,
    isPublic: archive.isPublic,
    publishedAt: archive.publishedAt ? archive.publishedAt.toISOString() : null,
    instrumentTitle: archive.instrumentTitle ?? null,
    instrumentType: archive.instrumentType ?? null,
    hasManuscript: Boolean(
      archive.manuscriptStorageKey || archive.fullPaperPath,
    ),
    manuscriptFilename: archive.manuscriptFilename ?? null,
    hasInstrument: Boolean(archive.instrumentStorageKey),
    instrumentFilename: archive.instrumentFilename ?? null,
    hasCertification: Boolean(archive.certificationStorageKey),
    certificationFilename: archive.certificationFilename ?? null,
    hasRespondentData: Boolean(
      archive.respondentDataStorageKey || archive.respondentDataPath,
    ),
    respondentDataFilename: archive.respondentDataFilename ?? null,
  };
}

export class DatabankArchiveService {
  constructor(private readonly repo = new DatabankArchiveRepository()) {}

  private async requireStudent(userId: string): Promise<string> {
    const student = await this.repo.getStudentByUserId(userId);
    if (!student) {
      throw new AppError("Student profile not found.", 404);
    }
    return student.id;
  }

  private async notifyAdminsOfSubmission(
    archiveId: string,
    title: string,
    isResubmission: boolean,
  ): Promise<void> {
    try {
      const admins = await prisma.user.findMany({
        where: { role: UserRole.ADMIN, isActive: true },
        select: { id: true },
      });
      if (!Array.isArray(admins) || admins.length === 0) return;
      await prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          title: isResubmission
            ? "Repository Submission Revised"
            : "New Repository Submission for Review",
          message: `"${title}" is ready for Graduate School archival validation.`,
          type: NotificationType.REQUIREMENT_STATUS,
          relatedRecordType: "ELIBRARY",
          relatedRecordId: archiveId,
        })),
      });
    } catch {
      // Best-effort notification: never fail the authoritative archive transaction.
    }
  }

  /**
   * Official title from the accepted Title Defense authority. Fails closed on
   * missing ownership or conflicting selected titles — never newest.
   */
  private async resolveOfficialTitle(
    thesisId: string,
  ): Promise<
    | { status: "OK"; titleText: string }
    | { status: "MISSING" }
    | { status: "AMBIGUOUS" }
  > {
    const rows = await this.repo.getPassedTitleAuthoritiesForThesis(thesisId);
    const valid: Array<{ selectedTitleId: string; titleText: string }> = [];
    for (const row of rows) {
      const title = row.selectedTitle;
      if (!row.selectedTitleId || !title) continue;
      if (title.id !== row.selectedTitleId) continue;
      if (title.thesisId !== thesisId) continue;
      valid.push({
        selectedTitleId: row.selectedTitleId,
        titleText: title.titleText,
      });
    }

    if (valid.length === 0) return { status: "MISSING" };

    const distinctIds = new Set(valid.map((v) => v.selectedTitleId));
    if (distinctIds.size > 1) return { status: "AMBIGUOUS" };

    return { status: "OK", titleText: valid[0].titleText };
  }

  /**
   * Authoritative completed Final research context:
   *   Final DefenseConclusion.outcome = PASSED
   *   AND the FINALIZED RAP belongs to the SAME Final schedule.
   */
  private async resolveCompletedContext(
    studentId: string,
  ): Promise<ResolveResult> {
    const thesisIds = await this.repo.getThesisIdsForStudent(studentId);
    if (thesisIds.length === 0) {
      return {
        eligible: false,
        reasons: [DATABANK_ELIGIBILITY_REASONS.RESEARCH_CONTEXT_MISSING],
      };
    }

    const completed: ResolvedContext[] = [];
    let sawFinalNotPassed = false;
    let sawPassedWithoutRap = false;

    for (const thesisId of thesisIds) {
      const conclusions = await this.repo.getFinalConclusionsForThesis(thesisId);
      const qualified: Array<{
        scheduleId: string;
        concludedAt: Date | null;
        rapFinalizedAt: Date | null;
      }> = [];

      for (const conclusion of conclusions) {
        if (conclusion.outcome !== "PASSED") {
          sawFinalNotPassed = true;
          continue;
        }
        const rap = await this.repo.getFinalizedRapForSchedule(
          conclusion.scheduleId,
        );
        if (!rap) {
          sawPassedWithoutRap = true;
          continue;
        }
        qualified.push({
          scheduleId: conclusion.scheduleId,
          concludedAt: conclusion.concludedAt ?? null,
          rapFinalizedAt: rap.finalizedAt ?? null,
        });
      }

      if (qualified.length === 0) continue;
      if (qualified.length > 1) {
        return {
          eligible: false,
          reasons: [DATABANK_ELIGIBILITY_REASONS.RESEARCH_CONTEXT_AMBIGUOUS],
        };
      }

      const title = await this.resolveOfficialTitle(thesisId);
      if (title.status === "MISSING") {
        return {
          eligible: false,
          reasons: [DATABANK_ELIGIBILITY_REASONS.OFFICIAL_TITLE_MISSING],
        };
      }
      if (title.status === "AMBIGUOUS") {
        return {
          eligible: false,
          reasons: [DATABANK_ELIGIBILITY_REASONS.RESEARCH_CONTEXT_AMBIGUOUS],
        };
      }

      const q = qualified[0];
      completed.push({
        thesisId,
        scheduleId: q.scheduleId,
        officialTitle: title.titleText,
        concludedAt: q.concludedAt,
        rapFinalizedAt: q.rapFinalizedAt,
      });
    }

    if (completed.length === 0) {
      const reasons: DatabankEligibilityReason[] = [];
      if (sawPassedWithoutRap) {
        reasons.push(DATABANK_ELIGIBILITY_REASONS.FINAL_RAP_NOT_FINALIZED);
      }
      if (sawFinalNotPassed || reasons.length === 0) {
        reasons.push(DATABANK_ELIGIBILITY_REASONS.FINAL_DEFENSE_NOT_PASSED);
      }
      return { eligible: false, reasons };
    }

    if (completed.length > 1) {
      return {
        eligible: false,
        reasons: [DATABANK_ELIGIBILITY_REASONS.RESEARCH_CONTEXT_AMBIGUOUS],
      };
    }

    return { eligible: true, context: completed[0] };
  }

  /** STUDENT read model: eligibility, research context, existing archive. */
  async getArchiveContext(userId: string): Promise<DatabankArchiveContextDto> {
    const studentId = await this.requireStudent(userId);
    const resolved = await this.resolveCompletedContext(studentId);

    if (!resolved.eligible) {
      return {
        eligible: false,
        reasons: resolved.reasons,
        researchContext: null,
        archive: null,
        artifactPolicy: { archivalArtifactLinked: false, policyResolved: false },
      };
    }

    const { context } = resolved;
    const [archive, meta] = await Promise.all([
      this.repo.getArchiveByThesisId(context.thesisId),
      this.repo.getResearchMetaForThesis?.(context.thesisId) ??
        Promise.resolve(null),
    ]);

    return {
      eligible: true,
      reasons: [],
      researchContext: {
        thesisId: context.thesisId,
        officialTitle: context.officialTitle,
        programName: meta?.programName ?? null,
        degreeLevel: meta?.degreeLevel ?? null,
        adviserName: meta?.adviserName ?? null,
        finalDefenseConcludedAt: context.concludedAt
          ? context.concludedAt.toISOString()
          : null,
        finalRapFinalizedAt: context.rapFinalizedAt
          ? context.rapFinalizedAt.toISOString()
          : null,
      },
      archive: archive ? toArchiveDto(archive, context.officialTitle) : null,
      artifactPolicy: {
        archivalArtifactLinked: Boolean(
          archive?.manuscriptStorageKey || archive?.fullPaperPath,
        ),
        policyResolved: true,
      },
    };
  }

  /**
   * STUDENT registration. All authority fields are server-derived; only safe
   * private metadata is accepted from the client, with physical files promoted
   * by the DL-2 secure upload pipeline. Enters `PENDING_REVIEW` awaiting Admin validation.
   */
  async registerArchive(
    userId: string,
    metadata: RegisterArchiveMetadata = {},
    files?: ArchivalFiles,
  ): Promise<DatabankArchiveSummaryDto> {
    const studentId = await this.requireStudent(userId);
    const resolved = await this.resolveCompletedContext(studentId);
    if (!resolved.eligible) {
      const ambiguous = resolved.reasons.includes(
        DATABANK_ELIGIBILITY_REASONS.RESEARCH_CONTEXT_AMBIGUOUS,
      );
      throw new AppError(
        `Research is not eligible for Databank registration (${resolved.reasons.join(", ")}).`,
        ambiguous ? 409 : 400,
      );
    }

    const { context } = resolved;
    const existing = await this.repo.getArchiveByThesisId(context.thesisId);
    if (existing) {
      throw new AppError("Archive already registered.", 409);
    }

    const documents = buildThesisDocuments(userId, files);
    const manuscript = files?.manuscript as SecureMulterFile | undefined;
    const instruments = files?.instruments as SecureMulterFile | undefined;
    const certifications = files?.certifications as SecureMulterFile | undefined;
    const respondentData = files?.respondentData as SecureMulterFile | undefined;

    const instrumentTitle = optionalText(metadata.instrumentTitle);
    const instrumentType = parseInstrumentType(metadata.instrumentType);
    const meta = await (this.repo.getResearchMetaForThesis?.(context.thesisId) ??
      Promise.resolve(null));

    const createPayload: CreateArchiveInput = {
      thesisId: context.thesisId,
      title: context.officialTitle,
      abstract: optionalText(metadata.abstract),
      keywords: optionalText(metadata.keywords),
      fullPaperPath: manuscript?.path ?? null,
      respondentDataPath: respondentData?.path ?? null,
      documents,
      certificationsPath: certifications?.path ?? null,
    };

    if (instrumentTitle !== null) createPayload.instrumentTitle = instrumentTitle;
    if (instrumentType !== undefined && instrumentType !== null) {
      createPayload.instrumentType = instrumentType;
    }
    if (meta?.authorName) createPayload.authorName = meta.authorName;
    if (meta?.adviserName) createPayload.adviserName = meta.adviserName;
    if (meta?.programId) createPayload.programId = meta.programId;
    if (context.concludedAt) {
      createPayload.defenseYear = context.concludedAt.getUTCFullYear();
    }
    const manuscriptMeta = extractSlotMeta(manuscript);
    const instrumentMeta = extractSlotMeta(instruments);
    const certificationMeta = extractSlotMeta(certifications);
    const respondentDataMeta = extractSlotMeta(respondentData);
    if (manuscriptMeta) createPayload.manuscriptMeta = manuscriptMeta;
    if (instrumentMeta) createPayload.instrumentMeta = instrumentMeta;
    if (certificationMeta) createPayload.certificationMeta = certificationMeta;
    if (respondentDataMeta) createPayload.respondentDataMeta = respondentDataMeta;

    try {
      const created = await this.repo.createArchive(createPayload);

      await prisma.auditLog.create({
        data: {
          actorId: userId,
          actionType: "DATABANK_ARCHIVE_SUBMITTED",
          targetTable: "e_library",
          targetId: created.id,
          description: `Student submitted research databank archive for "${context.officialTitle}".`,
          newValue: JSON.stringify({
            thesisId: context.thesisId,
            title: context.officialTitle,
            hasManuscript: Boolean(manuscript),
            hasRespondentData: Boolean(respondentData),
            hasInstruments: Boolean(instruments),
            hasCertifications: Boolean(certifications),
            instrumentType: instrumentType ?? null,
          }),
        },
      });

      await this.notifyAdminsOfSubmission(
        created.id,
        context.officialTitle,
        false,
      );

      return toArchiveDto(created, context.officialTitle);
    } catch (error) {
      if ((error as { code?: string })?.code === "P2002") {
        throw new AppError("Archive already registered.", 409);
      }
      throw error;
    }
  }

  /**
   * STUDENT revision resubmission: allowed ONLY when Admin returned the archive
   * with `REVISION_REQUIRED`. Transitions back to `PENDING_REVIEW` and notifies Admins.
   */
  async resubmitArchive(
    userId: string,
    metadata: RegisterArchiveMetadata = {},
    files?: ArchivalFiles,
  ): Promise<DatabankArchiveSummaryDto> {
    const studentId = await this.requireStudent(userId);
    const resolved = await this.resolveCompletedContext(studentId);
    if (!resolved.eligible) {
      throw new AppError(
        `Research is not eligible for Databank submission (${resolved.reasons.join(", ")}).`,
        400,
      );
    }

    const { context } = resolved;
    const existing = await this.repo.getArchiveByThesisId(context.thesisId);
    if (!existing) {
      throw new AppError(
        "No existing archive found to revise. Please submit a new archive.",
        404,
      );
    }
    if (existing.reviewStatus !== RepositoryReviewStatus.REVISION_REQUIRED) {
      throw new AppError(
        "Your archive is not open for revision. Only submissions returned by the Graduate School can be revised.",
        409,
      );
    }

    const manuscript = files?.manuscript as SecureMulterFile | undefined;
    const instruments = files?.instruments as SecureMulterFile | undefined;
    const certifications = files?.certifications as SecureMulterFile | undefined;
    const respondentData = files?.respondentData as SecureMulterFile | undefined;

    const instrumentType = parseInstrumentType(metadata.instrumentType);
    const clearInstrumentFile =
      instrumentType === ResearchInstrumentType.NOT_APPLICABLE && !instruments;

    const updated = await this.repo.updateArchiveForRevision(
      existing.id,
      context.thesisId,
      {
        ...(metadata.abstract !== undefined
          ? { abstract: optionalText(metadata.abstract) }
          : {}),
        ...(metadata.keywords !== undefined
          ? { keywords: optionalText(metadata.keywords) }
          : {}),
        ...(metadata.instrumentTitle !== undefined
          ? { instrumentTitle: optionalText(metadata.instrumentTitle) }
          : {}),
        ...(instrumentType !== undefined ? { instrumentType } : {}),
        ...(manuscript ? { fullPaperPath: manuscript.path } : {}),
        ...(respondentData ? { respondentDataPath: respondentData.path } : {}),
        manuscriptMeta: extractSlotMeta(manuscript),
        instrumentMeta: extractSlotMeta(instruments),
        certificationMeta: extractSlotMeta(certifications),
        respondentDataMeta: extractSlotMeta(respondentData),
        clearInstrumentFile,
        documents: buildThesisDocuments(userId, files),
        certificationsPath: certifications?.path ?? null,
      },
    );

    await prisma.auditLog.create({
      data: {
        actorId: userId,
        actionType: "DATABANK_ARCHIVE_RESUBMITTED",
        targetTable: "e_library",
        targetId: updated.id,
        description: `Student resubmitted revised databank archive for "${context.officialTitle}".`,
        newValue: JSON.stringify({
          id: updated.id,
          reviewStatus: RepositoryReviewStatus.PENDING_REVIEW,
          replacedManuscript: Boolean(manuscript),
          replacedInstrument: Boolean(instruments),
          replacedCertification: Boolean(certifications),
          replacedRespondentData: Boolean(respondentData),
        }),
      },
    });

    await this.notifyAdminsOfSubmission(updated.id, context.officialTitle, true);

    return toArchiveDto(updated, context.officialTitle);
  }
}
