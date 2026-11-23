import {
  ProgramType,
  RepositoryReviewStatus,
  ResearchInstrumentType,
} from "@prisma/client";
import prisma from "../config/database";
import type { ManagedArtifactSlotInput } from "./databank-archive.repository";

/**
 * DL-10 + Objective 4: Research Repository publication & curation persistence.
 *
 * Strictly separates public catalog projection (metadata + safe role-gated
 * streaming flags for Approved Manuscripts and Approved Research Instruments)
 * from internal Admin curation/validation queues.
 */

export interface RepositorySearchFilters {
  programId?: string;
  degreeLevel?: ProgramType;
  year?: number;
  instrumentType?: ResearchInstrumentType;
  hasInstrument?: boolean;
  sort?: "newest" | "oldest" | "title";
}

export interface PublishedEntryRow {
  id: string;
  title: string;
  abstract: string | null;
  keywords: string | null;
  authorName?: string | null;
  adviserName?: string | null;
  academicYear?: string | null;
  defenseYear?: number | null;
  publishedAt: Date | null;
  fullPaperPath?: string | null;
  respondentDataPath?: string | null;
  manuscriptStorageKey?: string | null;
  manuscriptFilename?: string | null;
  instrumentTitle?: string | null;
  instrumentType?: ResearchInstrumentType | null;
  instrumentStorageKey?: string | null;
  instrumentFilename?: string | null;
  instrumentMimeType?: string | null;
  respondentDataStorageKey?: string | null;
  program?: {
    id: string;
    programName: string;
    programType: ProgramType;
  } | null;
  thesis: {
    assignment?: {
      adviser: {
        title: string | null;
        firstName: string;
        lastName: string;
      } | null;
    } | null;
    student: {
      userId?: string;
      user: { firstName: string; lastName: string } | null;
      program: {
        id?: string;
        programName: string;
        programType?: ProgramType;
      } | null;
      adviserAssignments?: Array<{
        adviser: {
          title: string | null;
          firstName: string;
          lastName: string;
        } | null;
      }>;
    } | null;
  } | null;
}

export interface AdminEntryRow {
  id: string;
  thesisId?: string | null;
  title: string;
  abstract: string | null;
  keywords: string | null;
  authorName?: string | null;
  adviserName?: string | null;
  programId?: string | null;
  academicYear?: string | null;
  defenseYear?: number | null;
  reviewStatus?: RepositoryReviewStatus;
  reviewRemarks?: string | null;
  reviewedAt?: Date | null;
  isPublic: boolean;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt?: Date;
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
  program?: {
    id: string;
    programName: string;
    programType: ProgramType;
  } | null;
  thesis: {
    id: string;
    assignment?: {
      adviser: {
        title: string | null;
        firstName: string;
        lastName: string;
      } | null;
    } | null;
    student: {
      userId?: string;
      studentNumber: string | null;
      user: { firstName: string; lastName: string } | null;
      program: {
        id?: string;
        programName: string;
        programType?: ProgramType;
      } | null;
      adviserAssignments?: Array<{
        adviser: {
          title: string | null;
          firstName: string;
          lastName: string;
        } | null;
      }>;
    } | null;
    thesisDocuments?: Array<{
      id: string;
      docType: string;
      defenseStage: string | null;
      filePath: string;
      manuscriptTitle?: string | null;
      originalFilename: string | null;
      verifiedMimeType: string | null;
      sizeBytes: number | null;
    }>;
    rapReports?: Array<{
      selectedTitle: string | null;
    }>;
    thesisTitles?: Array<{
      titleText: string;
    }>;
  } | null;
}

export interface AwaitingSubmissionRow {
  id: string;
  student: {
    userId: string;
    studentNumber: string | null;
    user: { firstName: string; lastName: string; email: string } | null;
    program: {
      id: string;
      programName: string;
      programType: ProgramType;
    } | null;
    adviserAssignments: Array<{
      adviser: {
        title: string | null;
        firstName: string;
        lastName: string;
      } | null;
    }>;
  } | null;
  assignment: {
    adviser: {
      title: string | null;
      firstName: string;
      lastName: string;
    } | null;
  } | null;
  defenseSchedules: Array<{
    id: string;
    conclusion: {
      outcome: string;
      concludedAt: Date | null;
    } | null;
    rapReports: Array<{
      status: string;
      finalizedAt: Date | null;
      selectedTitle: string | null;
    }>;
  }>;
  thesisDocuments: Array<{
    docType: string;
    manuscriptTitle: string | null;
    storageKey: string | null;
    filePath: string;
  }>;
  thesisTitles: Array<{
    titleText: string;
  }>;
}

export interface PublicationState {
  id: string;
  isPublic: boolean;
  reviewStatus?: RepositoryReviewStatus;
  title?: string;
  thesis?: {
    student: {
      userId: string;
    } | null;
  } | null;
}

export interface AdminCreateEntryInput {
  title: string;
  authorName: string;
  adviserName: string | null;
  programId: string | null;
  academicYear: string | null;
  defenseYear: number | null;
  abstract: string | null;
  keywords: string | null;
  instrumentTitle: string | null;
  instrumentType: ResearchInstrumentType | null;
  publishImmediately: boolean;
  adminId: string;
  fullPaperPath?: string | null;
  respondentDataPath?: string | null;
  manuscriptMeta?: ManagedArtifactSlotInput;
  instrumentMeta?: ManagedArtifactSlotInput;
  certificationMeta?: ManagedArtifactSlotInput;
  respondentDataMeta?: ManagedArtifactSlotInput;
}

export interface AdminUpdateEntryInput {
  title?: string;
  authorName?: string | null;
  adviserName?: string | null;
  programId?: string | null;
  academicYear?: string | null;
  defenseYear?: number | null;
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
}

const PUBLISHED_SELECT = {
  id: true,
  title: true,
  abstract: true,
  keywords: true,
  authorName: true,
  adviserName: true,
  academicYear: true,
  defenseYear: true,
  publishedAt: true,
  fullPaperPath: true,
  respondentDataPath: true,
  manuscriptStorageKey: true,
  manuscriptFilename: true,
  instrumentTitle: true,
  instrumentType: true,
  instrumentStorageKey: true,
  instrumentFilename: true,
  instrumentMimeType: true,
  respondentDataStorageKey: true,
  program: {
    select: {
      id: true,
      programName: true,
      programType: true,
    },
  },
  thesis: {
    select: {
      assignment: {
        select: {
          adviser: { select: { title: true, firstName: true, lastName: true } },
        },
      },
      student: {
        select: {
          userId: true,
          user: { select: { firstName: true, lastName: true } },
          program: { select: { id: true, programName: true, programType: true } },
          adviserAssignments: {
            where: { isActive: true },
            take: 1,
            select: {
              adviser: { select: { title: true, firstName: true, lastName: true } },
            },
          },
        },
      },
    },
  },
} as const;

const ADMIN_SELECT = {
  id: true,
  thesisId: true,
  title: true,
  abstract: true,
  keywords: true,
  authorName: true,
  adviserName: true,
  programId: true,
  academicYear: true,
  defenseYear: true,
  reviewStatus: true,
  reviewRemarks: true,
  reviewedAt: true,
  isPublic: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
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
  program: {
    select: {
      id: true,
      programName: true,
      programType: true,
    },
  },
  thesis: {
    select: {
      id: true,
      assignment: {
        select: {
          adviser: { select: { title: true, firstName: true, lastName: true } },
        },
      },
      student: {
        select: {
          userId: true,
          studentNumber: true,
          user: { select: { firstName: true, lastName: true } },
          program: { select: { id: true, programName: true, programType: true } },
          adviserAssignments: {
            where: { isActive: true },
            take: 1,
            select: {
              adviser: { select: { title: true, firstName: true, lastName: true } },
            },
          },
        },
      },
      thesisDocuments: {
        where: {
          isCurrent: true,
          docType: { in: ["FINAL_MANUSCRIPT", "INSTRUMENTS", "RESPONDENT_DATA"] as any },
        },
        select: {
          id: true,
          docType: true,
          defenseStage: true,
          filePath: true,
          manuscriptTitle: true,
          originalFilename: true,
          verifiedMimeType: true,
          sizeBytes: true,
        },
      },
      rapReports: {
        where: {
          defenseType: "FINAL_DEFENSE",
          status: "FINALIZED",
        },
        take: 1,
        select: {
          selectedTitle: true,
        },
      },
      thesisTitles: {
        where: { isSelected: true },
        take: 1,
        select: {
          titleText: true,
        },
      },
    },
  },
} as const;

const AWAITING_SUBMISSION_SELECT = {
  id: true,
  student: {
    select: {
      userId: true,
      studentNumber: true,
      user: { select: { firstName: true, lastName: true, email: true } },
      program: { select: { id: true, programName: true, programType: true } },
      adviserAssignments: {
        where: { isActive: true },
        take: 1,
        select: {
          adviser: { select: { title: true, firstName: true, lastName: true } },
        },
      },
    },
  },
  assignment: {
    select: {
      adviser: { select: { title: true, firstName: true, lastName: true } },
    },
  },
  defenseSchedules: {
    where: {
      defenseType: "FINAL_DEFENSE",
      conclusion: { outcome: "PASSED" },
      rapReports: {
        some: {
          defenseType: "FINAL_DEFENSE",
          status: "FINALIZED",
        },
      },
    },
    select: {
      id: true,
      conclusion: {
        select: {
          outcome: true,
          concludedAt: true,
        },
      },
      rapReports: {
        where: {
          defenseType: "FINAL_DEFENSE",
          status: "FINALIZED",
        },
        take: 1,
        select: {
          status: true,
          finalizedAt: true,
          selectedTitle: true,
        },
      },
    },
  },
  thesisDocuments: {
    where: {
      isCurrent: true,
      docType: { in: ["FINAL_MANUSCRIPT", "PROPOSAL_CHAPTERS"] as any },
    },
    select: {
      docType: true,
      manuscriptTitle: true,
      storageKey: true,
      filePath: true,
    },
  },
  thesisTitles: {
    where: { isSelected: true },
    take: 1,
    select: { titleText: true },
  },
} as const;

export class RepositoryPublicationRepository {
  /**
   * Public list. `isPublic: true` is always enforced; the caller's auth role is
   * irrelevant and is never inspected here.
   */
  async searchPublished(
    searchQuery?: string,
    filters?: RepositorySearchFilters,
  ): Promise<PublishedEntryRow[]> {
    const andClauses: Record<string, unknown>[] = [];

    if (searchQuery && searchQuery.trim()) {
      const q = searchQuery.trim();
      andClauses.push({
        OR: [
          { title: { contains: q } },
          { abstract: { contains: q } },
          { keywords: { contains: q } },
          { authorName: { contains: q } },
          { adviserName: { contains: q } },
          { instrumentTitle: { contains: q } },
          { program: { programName: { contains: q } } },
          {
            thesis: {
              student: {
                user: {
                  OR: [
                    { firstName: { contains: q } },
                    { lastName: { contains: q } },
                  ],
                },
              },
            },
          },
          {
            thesis: {
              student: {
                program: { programName: { contains: q } },
              },
            },
          },
        ],
      });
    }

    if (filters?.programId) {
      andClauses.push({
        OR: [
          { programId: filters.programId },
          { thesis: { student: { programId: filters.programId } } },
        ],
      });
    }

    if (filters?.degreeLevel) {
      andClauses.push({
        OR: [
          { program: { programType: filters.degreeLevel } },
          { thesis: { student: { program: { programType: filters.degreeLevel } } } },
        ],
      });
    }

    if (filters?.year) {
      const start = new Date(Date.UTC(filters.year, 0, 1));
      const end = new Date(Date.UTC(filters.year + 1, 0, 1));
      andClauses.push({
        OR: [
          { defenseYear: filters.year },
          { publishedAt: { gte: start, lt: end } },
        ],
      });
    }

    if (filters?.instrumentType) {
      andClauses.push({ instrumentType: filters.instrumentType });
    }

    if (filters?.hasInstrument) {
      andClauses.push({ instrumentStorageKey: { not: null } });
    }

    const orderBy =
      filters?.sort === "oldest"
        ? { publishedAt: "asc" as const }
        : filters?.sort === "title"
          ? { title: "asc" as const }
          : { publishedAt: "desc" as const };

    return prisma.eLibrary.findMany({
      where: {
        isPublic: true,
        ...(andClauses.length > 0 ? { AND: andClauses } : {}),
      },
      select: PUBLISHED_SELECT,
      orderBy,
    });
  }

  /** Public detail; private rows are indistinguishable from missing rows. */
  async findPublishedById(id: string): Promise<PublishedEntryRow | null> {
    return prisma.eLibrary.findFirst({
      where: { id, isPublic: true },
      select: PUBLISHED_SELECT,
    });
  }

  /** ADMIN publication queue. */
  async findAllForAdmin(): Promise<AdminEntryRow[]> {
    return prisma.eLibrary.findMany({
      select: ADMIN_SELECT,
      orderBy: { createdAt: "desc" },
    });
  }

  async findAdminById(id: string): Promise<AdminEntryRow | null> {
    return prisma.eLibrary.findUnique({
      where: { id },
      select: ADMIN_SELECT,
    });
  }

  /**
   * ADMIN tracker: students who passed Final Defense + Finalized Final RAP
   * but have not yet submitted an archival package to the Research Repository.
   */
  async findAwaitingSubmissionTheses(): Promise<AwaitingSubmissionRow[]> {
    return prisma.thesisRecord.findMany({
      where: {
        eLibrary: null,
        defenseSchedules: {
          some: {
            defenseType: "FINAL_DEFENSE",
            conclusion: { outcome: "PASSED" },
            rapReports: {
              some: {
                defenseType: "FINAL_DEFENSE",
                status: "FINALIZED",
              },
            },
          },
        },
      },
      select: AWAITING_SUBMISSION_SELECT,
      orderBy: { createdAt: "desc" },
    }) as Promise<AwaitingSubmissionRow[]>;
  }

  async findAwaitingSubmissionByThesisId(
    thesisId: string,
  ): Promise<AwaitingSubmissionRow | null> {
    return prisma.thesisRecord.findFirst({
      where: {
        id: thesisId,
        eLibrary: null,
        defenseSchedules: {
          some: {
            defenseType: "FINAL_DEFENSE",
            conclusion: { outcome: "PASSED" },
            rapReports: {
              some: {
                defenseType: "FINAL_DEFENSE",
                status: "FINALIZED",
              },
            },
          },
        },
      },
      select: AWAITING_SUBMISSION_SELECT,
    }) as Promise<AwaitingSubmissionRow | null>;
  }

  /** Minimal state probe for publish/unpublish conflict detection. */
  async getPublicationState(id: string): Promise<PublicationState | null> {
    return prisma.eLibrary.findUnique({
      where: { id },
      select: {
        id: true,
        isPublic: true,
        reviewStatus: true,
        title: true,
        thesis: {
          select: {
            student: { select: { userId: true } },
          },
        },
      },
    });
  }

  /**
   * Conditional private -> public transition.
   */
  async publishIfPrivate(
    id: string,
    adminId: string,
    publishedAt: Date,
  ): Promise<number> {
    const result = await prisma.eLibrary.updateMany({
      where: { id, isPublic: false },
      data: {
        isPublic: true,
        publishedAt,
        approvedById: adminId,
        reviewStatus: RepositoryReviewStatus.PUBLISHED,
        reviewRemarks: null,
        reviewedById: adminId,
        reviewedAt: publishedAt,
      },
    });
    return result.count;
  }

  /**
   * Conditional public -> private transition.
   */
  async unpublishIfPublic(id: string): Promise<number> {
    const result = await prisma.eLibrary.updateMany({
      where: { id, isPublic: true },
      data: {
        isPublic: false,
        reviewStatus: RepositoryReviewStatus.APPROVED_PRIVATE,
      },
    });
    return result.count;
  }

  /**
   * Admin approves a submission as Verified Private Archive (without publishing yet).
   */
  async markApprovedPrivate(
    id: string,
    adminId: string,
    reviewedAt: Date,
  ): Promise<AdminEntryRow | null> {
    await prisma.eLibrary.update({
      where: { id },
      data: {
        isPublic: false,
        reviewStatus: RepositoryReviewStatus.APPROVED_PRIVATE,
        reviewRemarks: null,
        reviewedById: adminId,
        reviewedAt,
      },
    });
    return this.findAdminById(id);
  }

  /**
   * Admin returns a student submission with required revision remarks.
   */
  async markRevisionRequired(
    id: string,
    adminId: string,
    remarks: string,
    reviewedAt: Date,
  ): Promise<AdminEntryRow | null> {
    await prisma.eLibrary.update({
      where: { id },
      data: {
        isPublic: false,
        reviewStatus: RepositoryReviewStatus.REVISION_REQUIRED,
        reviewRemarks: remarks,
        reviewedById: adminId,
        reviewedAt,
      },
    });
    return this.findAdminById(id);
  }

  /**
   * Admin direct catalog creation for historical approved theses / standalone instruments.
   */
  async createAdminCatalogEntry(
    input: AdminCreateEntryInput,
  ): Promise<AdminEntryRow> {
    const now = new Date();
    const created = await prisma.eLibrary.create({
      data: {
        thesisId: null,
        title: input.title,
        authorName: input.authorName,
        adviserName: input.adviserName,
        programId: input.programId,
        academicYear: input.academicYear,
        defenseYear: input.defenseYear,
        abstract: input.abstract,
        keywords: input.keywords,
        instrumentTitle: input.instrumentTitle,
        instrumentType: input.instrumentType,
        fullPaperPath: input.fullPaperPath ?? null,
        respondentDataPath: input.respondentDataPath ?? null,
        manuscriptStorageKey: input.manuscriptMeta?.storageKey ?? null,
        manuscriptFilename: input.manuscriptMeta?.filename ?? null,
        manuscriptMimeType: input.manuscriptMeta?.mimeType ?? null,
        manuscriptSizeBytes: input.manuscriptMeta?.sizeBytes ?? null,
        instrumentStorageKey: input.instrumentMeta?.storageKey ?? null,
        instrumentFilename: input.instrumentMeta?.filename ?? null,
        instrumentMimeType: input.instrumentMeta?.mimeType ?? null,
        instrumentSizeBytes: input.instrumentMeta?.sizeBytes ?? null,
        certificationStorageKey: input.certificationMeta?.storageKey ?? null,
        certificationFilename: input.certificationMeta?.filename ?? null,
        certificationMimeType: input.certificationMeta?.mimeType ?? null,
        certificationSizeBytes: input.certificationMeta?.sizeBytes ?? null,
        respondentDataStorageKey: input.respondentDataMeta?.storageKey ?? null,
        respondentDataFilename: input.respondentDataMeta?.filename ?? null,
        respondentDataMimeType: input.respondentDataMeta?.mimeType ?? null,
        respondentDataSizeBytes: input.respondentDataMeta?.sizeBytes ?? null,
        isPublic: input.publishImmediately,
        publishedAt: input.publishImmediately ? now : null,
        approvedById: input.publishImmediately ? input.adminId : null,
        reviewStatus: input.publishImmediately
          ? RepositoryReviewStatus.PUBLISHED
          : RepositoryReviewStatus.APPROVED_PRIVATE,
        reviewedById: input.adminId,
        reviewedAt: now,
      },
      select: ADMIN_SELECT,
    });
    return created;
  }

  /**
   * Admin updates metadata and optionally attaches/replaces archival artifacts.
   */
  async updateMetadata(
    id: string,
    data: AdminUpdateEntryInput,
  ): Promise<AdminEntryRow | null> {
    await prisma.eLibrary.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.authorName !== undefined ? { authorName: data.authorName } : {}),
        ...(data.adviserName !== undefined
          ? { adviserName: data.adviserName }
          : {}),
        ...(data.programId !== undefined ? { programId: data.programId } : {}),
        ...(data.academicYear !== undefined
          ? { academicYear: data.academicYear }
          : {}),
        ...(data.defenseYear !== undefined
          ? { defenseYear: data.defenseYear }
          : {}),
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
      },
    });
    return this.findAdminById(id);
  }
}
