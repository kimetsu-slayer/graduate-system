import {
  RepositoryReviewStatus,
  ResearchInstrumentType,
} from "@prisma/client";
import prisma from "../config/database";

/**
 * DL-9 + Objective 4: Research Databank private archival registration & revision.
 *
 * Read/resolve the authenticated Student's completed Final research context and
 * persist a private archive record with attached managed files and integrity metadata.
 */

export interface ArchiveRecord {
  id: string;
  thesisId: string | null;
  title: string;
  abstract: string | null;
  keywords: string | null;
  isPublic: boolean;
  publishedAt: Date | null;
  approvedById: string | null;
  createdAt: Date;
  updatedAt?: Date;
  reviewStatus?: RepositoryReviewStatus;
  reviewRemarks?: string | null;
  reviewedAt?: Date | null;
  fullPaperPath?: string | null;
  respondentDataPath?: string | null;
  manuscriptStorageKey?: string | null;
  manuscriptFilename?: string | null;
  manuscriptMimeType?: string | null;
  manuscriptSizeBytes?: number | null;
  instrumentTitle?: string | null;
  instrumentType?: ResearchInstrumentType | null;
  instrumentStorageKey?: string | null;
  instrumentFilename?: string | null;
  instrumentMimeType?: string | null;
  instrumentSizeBytes?: number | null;
  certificationStorageKey?: string | null;
  certificationFilename?: string | null;
  certificationMimeType?: string | null;
  certificationSizeBytes?: number | null;
  respondentDataStorageKey?: string | null;
  respondentDataFilename?: string | null;
  respondentDataMimeType?: string | null;
  respondentDataSizeBytes?: number | null;
}

export interface ManagedArtifactSlotInput {
  storageKey: string | null;
  filename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
}

export interface CreateArchiveInput {
  thesisId: string;
  title: string;
  abstract: string | null;
  keywords: string | null;
  fullPaperPath?: string | null;
  respondentDataPath?: string | null;
  documents?: Array<{
    docType: "FINAL_MANUSCRIPT" | "INSTRUMENTS" | "RESPONDENT_DATA";
    defenseStage: "FINAL";
    filePath: string;
    storageKey?: string | null;
    storageProvider?: string | null;
    originalFilename?: string | null;
    verifiedMimeType?: string | null;
    sizeBytes?: number | null;
    checksum?: string | null;
    checksumAlgorithm?: string | null;
    uploadedById?: string | null;
  }>;
  certificationsPath?: string | null;
  instrumentTitle?: string | null;
  instrumentType?: ResearchInstrumentType | null;
  adviserName?: string | null;
  authorName?: string | null;
  programId?: string | null;
  defenseYear?: number | null;
  manuscriptMeta?: ManagedArtifactSlotInput;
  instrumentMeta?: ManagedArtifactSlotInput;
  certificationMeta?: ManagedArtifactSlotInput;
  respondentDataMeta?: ManagedArtifactSlotInput;
}

export interface UpdateArchiveRevisionInput {
  title?: string;
  abstract?: string | null;
  keywords?: string | null;
  instrumentTitle?: string | null;
  instrumentType?: ResearchInstrumentType | null;
  fullPaperPath?: string | null;
  respondentDataPath?: string | null;
  manuscriptMeta?: ManagedArtifactSlotInput;
  instrumentMeta?: ManagedArtifactSlotInput;
  certificationMeta?: ManagedArtifactSlotInput;
  respondentDataMeta?: ManagedArtifactSlotInput;
  clearInstrumentFile?: boolean;
  documents?: CreateArchiveInput["documents"];
  certificationsPath?: string | null;
}

export interface FinalDefenseManuscriptRef {
  id: string;
  filePath: string;
  storageKey: string | null;
  originalFilename: string | null;
  verifiedMimeType: string | null;
  sizeBytes: number | null;
  uploadedAt: Date;
}

function normalizeTitleText(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned : null;
}

export interface ThesisResearchMeta {
  authorName: string | null;
  programId: string | null;
  programName: string | null;
  degreeLevel: string | null;
  adviserName: string | null;
}

const ARCHIVE_SELECT = {
  id: true,
  thesisId: true,
  title: true,
  abstract: true,
  keywords: true,
  isPublic: true,
  publishedAt: true,
  approvedById: true,
  createdAt: true,
  updatedAt: true,
  reviewStatus: true,
  reviewRemarks: true,
  reviewedAt: true,
  fullPaperPath: true,
  respondentDataPath: true,
  manuscriptStorageKey: true,
  manuscriptFilename: true,
  manuscriptMimeType: true,
  manuscriptSizeBytes: true,
  instrumentTitle: true,
  instrumentType: true,
  instrumentStorageKey: true,
  instrumentFilename: true,
  instrumentMimeType: true,
  instrumentSizeBytes: true,
  certificationStorageKey: true,
  certificationFilename: true,
  certificationMimeType: true,
  certificationSizeBytes: true,
  respondentDataStorageKey: true,
  respondentDataFilename: true,
  respondentDataMimeType: true,
  respondentDataSizeBytes: true,
} as const;

export class DatabankArchiveRepository {
  async getStudentByUserId(userId: string) {
    return prisma.student.findUnique({
      where: { userId },
      select: { id: true },
    });
  }

  async getThesisIdsForStudent(studentId: string): Promise<string[]> {
    const rows = await prisma.thesisRecord.findMany({
      where: { studentId },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async getResearchMetaForThesis(
    thesisId: string,
  ): Promise<ThesisResearchMeta | null> {
    const row = await prisma.thesisRecord.findUnique({
      where: { id: thesisId },
      select: {
        student: {
          select: {
            programId: true,
            user: { select: { firstName: true, lastName: true } },
            program: { select: { programName: true, programType: true } },
            adviserAssignments: {
              where: { isActive: true },
              take: 1,
              select: {
                adviser: {
                  select: { title: true, firstName: true, lastName: true },
                },
              },
            },
          },
        },
        assignment: {
          select: {
            adviser: {
              select: { title: true, firstName: true, lastName: true },
            },
          },
        },
      },
    });
    if (!row?.student) return null;

    const studentUser = row.student.user;
    const authorName = studentUser
      ? `${studentUser.firstName} ${studentUser.lastName}`.trim() || null
      : null;

    const advUser =
      row.assignment?.adviser ??
      row.student.adviserAssignments?.[0]?.adviser ??
      null;
    const adviserName = advUser
      ? [advUser.title, advUser.firstName, advUser.lastName]
          .filter(Boolean)
          .join(" ")
          .trim() || null
      : null;

    return {
      authorName,
      programId: row.student.programId ?? null,
      programName: row.student.program?.programName ?? null,
      degreeLevel: row.student.program?.programType ?? null,
      adviserName,
    };
  }

  /**
   * ALL formal Final Defense conclusions for one thesis (latest is never
   * authority). The service owns cardinality/authority interpretation.
   */
  async getFinalConclusionsForThesis(thesisId: string) {
    return prisma.defenseConclusion.findMany({
      where: {
        thesisId,
        schedule: { defenseType: "FINAL_DEFENSE" },
      },
      select: {
        outcome: true,
        scheduleId: true,
        concludedAt: true,
      },
    });
  }

  /** FINALIZED RAP bound to the EXACT same Final schedule. */
  async getFinalizedRapForSchedule(scheduleId: string) {
    return prisma.rapReport.findFirst({
      where: {
        scheduleId,
        defenseType: "FINAL_DEFENSE",
        status: "FINALIZED",
      },
      select: { finalizedAt: true },
    });
  }

  /**
   * All PASSED Title Defense authorities for one thesis.
   */
  async getPassedTitleAuthoritiesForThesis(thesisId: string) {
    return prisma.defenseConclusion.findMany({
      where: {
        thesisId,
        outcome: "PASSED",
        selectedTitleId: { not: null },
        schedule: { defenseType: "TITLE_DEFENSE" },
      },
      select: {
        selectedTitleId: true,
        selectedTitle: {
          select: { id: true, thesisId: true, titleText: true },
        },
      },
    });
  }

  /**
   * Modern official defended title resolution for theses that completed
   * Title/Proposal/Final Defense without a legacy Title Defense selectedTitleId.
   *
   * Precedence:
   *   1. Current FINAL_MANUSCRIPT ThesisDocument.manuscriptTitle
   *   2. Finalized Final RAP Report.selectedTitle (for the exact Final schedule)
   *   3. Current PROPOSAL_CHAPTERS ThesisDocument.manuscriptTitle
   *   4. ThesisTitle marked isSelected = true
   */
  async getModernOfficialTitleForThesis(
    thesisId: string,
    finalScheduleId?: string,
  ): Promise<string | null> {
    const finalDoc = await prisma.thesisDocument.findFirst({
      where: {
        thesisId,
        docType: "FINAL_MANUSCRIPT",
        isCurrent: true,
      },
      orderBy: { uploadedAt: "desc" },
      select: { manuscriptTitle: true },
    });
    const fromFinalDoc = normalizeTitleText(finalDoc?.manuscriptTitle);
    if (fromFinalDoc) return fromFinalDoc;

    if (finalScheduleId) {
      const finalRap = await prisma.rapReport.findFirst({
        where: {
          scheduleId: finalScheduleId,
          defenseType: "FINAL_DEFENSE",
          status: "FINALIZED",
        },
        select: { selectedTitle: true },
      });
      const fromFinalRap = normalizeTitleText(finalRap?.selectedTitle);
      if (fromFinalRap) return fromFinalRap;
    }

    const proposalDoc = await prisma.thesisDocument.findFirst({
      where: {
        thesisId,
        docType: "PROPOSAL_CHAPTERS",
        isCurrent: true,
      },
      orderBy: { uploadedAt: "desc" },
      select: { manuscriptTitle: true },
    });
    const fromProposalDoc = normalizeTitleText(proposalDoc?.manuscriptTitle);
    if (fromProposalDoc) return fromProposalDoc;

    const selectedTitleRow = await prisma.thesisTitle.findFirst({
      where: { thesisId, isSelected: true },
      select: { titleText: true },
    });
    return normalizeTitleText(selectedTitleRow?.titleText);
  }

  /**
   * Current Final Defense manuscript uploaded by the student, enabling optional
   * post-defense carry-over if the manuscript required no further revisions.
   */
  async getCurrentFinalManuscriptForThesis(
    thesisId: string,
  ): Promise<FinalDefenseManuscriptRef | null> {
    return prisma.thesisDocument.findFirst({
      where: {
        thesisId,
        docType: "FINAL_MANUSCRIPT",
        isCurrent: true,
      },
      orderBy: { uploadedAt: "desc" },
      select: {
        id: true,
        filePath: true,
        storageKey: true,
        originalFilename: true,
        verifiedMimeType: true,
        sizeBytes: true,
        uploadedAt: true,
      },
    });
  }

  async getArchiveByThesisId(thesisId: string): Promise<ArchiveRecord | null> {
    return prisma.eLibrary.findUnique({
      where: { thesisId },
      select: ARCHIVE_SELECT,
    });
  }

  /**
   * Creates the private archive registration with attached managed files and
   * creates corresponding ThesisDocument rows inside a database transaction.
   */
  async createArchive(data: CreateArchiveInput): Promise<ArchiveRecord> {
    return prisma.$transaction(async (tx) => {
      const elibrary = await tx.eLibrary.create({
        data: {
          thesisId: data.thesisId,
          title: data.title,
          abstract: data.abstract,
          keywords: data.keywords,
          authorName: data.authorName ?? null,
          adviserName: data.adviserName ?? null,
          programId: data.programId ?? null,
          defenseYear: data.defenseYear ?? new Date().getFullYear(),
          fullPaperPath: data.fullPaperPath ?? null,
          respondentDataPath: data.respondentDataPath ?? null,
          manuscriptStorageKey: data.manuscriptMeta?.storageKey ?? null,
          manuscriptFilename: data.manuscriptMeta?.filename ?? null,
          manuscriptMimeType: data.manuscriptMeta?.mimeType ?? null,
          manuscriptSizeBytes: data.manuscriptMeta?.sizeBytes ?? null,
          instrumentTitle: data.instrumentTitle ?? null,
          instrumentType: data.instrumentType ?? null,
          instrumentStorageKey: data.instrumentMeta?.storageKey ?? null,
          instrumentFilename: data.instrumentMeta?.filename ?? null,
          instrumentMimeType: data.instrumentMeta?.mimeType ?? null,
          instrumentSizeBytes: data.instrumentMeta?.sizeBytes ?? null,
          certificationStorageKey: data.certificationMeta?.storageKey ?? null,
          certificationFilename: data.certificationMeta?.filename ?? null,
          certificationMimeType: data.certificationMeta?.mimeType ?? null,
          certificationSizeBytes: data.certificationMeta?.sizeBytes ?? null,
          respondentDataStorageKey: data.respondentDataMeta?.storageKey ?? null,
          respondentDataFilename: data.respondentDataMeta?.filename ?? null,
          respondentDataMimeType: data.respondentDataMeta?.mimeType ?? null,
          respondentDataSizeBytes: data.respondentDataMeta?.sizeBytes ?? null,
          reviewStatus: RepositoryReviewStatus.PENDING_REVIEW,
          reviewRemarks: null,
          isPublic: false,
          publishedAt: null,
          approvedById: null,
        },
        select: ARCHIVE_SELECT,
      });

      if (data.documents && data.documents.length > 0) {
        for (const doc of data.documents) {
          await tx.thesisDocument.updateMany({
            where: {
              thesisId: data.thesisId,
              defenseStage: doc.defenseStage,
              docType: doc.docType,
              isCurrent: true,
            },
            data: { isCurrent: false },
          });

          await tx.thesisDocument.create({
            data: {
              thesisId: data.thesisId,
              docType: doc.docType,
              defenseStage: doc.defenseStage,
              filePath: doc.filePath,
              storageKey: doc.storageKey ?? null,
              storageProvider: doc.storageProvider ?? null,
              originalFilename: doc.originalFilename ?? null,
              verifiedMimeType: doc.verifiedMimeType ?? null,
              sizeBytes: doc.sizeBytes ?? null,
              checksum: doc.checksum ?? null,
              checksumAlgorithm: doc.checksumAlgorithm ?? null,
              uploadedById: doc.uploadedById ?? null,
              isCurrent: true,
              uploadedAt: new Date(),
            },
          });
        }
      }

      if (data.certificationsPath) {
        await tx.grammarianCertification.upsert({
          where: { thesisId: data.thesisId },
          update: { filePath: data.certificationsPath },
          create: {
            thesisId: data.thesisId,
            filePath: data.certificationsPath,
            status: "SUBMITTED",
          },
        });
      }

      return elibrary;
    });
  }

  /**
   * Updates an archive that was returned for revision (`REVISION_REQUIRED`),
   * transitioning it back to `PENDING_REVIEW` and clearing previous remarks.
   */
  async updateArchiveForRevision(
    id: string,
    thesisId: string,
    data: UpdateArchiveRevisionInput,
  ): Promise<ArchiveRecord> {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.eLibrary.update({
        where: { id },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.abstract !== undefined ? { abstract: data.abstract } : {}),
          ...(data.keywords !== undefined ? { keywords: data.keywords } : {}),
          ...(data.instrumentTitle !== undefined
            ? { instrumentTitle: data.instrumentTitle }
            : {}),
          ...(data.instrumentType !== undefined
            ? { instrumentType: data.instrumentType }
            : {}),
          ...(data.fullPaperPath !== undefined
            ? { fullPaperPath: data.fullPaperPath }
            : {}),
          ...(data.respondentDataPath !== undefined
            ? { respondentDataPath: data.respondentDataPath }
            : {}),
          ...(data.manuscriptMeta
            ? {
                manuscriptStorageKey: data.manuscriptMeta.storageKey,
                manuscriptFilename: data.manuscriptMeta.filename,
                manuscriptMimeType: data.manuscriptMeta.mimeType,
                manuscriptSizeBytes: data.manuscriptMeta.sizeBytes,
              }
            : {}),
          ...(data.instrumentMeta
            ? {
                instrumentStorageKey: data.instrumentMeta.storageKey,
                instrumentFilename: data.instrumentMeta.filename,
                instrumentMimeType: data.instrumentMeta.mimeType,
                instrumentSizeBytes: data.instrumentMeta.sizeBytes,
              }
            : data.clearInstrumentFile
              ? {
                  instrumentStorageKey: null,
                  instrumentFilename: null,
                  instrumentMimeType: null,
                  instrumentSizeBytes: null,
                }
              : {}),
          ...(data.certificationMeta
            ? {
                certificationStorageKey: data.certificationMeta.storageKey,
                certificationFilename: data.certificationMeta.filename,
                certificationMimeType: data.certificationMeta.mimeType,
                certificationSizeBytes: data.certificationMeta.sizeBytes,
              }
            : {}),
          ...(data.respondentDataMeta
            ? {
                respondentDataStorageKey: data.respondentDataMeta.storageKey,
                respondentDataFilename: data.respondentDataMeta.filename,
                respondentDataMimeType: data.respondentDataMeta.mimeType,
                respondentDataSizeBytes: data.respondentDataMeta.sizeBytes,
              }
            : {}),
          reviewStatus: RepositoryReviewStatus.PENDING_REVIEW,
          reviewRemarks: null,
          isPublic: false,
        },
        select: ARCHIVE_SELECT,
      });

      if (data.documents && data.documents.length > 0) {
        for (const doc of data.documents) {
          await tx.thesisDocument.updateMany({
            where: {
              thesisId,
              defenseStage: doc.defenseStage,
              docType: doc.docType,
              isCurrent: true,
            },
            data: { isCurrent: false },
          });

          await tx.thesisDocument.create({
            data: {
              thesisId,
              docType: doc.docType,
              defenseStage: doc.defenseStage,
              filePath: doc.filePath,
              storageKey: doc.storageKey ?? null,
              storageProvider: doc.storageProvider ?? null,
              originalFilename: doc.originalFilename ?? null,
              verifiedMimeType: doc.verifiedMimeType ?? null,
              sizeBytes: doc.sizeBytes ?? null,
              checksum: doc.checksum ?? null,
              checksumAlgorithm: doc.checksumAlgorithm ?? null,
              uploadedById: doc.uploadedById ?? null,
              isCurrent: true,
              uploadedAt: new Date(),
            },
          });
        }
      }

      if (data.certificationsPath) {
        await tx.grammarianCertification.upsert({
          where: { thesisId },
          update: { filePath: data.certificationsPath },
          create: {
            thesisId,
            filePath: data.certificationsPath,
            status: "SUBMITTED",
          },
        });
      }

      return updated;
    });
  }
}
