import { PlagiarismCheckStatus, Prisma } from "@prisma/client";
import prisma from "../config/database";

export type AdminStrikeQueueFilter =
  | "ALL"
  | "ABOVE_THRESHOLD"
  | "PROCESSING"
  | "CLEARED"
  | "RECHECK_GRANTED";

const THESIS_PLAGIARISM_INCLUDE = {
  student: {
    select: {
      id: true,
      studentNumber: true,
      userId: true,
      programId: true,
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
      program: {
        select: {
          id: true,
          programCode: true,
          programName: true,
          programType: true,
        },
      },
      adviserAssignments: {
        where: { isActive: true },
        include: {
          adviser: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
      },
    },
  },
  thesisTitles: {
    where: { isSelected: true },
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: { titleText: true },
  },
  thesisDocuments: {
    where: { docType: "FINAL_MANUSCRIPT" as const },
    orderBy: { uploadedAt: "desc" as const },
    take: 10,
  },
  plagiarismResults: {
    orderBy: { submittedAt: "desc" as const },
    include: {
      thesisDocument: {
        select: {
          id: true,
          originalFilename: true,
          manuscriptTitle: true,
          uploadedAt: true,
          isCurrent: true,
          checksum: true,
        },
      },
      submittedBy: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          role: true,
        },
      },
    },
  },
} satisfies Prisma.ThesisRecordInclude;

export type ThesisWithPlagiarismContext = Prisma.ThesisRecordGetPayload<{
  include: typeof THESIS_PLAGIARISM_INCLUDE;
}>;

export class PlagiarismRepository {
  async findStudentByUserId(userId: string) {
    return prisma.student.findUnique({
      where: { userId },
      select: { id: true, userId: true, studentNumber: true },
    });
  }

  async findActiveThesisByStudentId(
    studentId: string,
  ): Promise<ThesisWithPlagiarismContext | null> {
    return prisma.thesisRecord.findFirst({
      where: { studentId },
      orderBy: { createdAt: "desc" },
      include: THESIS_PLAGIARISM_INCLUDE,
    });
  }

  async findThesisById(
    thesisId: string,
  ): Promise<ThesisWithPlagiarismContext | null> {
    return prisma.thesisRecord.findUnique({
      where: { id: thesisId },
      include: THESIS_PLAGIARISM_INCLUDE,
    });
  }

  async isProposalStageComplete(thesisId: string): Promise<boolean> {
    const proposalConclusion = await prisma.defenseConclusion.findFirst({
      where: {
        thesisId,
        outcome: "PASSED",
        schedule: { defenseType: "PROPOSAL_DEFENSE" },
      },
      orderBy: { concludedAt: "desc" },
      select: { scheduleId: true },
    });
    if (!proposalConclusion?.scheduleId) return false;

    const finalizedRapCount = await prisma.rapReport.count({
      where: {
        scheduleId: proposalConclusion.scheduleId,
        defenseType: "PROPOSAL_DEFENSE",
        status: "FINALIZED",
      },
    });
    return finalizedRapCount > 0;
  }

  async findActiveInFlightResult(thesisId: string) {
    return prisma.plagiarismResult.findFirst({
      where: {
        thesisId,
        status: { in: [PlagiarismCheckStatus.SUBMITTED, PlagiarismCheckStatus.PROCESSING] },
      },
      orderBy: { submittedAt: "desc" },
    });
  }

  async countCompletedResults(thesisId: string): Promise<number> {
    return prisma.plagiarismResult.count({
      where: {
        thesisId,
        status: PlagiarismCheckStatus.COMPLETED,
      },
    });
  }

  async findDuplicateChecksumResult(thesisId: string, checksum: string) {
    return prisma.plagiarismResult.findFirst({
      where: {
        thesisId,
        documentChecksumSha256: checksum,
        status: {
          in: [
            PlagiarismCheckStatus.SUBMITTED,
            PlagiarismCheckStatus.PROCESSING,
            PlagiarismCheckStatus.COMPLETED,
          ],
        },
      },
      orderBy: { submittedAt: "desc" },
    });
  }

  async findResultById(id: string) {
    return prisma.plagiarismResult.findUnique({
      where: { id },
    });
  }

  async findResultByExternalDocumentId(externalDocumentId: string) {
    return prisma.plagiarismResult.findFirst({
      where: { externalDocumentId },
      orderBy: { submittedAt: "desc" },
    });
  }

  async createResult(data: Prisma.PlagiarismResultUncheckedCreateInput) {
    return prisma.plagiarismResult.create({ data });
  }

  async updateResult(
    id: string,
    data: Prisma.PlagiarismResultUncheckedUpdateInput,
  ) {
    return prisma.plagiarismResult.update({
      where: { id },
      data,
    });
  }

  async incrementAllowedChecks(thesisId: string) {
    return prisma.thesisRecord.update({
      where: { id: thesisId },
      data: {
        strikeAllowedChecks: { increment: 1 },
      },
      select: {
        id: true,
        strikeAllowedChecks: true,
      },
    });
  }

  async listAdminQueue(params: {
    page: number;
    pageSize: number;
    filter: AdminStrikeQueueFilter;
    search?: string;
  }) {
    const search = params.search?.trim();

    const where: Prisma.ThesisRecordWhereInput = {
      OR: [
        { plagiarismResults: { some: {} } },
        { thesisDocuments: { some: { docType: "FINAL_MANUSCRIPT" } } },
        { strikeAllowedChecks: { gt: 1 } },
      ],
    };

    if (search) {
      where.AND = [
        {
          OR: [
            { thesisTitles: { some: { titleText: { contains: search } } } },
            { thesisDocuments: { some: { manuscriptTitle: { contains: search } } } },
            { student: { studentNumber: { contains: search } } },
            { student: { user: { firstName: { contains: search } } } },
            { student: { user: { lastName: { contains: search } } } },
            { student: { program: { programCode: { contains: search } } } },
            { student: { program: { programName: { contains: search } } } },
          ],
        },
      ];
    }

    const records: ThesisWithPlagiarismContext[] = await prisma.thesisRecord.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: THESIS_PLAGIARISM_INCLUDE,
    });

    const summary = {
      total: records.length,
      cleared: 0,
      aboveThreshold: 0,
      processing: 0,
      recheckGranted: 0,
    };

    const classified = records.map((thesis) => {
      const currentFinal =
        thesis.thesisDocuments.find((d) => d.isCurrent) ??
        thesis.thesisDocuments[0] ??
        null;
      const latest = thesis.plagiarismResults[0] ?? null;
      const completedCount = thesis.plagiarismResults.filter(
        (r) => r.status === PlagiarismCheckStatus.COMPLETED,
      ).length;

      const isProcessing =
        latest?.status === PlagiarismCheckStatus.SUBMITTED ||
        latest?.status === PlagiarismCheckStatus.PROCESSING;

      const isClearedCurrent =
        !!latest &&
        latest.status === PlagiarismCheckStatus.COMPLETED &&
        latest.isEligible &&
        (!currentFinal ||
          !latest.thesisDocumentId ||
          latest.thesisDocumentId === currentFinal.id);

      const isAboveThreshold =
        !!latest &&
        latest.status === PlagiarismCheckStatus.COMPLETED &&
        !latest.isEligible;

      if (isClearedCurrent) summary.cleared += 1;
      if (isAboveThreshold) summary.aboveThreshold += 1;
      if (isProcessing) summary.processing += 1;
      if (thesis.strikeAllowedChecks > 1) summary.recheckGranted += 1;

      return {
        thesis,
        currentFinal,
        latest,
        completedCount,
        isProcessing,
        isClearedCurrent,
        isAboveThreshold,
      };
    });

    const filtered = classified.filter((row) => {
      switch (params.filter) {
        case "ABOVE_THRESHOLD":
          return row.isAboveThreshold;
        case "PROCESSING":
          return row.isProcessing;
        case "CLEARED":
          return row.isClearedCurrent;
        case "RECHECK_GRANTED":
          return row.thesis.strikeAllowedChecks > 1;
        default:
          return true;
      }
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / params.pageSize));
    const safePage = Math.min(Math.max(1, params.page), totalPages);
    const start = (safePage - 1) * params.pageSize;
    const items = filtered.slice(start, start + params.pageSize);

    return {
      items,
      summary,
      pagination: {
        page: safePage,
        pageSize: params.pageSize,
        total,
        totalPages,
      },
    };
  }
}
