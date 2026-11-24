/**
 * Standalone Capstone Defense Demo Seeder for EARIST GS-IS.
 *
 * Usage:
 *   Additive / idempotent (safe alongside dev QA fixtures):
 *     cd backend && npx ts-node --transpile-only prisma/seed-defense.ts
 *
 *   Clean defense-ready reset (wipes old QA accounts/workflows while preserving
 *   admin@earist.edu.ph, 16 programs, curricula, 73 OLSAT+Essay questions &
 *   published exam revisions, email templates, and official landing memos):
 *     cd backend && npx ts-node --transpile-only prisma/seed-defense.ts --fresh
 *
 * Also auto-generates:
 *   docs/defense/GSIS_Defense_Accounts_Playbook.pdf
 */
import "dotenv/config";
import { createHash } from "crypto";
import fsp from "fs/promises";
import path from "path";
import bcrypt from "bcryptjs";
import type { Program, PrismaClient } from "@prisma/client";
import prisma from "../src/config/database";
import { reconcileAuthoritativeGraduatePrograms } from "../src/config/graduate-programs";
import {
  assignMissingStudentCurriculumVersions,
  reconcileAuthoritativeCurricula,
} from "../src/config/earist-curriculum-catalog";
import { reconcileOfficialLandingAnnouncements } from "../src/config/official-announcements.seed";
import {
  EMAIL_TEMPLATE_REGISTRY,
  RETIRED_EMAIL_TEMPLATE_KEYS,
} from "../src/config/email-templates.registry";
import { PRIVATE_UPLOAD_ROOT, STORAGE_CONFIG } from "../src/utils/file.utils";
import { CorExtractionService } from "../src/extraction/cor-extraction.service";
import { OfficialDefenseRecordService } from "../src/services/official-defense-record.service";
import {
  ADVISER_REQUEST_CONTRACT,
  adviserRequestEvidenceHash,
  type SignedAdviserRequestState,
} from "../src/services/adviser-request-signed-state";
import { finalizedAdviserRequestSnapshot } from "../src/services/adviser-request-record.service";
import {
  buildRapSigningSnapshot,
  hashRapSnapshot,
} from "../src/services/rap-snapshot.rules";
import { manilaCalendarDate } from "../src/services/exam-schedule-time";
import {
  ensureSyntheticPdf,
  getSyntheticSignatureDataUrl,
  type SyntheticPdfArtifact,
} from "./seed-pdf-helper";
import {
  DEFENSE_ADMIN_ACCOUNTS,
  DEFENSE_APPLICANT_ACCOUNTS,
  DEFENSE_DEFAULT_PASSWORD,
  DEFENSE_FACULTY_ACCOUNTS,
  DEFENSE_REFERENCE_PATHS,
  DEFENSE_STUDENT_ACCOUNTS,
  PUBLISHED_REPOSITORY_SEEDS,
} from "./defense-seed-catalog";
import { generateDefenseAccountsPlaybookPdf } from "./generate-defense-accounts-pdf";

type Prisma = PrismaClient;

const USER_SAFE_SELECT = {
  id: true,
  email: true,
  title: true,
  firstName: true,
  lastName: true,
  role: true,
} as const;

interface SafeUserRow {
  id: string;
  email: string;
  title: string | null;
  firstName: string;
  lastName: string;
  role: string;
}

const OFFICIAL_ESSAY_PROMPT = [
  "Discuss the following comprehensively:",
  "",
  "1. Reasons in pursuing graduate studies?",
  "2. Reasons in choosing your field of specialization?",
  "3. Explain the phrase: “Your philosophy of education is your window to the world and the compass in life.”",
  "4. Why is teaching a vocation, mission, and profession?",
].join("\n");

function utcDateFromIsoDate(isoYmd: string): Date {
  return new Date(`${isoYmd}T00:00:00.000Z`);
}

function futureUtcDate(daysFromToday: number): Date {
  const now = new Date();
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + daysFromToday,
    ),
  );
}

function utcTime(hour: number, minute = 0): Date {
  return new Date(
    `1970-01-01T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000Z`,
  );
}

function resolveProgram(
  programs: Program[],
  lookup: { code: string; majorContains?: string },
): Program {
  const exact = programs.find((p) => {
    const codeMatch =
      (p.programCode ?? "").toLowerCase() === lookup.code.toLowerCase();
    if (!codeMatch) return false;
    if (!lookup.majorContains) return true;
    return (p.majorName ?? p.programName)
      .toLowerCase()
      .includes(lookup.majorContains.toLowerCase());
  });
  if (exact) return exact;
  const fallback = programs.find((p) =>
    p.programName.toLowerCase().includes(lookup.code.toLowerCase()),
  );
  return fallback ?? programs[0];
}

function displayFullName(u: {
  title?: string | null;
  firstName: string;
  lastName: string;
}): string {
  return [u.title, u.firstName, u.lastName].filter(Boolean).join(" ").trim();
}

/**
 * Copies a real reference PDF (scanned COR or 91-page CAPSTONE-CH1-3.pdf)
 * into PRIVATE_UPLOAD_ROOT with full DL-1/DL-2 checksum & metadata.
 * Falls back cleanly to a synthetic PDF if the external path is unavailable.
 */
async function stageReferencePdf(opts: {
  sourcePath: string;
  namespace: "cor" | "manuscripts" | "evidence" | "repository";
  destFilename: string;
  originalFilename: string;
  fallbackMeta: {
    documentCategory: string;
    subjectName: string;
    identifierLabel: string;
    identifierValue: string;
    programName: string;
  };
}): Promise<SyntheticPdfArtifact> {
  try {
    const bytes = await fsp.readFile(opts.sourcePath);
    const checksum = createHash("sha256").update(bytes).digest("hex");
    const diskDir = path.join(PRIVATE_UPLOAD_ROOT, opts.namespace);
    await fsp.mkdir(diskDir, { recursive: true });
    const diskPath = path.join(diskDir, opts.destFilename);
    await fsp.writeFile(diskPath, bytes);
    return {
      filePath: diskPath,
      storageKey: `${opts.namespace}/${opts.destFilename}`,
      storageProvider: STORAGE_CONFIG.provider,
      originalFilename: opts.originalFilename,
      verifiedMimeType: "application/pdf",
      detectedMimeType: "application/pdf",
      sizeBytes: bytes.length,
      checksum,
      checksumAlgorithm: "sha256",
    };
  } catch (err) {
    console.warn(
      `[seed-defense] Reference file not found (${opts.sourcePath}); falling back to synthetic PDF:`,
      err instanceof Error ? err.message : err,
    );
    return ensureSyntheticPdf({
      namespace: opts.namespace === "repository" ? "manuscripts" : opts.namespace,
      filename: opts.destFilename,
      originalFilename: opts.originalFilename,
      documentCategory: opts.fallbackMeta.documentCategory,
      subjectName: opts.fallbackMeta.subjectName,
      identifierLabel: opts.fallbackMeta.identifierLabel,
      identifierValue: opts.fallbackMeta.identifierValue,
      programName: opts.fallbackMeta.programName,
      details: [{ label: "Fallback Source", value: path.basename(opts.sourcePath) }],
    });
  }
}

/**
 * Removes stale defense-* and seed-* physical files from managed subfolders
 * during --fresh reset while NEVER touching exam-media/ or unrelated folders.
 */
async function cleanupManagedSeedFiles(prefixes: string[]) {
  const subdirs = ["cor", "manuscripts", "evidence", "repository", "plagiarism-reports"];
  for (const sub of subdirs) {
    const dir = path.join(PRIVATE_UPLOAD_ROOT, sub);
    try {
      const entries = await fsp.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        if (prefixes.some((p) => entry.name.startsWith(p))) {
          await fsp.unlink(path.join(dir, entry.name)).catch(() => undefined);
        }
      }
    } catch {
      // Directory may not exist yet
    }
  }
}

/**
 * FK-safe cleanup of ALL non-admin workflow data & old QA accounts (--fresh).
 * Preserves: admin@earist.edu.ph, 16 Programs, Curricula, all 73 ExamQuestions +
 * ExamContentRevisions + ExamMedia, EmailTemplates, official landing Memos,
 * SystemSettings, and InstitutionalOfficialTerms.
 */
async function wipeWorkflowDataFresh(db: Prisma) {
  console.log("[--fresh] Wiping non-admin accounts and workflow records (preserving master data & exam bank)...");

  await db.defenseAnnotationComment.deleteMany();
  await db.defenseAnnotation.deleteMany();
  await db.rapReportSignature.deleteMany();
  await db.rapReport.deleteMany();
  await db.oralExamScore.deleteMany();
  await db.oralExamSummary.deleteMany();
  await db.acknowledgementReceipt.deleteMany();
  await db.defenseConclusion.deleteMany();
  await db.panelAssignment.deleteMany();
  await db.adviserRequestOfficialRecord.deleteMany();
  await db.adviserRequestSignedState.deleteMany();
  await db.adviserRequest.deleteMany();
  await db.defenseSchedule.deleteMany();
  await db.researchVarSignature.deleteMany();
  await db.researchVariableForm.deleteMany();
  await db.manuscriptDistribution.deleteMany();
  await db.manuscriptSubmission.deleteMany();
  await db.plagiarismResult.deleteMany();
  await db.adviserCertification.deleteMany();
  await db.grammarianCertification.deleteMany();
  await db.statisticianCertification.deleteMany();
  await db.expertEvaluation.deleteMany();
  await db.expertEvaluationRequest.deleteMany();
  await db.eLibrary.deleteMany();
  await db.thesisTitle.deleteMany();
  await db.thesisDocument.deleteMany();
  await db.thesisRecord.updateMany({ data: { assignmentId: null } });
  await db.thesisRecord.deleteMany();
  await db.adviserAssignment.deleteMany();
  await db.corRecord.deleteMany();
  await db.corExtraction.deleteMany();
  await db.corUpload.deleteMany();
  await db.examResultDecision.deleteMany();
  await db.examScheduleAmendment.deleteMany();
  await db.applicantAnswer.deleteMany();
  await db.entranceExamScore.deleteMany();
  await db.entranceExamApplication.deleteMany();
  await db.examSlot.deleteMany();
  await db.compExamRecord.deleteMany();
  await db.studentCourseProgress.deleteMany();
  await db.studentRequirement.deleteMany();
  await db.studentFile.deleteMany();
  await db.studentCalendar.deleteMany();
  await db.residencyTracking.deleteMany();
  await db.notification.deleteMany();
  await db.emailLog.deleteMany();
  await db.passwordResetToken.deleteMany();
  await db.auditLog.deleteMany();
  await db.userSignature.deleteMany();
  await db.student.deleteMany();
  await db.panelist.deleteMany();
  await db.roleFeatureAccess.deleteMany();
  await db.user.updateMany({
    data: { customRoleId: null, createdById: null, updatedById: null },
  });
  await db.customRole.deleteMany();
  await db.user.deleteMany({
    where: { email: { not: "admin@earist.edu.ph" } },
  });

  await cleanupManagedSeedFiles(["defense-", "seed-"]);
  console.log("[--fresh] Clean wipe complete.");
}

/**
 * Resets workflow records owned ONLY by a specific student (used in additive
 * mode so re-running seed-defense.ts deterministically restores every defense
 * student's exact state without touching unrelated QA accounts).
 */
async function resetSingleStudentWorkflow(db: Prisma, studentId: string) {
  const theses = await db.thesisRecord.findMany({
    where: { studentId },
    select: { id: true },
  });
  const thesisIds = theses.map((t) => t.id);

  const reqs = await db.adviserRequest.findMany({
    where: { studentId },
    select: { id: true },
  });
  const reqIds = reqs.map((r) => r.id);
  if (reqIds.length > 0) {
    await db.adviserRequestOfficialRecord.deleteMany({
      where: { requestId: { in: reqIds } },
    });
    await db.adviserRequestSignedState.deleteMany({
      where: { requestId: { in: reqIds } },
    });
    await db.adviserRequest.deleteMany({ where: { id: { in: reqIds } } });
  }

  if (thesisIds.length > 0) {
    const schedules = await db.defenseSchedule.findMany({
      where: { thesisId: { in: thesisIds } },
      select: { id: true },
    });
    const schedIds = schedules.map((s) => s.id);
    if (schedIds.length > 0) {
      const anns = await db.defenseAnnotation.findMany({
        where: { scheduleId: { in: schedIds } },
        select: { id: true },
      });
      if (anns.length > 0) {
        await db.defenseAnnotationComment.deleteMany({
          where: { annotationId: { in: anns.map((a) => a.id) } },
        });
        await db.defenseAnnotation.deleteMany({
          where: { id: { in: anns.map((a) => a.id) } },
        });
      }
      const raps = await db.rapReport.findMany({
        where: { scheduleId: { in: schedIds } },
        select: { id: true },
      });
      if (raps.length > 0) {
        await db.rapReportSignature.deleteMany({
          where: { rapId: { in: raps.map((r) => r.id) } },
        });
        await db.rapReport.deleteMany({
          where: { id: { in: raps.map((r) => r.id) } },
        });
      }
      await db.oralExamScore.deleteMany({ where: { scheduleId: { in: schedIds } } });
      await db.oralExamSummary.deleteMany({ where: { scheduleId: { in: schedIds } } });
      await db.acknowledgementReceipt.deleteMany({
        where: { scheduleId: { in: schedIds } },
      });
      await db.defenseConclusion.deleteMany({
        where: { scheduleId: { in: schedIds } },
      });
      await db.panelAssignment.deleteMany({
        where: { scheduleId: { in: schedIds } },
      });
      await db.defenseSchedule.deleteMany({ where: { id: { in: schedIds } } });
    }

    const varForms = await db.researchVariableForm.findMany({
      where: { thesisId: { in: thesisIds } },
      select: { id: true },
    });
    if (varForms.length > 0) {
      await db.researchVarSignature.deleteMany({
        where: { varFormId: { in: varForms.map((f) => f.id) } },
      });
      await db.researchVariableForm.deleteMany({
        where: { id: { in: varForms.map((f) => f.id) } },
      });
    }

    const subs = await db.manuscriptSubmission.findMany({
      where: { thesisId: { in: thesisIds } },
      select: { id: true },
    });
    if (subs.length > 0) {
      await db.manuscriptDistribution.deleteMany({
        where: { submissionId: { in: subs.map((s) => s.id) } },
      });
      await db.manuscriptSubmission.deleteMany({
        where: { id: { in: subs.map((s) => s.id) } },
      });
    }

    await db.plagiarismResult.deleteMany({ where: { thesisId: { in: thesisIds } } });
    await db.adviserCertification.deleteMany({
      where: { thesisId: { in: thesisIds } },
    });
    await db.grammarianCertification.deleteMany({
      where: { thesisId: { in: thesisIds } },
    });
    await db.statisticianCertification.deleteMany({
      where: { thesisId: { in: thesisIds } },
    });
    await db.expertEvaluation.deleteMany({ where: { thesisId: { in: thesisIds } } });
    await db.expertEvaluationRequest.deleteMany({
      where: { thesisId: { in: thesisIds } },
    });
    await db.eLibrary.deleteMany({ where: { thesisId: { in: thesisIds } } });
    await db.thesisTitle.deleteMany({ where: { thesisId: { in: thesisIds } } });
    await db.thesisDocument.deleteMany({ where: { thesisId: { in: thesisIds } } });
    await db.thesisRecord.updateMany({
      where: { id: { in: thesisIds } },
      data: { assignmentId: null },
    });
    await db.thesisRecord.deleteMany({ where: { id: { in: thesisIds } } });
  }

  await db.adviserAssignment.deleteMany({ where: { studentId } });
  await db.corRecord.deleteMany({ where: { studentId } });
  const uploads = await db.corUpload.findMany({
    where: { studentId },
    select: { id: true },
  });
  if (uploads.length > 0) {
    await db.corExtraction.deleteMany({
      where: { corUploadId: { in: uploads.map((u) => u.id) } },
    });
    await db.corUpload.deleteMany({ where: { id: { in: uploads.map((u) => u.id) } } });
  }
  await db.compExamRecord.deleteMany({ where: { studentId } });
  await db.studentCourseProgress.deleteMany({ where: { studentId } });

  const examApps = await db.entranceExamApplication.findMany({
    where: { studentId },
    select: { id: true },
  });
  if (examApps.length > 0) {
    const appIds = examApps.map((a) => a.id);
    await db.examResultDecision.deleteMany({ where: { applicationId: { in: appIds } } });
    await db.examScheduleAmendment.deleteMany({
      where: {
        OR: [
          { applicationId: { in: appIds } },
          { replacementApplicationId: { in: appIds } },
        ],
      },
    });
    await db.applicantAnswer.deleteMany({ where: { applicationId: { in: appIds } } });
    await db.entranceExamScore.deleteMany({ where: { applicationId: { in: appIds } } });
    await db.entranceExamApplication.deleteMany({ where: { id: { in: appIds } } });
  }
}

function buildReportBody(heading: string, paragraphs: string[]) {
  return {
    type: "doc",
    content: [
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: heading, marks: ["bold"] }],
      },
      ...paragraphs.map((text) => ({
        type: "paragraph",
        content: [{ type: "text", text, marks: [] }],
      })),
    ],
  };
}

async function seedCourseProgressForStudent(
  db: Prisma,
  studentId: string,
  programId: string,
  adminUserId: string,
  mode: "ONGOING" | "COMPLETE_PRE_THESIS" | "COMPLETE_ALL",
) {
  const version = await db.curriculumVersion.findFirst({
    where: { programId, isActive: true },
    orderBy: [{ isDefaultForNewStudents: "desc" }, { createdAt: "desc" }],
    include: {
      groups: {
        orderBy: { displayOrder: "asc" },
        include: { courses: { orderBy: { displayOrder: "asc" } } },
      },
    },
  });
  if (!version) return;

  await db.student.update({
    where: { id: studentId },
    data: { curriculumVersionId: version.id },
  });

  const nonThesisCourses = version.groups
    .filter((g) => g.groupType !== "THESIS" && g.groupType !== "DISSERTATION")
    .flatMap((g) => g.courses);
  const thesisCourses = version.groups
    .filter((g) => g.groupType === "THESIS" || g.groupType === "DISSERTATION")
    .flatMap((g) => g.courses);

  const now = new Date();
  const grades = ["1.00", "1.25", "1.25", "1.50", "1.25", "1.00", "1.50"];

  for (let i = 0; i < nonThesisCourses.length; i++) {
    const course = nonThesisCourses[i];
    if (mode === "ONGOING") {
      if (i < Math.min(4, nonThesisCourses.length)) {
        await db.studentCourseProgress.upsert({
          where: {
            studentId_curriculumCourseId: { studentId, curriculumCourseId: course.id },
          },
          update: {
            status: "PASSED",
            rating: grades[i % grades.length],
            semester: "1st Semester",
            schoolYear: "2025-2026",
            encodedByRole: "ADMIN",
            encodedById: adminUserId,
            isVerifiedByAdmin: true,
            verifiedById: adminUserId,
            verifiedAt: now,
          },
          create: {
            studentId,
            curriculumCourseId: course.id,
            status: "PASSED",
            rating: grades[i % grades.length],
            semester: "1st Semester",
            schoolYear: "2025-2026",
            encodedByRole: "ADMIN",
            encodedById: adminUserId,
            isVerifiedByAdmin: true,
            verifiedById: adminUserId,
            verifiedAt: now,
          },
        });
      } else if (i < Math.min(7, nonThesisCourses.length)) {
        await db.studentCourseProgress.upsert({
          where: {
            studentId_curriculumCourseId: { studentId, curriculumCourseId: course.id },
          },
          update: {
            status: "IN_PROGRESS",
            semester: "2nd Semester",
            schoolYear: "2025-2026",
            encodedByRole: "STUDENT",
            isVerifiedByAdmin: false,
          },
          create: {
            studentId,
            curriculumCourseId: course.id,
            status: "IN_PROGRESS",
            semester: "2nd Semester",
            schoolYear: "2025-2026",
            encodedByRole: "STUDENT",
            isVerifiedByAdmin: false,
          },
        });
      }
    } else {
      await db.studentCourseProgress.upsert({
        where: {
          studentId_curriculumCourseId: { studentId, curriculumCourseId: course.id },
        },
        update: {
          status: "PASSED",
          rating: grades[i % grades.length],
          semester: i % 2 === 0 ? "1st Semester" : "2nd Semester",
          schoolYear: "2025-2026",
          encodedByRole: "ADMIN",
          encodedById: adminUserId,
          isVerifiedByAdmin: true,
          verifiedById: adminUserId,
          verifiedAt: now,
        },
        create: {
          studentId,
          curriculumCourseId: course.id,
          status: "PASSED",
          rating: grades[i % grades.length],
          semester: i % 2 === 0 ? "1st Semester" : "2nd Semester",
          schoolYear: "2025-2026",
          encodedByRole: "ADMIN",
          encodedById: adminUserId,
          isVerifiedByAdmin: true,
          verifiedById: adminUserId,
          verifiedAt: now,
        },
      });
    }
  }

  for (const tc of thesisCourses) {
    if (mode === "COMPLETE_ALL") {
      await db.studentCourseProgress.upsert({
        where: {
          studentId_curriculumCourseId: { studentId, curriculumCourseId: tc.id },
        },
        update: {
          status: "PASSED",
          rating: "1.25",
          semester: "2nd Semester",
          schoolYear: "2025-2026",
          encodedByRole: "ADMIN",
          encodedById: adminUserId,
          isVerifiedByAdmin: true,
          verifiedById: adminUserId,
          verifiedAt: now,
        },
        create: {
          studentId,
          curriculumCourseId: tc.id,
          status: "PASSED",
          rating: "1.25",
          semester: "2nd Semester",
          schoolYear: "2025-2026",
          encodedByRole: "ADMIN",
          encodedById: adminUserId,
          isVerifiedByAdmin: true,
          verifiedById: adminUserId,
          verifiedAt: now,
        },
      });
    } else if (mode === "COMPLETE_PRE_THESIS") {
      await db.studentCourseProgress.upsert({
        where: {
          studentId_curriculumCourseId: { studentId, curriculumCourseId: tc.id },
        },
        update: {
          status: "IN_PROGRESS",
          semester: "1st Semester",
          schoolYear: "2026-2027",
          encodedByRole: "ADMIN",
          encodedById: adminUserId,
          isVerifiedByAdmin: true,
          verifiedById: adminUserId,
          verifiedAt: now,
        },
        create: {
          studentId,
          curriculumCourseId: tc.id,
          status: "IN_PROGRESS",
          semester: "1st Semester",
          schoolYear: "2026-2027",
          encodedByRole: "ADMIN",
          encodedById: adminUserId,
          isVerifiedByAdmin: true,
          verifiedById: adminUserId,
          verifiedAt: now,
        },
      });
    }
  }
}

async function main() {
  const isFresh = process.argv.includes("--fresh");
  console.log(
    `=== EARIST GS-IS Capstone Defense Seeder (${isFresh ? "FRESH CLEAN MODE" : "ADDITIVE IDEMPOTENT MODE"}) ===`,
  );

  // ── 0. Master Data (16 Programs, Curricula, Email Templates) ──────────────
  const programSync = await reconcileAuthoritativeGraduatePrograms(prisma);
  const curriculaSync = await reconcileAuthoritativeCurricula(prisma);
  console.log(
    `Reconciled 16 programs (created: ${programSync.created}, updated: ${programSync.updated}) & curricula (created: ${curriculaSync.versionsCreated}, updated: ${curriculaSync.versionsUpdated}).`,
  );

  await prisma.program.deleteMany({
    where: {
      OR: [
        { department: "UIUX Fixture" },
        { programName: "UIUX Fixture — Essay Grading Review" },
      ],
    },
  });

  if (isFresh) {
    await wipeWorkflowDataFresh(prisma);
  }

  const allPrograms = await prisma.program.findMany({
    where: { isActive: true },
    orderBy: [{ programType: "asc" }, { programName: "asc" }],
  });

  const passwordHash = await bcrypt.hash(DEFENSE_DEFAULT_PASSWORD, 12);
  const signatureData = getSyntheticSignatureDataUrl();
  const now = new Date();
  const officialsUpdatedAt = now.toISOString();

  // ── 1. Institutional Officials Setting + Active Term History ──────────────
  const officialsPayload = {
    dean: {
      name: "Dr. Eriberto R. Astorga, Jr.",
      signatureData,
      updatedAt: officialsUpdatedAt,
    },
    vpaa: {
      name: "Dr. Maria Lourdes P. Reyes",
      signatureData,
      updatedAt: officialsUpdatedAt,
    },
    president: {
      name: "Dr. Rogelio T. Mamaradlo",
      signatureData,
      updatedAt: officialsUpdatedAt,
    },
  };

  await prisma.systemSetting.upsert({
    where: { settingKey: "institutional_officials" },
    update: {
      settingValue: JSON.stringify(officialsPayload),
      settingType: "JSON",
      isEditableByAdmin: false,
    },
    create: {
      settingKey: "institutional_officials",
      settingValue: JSON.stringify(officialsPayload),
      settingType: "JSON",
      label: "Institutional Officials",
      description:
        "Authorized Graduate School & University officials printed on official PDF forms.",
      isEditableByAdmin: false,
    },
  });

  await prisma.systemSetting.upsert({
    where: { settingKey: "academic_year_cycle" },
    update: {},
    create: {
      settingKey: "academic_year_cycle",
      settingValue: JSON.stringify({ startMonth: 8, startDay: 1 }),
      settingType: "JSON",
      label: "Recurring Academic Year Cycle",
      description:
        "Recurring start month and day used to automatically compute Academic Year periods in Analytics & Reports.",
      isEditableByAdmin: true,
    },
  });

  // ── 2. Administrators (Full + Restricted RBAC) ────────────────────────────
  const adminUsers = new Map<string, SafeUserRow>();
  for (const spec of DEFENSE_ADMIN_ACCOUNTS) {
    const user = await prisma.user.upsert({
      where: { email: spec.email },
      select: USER_SAFE_SELECT,
      update: {
        passwordHash,
        title: spec.title ?? null,
        firstName: spec.firstName,
        lastName: spec.lastName,
        role: "ADMIN",
        adminAccessLevel: spec.accessLevel,
        adminCapabilities: spec.capabilities,
        isActive: true,
      },
      create: {
        email: spec.email,
        passwordHash,
        title: spec.title ?? null,
        firstName: spec.firstName,
        lastName: spec.lastName,
        role: "ADMIN",
        adminAccessLevel: spec.accessLevel,
        adminCapabilities: spec.capabilities,
        isActive: true,
      },
    });
    adminUsers.set(spec.email, user);
  }
  const adminUser = adminUsers.get("admin@earist.edu.ph")!;
  console.log(`Seeded ${DEFENSE_ADMIN_ACCOUNTS.length} Administrator accounts.`);

  // Ensure active InstitutionalOfficialTerm entries exist for date-anchored PDFs
  const termSpecs: Array<{
    role: "DEAN" | "VPAA" | "PRESIDENT";
    name: string;
  }> = [
    { role: "DEAN", name: officialsPayload.dean.name },
    { role: "VPAA", name: officialsPayload.vpaa.name },
    { role: "PRESIDENT", name: officialsPayload.president.name },
  ];
  for (const term of termSpecs) {
    const existing = await prisma.institutionalOfficialTerm.findFirst({
      where: { role: term.role, effectiveTo: null },
    });
    if (!existing) {
      await prisma.institutionalOfficialTerm.create({
        data: {
          role: term.role,
          name: term.name,
          signatureData,
          effectiveFrom: new Date("2024-01-01T00:00:00.000Z"),
          effectiveTo: null,
          createdById: adminUser.id,
          updatedById: adminUser.id,
        },
      });
    }
  }

  // Reconcile official landing announcements & canonical email templates
  await reconcileOfficialLandingAnnouncements(prisma);
  await prisma.emailTemplate.deleteMany({
    where: { templateKey: { in: [...RETIRED_EMAIL_TEMPLATE_KEYS] } },
  });
  for (const tpl of EMAIL_TEMPLATE_REGISTRY) {
    await prisma.emailTemplate.upsert({
      where: { templateKey: tpl.templateKey },
      update: {
        subject: tpl.defaultSubject,
        bodyHtml: tpl.defaultBodyHtml,
        variablesDescription: tpl.variablesDescription,
      },
      create: {
        templateKey: tpl.templateKey,
        subject: tpl.defaultSubject,
        bodyHtml: tpl.defaultBodyHtml,
        variablesDescription: tpl.variablesDescription,
        isActive: true,
      },
    });
  }

  // ── 3. Graduate School Faculty & Panelists (9 accounts + Saved E-Sigs) ────
  const facultyByEmail = new Map<string, SafeUserRow>();
  for (const f of DEFENSE_FACULTY_ACCOUNTS) {
    const user = await prisma.user.upsert({
      where: { email: f.email },
      select: USER_SAFE_SELECT,
      update: {
        passwordHash,
        title: f.title,
        firstName: f.firstName,
        lastName: f.lastName,
        role: "FACULTY",
        isActive: true,
        panelist: {
          upsert: {
            create: {
              isExternal: f.isExternal,
              isAvailableAsAdviser: f.isAvailableAsAdviser,
              canEvaluateEssays: f.canEvaluateEssays,
              highestEducationalAttainment: "Doctorate Degree",
              officeAffiliation: f.officeAffiliation,
              specialization: f.specialization,
              isActive: true,
            },
            update: {
              isExternal: f.isExternal,
              isAvailableAsAdviser: f.isAvailableAsAdviser,
              canEvaluateEssays: f.canEvaluateEssays,
              highestEducationalAttainment: "Doctorate Degree",
              officeAffiliation: f.officeAffiliation,
              specialization: f.specialization,
              isActive: true,
            },
          },
        },
      },
      create: {
        email: f.email,
        passwordHash,
        title: f.title,
        firstName: f.firstName,
        lastName: f.lastName,
        role: "FACULTY",
        isActive: true,
        panelist: {
          create: {
            isExternal: f.isExternal,
            isAvailableAsAdviser: f.isAvailableAsAdviser,
            canEvaluateEssays: f.canEvaluateEssays,
            highestEducationalAttainment: "Doctorate Degree",
            officeAffiliation: f.officeAffiliation,
            specialization: f.specialization,
            isActive: true,
          },
        },
      },
    });
    await prisma.userSignature.upsert({
      where: { userId: user.id },
      update: { signatureData, method: "DRAW" },
      create: { userId: user.id, signatureData, method: "DRAW" },
    });
    facultyByEmail.set(f.email, user);
  }
  console.log(
    `Seeded ${DEFENSE_FACULTY_ACCOUNTS.length} Faculty/Panelist accounts (all with saved Profile E-Signatures).`,
  );

  const chairUser = facultyByEmail.get("mateo.soriano@earist.edu.ph")!;
  const adviserUser = facultyByEmail.get("william.marcial@earist.edu.ph")!;
  const rapporteurUser = facultyByEmail.get("danilo.cruz@earist.edu.ph")!;
  const anaUser = facultyByEmail.get("ana.reyes@earist.edu.ph")!;
  const benjaminUser = facultyByEmail.get("benjamin.santos@earist.edu.ph")!;
  const eliseUser = facultyByEmail.get("elise.torres@earist.edu.ph")!;
  const facilitatorUser = facultyByEmail.get("cara.lim@earist.edu.ph")!;
  const external1User = facultyByEmail.get("hanna.perdido@earist.edu.ph")!;
  const external2User = facultyByEmail.get("fernando.navarro@earist.edu.ph")!;

  // ── 4. Verify Exam Question Bank & Essay Prompt ───────────────────────────
  let essayQuestion = await prisma.examQuestion.findFirst({
    where: { type: "ESSAY" },
    orderBy: { order: "asc" },
  });
  if (!essayQuestion) {
    essayQuestion = await prisma.examQuestion.create({
      data: {
        questionText: OFFICIAL_ESSAY_PROMPT,
        type: "ESSAY",
        order: 73,
      },
    });
  }
  const examQuestionCount = await prisma.examQuestion.count();
  const examRevisionCount = await prisma.examContentRevision.count();
  console.log(
    `Exam Bank status: ${examQuestionCount} questions, ${examRevisionCount} published content revision(s).`,
  );

  // ── 5. Exam Slots (Today for Sofia Live Exam + Future + Historical) ───────
  const todayManilaYmd = manilaCalendarDate(now);
  const todaySlotDate = utcDateFromIsoDate(todayManilaYmd);

  const ensureExamSlot = async (
    programId: string,
    examDate: Date,
    examTime: Date,
    maxSlots = 25,
  ) => {
    const existing = await prisma.examSlot.findFirst({
      where: { programId, examDate, examTime },
    });
    if (existing) {
      return prisma.examSlot.update({
        where: { id: existing.id },
        data: { maxSlots, isActive: true },
      });
    }
    return prisma.examSlot.create({
      data: { programId, examDate, examTime, maxSlots, slotsTaken: 0, isActive: true },
    });
  };

  // Create future active exam slots across popular programs for Paolo's live slot booking
  const mbaProgram = resolveProgram(allPrograms, { code: "MBA" });
  const mpaProgram = resolveProgram(allPrograms, { code: "MPA" });
  const maedAsProgram = resolveProgram(allPrograms, {
    code: "MAEd",
    majorContains: "Administration",
  });
  const dpaProgram = resolveProgram(allPrograms, { code: "DPA" });
  const eddProgram = resolveProgram(allPrograms, { code: "Ed.D.-EM" });

  await ensureExamSlot(mbaProgram.id, futureUtcDate(2), utcTime(9), 30);
  await ensureExamSlot(mbaProgram.id, futureUtcDate(5), utcTime(14), 25);
  await ensureExamSlot(mpaProgram.id, futureUtcDate(3), utcTime(9), 25);
  await ensureExamSlot(maedAsProgram.id, futureUtcDate(4), utcTime(9), 25);
  await ensureExamSlot(dpaProgram.id, futureUtcDate(6), utcTime(10), 20);
  await ensureExamSlot(eddProgram.id, futureUtcDate(7), utcTime(9), 20);

  // ── 6. Applicants (7 Complete Admissions / Exam / Scanned COR States) ─────
  const corExtractor = new CorExtractionService();
  const applicantHandles = new Map<
    string,
    { userId: string; studentId: string; program: Program }
  >();

  for (const spec of DEFENSE_APPLICANT_ACCOUNTS) {
    const program = resolveProgram(allPrograms, spec.programLookup);

    const user = await prisma.user.upsert({
      where: { email: spec.email },
      select: USER_SAFE_SELECT,
      update: {
        passwordHash,
        firstName: spec.firstName,
        lastName: spec.lastName,
        role: "APPLICANT",
        isActive: true,
      },
      create: {
        email: spec.email,
        passwordHash,
        firstName: spec.firstName,
        lastName: spec.lastName,
        role: "APPLICANT",
        isActive: true,
        student: {
          create: {
            cellphone: spec.cellphone,
            pinnacleApplicantId: spec.pinnacleId,
            programId: program.id,
            admissionStatus: "APPLICANT",
          },
        },
      },
    });

    const student = await prisma.student.upsert({
      where: { userId: user.id },
      update: {
        cellphone: spec.cellphone,
        pinnacleApplicantId: spec.pinnacleId,
        programId: program.id,
        admissionStatus: "APPLICANT",
        studentNumber: null,
      },
      create: {
        userId: user.id,
        cellphone: spec.cellphone,
        pinnacleApplicantId: spec.pinnacleId,
        programId: program.id,
        admissionStatus: "APPLICANT",
      },
    });

    if (!isFresh) {
      await resetSingleStudentWorkflow(prisma, student.id);
    }

    applicantHandles.set(spec.email, { userId: user.id, studentId: student.id, program });

    if (spec.examState === "UNBOOKED") {
      // Paolo Villanueva: fresh applicant ready to book a slot live!
      continue;
    }

    if (spec.examState === "READY_TO_TAKE") {
      // Sofia Aquino: scheduled TODAY + start-authorized by Admin -> ready to click Start Exam immediately!
      const todaySlot = await ensureExamSlot(program.id, todaySlotDate, utcTime(9), 25);
      await prisma.entranceExamApplication.create({
        data: {
          studentId: student.id,
          programId: program.id,
          slotId: todaySlot.id,
          examDate: todaySlot.examDate,
          examTime: todaySlot.examTime,
          status: "PENDING",
          startAuthorizedById: adminUser.id,
          startAuthorizedAt: now,
        },
      });
      continue;
    }

    // Historical slot for completed / taken / missed applicants
    const pastSlot = await ensureExamSlot(program.id, futureUtcDate(-4), utcTime(9), 30);

    if (spec.examState === "MISSED") {
      await prisma.entranceExamApplication.create({
        data: {
          studentId: student.id,
          programId: program.id,
          slotId: pastSlot.id,
          examDate: pastSlot.examDate,
          examTime: pastSlot.examTime,
          status: "MISSED",
        },
      });
      continue;
    }

    if (spec.examState === "TAKEN_PENDING_ESSAY") {
      const app = await prisma.entranceExamApplication.create({
        data: {
          studentId: student.id,
          programId: program.id,
          slotId: pastSlot.id,
          examDate: pastSlot.examDate,
          examTime: pastSlot.examTime,
          status: "TAKEN",
          finalizedAt: futureUtcDate(-4),
          finalizationReason: "APPLICANT_SUBMITTED",
          finalizationAnsweredCount: 73,
          finalizationQuestionCount: 73,
        },
      });
      await prisma.entranceExamScore.create({
        data: {
          applicationId: app.id,
          multipleChoiceScore: 52,
          essayScore: null,
          totalScore: null,
          status: "PENDING",
        },
      });
      await prisma.applicantAnswer.create({
        data: {
          applicationId: app.id,
          questionId: essayQuestion.id,
          essayAnswer:
            "1. I am pursuing graduate studies at EARIST to deepen my research capability and evidence-based leadership in industrial and hospitality education.\n\n2. Choosing Hotel and Restaurant Management aligns with my six years of operational experience, enabling me to bridge industry service standards with competency-based curriculum design.\n\n3. A philosophy of education acts as both window and compass because it frames how we see learners' potential while guiding every instructional decision with ethics and purpose.\n\n4. Teaching is a vocation rooted in service, a mission to transform communities through knowledge, and a profession requiring continuous mastery and accountability.",
        },
      });
      continue;
    }

    const isFailed = spec.examState === "FAILED";
    const mcq = isFailed ? 30 : spec.examState === "PASSED_COR_READY" ? 59 : 57;
    const essay = isFailed ? 12 : spec.examState === "PASSED_COR_READY" ? 27 : 25;
    const totalScore = mcq + essay;
    const resultStatus = isFailed ? "FAILED" : "PASSED";

    const app = await prisma.entranceExamApplication.create({
      data: {
        studentId: student.id,
        programId: program.id,
        slotId: pastSlot.id,
        examDate: pastSlot.examDate,
        examTime: pastSlot.examTime,
        status: resultStatus,
        finalizedAt: futureUtcDate(-4),
        finalizationReason: "APPLICANT_SUBMITTED",
        finalizationAnsweredCount: 73,
        finalizationQuestionCount: 73,
      },
    });

    await prisma.entranceExamScore.create({
      data: {
        applicationId: app.id,
        multipleChoiceScore: mcq,
        essayScore: essay,
        totalScore,
        status: resultStatus,
        gradedById: chairUser.id,
        essayEvaluatedAt: futureUtcDate(-3),
        scoredAt: futureUtcDate(-3),
        scoringBasis: {
          version: 1,
          applicationId: app.id,
          mcqQuestionCount: 70,
          mcqCorrectCount: mcq,
          mcqPointsPerCorrectItem: "1",
          mcqEarnedPoints: String(mcq),
          mcqMaximumPoints: "70",
          essayScore: String(essay),
          essayMaximum: "30",
          finalEarnedPoints: String(totalScore),
          maximumPossiblePoints: "100",
          passingThreshold: "70",
          passingThresholdUnit: "PERCENT",
          result: resultStatus,
        },
      },
    });

    // Mark Anthony Santos: attach REAL scanned COR PDF (OCR-02-A) + run REAL OCR extraction!
    if (spec.examState === "PASSED_COR_PENDING") {
      const corArtifact = await stageReferencePdf({
        sourcePath: DEFENSE_REFERENCE_PATHS.corMarkSantos,
        namespace: "cor",
        destFilename: "defense-cor-mark-santos-mat-electrical.pdf",
        originalFilename: "OCR-02-A_Scanned-PDF_MAT-Electrical.pdf",
        fallbackMeta: {
          documentCategory: "Certificate of Registration (COR)",
          subjectName: `${spec.firstName} ${spec.lastName}`,
          identifierLabel: "Pinnacle Applicant ID",
          identifierValue: spec.pinnacleId,
          programName: program.programName,
        },
      });
      const corUpload = await prisma.corUpload.create({
        data: {
          studentId: student.id,
          filePath: corArtifact.filePath,
          storageKey: corArtifact.storageKey,
          storageProvider: corArtifact.storageProvider,
          originalFilename: corArtifact.originalFilename,
          detectedMimeType: corArtifact.detectedMimeType,
          sizeBytes: corArtifact.sizeBytes,
          checksum: corArtifact.checksum,
          checksumAlgorithm: corArtifact.checksumAlgorithm,
          uploadedById: user.id,
          status: "PENDING",
          uploadedAt: new Date(Date.now() - 2 * 3600_000),
        },
      });
      console.log(
        "Running real COR extraction pipeline on Mark Anthony Santos (OCR-02-A)...",
      );
      await corExtractor.processUpload(corUpload.id).catch((err) => {
        console.warn(
          "[seed-defense] COR extraction warning for Mark Santos:",
          err instanceof Error ? err.message : err,
        );
      });
    }
  }
  console.log(`Seeded ${DEFENSE_APPLICANT_ACCOUNTS.length} Applicant accounts.`);

  // ── 7. Helpers for Students, Theses, GS-020, GS-017, V2 Scores & RAP ──────
  const officialRecordService = new OfficialDefenseRecordService();

  const attachStageDoc = async (opts: {
    thesisId: string;
    defenseStage: "TITLE" | "PROPOSAL" | "FINAL";
    docType:
      | "TITLE_PROPOSAL"
      | "PROPOSAL_CHAPTERS"
      | "FINAL_MANUSCRIPT"
      | "COR"
      | "RECEIPT";
    useRealManuscript?: boolean;
    useRealCorPath?: string;
    destFilename: string;
    originalFilename: string;
    category: string;
    studentName: string;
    studentNumber: string;
    programName: string;
    uploaderUserId: string;
    manuscriptTitle?: string | null;
    orNumber?: string;
  }) => {
    let artifact: SyntheticPdfArtifact;
    if (opts.useRealManuscript) {
      artifact = await stageReferencePdf({
        sourcePath: DEFENSE_REFERENCE_PATHS.manuscriptSample,
        namespace: "manuscripts",
        destFilename: opts.destFilename,
        originalFilename: opts.originalFilename,
        fallbackMeta: {
          documentCategory: opts.category,
          subjectName: opts.studentName,
          identifierLabel: "Student Number",
          identifierValue: opts.studentNumber,
          programName: opts.programName,
        },
      });
    } else if (opts.useRealCorPath) {
      artifact = await stageReferencePdf({
        sourcePath: opts.useRealCorPath,
        namespace: "evidence",
        destFilename: opts.destFilename,
        originalFilename: opts.originalFilename,
        fallbackMeta: {
          documentCategory: opts.category,
          subjectName: opts.studentName,
          identifierLabel: "Student Number",
          identifierValue: opts.studentNumber,
          programName: opts.programName,
        },
      });
    } else {
      artifact = await ensureSyntheticPdf({
        namespace: "evidence",
        filename: opts.destFilename,
        originalFilename: opts.originalFilename,
        documentCategory: opts.category,
        subjectName: opts.studentName,
        identifierLabel: "Student Number",
        identifierValue: opts.studentNumber,
        programName: opts.programName,
        details: [
          { label: "Defense Stage", value: opts.defenseStage },
          ...(opts.manuscriptTitle
            ? [{ label: "Research Title", value: opts.manuscriptTitle }]
            : []),
          ...(opts.orNumber
            ? [
                { label: "Official Receipt No.", value: opts.orNumber },
                { label: "Amount Paid", value: "PHP 900.00" },
              ]
            : []),
        ],
      });
    }

    return prisma.thesisDocument.create({
      data: {
        thesisId: opts.thesisId,
        docType: opts.docType,
        defenseStage: opts.defenseStage,
        manuscriptTitle: opts.manuscriptTitle ?? null,
        filePath: artifact.filePath,
        storageKey: artifact.storageKey,
        storageProvider: artifact.storageProvider,
        originalFilename: artifact.originalFilename,
        verifiedMimeType: artifact.verifiedMimeType,
        sizeBytes: artifact.sizeBytes,
        checksum: artifact.checksum,
        checksumAlgorithm: artifact.checksumAlgorithm,
        uploadedById: opts.uploaderUserId,
        isCurrent: true,
        uploadedAt: now,
      },
    });
  };

  /** Creates a valid completed Title Defense (PASSED + Finalized RAP + ODP panel). */
  const createPassedTitleDefense = async (opts: {
    thesisId: string;
    studentName: string;
    studentNumber: string;
    programName: string;
    programType: "MASTERS" | "DOCTORAL";
    selectedTitleText: string;
    altTitles: string[];
    defenseDate: Date;
  }) => {
    const selectedTitle = await prisma.thesisTitle.create({
      data: {
        thesisId: opts.thesisId,
        titleText: opts.selectedTitleText,
        isSelected: true,
      },
    });
    for (const alt of opts.altTitles) {
      await prisma.thesisTitle.create({
        data: { thesisId: opts.thesisId, titleText: alt, isSelected: false },
      });
    }

    const schedule = await prisma.defenseSchedule.create({
      data: {
        thesisId: opts.thesisId,
        defenseDate: opts.defenseDate,
        defenseTime: utcTime(9),
        venueOrLink: "EARIST Graduate School Conference Room A",
        defenseType: "TITLE_DEFENSE",
        sessionStatus: "CONCLUDED",
        setById: adminUser.id,
        rapporteurNotes: `The committee deliberated on the three proposed titles and unanimously endorsed "${opts.selectedTitleText}" for Proposal Development.`,
        rapporteurNotesFinalizedAt: opts.defenseDate,
        rapporteurNotesFinalizedById: rapporteurUser.id,
      },
    });

    const roster: Array<{
      user: typeof chairUser;
      role: "CHAIRMAN" | "PANELIST" | "FACILITATOR" | "RAPPORTEUR";
    }> = [
      { user: chairUser, role: "CHAIRMAN" },
      { user: adviserUser, role: "PANELIST" },
      { user: anaUser, role: "PANELIST" },
      { user: benjaminUser, role: "PANELIST" },
      { user: external1User, role: "PANELIST" },
      ...(opts.programType === "DOCTORAL"
        ? [{ user: external2User, role: "PANELIST" as const }]
        : []),
      { user: facilitatorUser, role: "FACILITATOR" },
      { user: rapporteurUser, role: "RAPPORTEUR" },
    ];

    for (const seat of roster) {
      await prisma.panelAssignment.create({
        data: { scheduleId: schedule.id, userId: seat.user.id, role: seat.role },
      });
    }

    const conclusion = await prisma.defenseConclusion.create({
      data: {
        scheduleId: schedule.id,
        thesisId: opts.thesisId,
        outcome: "PASSED",
        selectedTitleId: selectedTitle.id,
        finalRemarks:
          "Approved official title. Student may proceed to Official Adviser Request (GS-020).",
        concludedById: chairUser.id,
        concludedAt: opts.defenseDate,
      },
    });

    const bodyDoc = buildReportBody("Title Defense Committee Report", [
      `Candidate ${opts.studentName} (${opts.studentNumber}) presented three proposed research titles before the Oral Defense Panel.`,
      `Official Approved Title: ${opts.selectedTitleText}.`,
      "Committee Decision: PASSED. Proceed to Adviser Request (GS-020) and Chapters 1-3 Proposal development.",
    ]);
    const frozenAtIso = opts.defenseDate.toISOString();
    const rapSnap = buildRapSigningSnapshot({
      scheduleId: schedule.id,
      thesisId: opts.thesisId,
      defenseType: "TITLE_DEFENSE",
      studentName: opts.studentName,
      studentNumber: opts.studentNumber,
      programName: opts.programName,
      defenseDate: opts.defenseDate.toISOString().slice(0, 10),
      defenseTime: "09:00",
      venue: "EARIST Graduate School Conference Room A",
      committee: roster.map((r) => ({
        role: r.role,
        userId: r.user.id,
        name: displayFullName(r.user),
      })),
      preparedByUserId: rapporteurUser.id,
      preparedByName: displayFullName(rapporteurUser),
      contentVersion: 1,
      frozenAt: frozenAtIso,
      body: bodyDoc,
    });
    const rapHash = hashRapSnapshot(rapSnap);

    const rap = await prisma.rapReport.create({
      data: {
        scheduleId: schedule.id,
        thesisId: opts.thesisId,
        defenseType: "TITLE_DEFENSE",
        reportDate: opts.defenseDate,
        venue: "EARIST Graduate School Conference Room A",
        decisionsAndRecommendations: `Approved Official Title: ${opts.selectedTitleText}`,
        selectedTitle: opts.selectedTitleText,
        status: "FINALIZED",
        generatedById: rapporteurUser.id,
        generatedAt: opts.defenseDate,
        finalizedAt: opts.defenseDate,
        bodyDocument: bodyDoc,
        bodyVersion: 1,
        bodyUpdatedAt: opts.defenseDate,
        contentVersion: 1,
        frozenAt: opts.defenseDate,
        frozenById: rapporteurUser.id,
        frozenContent: rapSnap as never,
        frozenContentHash: rapHash,
      },
    });

    const signatories = roster.filter(
      (r) => r.role === "CHAIRMAN" || r.role === "PANELIST",
    );
    await prisma.rapReportSignature.createMany({
      data: signatories.map((s) => ({
        rapId: rap.id,
        userId: s.user.id,
        roleAtDefense: s.role,
        required: true,
        isSigned: true,
        signatureData,
        signedAt: opts.defenseDate,
        signedContentHash: rapHash,
        signedContentVersion: 1,
      })),
    });

    return { schedule, selectedTitle, conclusion, rap };
  };

  /** Creates a valid GS-020 Adviser Request (with cryptographic evidence hash). */
  const createSignedAdviserRequest = async (opts: {
    studentId: string;
    studentUserId: string;
    studentName: string;
    studentNumber: string;
    programName: string;
    requestedAdviser: typeof adviserUser;
    sourceDefenseScheduleId: string;
    sourceConclusionId: string;
    reason: string;
    state: "PENDING_ADVISER" | "CONFORMED_PENDING_DEAN" | "APPROVED_FINALIZED";
    requestDate: Date;
  }) => {
    const signedAt = new Date(opts.requestDate.getTime() + 10 * 60_000);
    const adviserRespondedAt = new Date(opts.requestDate.getTime() + 2 * 3600_000);
    const deanApprovedAt = new Date(opts.requestDate.getTime() + 5 * 3600_000);
    const requestedAdviserName = displayFullName(opts.requestedAdviser);

    const request = await prisma.adviserRequest.create({
      data: {
        studentId: opts.studentId,
        requestedAdviserId: opts.requestedAdviser.id,
        sourceDefenseScheduleId: opts.sourceDefenseScheduleId,
        reason: opts.reason,
        requestDate: opts.requestDate,
        status: opts.state === "APPROVED_FINALIZED" ? "APPROVED" : "PENDING",
        adviserStatus:
          opts.state === "PENDING_ADVISER" ? "PENDING" : "CONFORMED",
        adviserRespondedAt:
          opts.state === "PENDING_ADVISER" ? null : adviserRespondedAt,
        adviserRemarks:
          opts.state === "PENDING_ADVISER"
            ? null
            : "Conforme. I accept the advisership assignment for this graduate study.",
        deanStatus:
          opts.state === "APPROVED_FINALIZED" ? "APPROVED" : "PENDING",
        deanReviewedById:
          opts.state === "APPROVED_FINALIZED" ? adminUser.id : null,
        deanReviewedAt:
          opts.state === "APPROVED_FINALIZED" ? deanApprovedAt : null,
        deanRemarks:
          opts.state === "APPROVED_FINALIZED"
            ? "Approved by the Graduate School Dean."
            : null,
      },
    });

    const dateIso = opts.requestDate.toISOString().slice(0, 10);
    const signedPayload: SignedAdviserRequestState = {
      contractVersion: ADVISER_REQUEST_CONTRACT,
      requestId: request.id,
      studentId: opts.studentId,
      studentUserId: opts.studentUserId,
      studentName: opts.studentName,
      studentNumber: opts.studentNumber,
      programName: opts.programName,
      requestedAdviserId: opts.requestedAdviser.id,
      requestedAdviserName,
      sourceDefenseScheduleId: opts.sourceDefenseScheduleId,
      sourceConclusionId: opts.sourceConclusionId,
      reason: opts.reason,
      requestDate: dateIso,
      requestDateDisplay: dateIso,
      signedAt: signedAt.toISOString(),
    };
    const signedHash = adviserRequestEvidenceHash(signedPayload, signatureData);

    await prisma.adviserRequestSignedState.create({
      data: {
        requestId: request.id,
        payload: signedPayload as never,
        signatureData,
        evidenceHash: signedHash,
        signedAt,
      },
    });

    let assignment = null;
    if (opts.state === "APPROVED_FINALIZED") {
      const snapshot = finalizedAdviserRequestSnapshot(
        signedPayload,
        adviserRespondedAt,
        adminUser.id,
        deanApprovedAt,
        {
          name: officialsPayload.dean.name,
          signatureData: officialsPayload.dean.signatureData,
        },
      );
      const recordHash = adviserRequestEvidenceHash(snapshot, signatureData);
      await prisma.adviserRequestOfficialRecord.create({
        data: {
          requestId: request.id,
          studentUserId: opts.studentUserId,
          requestedAdviserId: opts.requestedAdviser.id,
          snapshot: snapshot as never,
          signatureData,
          evidenceHash: recordHash,
          finalizedAt: deanApprovedAt,
        },
      });
      assignment = await prisma.adviserAssignment.create({
        data: {
          studentId: opts.studentId,
          adviserId: opts.requestedAdviser.id,
          assignedDate: deanApprovedAt,
          isActive: true,
        },
      });
    }

    return { request, assignment };
  };

  /** Creates a FINALIZED Institutional Matrix V2 OralExamScore + official snapshot. */
  const createFinalizedV2Score = async (opts: {
    scheduleId: string;
    panelId: string;
    scores: [number, number, number, number, number, number, number, number, number];
    recommendations: string;
    scoredAt: Date;
  }) => {
    const [t, o, d, r, e, p, m, c, a] = opts.scores;
    const groupA = Number(((t + o + d + r + e) / 5).toFixed(2));
    const groupB = Number(((p + m + c + a) / 4).toFixed(2));
    await prisma.oralExamScore.create({
      data: {
        scheduleId: opts.scheduleId,
        panelId: opts.panelId,
        timelinessRelevance: t,
        organization: o,
        depthComprehensiveness: d,
        relevanceConclusions: r,
        evidenceOriginalThinking: e,
        groupAAverage: groupA,
        presentation: p,
        masterySubject: m,
        communicationSkill: c,
        attitude: a,
        groupBAverage: groupB,
        overallAverage: null,
        rating: null,
        scoringVersion: "INSTITUTIONAL_MATRIX_V2",
        recommendations: opts.recommendations,
        status: "FINALIZED",
        signatureData,
        signedAt: opts.scoredAt,
        finalizedAt: opts.scoredAt,
        scoredAt: opts.scoredAt,
      },
    });
    await officialRecordService.snapshotFinalizedEvaluation(
      opts.scheduleId,
      opts.panelId,
    );
  };

  /** Creates a complete PASSED Proposal or Final Defense (all V2 scores + GS-011 Summary + Finalized RAP). */
  const createConcludedScoredDefense = async (opts: {
    thesisId: string;
    defenseType: "PROPOSAL_DEFENSE" | "FINAL_DEFENSE";
    manuscriptDocumentId: string;
    studentName: string;
    studentNumber: string;
    programName: string;
    programType: "MASTERS" | "DOCTORAL";
    titleText: string;
    adviser: typeof anaUser;
    defenseDate: Date;
  }) => {
    const schedule = await prisma.defenseSchedule.create({
      data: {
        thesisId: opts.thesisId,
        manuscriptDocumentId: opts.manuscriptDocumentId,
        defenseDate: opts.defenseDate,
        defenseTime: utcTime(10),
        venueOrLink: "EARIST Graduate School Boardroom",
        defenseType: opts.defenseType,
        sessionStatus: "CONCLUDED",
        setById: adminUser.id,
        rapporteurNotes: `${opts.defenseType.replace("_", " ")} successfully defended by ${opts.studentName}. Minor editorial refinements noted for final archiving.`,
        rapporteurNotesFinalizedAt: opts.defenseDate,
        rapporteurNotesFinalizedById: rapporteurUser.id,
      },
    });

    const targetPanelistCount = opts.programType === "DOCTORAL" ? 4 : 3;
    const candidatePanelists = [
      adviserUser,
      benjaminUser,
      eliseUser,
      external1User,
      external2User,
      anaUser,
    ].filter((u) => u.id !== opts.adviser.id && u.id !== chairUser.id);
    const filteredPanelists = candidatePanelists.slice(0, targetPanelistCount);

    const roster: Array<{
      user: typeof chairUser;
      role: "CHAIRMAN" | "ADVISER" | "PANELIST" | "FACILITATOR" | "RAPPORTEUR";
    }> = [
      { user: chairUser, role: "CHAIRMAN" },
      { user: opts.adviser, role: "ADVISER" },
      ...filteredPanelists.map((u) => ({ user: u, role: "PANELIST" as const })),
      { user: facilitatorUser, role: "FACILITATOR" },
      { user: rapporteurUser, role: "RAPPORTEUR" },
    ];

    const createdPanels: Array<{ id: string; role: string; user: typeof chairUser }> = [];
    for (const seat of roster) {
      const pa = await prisma.panelAssignment.create({
        data: { scheduleId: schedule.id, userId: seat.user.id, role: seat.role },
      });
      createdPanels.push({ id: pa.id, role: seat.role, user: seat.user });
    }

    const evaluatorPanels = createdPanels.filter(
      (p) => p.role === "CHAIRMAN" || p.role === "PANELIST",
    );
    const sampleMatrices: Array<
      [number, number, number, number, number, number, number, number, number]
    > = [
      [1.25, 1.25, 1.5, 1.25, 1.25, 1.25, 1.25, 1.25, 1.0],
      [1.25, 1.5, 1.25, 1.25, 1.5, 1.25, 1.25, 1.5, 1.0],
      [1.0, 1.25, 1.25, 1.5, 1.25, 1.25, 1.0, 1.25, 1.0],
      [1.5, 1.25, 1.5, 1.25, 1.25, 1.5, 1.25, 1.25, 1.25],
      [1.25, 1.25, 1.25, 1.25, 1.25, 1.25, 1.25, 1.25, 1.0],
      [1.25, 1.5, 1.25, 1.5, 1.25, 1.25, 1.25, 1.25, 1.0],
    ];
    for (let i = 0; i < evaluatorPanels.length; i++) {
      await createFinalizedV2Score({
        scheduleId: schedule.id,
        panelId: evaluatorPanels[i].id,
        scores: sampleMatrices[i % sampleMatrices.length],
        recommendations:
          "Well-structured methodology and clear oral articulation. Incorporate minor formatting refinements per EARIST style guide.",
        scoredAt: opts.defenseDate,
      });
    }

    await officialRecordService.ensureOralExamSummary(schedule.id);

    await prisma.defenseConclusion.create({
      data: {
        scheduleId: schedule.id,
        thesisId: opts.thesisId,
        outcome: "PASSED",
        finalRemarks:
          opts.defenseType === "FINAL_DEFENSE"
            ? "PASSED. Eligible for Research Databank archival submission."
            : "PASSED. Cleared to proceed to data gathering and Final Defense preparation.",
        concludedById: chairUser.id,
        concludedAt: opts.defenseDate,
      },
    });

    const bodyDoc = buildReportBody(
      `${opts.defenseType === "FINAL_DEFENSE" ? "Final" : "Proposal"} Defense Committee Report`,
      [
        `Researcher: ${opts.studentName} (${opts.studentNumber})`,
        `Official Title: ${opts.titleText}`,
        "All assigned evaluators submitted and e-signed their individual oral examination criteria.",
        "Committee Verdict: PASSED.",
      ],
    );
    const rapSnap = buildRapSigningSnapshot({
      scheduleId: schedule.id,
      thesisId: opts.thesisId,
      defenseType: opts.defenseType,
      studentName: opts.studentName,
      studentNumber: opts.studentNumber,
      programName: opts.programName,
      defenseDate: opts.defenseDate.toISOString().slice(0, 10),
      defenseTime: "10:00",
      venue: "EARIST Graduate School Boardroom",
      committee: roster.map((r) => ({
        role: r.role,
        userId: r.user.id,
        name: displayFullName(r.user),
      })),
      preparedByUserId: rapporteurUser.id,
      preparedByName: displayFullName(rapporteurUser),
      contentVersion: 1,
      frozenAt: opts.defenseDate.toISOString(),
      body: bodyDoc,
    });
    const rapHash = hashRapSnapshot(rapSnap);

    const rap = await prisma.rapReport.create({
      data: {
        scheduleId: schedule.id,
        thesisId: opts.thesisId,
        defenseType: opts.defenseType,
        reportDate: opts.defenseDate,
        venue: "EARIST Graduate School Boardroom",
        decisionsAndRecommendations: "PASSED with minor editorial refinements.",
        selectedTitle: opts.titleText,
        status: "FINALIZED",
        generatedById: rapporteurUser.id,
        generatedAt: opts.defenseDate,
        finalizedAt: opts.defenseDate,
        bodyDocument: bodyDoc,
        bodyVersion: 1,
        bodyUpdatedAt: opts.defenseDate,
        contentVersion: 1,
        frozenAt: opts.defenseDate,
        frozenById: rapporteurUser.id,
        frozenContent: rapSnap as never,
        frozenContentHash: rapHash,
      },
    });

    await prisma.rapReportSignature.createMany({
      data: evaluatorPanels.map((p) => ({
        rapId: rap.id,
        userId: p.user.id,
        roleAtDefense: p.role,
        required: true,
        isSigned: true,
        signatureData,
        signedAt: opts.defenseDate,
        signedContentHash: rapHash,
        signedContentVersion: 1,
      })),
    });

    return { schedule, rap };
  };

  // ── 8. Enrolled Students (13 Complete Lifecycle Scenarios) ────────────────
  let danielLiveScheduleId: string | null = null;

  for (const spec of DEFENSE_STUDENT_ACCOUNTS) {
    const program = resolveProgram(allPrograms, spec.programLookup);
    const isDismissed = spec.scenarioKey === "WCE_DISMISSED";
    const enrollDate = new Date("2025-08-01T00:00:00.000Z");
    const studentName = `${spec.firstName} ${spec.lastName}`;

    const user = await prisma.user.upsert({
      where: { email: spec.email },
      select: USER_SAFE_SELECT,
      update: {
        passwordHash,
        firstName: spec.firstName,
        lastName: spec.lastName,
        role: "STUDENT",
        isActive: !isDismissed,
      },
      create: {
        email: spec.email,
        passwordHash,
        firstName: spec.firstName,
        lastName: spec.lastName,
        role: "STUDENT",
        isActive: !isDismissed,
        student: {
          create: {
            studentNumber: spec.studentNumber,
            cellphone: spec.cellphone,
            programId: program.id,
            admissionStatus: isDismissed ? "DISMISSED" : "ENROLLED",
            enrollmentDate: enrollDate,
            residencyStartDate: enrollDate,
            curriculumType: "NEW",
          },
        },
      },
    });

    const student = await prisma.student.upsert({
      where: { userId: user.id },
      update: {
        studentNumber: spec.studentNumber,
        cellphone: spec.cellphone,
        programId: program.id,
        admissionStatus: isDismissed ? "DISMISSED" : "ENROLLED",
        enrollmentDate: enrollDate,
        residencyStartDate: enrollDate,
        curriculumType: "NEW",
      },
      create: {
        userId: user.id,
        studentNumber: spec.studentNumber,
        cellphone: spec.cellphone,
        programId: program.id,
        admissionStatus: isDismissed ? "DISMISSED" : "ENROLLED",
        enrollmentDate: enrollDate,
        residencyStartDate: enrollDate,
        curriculumType: "NEW",
      },
    });

    if (!isFresh) {
      await resetSingleStudentWorkflow(prisma, student.id);
    }

    const maxYears =
      program.maxResidencyYears ?? (program.programType === "DOCTORAL" ? 6 : 4);
    await prisma.residencyTracking.upsert({
      where: { studentId: student.id },
      update: { startDate: enrollDate, maxYears },
      create: { studentId: student.id, startDate: enrollDate, maxYears },
    });

    // Helper to record passed WCE
    const markWcePassed = async (certNum: string) => {
      await prisma.compExamRecord.create({
        data: {
          studentId: student.id,
          attemptNumber: 1,
          status: "PASSED",
          examDate: new Date("2026-05-15T00:00:00.000Z"),
          remarks: "Passed all Written Comprehensive Examination components.",
          recordedById: adminUser.id,
          certificateNumber: certNum,
          certificateIssuedAt: new Date("2026-05-20T00:00:00.000Z"),
        },
      });
    };

    switch (spec.scenarioKey) {
      case "VERIFIED_COR_COURSEWORK": {
        // Carlos Miguel Bautista: Verified real scanned COR (OCR-02-C) + Ongoing coursework
        const corPdf = await stageReferencePdf({
          sourcePath: DEFENSE_REFERENCE_PATHS.corCarlosBautista,
          namespace: "cor",
          destFilename: "defense-cor-carlos-bautista-mpa.pdf",
          originalFilename: "OCR-02-C_Scanned-PDF_MPA.pdf",
          fallbackMeta: {
            documentCategory: "Certificate of Registration (COR)",
            subjectName: studentName,
            identifierLabel: "Student Number",
            identifierValue: spec.studentNumber,
            programName: program.programName,
          },
        });
        const upload = await prisma.corUpload.create({
          data: {
            studentId: student.id,
            filePath: corPdf.filePath,
            storageKey: corPdf.storageKey,
            storageProvider: corPdf.storageProvider,
            originalFilename: corPdf.originalFilename,
            detectedMimeType: corPdf.detectedMimeType,
            sizeBytes: corPdf.sizeBytes,
            checksum: corPdf.checksum,
            checksumAlgorithm: corPdf.checksumAlgorithm,
            uploadedById: user.id,
            status: "VERIFIED",
            ocrStatus: "COMPLETED",
            reviewedById: adminUser.id,
            reviewedAt: new Date("2025-08-01T08:00:00.000Z"),
            uploadedAt: new Date("2025-07-28T08:00:00.000Z"),
            processedAt: new Date("2025-07-28T08:01:00.000Z"),
          },
        });
        await prisma.corRecord.create({
          data: {
            corUploadId: upload.id,
            studentId: student.id,
            registrationNumber: "2526221890",
            academicYear: "2025-2026",
            semester: "FIRST_SEM",
            college: "Graduate School",
            extractedProgramName: program.programName,
            extractedCurriculumYear: "2024-2025",
            extractedYearLevel: "1st Year",
            isAdminVerified: true,
            verificationMethod: "ADMIN_MANUAL",
            verifiedById: adminUser.id,
            verifiedAt: new Date("2025-08-01T08:00:00.000Z"),
          },
        });
        await corExtractor.processUpload(upload.id).catch(() => undefined);
        await seedCourseProgressForStudent(
          prisma,
          student.id,
          program.id,
          adminUser.id,
          "ONGOING",
        );
        break;
      }

      case "WCE_ONE_FAILED": {
        await seedCourseProgressForStudent(
          prisma,
          student.id,
          program.id,
          adminUser.id,
          "COMPLETE_PRE_THESIS",
        );
        await prisma.compExamRecord.create({
          data: {
            studentId: student.id,
            attemptNumber: 1,
            status: "FAILED",
            examDate: new Date("2026-05-15T00:00:00.000Z"),
            remarks: "Below 75% passing mark in Major component. Eligible for retake.",
            recordedById: adminUser.id,
          },
        });
        break;
      }

      case "WCE_DISMISSED": {
        for (let attempt = 1; attempt <= 3; attempt++) {
          await prisma.compExamRecord.create({
            data: {
              studentId: student.id,
              attemptNumber: attempt,
              status: "FAILED",
              examDate: new Date(`2026-0${attempt + 1}-15T00:00:00.000Z`),
              remarks:
                attempt === 3
                  ? "Failed 3rd attempt — automatically disqualified per Manual §7.15.4."
                  : `Failed WCE attempt #${attempt}.`,
              recordedById: adminUser.id,
            },
          });
        }
        break;
      }

      case "TITLE_READY": {
        await markWcePassed("WCE-2026-1004");
        await seedCourseProgressForStudent(
          prisma,
          student.id,
          program.id,
          adminUser.id,
          "COMPLETE_PRE_THESIS",
        );
        break;
      }

      case "TITLE_PENDING_REVIEW": {
        await markWcePassed("WCE-2026-1005");
        await seedCourseProgressForStudent(
          prisma,
          student.id,
          program.id,
          adminUser.id,
          "COMPLETE_PRE_THESIS",
        );
        const thesis = await prisma.thesisRecord.create({
          data: {
            studentId: student.id,
            stage: "TITLE",
            status: "PENDING",
            orNumber: "OR-2026-1005T",
            titleOrNumber: "OR-2026-1005T",
            amountPaid: 900,
            titleApplicationSubmittedAt: new Date(Date.now() - 24 * 3600_000),
          },
        });
        const proposedTitles = [
          "Instructional Supervision Strategies and Teacher Retention in Public Secondary Schools",
          "Digital Assessment Literacy Among School Heads in Metropolitan Manila",
          "Collaborative Professional Learning Communities and Academic Performance Outcomes",
        ];
        for (const titleText of proposedTitles) {
          await prisma.thesisTitle.create({
            data: { thesisId: thesis.id, titleText, isSelected: false },
          });
        }
        await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "TITLE",
          docType: "TITLE_PROPOSAL",
          destFilename: "defense-1005-title-proposal.pdf",
          originalFilename: "2026-1005_Title_Proposal_Package.pdf",
          category: "Title Proposal Package",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
        });
        await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "TITLE",
          docType: "COR",
          useRealCorPath: DEFENSE_REFERENCE_PATHS.corCarlosBautista,
          destFilename: "defense-1005-title-cor.pdf",
          originalFilename: "2026-1005_Title_COR.pdf",
          category: "Certificate of Registration (TITLE Defense)",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
        });
        await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "TITLE",
          docType: "RECEIPT",
          destFilename: "defense-1005-title-receipt.pdf",
          originalFilename: "2026-1005_Title_OR_Receipt.pdf",
          category: "Official Defense Fee Receipt (TITLE Defense)",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
          orNumber: "OR-2026-1005T",
        });
        break;
      }

      case "TITLE_SCHEDULED_DOCTORAL": {
        // Maricel Valdez (Ed.D.-EM): Scheduled Doctoral Title Defense with 8-seat committee!
        await markWcePassed("WCE-2026-2001");
        await seedCourseProgressForStudent(
          prisma,
          student.id,
          program.id,
          adminUser.id,
          "COMPLETE_PRE_THESIS",
        );
        const thesis = await prisma.thesisRecord.create({
          data: {
            studentId: student.id,
            stage: "TITLE",
            status: "SCHEDULED",
            orNumber: "OR-2026-2001T",
            titleOrNumber: "OR-2026-2001T",
            amountPaid: 900,
            titleApplicationSubmittedAt: futureUtcDate(-7),
          },
        });
        for (const t of [
          "Strategic Digital Governance Agility in Philippine State Universities and Colleges",
          "Equity-Driven Quality Assurance Frameworks for Graduate Teacher Education",
          "Transformational Leadership Competencies and Institutional Accreditation Readiness",
        ]) {
          await prisma.thesisTitle.create({
            data: { thesisId: thesis.id, titleText: t, isSelected: false },
          });
        }
        await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "TITLE",
          docType: "TITLE_PROPOSAL",
          destFilename: "defense-2001-title-proposal.pdf",
          originalFilename: "2026-2001_Doctoral_Title_Proposal.pdf",
          category: "Dissertation Title Proposal Package",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
        });
        await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "TITLE",
          docType: "COR",
          useRealCorPath: DEFENSE_REFERENCE_PATHS.corElenaMendoza,
          destFilename: "defense-2001-title-cor.pdf",
          originalFilename: "2026-2001_Doctoral_Title_COR.pdf",
          category: "Certificate of Registration (TITLE Defense)",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
        });
        await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "TITLE",
          docType: "RECEIPT",
          destFilename: "defense-2001-title-receipt.pdf",
          originalFilename: "2026-2001_Doctoral_Title_OR.pdf",
          category: "Official Defense Fee Receipt (TITLE Defense)",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
          orNumber: "OR-2026-2001T",
        });

        const sched = await prisma.defenseSchedule.create({
          data: {
            thesisId: thesis.id,
            defenseDate: futureUtcDate(4),
            defenseTime: utcTime(14),
            venueOrLink: "EARIST Graduate School Boardroom (Nagtahan)",
            defenseType: "TITLE_DEFENSE",
            sessionStatus: "SCHEDULED",
            setById: adminUser.id,
          },
        });
        const doctoralRoster: Array<{
          userId: string;
          role: "CHAIRMAN" | "PANELIST" | "FACILITATOR" | "RAPPORTEUR";
        }> = [
          { userId: chairUser.id, role: "CHAIRMAN" },
          { userId: adviserUser.id, role: "PANELIST" },
          { userId: anaUser.id, role: "PANELIST" },
          { userId: benjaminUser.id, role: "PANELIST" },
          { userId: external1User.id, role: "PANELIST" },
          { userId: external2User.id, role: "PANELIST" },
          { userId: facilitatorUser.id, role: "FACILITATOR" },
          { userId: rapporteurUser.id, role: "RAPPORTEUR" },
        ];
        await prisma.panelAssignment.createMany({
          data: doctoralRoster.map((r) => ({
            scheduleId: sched.id,
            userId: r.userId,
            role: r.role,
          })),
        });
        break;
      }

      case "TITLE_PASSED_ADVISER_READY": {
        await markWcePassed("WCE-2026-1006");
        const thesis = await prisma.thesisRecord.create({
          data: {
            studentId: student.id,
            stage: "TITLE",
            status: "PASSED",
            outcome: "PASSED",
            orNumber: "OR-2026-1006T",
            titleOrNumber: "OR-2026-1006T",
            amountPaid: 900,
            titleApplicationSubmittedAt: futureUtcDate(-20),
          },
        });
        await createPassedTitleDefense({
          thesisId: thesis.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          programType: program.programType,
          selectedTitleText:
            "Adaptive Scaffolding Techniques in College Calculus Instruction",
          altTitles: [
            "Formative Analytics in Mathematics Remediation Programs",
            "Visual Proof Tools and Abstract Algebra Comprehension",
          ],
          defenseDate: futureUtcDate(-12),
        });
        break;
      }

      case "ADVISER_PENDING_CONFORME": {
        await markWcePassed("WCE-2026-1007");
        const thesis = await prisma.thesisRecord.create({
          data: {
            studentId: student.id,
            stage: "TITLE",
            status: "PASSED",
            outcome: "PASSED",
            orNumber: "OR-2026-1007T",
            titleOrNumber: "OR-2026-1007T",
            amountPaid: 900,
            titleApplicationSubmittedAt: futureUtcDate(-25),
          },
        });
        const { schedule, conclusion } = await createPassedTitleDefense({
          thesisId: thesis.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          programType: program.programType,
          selectedTitleText:
            "Digital Peer-Support Interventions for Graduate Student Well-Being",
          altTitles: [
            "Counselor Burnout Prevention in Public Secondary Schools",
            "Career Readiness Counseling Models for Working Students",
          ],
          defenseDate: futureUtcDate(-15),
        });
        await createSignedAdviserRequest({
          studentId: student.id,
          studentUserId: user.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          requestedAdviser: adviserUser,
          sourceDefenseScheduleId: schedule.id,
          sourceConclusionId: conclusion.id,
          reason:
            "Dr. Marcial's feedback during my Title Defense directly strengthened my research framework and instrument design.",
          state: "PENDING_ADVISER",
          requestDate: futureUtcDate(-3),
        });
        break;
      }

      case "ADVISER_PENDING_DEAN": {
        await markWcePassed("WCE-2026-1008");
        const thesis = await prisma.thesisRecord.create({
          data: {
            studentId: student.id,
            stage: "TITLE",
            status: "PASSED",
            outcome: "PASSED",
            orNumber: "OR-2026-1008T",
            titleOrNumber: "OR-2026-1008T",
            amountPaid: 900,
            titleApplicationSubmittedAt: futureUtcDate(-28),
          },
        });
        const { schedule, conclusion } = await createPassedTitleDefense({
          thesisId: thesis.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          programType: program.programType,
          selectedTitleText:
            "Supply Chain Resilience and Digital Procurement Readiness Among Metro Manila SMEs",
          altTitles: [
            "Financial Literacy and Micro-Enterprise Sustainability",
            "Customer Retention Analytics in Local Retail Cooperatives",
          ],
          defenseDate: futureUtcDate(-18),
        });
        await createSignedAdviserRequest({
          studentId: student.id,
          studentUserId: user.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          requestedAdviser: adviserUser,
          sourceDefenseScheduleId: schedule.id,
          sourceConclusionId: conclusion.id,
          reason:
            "Dr. William Marcial specializes in Business Administration and provided essential methodological direction during Title Defense.",
          state: "CONFORMED_PENDING_DEAN",
          requestDate: futureUtcDate(-5),
        });
        break;
      }

      case "PROPOSAL_PENDING_ADVISER_REVIEW": {
        // Patricia Gomez: Active Adviser = Dr. William Marcial; uploaded REAL 91-page CAPSTONE-CH1-3.pdf awaiting GS-017 Certification!
        await markWcePassed("WCE-2026-1009");
        await seedCourseProgressForStudent(
          prisma,
          student.id,
          program.id,
          adminUser.id,
          "COMPLETE_PRE_THESIS",
        );
        const titleText =
          "Graduate School System Enhanced with AI for Entrance Evaluation, Thesis/Dissertation Monitoring, and Academic Analytics";
        const thesis = await prisma.thesisRecord.create({
          data: {
            studentId: student.id,
            stage: "TITLE",
            status: "PASSED",
            outcome: "PASSED",
            orNumber: "OR-2026-1009T",
            titleOrNumber: "OR-2026-1009T",
            amountPaid: 900,
            titleApplicationSubmittedAt: futureUtcDate(-40),
          },
        });
        const { schedule, conclusion } = await createPassedTitleDefense({
          thesisId: thesis.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          programType: program.programType,
          selectedTitleText: titleText,
          altTitles: [
            "Automated Citizen Document Verification in Local Public Administration",
            "Data-Driven Service Delivery Monitoring for State Agencies",
          ],
          defenseDate: futureUtcDate(-32),
        });
        const { assignment } = await createSignedAdviserRequest({
          studentId: student.id,
          studentUserId: user.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          requestedAdviser: adviserUser,
          sourceDefenseScheduleId: schedule.id,
          sourceConclusionId: conclusion.id,
          reason: "Requesting Dr. William Marcial as Thesis Adviser.",
          state: "APPROVED_FINALIZED",
          requestDate: futureUtcDate(-28),
        });
        await prisma.thesisRecord.update({
          where: { id: thesis.id },
          data: { assignmentId: assignment!.id },
        });
        const manuscriptDoc = await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "PROPOSAL",
          docType: "PROPOSAL_CHAPTERS",
          useRealManuscript: true,
          destFilename: "defense-1009-proposal-capstone-ch1-3.pdf",
          originalFilename: "2026-1009_Patricia_Gomez_Proposal_Chapters_1-3.pdf",
          category: "Proposal Manuscript (Chapters 1-3)",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
          manuscriptTitle: titleText,
        });
        await prisma.adviserCertification.create({
          data: {
            thesisId: thesis.id,
            adviserId: adviserUser.id,
            defenseStage: "PROPOSAL_DEFENSE",
            status: "AWAITING_REVIEW",
            reviewedDocumentId: manuscriptDoc.id,
          },
        });
        break;
      }

      case "PROPOSAL_LIVE_COLLABORATIVE": {
        // MAIN LIVE DEFENSE SHOWCASE: Daniel Ramos (MBA)
        // Session IN_PROGRESS with 91-page CAPSTONE-CH1-3.pdf, 3 evaluators already FINALIZED,
        // Chairman (Profile 3) & Panelist (Profile 4) ready to score live, Rapporteur (Profile 5) ready to finalize!
        await markWcePassed("WCE-2026-1010");
        await seedCourseProgressForStudent(
          prisma,
          student.id,
          program.id,
          adminUser.id,
          "COMPLETE_PRE_THESIS",
        );
        const titleText =
          "AI-Enhanced Graduate School Monitoring and Academic Analytics Platform for Higher Education Governance";
        const thesis = await prisma.thesisRecord.create({
          data: {
            studentId: student.id,
            stage: "PROPOSAL",
            status: "SCHEDULED",
            orNumber: "OR-2026-1010P",
            titleOrNumber: "OR-2026-1010T",
            proposalOrNumber: "OR-2026-1010P",
            amountPaid: 900,
            titleApplicationSubmittedAt: futureUtcDate(-55),
            proposalApplicationSubmittedAt: futureUtcDate(-10),
          },
        });
        const { schedule: titleSched, conclusion: titleConc } =
          await createPassedTitleDefense({
            thesisId: thesis.id,
            studentName,
            studentNumber: spec.studentNumber,
            programName: program.programName,
            programType: program.programType,
            selectedTitleText: titleText,
            altTitles: [
              "Predictive Student Residency Risk Tracking in Graduate Education",
              "Automated Thesis Workflow Compliance Monitoring in State Universities",
            ],
            defenseDate: futureUtcDate(-45),
          });
        const { assignment } = await createSignedAdviserRequest({
          studentId: student.id,
          studentUserId: user.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          requestedAdviser: anaUser,
          sourceDefenseScheduleId: titleSched.id,
          sourceConclusionId: titleConc.id,
          reason: "Dr. Ana Reyes brings strong research methodology and analytics expertise.",
          state: "APPROVED_FINALIZED",
          requestDate: futureUtcDate(-40),
        });
        await prisma.thesisRecord.update({
          where: { id: thesis.id },
          data: { assignmentId: assignment!.id },
        });

        const proposalManuscript = await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "PROPOSAL",
          docType: "PROPOSAL_CHAPTERS",
          useRealManuscript: true,
          destFilename: "defense-1010-proposal-capstone-ch1-3.pdf",
          originalFilename: "2026-1010_Daniel_Ramos_Proposal_Chapters_1-3.pdf",
          category: "Proposal Manuscript (Chapters 1-3)",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
          manuscriptTitle: titleText,
        });
        await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "PROPOSAL",
          docType: "COR",
          useRealCorPath: DEFENSE_REFERENCE_PATHS.corCarlosBautista,
          destFilename: "defense-1010-proposal-cor.pdf",
          originalFilename: "2026-1010_Proposal_COR.pdf",
          category: "Certificate of Registration (PROPOSAL Defense)",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
        });
        await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "PROPOSAL",
          docType: "RECEIPT",
          destFilename: "defense-1010-proposal-receipt.pdf",
          originalFilename: "2026-1010_Proposal_OR_Receipt.pdf",
          category: "Official Defense Fee Receipt (PROPOSAL Defense)",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
          orNumber: "OR-2026-1010P",
        });

        await prisma.adviserCertification.create({
          data: {
            thesisId: thesis.id,
            adviserId: anaUser.id,
            defenseStage: "PROPOSAL_DEFENSE",
            status: "ISSUED",
            reviewedDocumentId: proposalManuscript.id,
            reviewRemarks:
              "Chapters 1-3 reviewed and certified ready for Proposal Oral Defense.",
            signatureData,
            signedAt: futureUtcDate(-12),
            certifiedAt: futureUtcDate(-12),
          },
        });

        // LIVE IN_PROGRESS Collaborative Defense Schedule
        const liveSched = await prisma.defenseSchedule.create({
          data: {
            thesisId: thesis.id,
            manuscriptDocumentId: proposalManuscript.id,
            defenseDate: todaySlotDate,
            defenseTime: utcTime(10),
            venueOrLink: "EARIST Graduate School Conference Room B / MS Teams Hybrid",
            defenseType: "PROPOSAL_DEFENSE",
            sessionStatus: "IN_PROGRESS",
            setById: adminUser.id,
            rapporteurNotes:
              "Candidate Daniel Ramos presented Chapters 1-3 clearly. Panel commended the ISO/IEC 25010 evaluation instrument and RAG/OCR architecture. Minor refinement requested on sampling description in Chapter 3.",
          },
        });
        danielLiveScheduleId = liveSched.id;

        const liveChair = await prisma.panelAssignment.create({
          data: { scheduleId: liveSched.id, userId: chairUser.id, role: "CHAIRMAN" },
        });
        await prisma.panelAssignment.create({
          data: { scheduleId: liveSched.id, userId: anaUser.id, role: "ADVISER" },
        });
        const livePanel1 = await prisma.panelAssignment.create({
          data: { scheduleId: liveSched.id, userId: adviserUser.id, role: "PANELIST" },
        });
        const livePanel2 = await prisma.panelAssignment.create({
          data: { scheduleId: liveSched.id, userId: benjaminUser.id, role: "PANELIST" },
        });
        const livePanel3 = await prisma.panelAssignment.create({
          data: { scheduleId: liveSched.id, userId: external1User.id, role: "PANELIST" },
        });
        await prisma.panelAssignment.create({
          data: { scheduleId: liveSched.id, userId: facilitatorUser.id, role: "FACILITATOR" },
        });
        await prisma.panelAssignment.create({
          data: { scheduleId: liveSched.id, userId: rapporteurUser.id, role: "RAPPORTEUR" },
        });

        // 2 of 4 Master's Evaluators ALREADY FINALIZED so live demo only needs Profile 3 (Chairman) + Profile 4 (Dr. Marcial) to score!
        await createFinalizedV2Score({
          scheduleId: liveSched.id,
          panelId: livePanel2.id,
          scores: [1.25, 1.25, 1.5, 1.25, 1.25, 1.25, 1.25, 1.25, 1.0],
          recommendations:
            "Strong technical conceptual framework. Clarify sampling justification in Chapter 3.",
          scoredAt: new Date(Date.now() - 25 * 60_000),
        });
        await createFinalizedV2Score({
          scheduleId: liveSched.id,
          panelId: livePanel3.id,
          scores: [1.5, 1.25, 1.25, 1.5, 1.25, 1.25, 1.25, 1.5, 1.0],
          recommendations:
            "External review: commendable integration of OCR and STRIKE API. Add security note on data retention.",
          scoredAt: new Date(Date.now() - 15 * 60_000),
        });

        // Draft Rapporteur Committee Report body so Profile 5 sees rich pre-populated minutes ready to edit & finalize!
        const draftBody = buildReportBody("Proposal Defense Committee Minutes (Draft)", [
          "1. Opening & Presentation: Candidate Daniel Ramos presented Chapters 1 to 3 of the proposed graduate study.",
          "2. Committee Deliberation: Panel members commended the integration of OCR verification, STRIKE originality screening, and real-time analytics.",
          "3. Recommendations: Clarify purposive sampling criteria on page 59 and verify ISO/IEC 25010 table numbering.",
        ]);
        await prisma.rapReport.create({
          data: {
            scheduleId: liveSched.id,
            thesisId: thesis.id,
            defenseType: "PROPOSAL_DEFENSE",
            reportDate: todaySlotDate,
            venue: "EARIST Graduate School Conference Room B / MS Teams Hybrid",
            selectedTitle: titleText,
            status: "DRAFT",
            bodyDocument: draftBody,
            bodyVersion: 1,
            bodyUpdatedAt: now,
          },
        });

        // Seed 2 realistic manuscript annotations + replies on the 91-page CAPSTONE-CH1-3.pdf!
        const ann1 = await prisma.defenseAnnotation.create({
          data: {
            scheduleId: liveSched.id,
            thesisDocumentId: proposalManuscript.id,
            authorAssignmentId: liveChair.id,
            pageNumber: 7,
            selectedText:
              "Graduate education is regarded as an important component of higher education",
            anchorData: {
              rects: [{ x: 0.14, y: 0.28, width: 0.72, height: 0.025 }],
              prefix: "encouraging higher education institutions ",
              suffix: " because advanced learning, research development",
            },
            anchorVersion: 1,
          },
        });
        await prisma.defenseAnnotationComment.create({
          data: {
            annotationId: ann1.id,
            authorAssignmentId: liveChair.id,
            body: "Good opening framing. Consider adding 1-2 recent CHED graduate education citations here.",
          },
        });

        const ann2 = await prisma.defenseAnnotation.create({
          data: {
            scheduleId: liveSched.id,
            thesisDocumentId: proposalManuscript.id,
            authorAssignmentId: livePanel1.id,
            pageNumber: 18,
            selectedText: "Figure 1.1 Conceptual Framework",
            anchorData: {
              rects: [{ x: 0.34, y: 0.52, width: 0.32, height: 0.024 }],
              prefix: "",
              suffix: " Figure 1.1 presents the conceptual framework",
            },
            anchorVersion: 1,
          },
        });
        await prisma.defenseAnnotationComment.create({
          data: {
            annotationId: ann2.id,
            authorAssignmentId: livePanel1.id,
            body: "The IPO diagram clearly illustrates OCR, STRIKE, and RAG flows. Ensure the label 'Custom Role Users' matches the updated Restricted Admin terminology.",
          },
        });
        break;
      }

      case "FINAL_STRIKE_CLEARED_DOCTORAL": {
        // Lorenzo Torres (PhD-IP): Proposal Passed + STRIKE Cleared (8.4% similarity, 6.2% AI) + Final GS-017 Certified!
        await markWcePassed("WCE-2026-2002");
        await seedCourseProgressForStudent(
          prisma,
          student.id,
          program.id,
          adminUser.id,
          "COMPLETE_PRE_THESIS",
        );
        const titleText =
          "Organizational Psychological Safety, AI Workflow Adoption, and Employee Well-Being in Public Institutions";
        const thesis = await prisma.thesisRecord.create({
          data: {
            studentId: student.id,
            stage: "PROPOSAL",
            status: "PASSED",
            outcome: "PASSED",
            orNumber: "OR-2026-2002P",
            titleOrNumber: "OR-2026-2002T",
            proposalOrNumber: "OR-2026-2002P",
            amountPaid: 900,
            titleApplicationSubmittedAt: futureUtcDate(-90),
            proposalApplicationSubmittedAt: futureUtcDate(-50),
          },
        });
        const { schedule: titleSched, conclusion: titleConc } =
          await createPassedTitleDefense({
            thesisId: thesis.id,
            studentName,
            studentNumber: spec.studentNumber,
            programName: program.programName,
            programType: program.programType,
            selectedTitleText: titleText,
            altTitles: [
              "Leadership Coaching and Burnout Prevention in Higher Education",
              "Workplace Trust Antecedents in Hybrid Government Agencies",
            ],
            defenseDate: futureUtcDate(-80),
          });
        const { assignment } = await createSignedAdviserRequest({
          studentId: student.id,
          studentUserId: user.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          requestedAdviser: anaUser,
          sourceDefenseScheduleId: titleSched.id,
          sourceConclusionId: titleConc.id,
          reason: "Dr. Ana Reyes specializes in Industrial Psychology.",
          state: "APPROVED_FINALIZED",
          requestDate: futureUtcDate(-75),
        });
        await prisma.thesisRecord.update({
          where: { id: thesis.id },
          data: { assignmentId: assignment!.id },
        });

        const propDoc = await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "PROPOSAL",
          docType: "PROPOSAL_CHAPTERS",
          useRealManuscript: true,
          destFilename: "defense-2002-proposal-capstone-ch1-3.pdf",
          originalFilename: "2026-2002_Lorenzo_Torres_Proposal_Chapters_1-3.pdf",
          category: "Proposal Manuscript (Chapters 1-3)",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
          manuscriptTitle: titleText,
        });
        await prisma.adviserCertification.create({
          data: {
            thesisId: thesis.id,
            adviserId: anaUser.id,
            defenseStage: "PROPOSAL_DEFENSE",
            status: "ISSUED",
            reviewedDocumentId: propDoc.id,
            signatureData,
            signedAt: futureUtcDate(-55),
            certifiedAt: futureUtcDate(-55),
          },
        });
        await createConcludedScoredDefense({
          thesisId: thesis.id,
          defenseType: "PROPOSAL_DEFENSE",
          manuscriptDocumentId: propDoc.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          programType: program.programType,
          titleText,
          adviser: anaUser,
          defenseDate: futureUtcDate(-40),
        });

        // Final Manuscript + STRIKE Cleared Report + Final GS-017 Issued!
        const finalDoc = await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "FINAL",
          docType: "FINAL_MANUSCRIPT",
          useRealManuscript: true,
          destFilename: "defense-2002-final-manuscript.pdf",
          originalFilename: "2026-2002_Lorenzo_Torres_Final_Dissertation.pdf",
          category: "Final Dissertation Manuscript (Chapters 1-5)",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
          manuscriptTitle: titleText,
        });
        const strikeReport = await ensureSyntheticPdf({
          namespace: "evidence",
          filename: "defense-2002-strike-report.pdf",
          originalFilename: "2026-2002_STRIKE_Similarity_Report.pdf",
          documentCategory: "STRIKE Plagiarism & AI Originality Report",
          subjectName: studentName,
          identifierLabel: "Student Number",
          identifierValue: spec.studentNumber,
          programName: program.programName,
          details: [
            { label: "Manuscript Title", value: titleText },
            { label: "Similarity Index (Factor 1 / Factor 2)", value: "8.40% (Threshold: < 20.00%)" },
            { label: "AI-Generated Content Indicator", value: "6.20% (Low / Advisory Passed)" },
            { label: "Eligibility Verdict", value: "ELIGIBLE FOR FINAL DEFENSE" },
          ],
        });
        await prisma.plagiarismResult.create({
          data: {
            thesisId: thesis.id,
            thesisDocumentId: finalDoc.id,
            documentChecksumSha256: finalDoc.checksum,
            externalDocumentId: "STRIKE-DOC-2026-2002",
            status: "COMPLETED",
            filePath: strikeReport.filePath,
            reportStorageKey: strikeReport.storageKey,
            reportMimeType: "application/pdf",
            factor1: 8.4,
            factor2: 4.15,
            similarityPercentage: 8.4,
            aiDetectionFactor: 6.2,
            aiContentIndicator: 6.2,
            similarityThreshold: 20.0,
            isEligible: true,
            submittedById: user.id,
            submittedAt: futureUtcDate(-6),
            completedAt: futureUtcDate(-6),
          },
        });
        await prisma.adviserCertification.create({
          data: {
            thesisId: thesis.id,
            adviserId: anaUser.id,
            defenseStage: "FINAL_DEFENSE",
            status: "ISSUED",
            reviewedDocumentId: finalDoc.id,
            reviewRemarks:
              "Final dissertation passed STRIKE screening (8.4%) and is certified ready for Final Oral Defense.",
            signatureData,
            signedAt: futureUtcDate(-4),
            certifiedAt: futureUtcDate(-4),
          },
        });
        break;
      }

      case "FINAL_PASSED_DATABANK_PENDING": {
        // Clarissa Magbanua (MBA): Entire lifecycle completed -> Final Passed + Final RAP Finalized -> Databank PENDING_REVIEW!
        await markWcePassed("WCE-2026-1012");
        await seedCourseProgressForStudent(
          prisma,
          student.id,
          program.id,
          adminUser.id,
          "COMPLETE_ALL",
        );
        const titleText =
          "Digital Workflow Modernization and Service Efficiency in Graduate School Academic Operations";
        const thesis = await prisma.thesisRecord.create({
          data: {
            studentId: student.id,
            stage: "FINAL",
            status: "PASSED",
            outcome: "PASSED",
            orNumber: "OR-2026-1012F",
            titleOrNumber: "OR-2026-1012T",
            proposalOrNumber: "OR-2026-1012P",
            finalOrNumber: "OR-2026-1012F",
            amountPaid: 900,
            titleApplicationSubmittedAt: futureUtcDate(-120),
            proposalApplicationSubmittedAt: futureUtcDate(-75),
            finalApplicationSubmittedAt: futureUtcDate(-20),
          },
        });
        const { schedule: titleSched, conclusion: titleConc } =
          await createPassedTitleDefense({
            thesisId: thesis.id,
            studentName,
            studentNumber: spec.studentNumber,
            programName: program.programName,
            programType: program.programType,
            selectedTitleText: titleText,
            altTitles: [
              "Paperless Records Adoption Among Public Higher Education Staff",
              "Administrative Bottleneck Analysis in Graduate Admissions",
            ],
            defenseDate: futureUtcDate(-110),
          });
        const { assignment } = await createSignedAdviserRequest({
          studentId: student.id,
          studentUserId: user.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          requestedAdviser: adviserUser,
          sourceDefenseScheduleId: titleSched.id,
          sourceConclusionId: titleConc.id,
          reason: "Dr. William Marcial brings deep expertise in Graduate Business Management.",
          state: "APPROVED_FINALIZED",
          requestDate: futureUtcDate(-105),
        });
        await prisma.thesisRecord.update({
          where: { id: thesis.id },
          data: { assignmentId: assignment!.id },
        });

        const propDoc = await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "PROPOSAL",
          docType: "PROPOSAL_CHAPTERS",
          useRealManuscript: true,
          destFilename: "defense-1012-proposal-capstone-ch1-3.pdf",
          originalFilename: "2026-1012_Clarissa_Magbanua_Proposal.pdf",
          category: "Proposal Manuscript (Chapters 1-3)",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
          manuscriptTitle: titleText,
        });
        await prisma.adviserCertification.create({
          data: {
            thesisId: thesis.id,
            adviserId: adviserUser.id,
            defenseStage: "PROPOSAL_DEFENSE",
            status: "ISSUED",
            reviewedDocumentId: propDoc.id,
            signatureData,
            signedAt: futureUtcDate(-80),
            certifiedAt: futureUtcDate(-80),
          },
        });
        await createConcludedScoredDefense({
          thesisId: thesis.id,
          defenseType: "PROPOSAL_DEFENSE",
          manuscriptDocumentId: propDoc.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          programType: program.programType,
          titleText,
          adviser: adviserUser,
          defenseDate: futureUtcDate(-65),
        });

        const finalDoc = await attachStageDoc({
          thesisId: thesis.id,
          defenseStage: "FINAL",
          docType: "FINAL_MANUSCRIPT",
          useRealManuscript: true,
          destFilename: "defense-1012-final-manuscript.pdf",
          originalFilename: "2026-1012_Clarissa_Magbanua_Final_Thesis.pdf",
          category: "Final Thesis Manuscript (Chapters 1-5)",
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          uploaderUserId: user.id,
          manuscriptTitle: titleText,
        });
        const strikeReport = await ensureSyntheticPdf({
          namespace: "evidence",
          filename: "defense-1012-strike-report.pdf",
          originalFilename: "2026-1012_STRIKE_Similarity_Report.pdf",
          documentCategory: "STRIKE Plagiarism & AI Originality Report",
          subjectName: studentName,
          identifierLabel: "Student Number",
          identifierValue: spec.studentNumber,
          programName: program.programName,
          details: [
            { label: "Similarity Index", value: "6.80% (Threshold: < 20.00%)" },
            { label: "AI Indicator", value: "4.50% (Low)" },
            { label: "Verdict", value: "ELIGIBLE" },
          ],
        });
        await prisma.plagiarismResult.create({
          data: {
            thesisId: thesis.id,
            thesisDocumentId: finalDoc.id,
            documentChecksumSha256: finalDoc.checksum,
            externalDocumentId: "STRIKE-DOC-2026-1012",
            status: "COMPLETED",
            filePath: strikeReport.filePath,
            reportStorageKey: strikeReport.storageKey,
            reportMimeType: "application/pdf",
            factor1: 6.8,
            factor2: 3.1,
            similarityPercentage: 6.8,
            aiDetectionFactor: 4.5,
            aiContentIndicator: 4.5,
            similarityThreshold: 20.0,
            isEligible: true,
            submittedById: user.id,
            submittedAt: futureUtcDate(-25),
            completedAt: futureUtcDate(-25),
          },
        });
        await prisma.adviserCertification.create({
          data: {
            thesisId: thesis.id,
            adviserId: adviserUser.id,
            defenseStage: "FINAL_DEFENSE",
            status: "ISSUED",
            reviewedDocumentId: finalDoc.id,
            signatureData,
            signedAt: futureUtcDate(-22),
            certifiedAt: futureUtcDate(-22),
          },
        });
        await createConcludedScoredDefense({
          thesisId: thesis.id,
          defenseType: "FINAL_DEFENSE",
          manuscriptDocumentId: finalDoc.id,
          studentName,
          studentNumber: spec.studentNumber,
          programName: program.programName,
          programType: program.programType,
          titleText,
          adviser: adviserUser,
          defenseDate: futureUtcDate(-10),
        });

        // Stage real manuscript in repository/ and create PENDING_REVIEW Research Databank record!
        const repoManuscript = await stageReferencePdf({
          sourcePath: DEFENSE_REFERENCE_PATHS.manuscriptSample,
          namespace: "repository",
          destFilename: "defense-repo-1012-clarissa-magbanua.pdf",
          originalFilename: "2026-1012_Clarissa_Magbanua_Archival_Thesis.pdf",
          fallbackMeta: {
            documentCategory: "Archival Final Thesis",
            subjectName: studentName,
            identifierLabel: "Student Number",
            identifierValue: spec.studentNumber,
            programName: program.programName,
          },
        });
        await prisma.eLibrary.create({
          data: {
            thesisId: thesis.id,
            title: titleText,
            abstract:
              "Evaluates end-to-end digital workflow modernization across graduate admissions, defense scheduling, electronic signatures, and research archiving at EARIST Graduate School using the ISO/IEC 25010 software quality framework.",
            keywords:
              "Digital Workflow, Graduate School Operations, Electronic Signatures, Service Efficiency, ISO/IEC 25010",
            authorName: studentName,
            adviserName: displayFullName(adviserUser),
            programId: program.id,
            academicYear: "2025-2026",
            defenseYear: 2026,
            reviewStatus: "PENDING_REVIEW",
            fullPaperPath: repoManuscript.filePath,
            manuscriptStorageKey: repoManuscript.storageKey,
            manuscriptFilename: repoManuscript.originalFilename,
            manuscriptMimeType: "application/pdf",
            manuscriptSizeBytes: repoManuscript.sizeBytes,
            instrumentTitle: "Graduate Workflow Efficiency & ISO 25010 Survey Questionnaire",
            instrumentType: "SURVEY_QUESTIONNAIRE",
            isPublic: false,
          },
        });
        break;
      }
    }
  }
  console.log(`Seeded ${DEFENSE_STUDENT_ACCOUNTS.length} Enrolled Student accounts.`);

  // ── 9. Published Research Repository ETD Entries (5 Curated Real-PDF ETDs) ─
  for (let i = 0; i < PUBLISHED_REPOSITORY_SEEDS.length; i++) {
    const item = PUBLISHED_REPOSITORY_SEEDS[i];
    const program = resolveProgram(allPrograms, item.programLookup);
    const existing = await prisma.eLibrary.findFirst({
      where: { title: item.title, authorName: item.authorName },
    });
    const repoPdf = await stageReferencePdf({
      sourcePath: DEFENSE_REFERENCE_PATHS.manuscriptSample,
      namespace: "repository",
      destFilename: `defense-repo-published-${i + 1}.pdf`,
      originalFilename: `EARIST_ETD_${item.defenseYear}_0${i + 1}.pdf`,
      fallbackMeta: {
        documentCategory: "Published Graduate Research",
        subjectName: item.authorName,
        identifierLabel: "Academic Year",
        identifierValue: item.academicYear,
        programName: program.programName,
      },
    });
    if (!existing) {
      await prisma.eLibrary.create({
        data: {
          title: item.title,
          abstract: item.abstract,
          keywords: item.keywords,
          authorName: item.authorName,
          adviserName: item.adviserName,
          programId: program.id,
          academicYear: item.academicYear,
          defenseYear: item.defenseYear,
          reviewStatus: "PUBLISHED",
          reviewRemarks: "Verified archival submission approved for Research Repository publication.",
          reviewedById: adminUser.id,
          reviewedAt: futureUtcDate(-(30 + i * 7)),
          approvedById: adminUser.id,
          isPublic: true,
          publishedAt: futureUtcDate(-(28 + i * 7)),
          fullPaperPath: repoPdf.filePath,
          manuscriptStorageKey: repoPdf.storageKey,
          manuscriptFilename: repoPdf.originalFilename,
          manuscriptMimeType: "application/pdf",
          manuscriptSizeBytes: repoPdf.sizeBytes,
          instrumentTitle: item.instrumentTitle,
          instrumentType: item.instrumentType,
        },
      });
    }
  }
  console.log(
    `Ensured ${PUBLISHED_REPOSITORY_SEEDS.length} Published Research Repository ETD entries.`,
  );

  // ── 10. Actionable Notifications for Key Demo Profiles ────────────────────
  const seedNotifications: Array<{
    userId: string;
    title: string;
    message: string;
    type:
      | "DEFENSE_SCHEDULE"
      | "DEFENSE_ASSIGNMENT"
      | "ADVISER_ASSIGNMENT"
      | "REQUIREMENT_STATUS"
      | "ESIGN_REQUEST";
    relatedRecordType?: string;
    relatedRecordId?: string;
  }> = [
    {
      userId: adminUser.id,
      title: "COR Verification Pending — Mark Anthony Santos",
      message:
        "Scanned COR (OCR-02-A_Scanned-PDF_MAT-Electrical.pdf) has been OCR-processed and is ready for Admin verification.",
      type: "REQUIREMENT_STATUS",
    },
    {
      userId: adminUser.id,
      title: "Research Databank Submission Awaiting Publication Review",
      message:
        "Clarissa Magbanua submitted her approved Final Thesis to the Research Databank for review and Repository publication.",
      type: "REQUIREMENT_STATUS",
    },
    {
      userId: chairUser.id,
      title: "Live Proposal Defense In Progress — Daniel Ramos",
      message:
        "2 of 4 Master's evaluators have finalized their oral criteria. Please complete your Chairman evaluation in the Collaborative Defense Workspace.",
      type: "DEFENSE_ASSIGNMENT",
      relatedRecordType: "DefenseSchedule",
      relatedRecordId: danielLiveScheduleId ?? undefined,
    },
    {
      userId: chairUser.id,
      title: "Entrance Exam Essay Ready for Evaluation",
      message:
        "Applicant Isabel Fernandez (MAIE-HRM) has completed the entrance examination and awaits faculty essay grading.",
      type: "REQUIREMENT_STATUS",
    },
    {
      userId: adviserUser.id,
      title: "Pending Adviser Request (GS-020) — Andrea Bautista",
      message:
        "Andrea Bautista signed and submitted an Official Adviser Request (GS-020) requesting your CONFORME.",
      type: "ADVISER_ASSIGNMENT",
    },
    {
      userId: adviserUser.id,
      title: "Proposal Manuscript Ready for GS-017 Certification",
      message:
        "Patricia Gomez uploaded Chapters 1-3 for your Adviser review and e-signature certification.",
      type: "ESIGN_REQUEST",
    },
    {
      userId: rapporteurUser.id,
      title: "Rapporteur Minutes Ready to Finalize — Daniel Ramos",
      message:
        "Proposal Defense session is IN PROGRESS. Review and finalize the Committee Report notes once deliberation concludes.",
      type: "DEFENSE_ASSIGNMENT",
      relatedRecordType: "DefenseSchedule",
      relatedRecordId: danielLiveScheduleId ?? undefined,
    },
  ];
  for (const n of seedNotifications) {
    const exists = await prisma.notification.findFirst({
      where: { userId: n.userId, title: n.title },
    });
    if (!exists) {
      await prisma.notification.create({ data: n });
    }
  }

  // ── 11. Reconcile ExamSlot Seat Counters & Missing Curricula ──────────────
  const allSlots = await prisma.examSlot.findMany({ select: { id: true } });
  for (const slot of allSlots) {
    const taken = await prisma.entranceExamApplication.count({
      where: { slotId: slot.id, seatReleasedAt: null },
    });
    await prisma.examSlot.update({
      where: { id: slot.id },
      data: { slotsTaken: taken },
    });
  }
  await assignMissingStudentCurriculumVersions(prisma);

  // ── 11b. Optional Terms & Conditions compatibility (if migrated by feature branch) ─
  try {
    const colRows = await prisma.$queryRawUnsafe<Array<{ cnt: bigint | number }>>(
      `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'has_accepted_terms'`,
    );
    const hasTermsCol = Number(colRows?.[0]?.cnt ?? 0) > 0;
    if (hasTermsCol) {
      await prisma.$executeRawUnsafe(
        `UPDATE users
         SET has_accepted_terms = 1,
             terms_accepted_at = COALESCE(terms_accepted_at, NOW()),
             terms_version = '1.0'
         WHERE email <> 'paolo.villanueva@earist.edu.ph'`,
      );
      await prisma.$executeRawUnsafe(
        `UPDATE users
         SET has_accepted_terms = 0,
             terms_accepted_at = NULL,
             terms_version = NULL
         WHERE email = 'paolo.villanueva@earist.edu.ph'`,
      );
      console.log(
        "Marked seeded defense accounts as Terms-accepted (left paolo.villanueva@earist.edu.ph unaccepted for live Terms modal demo).",
      );
    }
  } catch {
    // Column not present or optional; ignore safely
  }

  // ── 12. Auto-Generate Printable Defense Accounts & GoLogin Playbook PDF ───
  const pdfPath = await generateDefenseAccountsPlaybookPdf();
  console.log(`\n✅ Defense Seed Complete!`);
  console.log(`📄 Printable Accounts & GoLogin Playbook PDF: ${pdfPath}`);
  console.log(`🔑 Uniform Password for all seeded accounts: ${DEFENSE_DEFAULT_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error("Defense seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
