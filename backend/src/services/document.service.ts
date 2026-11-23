// backend/src/services/document.service.ts
import prisma from "../config/database";
import { AppError } from "../utils/AppError";
import { storageService } from "../storage";
import { isAuthoritativePriorProposalManuscript } from "./proposal-adviser-review.rules";
import { canReadHistoricalBoundManuscript } from "./defense-history.rules";
import { canActiveAdviserAccessAcademicThesisDocument } from "./adviser-document.rules";

interface ModelConfig {
    prismaModel: string;
    fileField: string;
    include?: Record<string, any>;
    getOwnerId: (record: any) => string | null;
    getExtraAuthCheck?: (
        record: any,
        userId: string,
        userRole: string
    ) => boolean | Promise<boolean>;
}

async function canUserAccessMemoRecord(
    memo: {
        createdById?: string | null;
        targetAudience?: string | null;
        programId?: string | null;
        isPublic?: boolean;
        isArchived?: boolean;
    } | null | undefined,
    userId: string,
    userRole: string,
): Promise<boolean> {
    if (!memo) return false;
    if (userRole === "ADMIN" || memo.createdById === userId) return true;
    if (memo.isArchived) return false;
    if (memo.isPublic) return true;

    if (memo.targetAudience === "ALL") {
        return userRole === "STUDENT" || userRole === "FACULTY" || userRole === "PANELIST";
    }
    if (memo.targetAudience === "PANELISTS") {
        return userRole === "FACULTY" || userRole === "PANELIST";
    }
    if (memo.targetAudience === "STUDENTS") {
        if (userRole !== "STUDENT") return false;
        const student = await prisma.student.findUnique({
            where: { userId },
            select: { admissionStatus: true },
        });
        return student?.admissionStatus === "ENROLLED";
    }
    if (memo.targetAudience === "PROGRAM") {
        if (userRole !== "STUDENT" || !memo.programId) return false;
        const student = await prisma.student.findUnique({
            where: { userId },
            select: { programId: true, admissionStatus: true },
        });
        return (
            student?.admissionStatus === "ENROLLED" &&
            student.programId === memo.programId
        );
    }
    return false;
}

/**
 * CP6-FIX1: resolve effective stage for thesis documents.
 * Explicit defenseStage wins. Legacy null stage may be inferred only for
 * known academic manuscript types; otherwise null (fail closed for Panelists).
 */
export function resolveThesisDocumentStage(input: {
  docType?: string | null;
  defenseStage?: string | null;
}): "TITLE" | "PROPOSAL" | "FINAL" | null {
  if (input.defenseStage === "TITLE" || input.defenseStage === "PROPOSAL" || input.defenseStage === "FINAL") {
    return input.defenseStage;
  }
  // Legacy unscoped academic manuscripts only.
  if (input.docType === "TITLE_PROPOSAL") return "TITLE";
  if (input.docType === "PROPOSAL_CHAPTERS") return "PROPOSAL";
  if (input.docType === "FINAL_MANUSCRIPT") return "FINAL";
  return null;
}

const STAGE_TO_DEFENSE_TYPE: Record<string, string> = {
  TITLE: "TITLE_DEFENSE",
  PROPOSAL: "PROPOSAL_DEFENSE",
  FINAL: "FINAL_DEFENSE",
};

/**
 * UIUX-3B FIX-1: only research-paper documents may be granted to a Panelist
 * through the stage-assignment path. Evidence/administrative rows (COR, RECEIPT,
 * INSTRUMENTS, RESPONDENT_DATA, PLAGIARISM_REPORT) are frequently persisted with
 * an explicit `defenseStage`; an explicit stage must never widen Panelist access
 * beyond the authorized manuscripts.
 *
 * ADV-5: active Advisers receive only the academic manuscript/package allow-list
 * through their separate path. Non-manuscript thesis evidence is never granted
 * merely because the caller is the current Adviser.
 */
const PANELIST_STAGE_DOC_TYPES = new Set([
  "TITLE_PROPOSAL",
  "PROPOSAL_CHAPTERS",
  "FINAL_MANUSCRIPT",
]);

/**
 * CP6-FIX1: stage-aware thesis document access for Panelists.
 * Stage-scoped or safely inferred stage docs require a matching defense-type
 * assignment. Ambiguous unscoped docs fail closed. Active advisers allowed.
 *
 * CP8 narrow exception: a Final Defense participant may access only the
 * exact authoritative prior Proposal manuscript (ISSUED Proposal certification
 * reviewedDocumentId) — never arbitrary Proposal revisions.
 */
export function canPanelistAccessThesisDocument(
  record: {
    id?: string;
    /** ThesisDocument.thesisId — required for full certified-manuscript validation. */
    thesisId?: string;
    defenseStage?: string | null;
    docType?: string | null;
    thesis?: {
      id?: string;
      student?: {
        adviserAssignments?: Array<{ adviserId: string }>;
      } | null;
      adviserCertifications?: Array<{
        defenseStage: string;
        status: string;
        reviewedDocumentId?: string | null;
      }> | null;
      defenseSchedules?: Array<{
        id?: string;
        defenseType?: string;
        /** CDW-2: the exact document bound to this attempt, when set. */
        manuscriptDocumentId?: string | null;
        defenseDate?: Date | string | null;
        createdAt?: Date | string | null;
        /** Formal attempt outcome (DefenseConclusion) — drives the history context. */
        conclusion?: { outcome?: string } | null;
        panelAssignments?: Array<{ userId: string }>;
      }> | null;
    } | null;
  },
  userId: string,
): boolean {
  const activeAdviserIds: string[] =
    record.thesis?.student?.adviserAssignments?.map((a) => a.adviserId) ?? [];
  // ADV-5: narrow active-Adviser access to valid academic research documents
  // only. COR/RECEIPT/INSTRUMENTS/RESPONDENT_DATA/PLAGIARISM_REPORT and malformed
  // type/stage identities never pass through this path.
  if (
    canActiveAdviserAccessAcademicThesisDocument({
      userId,
      activeAdviserIds,
      docType: record.docType,
      defenseStage: record.defenseStage,
    })
  ) {
    return true;
  }

  const schedules = record.thesis?.defenseSchedules ?? [];
  const documentId = typeof record.id === "string" && record.id.length > 0 ? record.id : null;
  const effectiveStage = resolveThesisDocumentStage({
    docType: record.docType,
    defenseStage: record.defenseStage,
  });

  // Exact documents bound to a formally PASSED Proposal attempt. This is the
  // attempt-aware authority for the Final → prior-Proposal exception (NOT today's
  // certification, which can drift to a later revision).
  const passedProposalBoundIds = new Set<string>();
  for (const ds of schedules) {
    if (
      ds.defenseType === "PROPOSAL_DEFENSE" &&
      String(ds.conclusion?.outcome ?? "") === "PASSED" &&
      typeof ds.manuscriptDocumentId === "string" &&
      ds.manuscriptDocumentId.length > 0
    ) {
      passedProposalBoundIds.add(ds.manuscriptDocumentId);
    }
  }

  // CDW-6 generalized historical context: a CURRENT committee member may read
  // the EXACT manuscript bound to a relevant concluded prior attempt of the same
  // thesis (same-stage re-defense, passed previous stage, or older history). This
  // replaces the former narrow Final→Proposal exception and is the ONE shared
  // rule; it verifies the exact attempt binding, the document stage/type, and the
  // caller's CURRENT assignment (never the historical assignment).
  if (
    documentId &&
    canReadHistoricalBoundManuscript({
      documentId,
      documentStage: effectiveStage,
      documentDocType: record.docType ?? null,
      schedules: schedules.map((ds) => ({
        id: String(ds.id ?? ""),
        defenseType: String(ds.defenseType ?? ""),
        manuscriptDocumentId: ds.manuscriptDocumentId ?? null,
        defenseDate: ds.defenseDate ?? null,
        createdAt: ds.createdAt ?? null,
        conclusion: ds.conclusion ?? null,
        panelAssignments: ds.panelAssignments ?? [],
      })),
      userId,
    })
  ) {
    return true;
  }

  // CDW-2 correction: once a document is bound to a defense attempt, only that
  // attempt's assigned committee (plus owner/admin) may access it. This keeps a
  // historical attempt's exact manuscript reachable by its own committee while
  // denying unrelated schedules/users.
  if (documentId && schedules.some((ds) => ds.manuscriptDocumentId === documentId)) {
    return schedules.some(
      (ds) =>
        ds.manuscriptDocumentId === documentId &&
        ds.panelAssignments?.some((pa) => pa.userId === userId),
    );
  }

  // Ambiguous legacy unscoped document → fail closed for Panelists.
  if (!effectiveStage) return false;

  const requiredType = STAGE_TO_DEFENSE_TYPE[effectiveStage];
  const isPanelistStageDocType = PANELIST_STAGE_DOC_TYPES.has(
    String(record.docType ?? ""),
  );
  const hasMatchingStageAssignment =
    isPanelistStageDocType &&
    schedules.some(
      (ds) =>
        ds.defenseType === requiredType &&
        ds.panelAssignments?.some((pa) => pa.userId === userId),
    );
  if (hasMatchingStageAssignment) return true;

  // CP8-FIX1: Final Defense participant → full certified prior Proposal manuscript only
  // (ISSUED cert + reviewedDocumentId + same thesis + PROPOSAL_CHAPTERS + stage PROPOSAL).
  if (effectiveStage === "PROPOSAL") {
    const isFinalParticipant = schedules.some(
      (ds) =>
        ds.defenseType === "FINAL_DEFENSE" &&
        ds.panelAssignments?.some((pa) => pa.userId === userId),
    );
    if (!isFinalParticipant) return false;

    // When a PASSED Proposal attempt carries an exact binding, that binding is the
    // ONLY authority for prior-Proposal context — never fall back to today's
    // certification (which may point at a different/later revision).
    if (passedProposalBoundIds.size > 0) return false;

    const proposalCert = (record.thesis?.adviserCertifications ?? []).find(
      (c) =>
        c.defenseStage === "PROPOSAL_DEFENSE" && c.status === "ISSUED",
    );
    // Full identity: doc.thesisId must match the thesis that owns the cert.
    const docThesisId = record.thesisId ?? null;
    const certThesisId = record.thesis?.id ?? null;
    if (!docThesisId || !certThesisId || !record.id) return false;
    return isAuthoritativePriorProposalManuscript(
      {
        id: record.id,
        thesisId: docThesisId,
        docType: record.docType ?? "",
        defenseStage: record.defenseStage ?? null,
      },
      proposalCert ?? null,
      certThesisId,
    );
  }

  return false;
}

const MODEL_REGISTRY: Record<string, ModelConfig> = {
    "cor-upload": {
        prismaModel: "corUpload",
        fileField: "filePath",
        include: { student: { include: { user: true } } },
        getOwnerId: (r) => r.student?.user?.id ?? null,
    },
    "thesis-document": {
        prismaModel: "thesisDocument",
        fileField: "filePath",
        include: {
            thesis: {
                include: {
                    student: {
                        include: {
                            user: true,
                            adviserAssignments: {
                                where: { isActive: true },
                                select: { adviserId: true },
                            },
                        },
                    },
                    adviserCertifications: {
                        where: { status: "ISSUED" },
                        select: {
                            defenseStage: true,
                            status: true,
                            reviewedDocumentId: true,
                        },
                    },
                    defenseSchedules: {
                        include: {
                            panelAssignments: { where: { isActive: true } },
                            conclusion: { select: { outcome: true } },
                        },
                    },
                },
            },
        },
        getOwnerId: (r) => r.thesis?.student?.user?.id ?? null,
        getExtraAuthCheck: (record, userId, userRole) => {
            if (userRole !== "FACULTY" && userRole !== "PANELIST") return false;
            return canPanelistAccessThesisDocument(record, userId);
        },
    },
    "rap-report": {
        prismaModel: "rapReport",
        fileField: "filePath",
        include: {},
        getOwnerId: () => null,
    },
    "student-requirement": {
        prismaModel: "studentRequirement",
        fileField: "filePath",
        include: { student: { include: { user: true } } },
        getOwnerId: (r) => r.student?.userId ?? null,
    },
    "plagiarism-result": {
        prismaModel: "plagiarismResult",
        fileField: "filePath",
        include: {
            thesis: {
                include: {
                    student: {
                        include: {
                            user: true,
                            adviserAssignments: {
                                where: { isActive: true },
                                select: { adviserId: true },
                            },
                        },
                    },
                },
            },
        },
        getOwnerId: (r) => r.thesis?.student?.user?.id ?? null,
        getExtraAuthCheck: (record, userId, userRole) => {
            if (userRole === "FACULTY" || userRole === "PANELIST") {
                const assignments = record.thesis?.student?.adviserAssignments ?? [];
                return assignments.some((a: any) => a.adviserId === userId);
            }
            return false;
        },
    },
    "plagiarism-ai-report": {
        prismaModel: "plagiarismResult",
        fileField: "aiReportFilePath",
        include: {
            thesis: {
                include: {
                    student: {
                        include: {
                            user: true,
                            adviserAssignments: {
                                where: { isActive: true },
                                select: { adviserId: true },
                            },
                        },
                    },
                },
            },
        },
        getOwnerId: (r) => r.thesis?.student?.user?.id ?? null,
        getExtraAuthCheck: (record, userId, userRole) => {
            if (userRole === "FACULTY" || userRole === "PANELIST") {
                const assignments = record.thesis?.student?.adviserAssignments ?? [];
                return assignments.some((a: any) => a.adviserId === userId);
            }
            return false;
        },
    },
    "memo": {
        prismaModel: "memo",
        fileField: "attachmentUrl",
        include: {},
        getOwnerId: (r) => r.createdById ?? null,
        getExtraAuthCheck: (record, userId, userRole) =>
            canUserAccessMemoRecord(record, userId, userRole),
    },
    "memo-attachment": {
        prismaModel: "memoAttachment",
        fileField: "storageKey",
        include: {
            memo: {
                select: {
                    createdById: true,
                    targetAudience: true,
                    programId: true,
                    isPublic: true,
                    isArchived: true,
                },
            },
        },
        getOwnerId: (r) => r.memo?.createdById ?? null,
        getExtraAuthCheck: (record, userId, userRole) =>
            canUserAccessMemoRecord(record.memo, userId, userRole),
    },
    "elibrary-manuscript": {
        prismaModel: "eLibrary",
        fileField: "fullPaperPath",
        include: {
            thesis: {
                include: {
                    student: {
                        include: { user: true },
                    },
                },
            },
        },
        getOwnerId: (r) => r.thesis?.student?.user?.id ?? null,
        getExtraAuthCheck: (record, _userId, userRole) => {
            // Any active authenticated student, faculty/panelist, or admin can stream a published manuscript
            if (
                record.isPublic &&
                (userRole === "STUDENT" ||
                    userRole === "FACULTY" ||
                    userRole === "PANELIST" ||
                    userRole === "ADMIN")
            ) {
                return true;
            }
            return false;
        },
    },
    "elibrary-instrument": {
        prismaModel: "eLibrary",
        fileField: "instrumentStorageKey",
        include: {
            thesis: {
                include: {
                    student: {
                        include: { user: true },
                    },
                },
            },
        },
        getOwnerId: (r) => r.thesis?.student?.user?.id ?? null,
        getExtraAuthCheck: (record, _userId, userRole) => {
            // Same institutional sign-in policy as approved manuscripts:
            // published research instruments are accessible to signed-in EARIST members.
            if (
                record.isPublic &&
                (userRole === "STUDENT" ||
                    userRole === "FACULTY" ||
                    userRole === "PANELIST" ||
                    userRole === "ADMIN")
            ) {
                return true;
            }
            return false;
        },
    },
    "elibrary-certification": {
        prismaModel: "eLibrary",
        fileField: "certificationStorageKey",
        include: {
            thesis: {
                include: {
                    student: {
                        include: { user: true },
                    },
                },
            },
        },
        getOwnerId: (r) => r.thesis?.student?.user?.id ?? null,
        // STRICT INTERNAL VERIFICATION ONLY: Owner or Admin only
        getExtraAuthCheck: () => false,
    },
    "elibrary-respondent-data": {
        prismaModel: "eLibrary",
        fileField: "respondentDataPath",
        include: {
            thesis: {
                include: {
                    student: {
                        include: { user: true },
                    },
                },
            },
        },
        getOwnerId: (r) => r.thesis?.student?.user?.id ?? null,
        // STRICT PRIVACY (RA 10173): only owner or Admin can stream raw respondent datasets
        getExtraAuthCheck: () => false,
    },
};

export class DocumentService {
    async resolveDocument(
        modelType: string,
        id: string,
        userId: string,
        userRole: string
    ): Promise<{ filePath: string; mimeType: string; originalFilename: string }> {
        const config = MODEL_REGISTRY[modelType];
        if (!config) {
            throw new AppError("Unknown document type", 400);
        }

        // Verify the requesting user is active (not dismissed/graduated)
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { role: true, isActive: true },
        });
        if (!user || user.isActive === false) {
            throw new AppError("Account is not active", 403);
        }

        // Fetch record using raw prisma query to support dynamic model access
        const record = await (prisma as any)[config.prismaModel].findUnique({
            where: { id },
            include: config.include,
        });

        if (!record) {
            throw new AppError("Document not found", 404);
        }

        // Permission check: owner or authorized role
        const isOwner = config.getOwnerId(record) === userId;
        const isAdmin = userRole === "ADMIN";
        const hasExtraAuth = await Promise.resolve(
            config.getExtraAuthCheck?.(record, userId, userRole) ?? false,
        );

        if (!isOwner && !isAdmin && !hasExtraAuth) {
            // Log unauthorized access attempt
            await prisma.auditLog.create({
                data: {
                    actorId: userId,
                    actionType: "DOCUMENT_ACCESS_DENIED",
                    targetTable: config.prismaModel,
                    targetId: id,
                    description: `Unauthorized document access attempt by ${userRole}`,
                },
            }).catch(() => {}); // Best-effort — do not fail the request over logging
            throw new AppError("Not authorized to view this document", 403);
        }

        // Resolve the file through the storage abstraction: modern storage key
        // first, legacy `filePath` fallback. Path containment + symlink safety
        // are centralized in the local provider.
        const effectiveStorageKey =
            modelType === "plagiarism-ai-report"
                ? (record as any).aiReportStorageKey ?? null
                : modelType === "plagiarism-result"
                  ? (record as any).reportStorageKey ?? (record as any).storageKey ?? null
                  : modelType === "elibrary-manuscript"
                    ? (record as any).manuscriptStorageKey ?? null
                    : modelType === "elibrary-instrument"
                      ? (record as any).instrumentStorageKey ?? null
                      : modelType === "elibrary-certification"
                        ? (record as any).certificationStorageKey ?? null
                        : modelType === "elibrary-respondent-data"
                          ? (record as any).respondentDataStorageKey ?? null
                          : (record as any).storageKey ?? null;

        const resolvedPath = await storageService.resolveReadPath({
            storageKey: effectiveStorageKey,
            filePath:
                modelType === "elibrary-instrument" ||
                modelType === "elibrary-certification"
                    ? null
                    : (record[config.fileField] ?? null),
        });

        // Prefer stored verified MIME/original filename; fall back for legacy.
        const mimeRecord =
            modelType === "plagiarism-result" && (record as any).reportMimeType
                ? { ...record, verifiedMimeType: (record as any).reportMimeType }
                : modelType === "plagiarism-ai-report"
                  ? { ...record, verifiedMimeType: "application/pdf" }
                  : modelType === "elibrary-manuscript"
                    ? {
                          ...record,
                          verifiedMimeType: (record as any).manuscriptMimeType ?? "application/pdf",
                          originalFilename: (record as any).manuscriptFilename ?? null,
                      }
                    : modelType === "elibrary-instrument"
                      ? {
                            ...record,
                            verifiedMimeType: (record as any).instrumentMimeType ?? null,
                            originalFilename: (record as any).instrumentFilename ?? null,
                        }
                      : modelType === "elibrary-certification"
                        ? {
                              ...record,
                              verifiedMimeType: (record as any).certificationMimeType ?? "application/pdf",
                              originalFilename: (record as any).certificationFilename ?? null,
                          }
                        : modelType === "elibrary-respondent-data"
                          ? {
                                ...record,
                                verifiedMimeType: (record as any).respondentDataMimeType ?? null,
                                originalFilename: (record as any).respondentDataFilename ?? null,
                            }
                          : record;
        const mimeType = storageService.pickMimeType(mimeRecord, resolvedPath);
        const originalFilename =
            modelType === "plagiarism-result"
                ? `strike-similarity-report-${id}.${mimeType.includes("html") ? "html" : "pdf"}`
                : modelType === "plagiarism-ai-report"
                  ? `strike-ai-report-${id}.pdf`
                  : storageService.pickOriginalFilename(mimeRecord, resolvedPath);

        // Log successful document view (best-effort)
        await prisma.auditLog.create({
            data: {
                actorId: userId,
                actionType: "DOCUMENT_VIEW",
                targetTable: config.prismaModel,
                targetId: id,
                description: `Document viewed: ${originalFilename}`,
            },
        }).catch(() => {});

        return { filePath: resolvedPath, mimeType, originalFilename };
    }
}
