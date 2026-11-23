import {
  NotificationType,
  ProgramType,
  RepositoryReviewStatus,
  ResearchInstrumentType,
} from "@prisma/client";
import prisma from "../config/database";
import { AppError } from "../utils/AppError";
import type { SecureMulterFile } from "../storage/secure-upload";
import type {
  ArchivalFiles,
} from "./databank-archive.service";
import type { ManagedArtifactSlotInput } from "../repositories/databank-archive.repository";
import {
  RepositoryPublicationRepository,
  type AdminEntryRow,
  type AwaitingSubmissionRow,
  type PublishedEntryRow,
  type RepositorySearchFilters,
} from "../repositories/repository-publication.repository";

const VALID_INSTRUMENT_TYPES = new Set<string>(
  Object.values(ResearchInstrumentType),
);

export interface RepositoryArtifactPolicyDto {
  available: false;
  policyResolved: false;
}

export interface CallerContext {
  userId?: string;
  role?: string;
}

export interface RepositoryPublicationDto {
  id: string;
  title: string;
  author: string | null;
  adviser: string | null;
  program: string | null;
  degreeLevel: ProgramType | null;
  academicYear: string | null;
  year: number | null;
  abstract: string | null;
  keywords: string[];
  publishedAt: string | null;
  hasManuscript: boolean;
  manuscriptFilename: string | null;
  hasInstrument: boolean;
  instrumentTitle: string | null;
  instrumentType: ResearchInstrumentType | null;
  instrumentFilename: string | null;
  instrumentMimeType: string | null;
  hasRespondentData: boolean;
  downloadUrl?: string | null;
  instrumentDownloadUrl?: string | null;
  respondentDataUrl?: string | null;
  canDownloadManuscript: boolean;
  canDownloadInstrument: boolean;
  canDownloadRespondentData: boolean;
  artifact: RepositoryArtifactPolicyDto;
}

export interface AdminArchivalSlotDto {
  available: boolean;
  filename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  url: string | null;
}

export interface RepositoryAdminEntryDto {
  id: string;
  source: "STUDENT_SUBMISSION" | "ADMIN_CATALOG";
  title: string;
  defendedTitle: string | null;
  titleRevised: boolean;
  author: string | null;
  adviser: string | null;
  studentNumber: string | null;
  programId: string | null;
  program: string | null;
  degreeLevel: ProgramType | null;
  academicYear: string | null;
  year: number | null;
  abstract: string | null;
  keywords: string[];
  archiveRegisteredAt: string;
  reviewStatus: RepositoryReviewStatus;
  reviewRemarks: string | null;
  reviewedAt: string | null;
  instrumentTitle: string | null;
  instrumentType: ResearchInstrumentType | null;
  hasManuscript: boolean;
  hasInstrument: boolean;
  hasCertification: boolean;
  hasRespondentData: boolean;
  archivalFiles: {
    manuscript: AdminArchivalSlotDto;
    instrument: AdminArchivalSlotDto;
    certification: AdminArchivalSlotDto;
    respondentData: AdminArchivalSlotDto;
  };
  documents?: Array<{
    id: string;
    docType: string;
    defenseStage: string | null;
    originalFilename: string | null;
    verifiedMimeType: string | null;
    sizeBytes: number | null;
  }>;
  publication: {
    isPublished: boolean;
    publishedAt: string | null;
  };
  artifact: RepositoryArtifactPolicyDto;
}

export interface RepositoryAwaitingStudentDto {
  thesisId: string;
  studentName: string;
  studentNumber: string | null;
  email: string | null;
  program: string | null;
  degreeLevel: ProgramType | null;
  adviser: string | null;
  defendedTitle: string | null;
  finalDefensePassedAt: string | null;
  finalRapFinalizedAt: string | null;
  hasFinalManuscriptOnFile: boolean;
}

const ARTIFACT_POLICY: RepositoryArtifactPolicyDto = {
  available: false,
  policyResolved: false,
};

function normalizeKeywords(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((keyword) => keyword.trim())
    .filter((keyword) => keyword.length > 0);
}

function displayName(
  user:
    | { title?: string | null; firstName: string; lastName: string }
    | null
    | undefined,
): string | null {
  if (!user) return null;
  const name = [user.title, user.firstName, user.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  return name.length > 0 ? name : null;
}

function resolveAuthor(row: {
  authorName?: string | null;
  thesis?: {
    student?: {
      user?: { firstName: string; lastName: string } | null;
    } | null;
  } | null;
}): string | null {
  const fromThesis = displayName(row.thesis?.student?.user);
  return fromThesis ?? (row.authorName?.trim() || null);
}

function resolveAdviser(row: {
  adviserName?: string | null;
  thesis?: {
    assignment?: {
      adviser: { title: string | null; firstName: string; lastName: string } | null;
    } | null;
    student?: {
      adviserAssignments?: Array<{
        adviser: { title: string | null; firstName: string; lastName: string } | null;
      }>;
    } | null;
  } | null;
}): string | null {
  if (row.adviserName?.trim()) return row.adviserName.trim();
  const adv =
    row.thesis?.assignment?.adviser ??
    row.thesis?.student?.adviserAssignments?.[0]?.adviser ??
    null;
  return displayName(adv);
}

function resolveProgram(row: {
  program?: {
    id: string;
    programName: string;
    programType: ProgramType;
  } | null;
  thesis?: {
    student?: {
      program?: {
        id?: string;
        programName: string;
        programType?: ProgramType;
      } | null;
    } | null;
  } | null;
}): {
  programId: string | null;
  programName: string | null;
  degreeLevel: ProgramType | null;
} {
  const p = row.program ?? row.thesis?.student?.program ?? null;
  return {
    programId: p?.id ?? null,
    programName: p?.programName ?? null,
    degreeLevel: p?.programType ?? null,
  };
}

function resolveYear(row: {
  defenseYear?: number | null;
  publishedAt: Date | null;
}): number | null {
  if (typeof row.defenseYear === "number" && Number.isFinite(row.defenseYear)) {
    return row.defenseYear;
  }
  if (row.publishedAt) {
    return row.publishedAt.getUTCFullYear();
  }
  return null;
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

function parseOptionalYear(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const n = Number.parseInt(String(value), 10);
  if (!Number.isInteger(n) || n < 1945 || n > 2100) {
    throw new AppError("Defense/publication year must be a valid 4-digit year.", 400);
  }
  return n;
}

function parseBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (lower === "true" || lower === "1") return true;
    if (lower === "false" || lower === "0") return false;
  }
  return fallback;
}

function toPublicDto(
  row: PublishedEntryRow,
  caller?: CallerContext,
): RepositoryPublicationDto {
  const student = row.thesis?.student ?? null;
  const isOwner = Boolean(
    caller?.userId && student?.userId && caller.userId === student.userId,
  );
  const isAdmin = caller?.role === "ADMIN";
  const isAuthenticated = Boolean(caller?.userId);
  const { programName, degreeLevel } = resolveProgram(row);

  const hasManuscript = Boolean(row.manuscriptStorageKey || row.fullPaperPath);
  const hasInstrument = Boolean(row.instrumentStorageKey);
  const hasRespondentData = Boolean(
    row.respondentDataStorageKey || row.respondentDataPath,
  );

  // DL-10, Objective 4 & Data Privacy Act Rules:
  // 1. Unauthenticated guests: Titles, abstracts, citations & instrument metadata only. No download URLs.
  // 2. Authenticated members (students, faculty/panelists, admins): Can preview/download published manuscripts & instruments.
  // 3. Raw respondent datasets: Strictly restricted to Admin and original researcher.
  const canDownloadManuscript = isAuthenticated && hasManuscript;
  const canDownloadInstrument = isAuthenticated && hasInstrument;
  const canDownloadRespondentData = (isAdmin || isOwner) && hasRespondentData;

  return {
    id: row.id,
    title: row.title,
    author: resolveAuthor(row),
    adviser: resolveAdviser(row),
    program: programName,
    degreeLevel,
    academicYear: row.academicYear ?? null,
    year: resolveYear(row),
    abstract: row.abstract ?? null,
    keywords: normalizeKeywords(row.keywords),
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    hasManuscript,
    manuscriptFilename: row.manuscriptFilename ?? null,
    hasInstrument,
    instrumentTitle: row.instrumentTitle ?? null,
    instrumentType: row.instrumentType ?? null,
    instrumentFilename: row.instrumentFilename ?? null,
    instrumentMimeType: row.instrumentMimeType ?? null,
    hasRespondentData,
    downloadUrl: canDownloadManuscript
      ? `/api/documents/elibrary-manuscript/${row.id}/file`
      : null,
    instrumentDownloadUrl: canDownloadInstrument
      ? `/api/documents/elibrary-instrument/${row.id}/file`
      : null,
    respondentDataUrl: canDownloadRespondentData
      ? `/api/documents/elibrary-respondent-data/${row.id}/file`
      : null,
    canDownloadManuscript,
    canDownloadInstrument,
    canDownloadRespondentData,
    artifact: { ...ARTIFACT_POLICY },
  };
}

function normalizeTitle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned : null;
}

function resolveDefendedTitleFromThesis(
  thesis: AdminEntryRow["thesis"],
): string | null {
  if (!thesis) return null;
  const fromFinalDoc = normalizeTitle(
    thesis.thesisDocuments?.find((d) => d.docType === "FINAL_MANUSCRIPT")
      ?.manuscriptTitle,
  );
  if (fromFinalDoc) return fromFinalDoc;
  const fromRap = normalizeTitle(thesis.rapReports?.[0]?.selectedTitle);
  if (fromRap) return fromRap;
  return normalizeTitle(thesis.thesisTitles?.[0]?.titleText);
}

function toAwaitingStudentDto(
  row: AwaitingSubmissionRow,
): RepositoryAwaitingStudentDto {
  const user = row.student?.user ?? null;
  const studentName = user
    ? `${user.firstName} ${user.lastName}`.trim() || "Unknown Student"
    : "Unknown Student";

  const adviserUser =
    row.assignment?.adviser ??
    row.student?.adviserAssignments?.[0]?.adviser ??
    null;

  const finalSchedule = row.defenseSchedules?.[0] ?? null;
  const finalRap = finalSchedule?.rapReports?.[0] ?? null;
  const finalDoc = row.thesisDocuments?.find(
    (d) => d.docType === "FINAL_MANUSCRIPT",
  );
  const proposalDoc = row.thesisDocuments?.find(
    (d) => d.docType === "PROPOSAL_CHAPTERS",
  );

  const defendedTitle =
    normalizeTitle(finalDoc?.manuscriptTitle) ??
    normalizeTitle(finalRap?.selectedTitle) ??
    normalizeTitle(proposalDoc?.manuscriptTitle) ??
    normalizeTitle(row.thesisTitles?.[0]?.titleText) ??
    null;

  return {
    thesisId: row.id,
    studentName,
    studentNumber: row.student?.studentNumber ?? null,
    email: user?.email ?? null,
    program: row.student?.program?.programName ?? null,
    degreeLevel: row.student?.program?.programType ?? null,
    adviser: displayName(adviserUser),
    defendedTitle,
    finalDefensePassedAt: finalSchedule?.conclusion?.concludedAt
      ? finalSchedule.conclusion.concludedAt.toISOString()
      : null,
    finalRapFinalizedAt: finalRap?.finalizedAt
      ? finalRap.finalizedAt.toISOString()
      : null,
    hasFinalManuscriptOnFile: Boolean(
      finalDoc && (finalDoc.storageKey || finalDoc.filePath),
    ),
  };
}

function toAdminDto(row: AdminEntryRow): RepositoryAdminEntryDto {
  const student = row.thesis?.student ?? null;
  const { programId, programName, degreeLevel } = resolveProgram(row);

  const hasManuscript = Boolean(row.manuscriptStorageKey || row.fullPaperPath);
  const hasInstrument = Boolean(row.instrumentStorageKey);
  const hasCertification = Boolean(row.certificationStorageKey);
  const hasRespondentData = Boolean(
    row.respondentDataStorageKey || row.respondentDataPath,
  );

  const reviewStatus: RepositoryReviewStatus =
    row.reviewStatus ??
    (row.isPublic
      ? RepositoryReviewStatus.PUBLISHED
      : RepositoryReviewStatus.PENDING_REVIEW);

  const defendedTitle = row.thesisId
    ? resolveDefendedTitleFromThesis(row.thesis)
    : null;
  const normalizedSubmitted = normalizeTitle(row.title);
  const titleRevised = Boolean(
    defendedTitle &&
      normalizedSubmitted &&
      defendedTitle.toLowerCase() !== normalizedSubmitted.toLowerCase(),
  );

  return {
    id: row.id,
    source: row.thesisId ? "STUDENT_SUBMISSION" : "ADMIN_CATALOG",
    title: row.title,
    defendedTitle,
    titleRevised,
    author: resolveAuthor(row),
    adviser: resolveAdviser(row),
    studentNumber: student?.studentNumber ?? null,
    programId: row.programId ?? programId,
    program: programName,
    degreeLevel,
    academicYear: row.academicYear ?? null,
    year: resolveYear(row),
    abstract: row.abstract ?? null,
    keywords: normalizeKeywords(row.keywords),
    archiveRegisteredAt: row.createdAt.toISOString(),
    reviewStatus,
    reviewRemarks: row.reviewRemarks ?? null,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    instrumentTitle: row.instrumentTitle ?? null,
    instrumentType: row.instrumentType ?? null,
    hasManuscript,
    hasInstrument,
    hasCertification,
    hasRespondentData,
    archivalFiles: {
      manuscript: {
        available: hasManuscript,
        filename: row.manuscriptFilename ?? (hasManuscript ? "Approved Final Manuscript.pdf" : null),
        mimeType: row.manuscriptMimeType ?? (hasManuscript ? "application/pdf" : null),
        sizeBytes: row.manuscriptSizeBytes ?? null,
        url: hasManuscript ? `/api/documents/elibrary-manuscript/${row.id}/file` : null,
      },
      instrument: {
        available: hasInstrument,
        filename: row.instrumentFilename ?? null,
        mimeType: row.instrumentMimeType ?? null,
        sizeBytes: row.instrumentSizeBytes ?? null,
        url: hasInstrument ? `/api/documents/elibrary-instrument/${row.id}/file` : null,
      },
      certification: {
        available: hasCertification,
        filename: row.certificationFilename ?? null,
        mimeType: row.certificationMimeType ?? null,
        sizeBytes: row.certificationSizeBytes ?? null,
        url: hasCertification ? `/api/documents/elibrary-certification/${row.id}/file` : null,
      },
      respondentData: {
        available: hasRespondentData,
        filename: row.respondentDataFilename ?? (hasRespondentData ? "Respondent Dataset" : null),
        mimeType: row.respondentDataMimeType ?? null,
        sizeBytes: row.respondentDataSizeBytes ?? null,
        url: hasRespondentData ? `/api/documents/elibrary-respondent-data/${row.id}/file` : null,
      },
    },
    ...(row.thesis?.thesisDocuments
      ? {
          documents: row.thesis.thesisDocuments.map((d) => ({
            id: d.id,
            docType: d.docType,
            defenseStage: d.defenseStage,
            originalFilename: d.originalFilename,
            verifiedMimeType: d.verifiedMimeType,
            sizeBytes: d.sizeBytes,
          })),
        }
      : {}),
    publication: {
      isPublished: row.isPublic,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    },
    artifact: { ...ARTIFACT_POLICY },
  };
}

export class RepositoryPublicationService {
  constructor(
    private readonly repo: RepositoryPublicationRepository =
      new RepositoryPublicationRepository(),
  ) {}

  private async notifyAuthor(
    userId: string | null | undefined,
    archiveId: string,
    title: string,
    message: string,
  ): Promise<void> {
    if (!userId) return;
    try {
      await prisma.notification.create({
        data: {
          userId,
          title,
          message,
          type: NotificationType.REQUIREMENT_STATUS,
          relatedRecordType: "ELIBRARY",
          relatedRecordId: archiveId,
        },
      });
    } catch {
      // Best-effort notification
    }
  }

  /** Public list. Projects safe metadata, stripping download links for unauthenticated guests. */
  async listPublished(
    searchQuery?: string,
    caller?: CallerContext,
    filters: RepositorySearchFilters | undefined = undefined,
  ): Promise<RepositoryPublicationDto[]> {
    const hasFilters =
      filters &&
      Object.values(filters).some((v) => v !== undefined && v !== null);
    const rows = hasFilters
      ? await this.repo.searchPublished(searchQuery, filters)
      : await this.repo.searchPublished(searchQuery);
    return rows.map((r) => toPublicDto(r, caller));
  }

  /** Public detail. Private/unknown ids both surface as 404. */
  async getPublished(
    id: string,
    caller?: CallerContext,
  ): Promise<RepositoryPublicationDto> {
    const row = await this.repo.findPublishedById(id);
    if (!row) {
      throw new AppError("Publication not found.", 404);
    }
    return toPublicDto(row, caller);
  }

  /** ADMIN publication queue. */
  async listAdminEntries(): Promise<RepositoryAdminEntryDto[]> {
    const rows = await this.repo.findAllForAdmin();
    return rows.map(toAdminDto);
  }

  /**
   * ADMIN tracker: list Final Defense passers (with finalized Final RAP)
   * who have not yet submitted their manuscript & instrument to the Repository.
   */
  async listAwaitingSubmissions(): Promise<RepositoryAwaitingStudentDto[]> {
    const rows = await this.repo.findAwaitingSubmissionTheses();
    return rows.map(toAwaitingStudentDto);
  }

  /**
   * ADMIN follow-up reminder: notify an eligible Final Defense passer to
   * submit their approved manuscript and research instrument.
   */
  async sendSubmissionReminder(
    thesisId: string,
    adminId: string,
  ): Promise<{ reminded: true; studentName: string }> {
    const row = await this.repo.findAwaitingSubmissionByThesisId(thesisId);
    if (!row || !row.student?.userId) {
      throw new AppError(
        "No awaiting Final Defense passer was found for this thesis (they may have already submitted).",
        404,
      );
    }

    const dto = toAwaitingStudentDto(row);
    await this.notifyAuthor(
      row.student.userId,
      row.id,
      "Reminder: Submit Approved Manuscript to Research Repository",
      `The Graduate School Office reminds you to submit your final approved manuscript and research instrument${dto.defendedTitle ? ` for "${dto.defendedTitle}"` : ""} to the EARIST Research Repository for validation.`,
    );

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: "REPOSITORY_SUBMISSION_REMINDER_SENT",
        targetTable: "thesis_records",
        targetId: row.id,
        description: `Admin sent a repository submission reminder to ${dto.studentName}.`,
        newValue: JSON.stringify({
          thesisId: row.id,
          studentName: dto.studentName,
          defendedTitle: dto.defendedTitle,
        }),
      },
    });

    return { reminded: true, studentName: dto.studentName };
  }

  /**
   * ADMIN direct catalog upload for approved historical manuscripts or
   * validated Graduate School research instruments.
   */
  async createAdminEntry(
    adminId: string,
    input: {
      title?: unknown;
      authorName?: unknown;
      adviserName?: unknown;
      programId?: unknown;
      academicYear?: unknown;
      defenseYear?: unknown;
      abstract?: unknown;
      keywords?: unknown;
      instrumentTitle?: unknown;
      instrumentType?: unknown;
      publishImmediately?: unknown;
    },
    files?: ArchivalFiles,
  ): Promise<RepositoryAdminEntryDto> {
    const title = typeof input.title === "string" ? input.title.trim() : "";
    if (!title) {
      throw new AppError("Research title is required.", 400);
    }
    const authorName =
      typeof input.authorName === "string" ? input.authorName.trim() : "";
    if (!authorName) {
      throw new AppError("Author name is required.", 400);
    }

    const manuscript = files?.manuscript as SecureMulterFile | undefined;
    const instruments = files?.instruments as SecureMulterFile | undefined;
    const certifications = files?.certifications as SecureMulterFile | undefined;
    const respondentData = files?.respondentData as SecureMulterFile | undefined;

    if (!manuscript && !instruments) {
      throw new AppError(
        "Please upload at least an Approved Final Manuscript or a Research Instrument file.",
        400,
      );
    }

    const programId =
      typeof input.programId === "string" && input.programId.trim()
        ? input.programId.trim()
        : null;
    if (programId) {
      const program = await prisma.program.findUnique({
        where: { id: programId },
        select: { id: true },
      });
      if (!program) {
        throw new AppError("Selected academic program was not found.", 404);
      }
    }

    const keywords = Array.isArray(input.keywords)
      ? input.keywords
          .map((k) => String(k).trim())
          .filter(Boolean)
          .join(", ") || null
      : typeof input.keywords === "string"
        ? input.keywords.trim() || null
        : null;

    const abstract =
      typeof input.abstract === "string" ? input.abstract.trim() || null : null;
    const adviserName =
      typeof input.adviserName === "string"
        ? input.adviserName.trim() || null
        : null;
    const academicYear =
      typeof input.academicYear === "string"
        ? input.academicYear.trim() || null
        : null;
    const defenseYear =
      parseOptionalYear(input.defenseYear) ?? new Date().getFullYear();
    const instrumentTitle =
      typeof input.instrumentTitle === "string"
        ? input.instrumentTitle.trim() || null
        : null;
    const instrumentType = parseInstrumentType(input.instrumentType) ?? null;
    const publishImmediately = parseBool(input.publishImmediately, true);

    const created = await this.repo.createAdminCatalogEntry({
      title,
      authorName,
      adviserName,
      programId,
      academicYear,
      defenseYear,
      abstract,
      keywords,
      instrumentTitle,
      instrumentType,
      publishImmediately,
      adminId,
      fullPaperPath: manuscript?.path ?? null,
      respondentDataPath: respondentData?.path ?? null,
      manuscriptMeta: extractSlotMeta(manuscript),
      instrumentMeta: extractSlotMeta(instruments),
      certificationMeta: extractSlotMeta(certifications),
      respondentDataMeta: extractSlotMeta(respondentData),
    });

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: "REPOSITORY_ADMIN_ENTRY_CREATED",
        targetTable: "e_library",
        targetId: created.id,
        description: `Admin directly cataloged "${created.title}" (${publishImmediately ? "Published" : "Private Archive"}).`,
        newValue: JSON.stringify({
          id: created.id,
          title: created.title,
          authorName,
          publishImmediately,
          hasManuscript: Boolean(manuscript),
          hasInstrument: Boolean(instruments),
        }),
      },
    });

    return toAdminDto(created);
  }

  /**
   * Admin validates & approves a submitted archive (either keeping it Private
   * or immediately Publishing it to the Research Repository).
   */
  async approveArchive(
    id: string,
    adminId: string,
    publish: boolean,
  ): Promise<RepositoryAdminEntryDto> {
    if (publish) {
      return this.publishMetadata(id, adminId);
    }

    const current = await this.repo.findAdminById(id);
    if (!current) {
      throw new AppError("Archive not found.", 404);
    }

    const updated = await this.repo.markApprovedPrivate(id, adminId, new Date());
    if (!updated) {
      throw new AppError("Archive not found.", 404);
    }

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: "REPOSITORY_ENTRY_APPROVED_PRIVATE",
        targetTable: "e_library",
        targetId: id,
        description: `Admin verified and approved "${updated.title}" as a private databank archive.`,
        newValue: JSON.stringify({
          id,
          reviewStatus: RepositoryReviewStatus.APPROVED_PRIVATE,
          isPublic: false,
        }),
      },
    });

    await this.notifyAuthor(
      updated.thesis?.student?.userId,
      id,
      "Repository Archive Approved",
      `Your archival submission "${updated.title}" has been verified and approved by the Graduate School Office.`,
    );

    return toAdminDto(updated);
  }

  /**
   * Admin returns a student submission with revision remarks (`REVISION_REQUIRED`),
   * allowing the student to correct metadata and/or re-upload artifacts.
   */
  async requestRevision(
    id: string,
    adminId: string,
    rawRemarks: unknown,
  ): Promise<RepositoryAdminEntryDto> {
    const remarks = typeof rawRemarks === "string" ? rawRemarks.trim() : "";
    if (!remarks) {
      throw new AppError(
        "Please provide clear revision remarks explaining what needs to be corrected.",
        400,
      );
    }

    const current = await this.repo.findAdminById(id);
    if (!current) {
      throw new AppError("Archive not found.", 404);
    }
    if (!current.thesisId) {
      throw new AppError(
        "Direct Admin catalog entries cannot be returned to a student. Use Edit Metadata instead.",
        400,
      );
    }

    const updated = await this.repo.markRevisionRequired(
      id,
      adminId,
      remarks,
      new Date(),
    );
    if (!updated) {
      throw new AppError("Archive not found.", 404);
    }

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: "REPOSITORY_REVISION_REQUESTED",
        targetTable: "e_library",
        targetId: id,
        description: `Admin returned repository submission "${updated.title}" for student revision.`,
        newValue: JSON.stringify({
          id,
          reviewStatus: RepositoryReviewStatus.REVISION_REQUIRED,
          remarks,
        }),
      },
    });

    await this.notifyAuthor(
      updated.thesis?.student?.userId,
      id,
      "Action Required: Repository Submission Needs Revision",
      `Your archival submission "${updated.title}" was returned by the Graduate School Office: ${remarks}`,
    );

    return toAdminDto(updated);
  }

  /**
   * Admin publishes Repository metadata + approved manuscript/instrument access.
   */
  async publishMetadata(
    id: string,
    adminId: string,
  ): Promise<RepositoryAdminEntryDto> {
    const state = await this.repo.getPublicationState(id);
    if (!state) {
      throw new AppError("Archive not found.", 404);
    }
    if (state.isPublic) {
      throw new AppError("Publication is already published.", 409);
    }

    const count = await this.repo.publishIfPrivate(id, adminId, new Date());
    if (count === 0) {
      throw new AppError("Publication is already published.", 409);
    }

    const updated = await this.repo.findAdminById(id);
    if (!updated) {
      throw new AppError("Archive not found.", 404);
    }

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: "REPOSITORY_ENTRY_PUBLISHED",
        targetTable: "e_library",
        targetId: id,
        description: `Admin published research entry "${updated.title}" to the public repository.`,
        newValue: JSON.stringify({
          id,
          title: updated.title,
          isPublic: true,
          reviewStatus: RepositoryReviewStatus.PUBLISHED,
          publishedAt: updated.publishedAt,
        }),
      },
    });

    await this.notifyAuthor(
      updated.thesis?.student?.userId,
      id,
      "Research Published in Repository",
      `Your research "${updated.title}" has been verified and published in the EARIST Research Repository.`,
    );

    return toAdminDto(updated);
  }

  /**
   * Admin removes entry from public Repository while preserving the verified archive.
   */
  async unpublishMetadata(
    id: string,
    adminId?: string,
  ): Promise<RepositoryAdminEntryDto> {
    const state = await this.repo.getPublicationState(id);
    if (!state) {
      throw new AppError("Archive not found.", 404);
    }
    if (!state.isPublic) {
      throw new AppError("Publication is already private.", 409);
    }

    const count = await this.repo.unpublishIfPublic(id);
    if (count === 0) {
      throw new AppError("Publication is already private.", 409);
    }

    const updated = await this.repo.findAdminById(id);
    if (!updated) {
      throw new AppError("Archive not found.", 404);
    }

    await prisma.auditLog.create({
      data: {
        actorId: adminId ?? null,
        actionType: "REPOSITORY_ENTRY_UNPUBLISHED",
        targetTable: "e_library",
        targetId: id,
        description: `Admin unpublished research entry "${updated.title}" from the public repository.`,
        newValue: JSON.stringify({
          id,
          title: updated.title,
          isPublic: false,
          reviewStatus: RepositoryReviewStatus.APPROVED_PRIVATE,
        }),
      },
    });

    return toAdminDto(updated);
  }

  /**
   * Admin updates metadata and optionally attaches/replaces archival artifacts.
   */
  async updateMetadata(
    id: string,
    adminId: string,
    input: {
      title?: string;
      authorName?: string | null;
      adviserName?: string | null;
      programId?: string | null;
      academicYear?: string | null;
      defenseYear?: unknown;
      abstract?: string | null;
      keywords?: string[] | string | null;
      instrumentTitle?: string | null;
      instrumentType?: unknown;
    },
    files?: ArchivalFiles,
  ): Promise<RepositoryAdminEntryDto> {
    const current = await this.repo.findAdminById(id);
    if (!current) {
      throw new AppError("Archive not found.", 404);
    }

    const title = input.title !== undefined ? input.title.trim() : undefined;
    if (title !== undefined && title.length === 0) {
      throw new AppError("Title cannot be empty.", 400);
    }

    const abstract =
      input.abstract !== undefined
        ? typeof input.abstract === "string"
          ? input.abstract.trim() || null
          : null
        : undefined;

    let keywords: string | null | undefined = undefined;
    if (input.keywords !== undefined) {
      if (Array.isArray(input.keywords)) {
        keywords =
          input.keywords
            .map((k) => k.trim())
            .filter((k) => k.length > 0)
            .join(", ") || null;
      } else if (typeof input.keywords === "string") {
        keywords = input.keywords.trim() || null;
      } else {
        keywords = null;
      }
    }

    const authorName =
      input.authorName !== undefined
        ? typeof input.authorName === "string"
          ? input.authorName.trim() || null
          : null
        : undefined;
    const adviserName =
      input.adviserName !== undefined
        ? typeof input.adviserName === "string"
          ? input.adviserName.trim() || null
          : null
        : undefined;
    const programId =
      input.programId !== undefined
        ? typeof input.programId === "string" && input.programId.trim()
          ? input.programId.trim()
          : null
        : undefined;
    const academicYear =
      input.academicYear !== undefined
        ? typeof input.academicYear === "string"
          ? input.academicYear.trim() || null
          : null
        : undefined;
    const defenseYear = parseOptionalYear(input.defenseYear);
    const instrumentTitle =
      input.instrumentTitle !== undefined
        ? typeof input.instrumentTitle === "string"
          ? input.instrumentTitle.trim() || null
          : null
        : undefined;
    const instrumentType = parseInstrumentType(input.instrumentType);

    const manuscript = files?.manuscript as SecureMulterFile | undefined;
    const instruments = files?.instruments as SecureMulterFile | undefined;
    const certifications = files?.certifications as SecureMulterFile | undefined;
    const respondentData = files?.respondentData as SecureMulterFile | undefined;

    const updated = await this.repo.updateMetadata(id, {
      title,
      authorName,
      adviserName,
      programId,
      academicYear,
      defenseYear,
      abstract,
      keywords,
      instrumentTitle,
      instrumentType,
      ...(manuscript ? { fullPaperPath: manuscript.path } : {}),
      ...(respondentData ? { respondentDataPath: respondentData.path } : {}),
      manuscriptMeta: extractSlotMeta(manuscript),
      instrumentMeta: extractSlotMeta(instruments),
      certificationMeta: extractSlotMeta(certifications),
      respondentDataMeta: extractSlotMeta(respondentData),
    });

    if (!updated) {
      throw new AppError("Archive not found.", 404);
    }

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: "REPOSITORY_METADATA_UPDATED",
        targetTable: "e_library",
        targetId: id,
        description: `Admin updated metadata for research entry "${updated.title}".`,
        oldValue: JSON.stringify({
          title: current.title,
          abstract: current.abstract,
          keywords: current.keywords,
          instrumentTitle: current.instrumentTitle,
          instrumentType: current.instrumentType,
        }),
        newValue: JSON.stringify({
          title: updated.title,
          abstract: updated.abstract,
          keywords: updated.keywords,
          instrumentTitle: updated.instrumentTitle,
          instrumentType: updated.instrumentType,
          replacedManuscript: Boolean(manuscript),
          replacedInstrument: Boolean(instruments),
        }),
      },
    });

    return toAdminDto(updated);
  }
}
