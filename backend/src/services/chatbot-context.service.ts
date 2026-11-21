import prisma from "../config/database";
import { CorRepository } from "../repositories/cor.repository";
import { DashboardRepository } from "../repositories/admin-dashboard.repository";
import { DefenseApplicationsRepository } from "../repositories/defense-applications.repository";
import { PanelistDashboardRepository } from "../repositories/panelist-dashboard.repository";
import { buildEnrollmentSnapshot } from "./admin-dashboard.rules";
import { AdminDashboardService } from "./admin-dashboard.service";
import { AdviserRequestService } from "./adviser-request.service";
import { CurriculumService } from "./curriculum.service";
import { FinalAdviserReviewService } from "./final-adviser-review.service";
import { PanelistDashboardService } from "./panelist-dashboard.service";
import { ProposalAdviserReviewService } from "./proposal-adviser-review.service";
import {
  normalizeKnowledgeRole,
  type KnowledgeRole,
  type UserLiveStateContext,
} from "./chatbot-rag.service";

export interface AuthenticatedActor {
  userId: string;
  role: string;
}

const PAGE_TITLE_MAP: Array<{ prefix: string; title: string }> = [
  // Applicant portal
  { prefix: "/applicant/dashboard", title: "Applicant Dashboard" },
  { prefix: "/applicant/schedule", title: "Entrance Exam Schedule" },
  { prefix: "/applicant/exam", title: "Entrance Examination" },
  { prefix: "/applicant/results", title: "Entrance Exam Results" },
  { prefix: "/applicant/cor-upload", title: "COR Upload" },
  { prefix: "/applicant/profile", title: "Applicant Profile" },
  { prefix: "/applicant/notifications", title: "Applicant Notifications" },

  // Student portal
  { prefix: "/student/dashboard", title: "Student Dashboard" },
  { prefix: "/student/thesis/title-defense", title: "Title Defense" },
  { prefix: "/student/thesis/adviser-request", title: "Thesis Adviser Request" },
  { prefix: "/student/thesis/proposal-defense", title: "Proposal Defense" },
  { prefix: "/student/thesis/strike", title: "Plagiarism Check" },
  { prefix: "/student/plagiarism", title: "Plagiarism Check" },
  { prefix: "/student/thesis/final-defense", title: "Final Defense" },
  { prefix: "/student/thesis", title: "Thesis Journey Hub" },
  { prefix: "/student/repository/submit", title: "Research Repository Submission" },
  { prefix: "/student/repository", title: "Student Research Repository" },
  { prefix: "/student/curriculum", title: "Curriculum Checklist" },
  { prefix: "/student/journey", title: "Academic Journey" },
  { prefix: "/student/profile", title: "Student Profile" },
  { prefix: "/student/announcements", title: "Student Announcements" },
  { prefix: "/student/notifications", title: "Student Notifications" },

  // Faculty / Panelist portal (canonical /faculty/*, with /panelist/* normalized before matching)
  { prefix: "/faculty/defense-workspace", title: "Defense Workspace" },
  { prefix: "/faculty/defense-lobby", title: "Defense Lobby" },
  { prefix: "/faculty/defenses", title: "My Defenses" },
  { prefix: "/faculty/scoring", title: "Defense Scoring" },
  { prefix: "/faculty/adviser-requests", title: "Adviser Requests" },
  { prefix: "/faculty/adviser-reviews", title: "Adviser Manuscript Reviews" },
  { prefix: "/faculty/advisees", title: "My Advisees" },
  { prefix: "/faculty/essay-evaluations", title: "Essay Evaluations" },
  { prefix: "/faculty/signatures", title: "Rapporteur Signatures" },
  { prefix: "/faculty/materials", title: "Defense Materials" },
  { prefix: "/faculty/repository", title: "Faculty Research Repository" },
  { prefix: "/faculty/announcements", title: "Faculty Announcements" },
  { prefix: "/faculty/notifications", title: "Faculty Notifications" },
  { prefix: "/faculty/profile", title: "Faculty Profile" },
  { prefix: "/faculty/dashboard", title: "Faculty Dashboard" },
  { prefix: "/faculty", title: "Faculty Portal" },

  // Admin portal (specific sub-routes listed before parent prefixes)
  { prefix: "/admin/dashboard", title: "Admin Dashboard" },
  { prefix: "/admin/exam/applications", title: "Entrance Exam Applications" },
  { prefix: "/admin/exam/cor", title: "COR Submissions Verification" },
  { prefix: "/admin/exam/slots", title: "Exam Schedules & Slots" },
  { prefix: "/admin/exam/scores", title: "Exam Scores & Results" },
  { prefix: "/admin/exam/questions", title: "Exam Question Bank" },
  { prefix: "/admin/exam", title: "Admin Entrance Exam Management" },
  { prefix: "/admin/thesis/applications", title: "Defense Applications" },
  { prefix: "/admin/thesis/scheduling", title: "Defense Scheduling" },
  { prefix: "/admin/thesis/advisers", title: "Adviser Requests & Assignments" },
  { prefix: "/admin/thesis/defense-records", title: "Defense Records" },
  { prefix: "/admin/thesis/rap-reports", title: "Rapporteur Reports" },
  { prefix: "/admin/thesis", title: "Admin Thesis & Defense Management" },
  { prefix: "/admin/users/students", title: "Graduate Students Directory" },
  { prefix: "/admin/users/applicants", title: "Applicants Directory" },
  { prefix: "/admin/users/panelists", title: "Faculty & Panelists Directory" },
  { prefix: "/admin/users/administrators", title: "Administrators Directory" },
  { prefix: "/admin/users/roles", title: "Roles & Permissions" },
  { prefix: "/admin/users", title: "Admin User Management" },
  { prefix: "/admin/analytics", title: "Admin Academic Analytics" },
  { prefix: "/admin/repository", title: "Admin Research Repository" },
  { prefix: "/admin/memos", title: "Admin Announcements & Memos" },
  { prefix: "/admin/emails", title: "Admin Email Manager" },
  { prefix: "/admin/notifications", title: "Admin Notifications" },
  { prefix: "/admin/settings/storage", title: "Admin Storage Settings" },
  { prefix: "/admin/settings", title: "Admin System Settings" },
  { prefix: "/admin", title: "Admin Portal" },

  // Public & Auth pages
  { prefix: "/repository", title: "Public Research Repository" },
  { prefix: "/login", title: "Portal Sign In" },
  { prefix: "/register", title: "Applicant Registration" },
  { prefix: "/forgot-password", title: "Forgot Password" },
  { prefix: "/reset-password", title: "Reset Password" },
  { prefix: "/change-password", title: "Change Password" },
];

export function resolvePageTitle(rawPathname?: string): string {
  const pathname = (rawPathname ?? "/")
    .trim()
    .slice(0, 200)
    .replace(/^\/panelist(?=\/|$)/, "/faculty");
  if (pathname === "/" || pathname === "") {
    return "EARIST Graduate School Home";
  }
  for (const entry of PAGE_TITLE_MAP) {
    if (pathname.startsWith(entry.prefix)) {
      return entry.title;
    }
  }
  return "EARIST Graduate School Portal";
}

function formatFullName(user: {
  title?: string | null;
  firstName: string;
  lastName: string;
  suffix?: string | null;
}): string {
  return [user.title, user.firstName, user.lastName, user.suffix]
    .map((p) => (p ?? "").trim())
    .filter(Boolean)
    .join(" ");
}

function formatDateLabel(date: Date | null | undefined): string | null {
  if (!date) return null;
  try {
    return date.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return null;
  }
}

function formatTimeLabel(time: Date | null | undefined): string | null {
  if (!time) return null;
  try {
    const hours = time.getUTCHours();
    const minutes = time.getUTCMinutes();
    const period = hours >= 12 ? "PM" : "AM";
    const h12 = hours % 12 || 12;
    return `${h12}:${String(minutes).padStart(2, "0")} ${period} Philippine Time`;
  } catch {
    return null;
  }
}

function humanizeThesisStage(stage: string): string {
  switch (stage) {
    case "TITLE":
      return "Title Defense";
    case "PROPOSAL":
      return "Proposal Defense";
    case "FINAL":
      return "Final Defense";
    default:
      return stage;
  }
}

function humanizeThesisStatus(status: string): string {
  switch (status) {
    case "PENDING":
      return "Pending Review";
    case "APPROVED":
      return "Approved (Awaiting Schedule)";
    case "REJECTED":
      return "Returned / Rejected";
    case "SCHEDULED":
      return "Defense Scheduled";
    case "PASSED":
      return "Passed";
    case "FAILED":
      return "Did Not Pass";
    case "REVISION":
      return "For Revision";
    default:
      return status;
  }
}

function humanizeSessionStatus(status: string): string {
  switch (status) {
    case "UNSCHEDULED":
      return "Unscheduled";
    case "SCHEDULED":
      return "Scheduled";
    case "IN_PROGRESS":
      return "In Progress";
    case "AWAITING_CONCLUSION":
      return "Awaiting Conclusion";
    case "CONCLUDED":
      return "Concluded";
    case "CANCELLED":
      return "Cancelled";
    default:
      return status;
  }
}

function humanizeCorStatus(status: string): string {
  switch (status) {
    case "PENDING":
      return "Pending Administrator Verification";
    case "VERIFIED":
      return "Verified";
    case "REJECTED":
      return "Rejected (Re-upload Required)";
    default:
      return status;
  }
}

export async function buildLivePortalContext(
  actor: AuthenticatedActor | undefined,
  pathname: string,
): Promise<{
  role: KnowledgeRole;
  userContext: UserLiveStateContext;
}> {
  const pageTitle = resolvePageTitle(pathname);

  if (!actor?.userId) {
    return {
      role: "public",
      userContext: { pageTitle },
    };
  }

  const normalizedRole: KnowledgeRole =
    normalizeKnowledgeRole(actor.role) ?? "public";

  try {
    const user = await prisma.user.findUnique({
      where: { id: actor.userId },
      select: {
        id: true,
        title: true,
        firstName: true,
        lastName: true,
        suffix: true,
        role: true,
        adminAccessLevel: true,
      },
    });

    if (!user) {
      return {
        role: "public",
        userContext: { pageTitle },
      };
    }

    const userName = formatFullName(user);
    const verifiedRole = normalizeKnowledgeRole(user.role) ?? normalizedRole;

    if (verifiedRole === "applicant") {
      const applicantPageContext = await buildApplicantPageLiveContext(
        user.id,
        pathname,
        pageTitle,
      );

      return {
        role: "applicant",
        userContext: {
          userName,
          pageTitle,
          ...applicantPageContext,
        },
      };
    }

    if (verifiedRole === "student") {
      const studentPageContext = await buildStudentPageLiveContext(
        user.id,
        pathname,
        pageTitle,
      );

      return {
        role: "student",
        userContext: {
          userName,
          pageTitle,
          ...studentPageContext,
        },
      };
    }

    if (verifiedRole === "faculty") {
      const facultyPageContext = await buildFacultyPageLiveContext(
        user.id,
        pathname,
        pageTitle,
      );

      return {
        role: "faculty",
        userContext: {
          userName,
          pageTitle,
          ...facultyPageContext,
        },
      };
    }

    if (verifiedRole === "admin") {
      const adminPageContext = await buildAdminPageLiveContext(
        pathname,
        pageTitle,
      );

      return {
        role: "admin",
        userContext: {
          userName,
          pageTitle,
          ...adminPageContext,
        },
      };
    }

    return {
      role: verifiedRole,
      userContext: { userName, pageTitle },
    };
  } catch (err) {
    console.warn("Failed to build live chatbot portal context:", err);
    return {
      role: normalizedRole,
      userContext: { pageTitle },
    };
  }
}

interface PageScopedLiveContext {
  program?: string;
  activeStatusSummary?: string;
  liveDetailsSummary?: string;
  currentPageScopeHint: string;
}

function normalizePathname(rawPathname: string): string {
  const clean = (rawPathname ?? "/").trim().split("?")[0]?.split("#")[0] ?? "/";
  return clean.replace(/\/+$/, "") || "/";
}

function summarizeApplicantExamOutcome(
  latestExam:
    | {
        status: string;
        examDate: Date | null;
        examTime: Date | null;
        finalizedAt: Date | null;
        resultDecision: { decision: string } | null;
      }
    | undefined,
): { activeStatusSummary: string; detailLine: string; passed: boolean } {
  if (!latestExam) {
    return {
      activeStatusSummary: "No Entrance Exam Scheduled Yet",
      detailLine:
        "Entrance Examination: Not yet scheduled. Next step is booking an available schedule on the Entrance Exam Schedule page.",
      passed: false,
    };
  }

  const dateStr = formatDateLabel(latestExam.examDate);
  const timeStr = formatTimeLabel(latestExam.examTime);
  const whenStr = [dateStr, timeStr].filter(Boolean).join(" at ");

  if (latestExam.resultDecision?.decision === "PASSED_RECONSIDERED") {
    return {
      activeStatusSummary: "Entrance Exam Passed (Reconsidered)",
      detailLine: "Entrance Examination Outcome: Passed (Reconsidered).",
      passed: true,
    };
  }
  if (latestExam.status === "PASSED") {
    return {
      activeStatusSummary: "Entrance Exam Passed",
      detailLine: "Entrance Examination Outcome: Passed.",
      passed: true,
    };
  }
  if (latestExam.status === "FAILED") {
    return {
      activeStatusSummary: "Entrance Exam Did Not Meet Threshold",
      detailLine: "Entrance Examination Outcome: Did Not Meet Threshold.",
      passed: false,
    };
  }
  if (latestExam.status === "TAKEN" || latestExam.finalizedAt) {
    return {
      activeStatusSummary: "Awaiting Official Exam Result Release",
      detailLine:
        "Entrance Examination: Submitted and awaiting essay evaluation or official result release (scores remain confidential until officially released).",
      passed: false,
    };
  }
  if (latestExam.status === "PENDING" || latestExam.status === "APPROVED") {
    return {
      activeStatusSummary: whenStr
        ? `Entrance Exam Scheduled (${whenStr})`
        : "Entrance Exam Scheduled",
      detailLine: `Entrance Examination: Scheduled${whenStr ? ` on ${whenStr}` : ""}.`,
      passed: false,
    };
  }
  return {
    activeStatusSummary: `Entrance Exam (${latestExam.status.toLowerCase()})`,
    detailLine: `Entrance Examination Status: ${latestExam.status.replace(/_/g, " ")}.`,
    passed: false,
  };
}

/**
 * Builds strict current-page-only live data for Applicant portal pages.
 * Never exposes raw or unreleased exam scores, and returns no live exam
 * data on /applicant/exam (exam integrity) or non-data pages.
 */
async function buildApplicantPageLiveContext(
  userId: string,
  rawPathname: string,
  pageTitle: string,
): Promise<PageScopedLiveContext> {
  const pathname = normalizePathname(rawPathname);
  const scopeHint = `Only live data currently displayed on ${pageTitle} is available here. If the applicant asks about another section of their application, politely direct them to open that page inside their portal (such as Applicant Dashboard, Entrance Exam Schedule, Entrance Exam Results, or COR Upload). Never speculate about unreleased examination scores.`;

  // Non-live / exam-integrity pages (/applicant/exam, /applicant/profile, /applicant/notifications)
  if (
    pathname.startsWith("/applicant/exam") ||
    pathname.startsWith("/applicant/profile") ||
    pathname.startsWith("/applicant/notifications")
  ) {
    return {
      currentPageScopeHint: `No live exam schedule, result, or COR status is displayed on ${pageTitle}. If the applicant asks about their schedule, released result, or COR upload status, politely direct them to open Applicant Dashboard, Entrance Exam Schedule, Entrance Exam Results, or COR Upload.`,
    };
  }

  const student = await prisma.student.findUnique({
    where: { userId },
    select: {
      programId: true,
      program: { select: { programName: true } },
      examApplications: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          status: true,
          examDate: true,
          examTime: true,
          finalizedAt: true,
          resultDecision: { select: { decision: true } },
        },
      },
      corUploads: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { status: true },
      },
    },
  });

  const programName = student?.program?.programName;
  const latestExam = student?.examApplications[0];
  const latestCor = student?.corUploads[0];
  const examOutcome = summarizeApplicantExamOutcome(latestExam);

  // 1. /applicant/schedule — booking status + available active exam slots for program
  if (pathname.startsWith("/applicant/schedule")) {
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const activeSlots = student?.programId
      ? await prisma.examSlot.findMany({
          where: {
            programId: student.programId,
            isActive: true,
            examDate: { gte: startOfToday },
          },
          select: { maxSlots: true, slotsTaken: true },
        })
      : [];

    const openSlotsCount = activeSlots.filter(
      (s) => s.maxSlots > s.slotsTaken,
    ).length;
    const totalRemainingSeats = activeSlots.reduce(
      (sum, s) => sum + Math.max(0, s.maxSlots - s.slotsTaken),
      0,
    );

    const bookingLine =
      latestExam &&
      (latestExam.status === "PENDING" || latestExam.status === "APPROVED")
        ? examOutcome.detailLine
        : latestExam
          ? `Current Exam Application Status: ${examOutcome.activeStatusSummary}.`
          : "Current Booking: Not yet scheduled.";

    return {
      program: programName,
      activeStatusSummary: examOutcome.activeStatusSummary,
      liveDetailsSummary: `Entrance Exam Schedule: ${bookingLine} Available Upcoming Exam Slots for Your Program: ${openSlotsCount} open slot(s) (${totalRemainingSeats} remaining seat(s)).`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 2. /applicant/results — released outcome ONLY (zero unreleased score leak)
  if (pathname.startsWith("/applicant/results")) {
    return {
      program: programName,
      activeStatusSummary: examOutcome.activeStatusSummary,
      liveDetailsSummary: `Entrance Exam Results: ${examOutcome.detailLine}`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 3. /applicant/cor-upload — COR eligibility + latest COR verification status
  if (pathname.startsWith("/applicant/cor-upload")) {
    const corLine = latestCor
      ? `Latest COR Upload Status: ${humanizeCorStatus(latestCor.status)}.`
      : examOutcome.passed
        ? "Latest COR Upload Status: Eligible to upload your Certificate of Registration (COR) — not yet uploaded."
        : "Latest COR Upload Status: Locked until you pass the Entrance Examination and complete enrollment.";

    return {
      program: programName,
      activeStatusSummary: latestCor
        ? humanizeCorStatus(latestCor.status)
        : examOutcome.passed
          ? "Eligible for COR Upload"
          : "COR Upload Not Yet Unlocked",
      liveDetailsSummary: `COR Upload: ${corLine}`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 4. /applicant/dashboard (or bare /applicant)
  const parts = [examOutcome.detailLine];
  if (latestCor) {
    parts.push(`COR Upload Status: ${humanizeCorStatus(latestCor.status)}.`);
  }

  return {
    program: programName,
    activeStatusSummary: examOutcome.activeStatusSummary,
    liveDetailsSummary: parts.join(" "),
    currentPageScopeHint: scopeHint,
  };
}

async function fetchStudentCoreRecord(userId: string) {
  return prisma.student.findUnique({
    where: { userId },
    select: {
      id: true,
      studentNumber: true,
      admissionStatus: true,
      program: { select: { programName: true } },
      compExamRecords: {
        orderBy: { attemptNumber: "desc" },
        take: 1,
        select: { attemptNumber: true, status: true },
      },
      adviserAssignments: {
        where: { isActive: true },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          adviser: {
            select: {
              title: true,
              firstName: true,
              lastName: true,
              suffix: true,
            },
          },
        },
      },
      adviserRequests: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          adviserStatus: true,
          deanStatus: true,
          requestedAdviser: {
            select: {
              title: true,
              firstName: true,
              lastName: true,
              suffix: true,
            },
          },
        },
      },
      thesisRecords: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          stage: true,
          status: true,
          thesisTitles: {
            where: { isSelected: true },
            take: 1,
            select: { titleText: true },
          },
          defenseSchedules: {
            where: {
              sessionStatus: {
                in: ["SCHEDULED", "IN_PROGRESS", "AWAITING_CONCLUSION"],
              },
            },
            orderBy: { defenseDate: "desc" },
            take: 1,
            select: {
              defenseType: true,
              sessionStatus: true,
              defenseDate: true,
              defenseTime: true,
              venueOrLink: true,
            },
          },
          plagiarismResults: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { isEligible: true },
          },
        },
      },
    },
  });
}

function formatWceStatus(
  latestComp: { attemptNumber: number; status: string } | undefined,
): string {
  if (!latestComp) return "No Written Comprehensive Exam record yet";
  if (latestComp.status === "PASSED") return "Passed";
  if (latestComp.status === "FAILED") {
    return `Failed (Attempt ${latestComp.attemptNumber} of 3)`;
  }
  return "Pending";
}

function formatDefenseScheduleLine(
  schedule:
    | {
        defenseType: string;
        sessionStatus: string;
        defenseDate: Date | null;
        defenseTime: Date | null;
        venueOrLink: string | null;
      }
    | undefined,
): string | null {
  if (!schedule) return null;
  const whenStr = [
    formatDateLabel(schedule.defenseDate),
    formatTimeLabel(schedule.defenseTime),
  ]
    .filter(Boolean)
    .join(" at ");
  const venueStr = schedule.venueOrLink ? `, Venue: ${schedule.venueOrLink}` : "";
  return `${humanizeThesisStage(schedule.defenseType)} (${humanizeSessionStatus(schedule.sessionStatus)}${whenStr ? `, ${whenStr}` : ""}${venueStr})`;
}

/**
 * Builds strict current-page-only live data for Graduate Student portal pages.
 * Each page exposes ONLY the containers/records belonging to that page and
 * directs students to the appropriate page inside their portal for other records.
 */
async function buildStudentPageLiveContext(
  userId: string,
  rawPathname: string,
  pageTitle: string,
): Promise<PageScopedLiveContext> {
  const pathname = normalizePathname(rawPathname);
  const scopeHint = `Only live data currently displayed on ${pageTitle} is available here. If the student asks for personal records from another Student page, politely direct them to open that page inside their portal (such as Student Dashboard, Curriculum Checklist, Academic Journey, Thesis Journey Hub, Title Defense, Thesis Adviser Request, Proposal Defense, Plagiarism Check, Final Defense, or Student Research Repository).`;

  // 1. /student/curriculum — exact CurriculumService progress summary
  if (pathname.startsWith("/student/curriculum")) {
    const curriculumSvc = new CurriculumService();
    try {
      const checklist = await curriculumSvc.getStudentChecklistByUserId(userId);
      const s = checklist.summary;
      if (!s) {
        return {
          program: checklist.student.programName || undefined,
          activeStatusSummary: "No curriculum version assigned yet",
          liveDetailsSummary:
            "Curriculum Checklist: No active curriculum version is currently assigned to your program.",
          currentPageScopeHint: scopeHint,
        };
      }
      const gwaNote =
        s.unofficialGwa !== null
          ? `Unofficial GWA: ${s.unofficialGwa.toFixed(2)} (Retention GWA Threshold: ${s.retentionGwaThreshold.toFixed(2)}, ${s.meetsRetentionGwa ? "Meets retention requirement" : "Below retention threshold"}).`
          : `Unofficial GWA: Not yet computed (Retention GWA Threshold: ${s.retentionGwaThreshold.toFixed(2)}).`;

      const versionLabel = checklist.curriculumVersion
        ? `${checklist.curriculumVersion.label} (${checklist.curriculumVersion.curriculumType})`
        : "No curriculum version assigned";

      return {
        program: checklist.student.programName || undefined,
        activeStatusSummary: `${s.totalEarnedUnits} of ${s.totalRequiredUnits} units earned (${s.completionPercent}%)`,
        liveDetailsSummary: `Curriculum Checklist (${versionLabel}): Earned Units: ${s.totalEarnedUnits} of ${s.totalRequiredUnits} required (${s.completionPercent}% complete); Remaining Units: ${s.totalRemainingUnits}; In-Progress Units: ${s.totalInProgressUnits}; Verified Units: ${s.totalVerifiedUnits}. WCE Coursework Readiness: ${s.wceEarnedUnits} of ${s.wceRequiredUnits} WCE-required units (${s.wceReadinessStatus.replace(/_/g, " ")}). ${gwaNote} Encoded Courses: ${s.encodedCourseCount} (Verified: ${s.verifiedCourseCount}); INC Count: ${s.incCount}.`,
        currentPageScopeHint: scopeHint,
      };
    } catch {
      return {
        currentPageScopeHint: scopeHint,
      };
    }
  }

  // 2. Non-live-data Student pages (/student/profile, /student/announcements, /student/notifications)
  if (
    pathname.startsWith("/student/profile") ||
    pathname.startsWith("/student/announcements") ||
    pathname.startsWith("/student/notifications")
  ) {
    return {
      currentPageScopeHint: `No live thesis, curriculum, or exam counts are displayed on ${pageTitle}. If the student asks about their units, adviser, WCE, or defense schedule, politely explain that you only see live data on the current page and direct them to open Student Dashboard, Curriculum Checklist, or Thesis Journey Hub.`,
    };
  }

  const student = await fetchStudentCoreRecord(userId);
  const programName = student?.program?.programName;
  const latestComp = student?.compExamRecords[0];
  const activeAdviser = student?.adviserAssignments[0]?.adviser;
  const latestReq = student?.adviserRequests[0];
  const thesis = student?.thesisRecords[0];
  const approvedTitle = thesis?.thesisTitles[0]?.titleText;
  const activeSchedule = thesis?.defenseSchedules[0];
  const latestPlag = thesis?.plagiarismResults[0];

  // 3. /student/repository & /student/repository/submit
  if (pathname.startsWith("/student/repository")) {
    const [publishedCount, ownSubmission] = await Promise.all([
      prisma.eLibrary.count({ where: { isPublic: true } }),
      thesis?.id
        ? prisma.eLibrary.findUnique({
            where: { thesisId: thesis.id },
            select: { title: true, isPublic: true, publishedAt: true },
          })
        : Promise.resolve(null),
    ]);

    const ownStatus = ownSubmission
      ? `Your Repository Submission ("${ownSubmission.title.slice(0, 140)}"): ${ownSubmission.isPublic ? "Published publicly" : "Submitted and pending publication"}.`
      : "Your Repository Submission: Not yet submitted.";

    return {
      program: programName,
      activeStatusSummary: ownSubmission
        ? ownSubmission.isPublic
          ? "Repository submission published"
          : "Repository submission pending publication"
        : `${publishedCount} published repository works`,
      liveDetailsSummary: `Student Research Repository: ${ownStatus} Total Publicly Published Graduate Works in Archive: ${publishedCount}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 4. /student/thesis/title-defense
  if (pathname.startsWith("/student/thesis/title-defense")) {
    const parts = [
      `Written Comprehensive Exam Prerequisite: ${formatWceStatus(latestComp)}.`,
    ];
    if (thesis) {
      parts.push(
        `Current Thesis Stage: ${humanizeThesisStage(thesis.stage)} (${humanizeThesisStatus(thesis.status)}).`,
      );
      if (approvedTitle) {
        parts.push(`Approved Title: "${approvedTitle.slice(0, 220)}".`);
      }
      if (activeSchedule && /TITLE/i.test(activeSchedule.defenseType)) {
        parts.push(
          `Scheduled Title Defense: ${formatDefenseScheduleLine(activeSchedule)}.`,
        );
      }
    } else if (latestComp?.status === "PASSED") {
      parts.push("Title Defense Status: Eligible to submit a Title Defense application.");
    } else {
      parts.push("Title Defense Status: Locked until Written Comprehensive Exam is passed.");
    }

    return {
      program: programName,
      activeStatusSummary: thesis
        ? `${humanizeThesisStage(thesis.stage)} — ${humanizeThesisStatus(thesis.status)}`
        : latestComp?.status === "PASSED"
          ? "Eligible for Title Defense"
          : "Title Defense locked",
      liveDetailsSummary: parts.join(" "),
      currentPageScopeHint: scopeHint,
    };
  }

  // 5. /student/thesis/adviser-request
  if (pathname.startsWith("/student/thesis/adviser-request")) {
    const parts: string[] = [];
    if (activeAdviser) {
      parts.push(`Assigned Official Adviser: ${formatFullName(activeAdviser)}.`);
    } else if (latestReq) {
      const reqName = formatFullName(latestReq.requestedAdviser);
      const stageNote =
        latestReq.adviserStatus === "CONFORMED" && latestReq.deanStatus === "PENDING"
          ? "Adviser Conformed — Awaiting Dean Approval"
          : latestReq.adviserStatus === "PENDING"
            ? "Awaiting Adviser Conforme"
            : latestReq.deanStatus === "APPROVED"
              ? "Approved by Dean"
              : "Declined / Needs New Request";
      parts.push(`Latest Adviser Request (${reqName}): ${stageNote}.`);
    } else {
      parts.push("Adviser Request Status: No adviser assigned or requested yet.");
    }
    if (approvedTitle) {
      parts.push(`Approved Thesis Title: "${approvedTitle.slice(0, 220)}".`);
    }

    return {
      program: programName,
      activeStatusSummary: activeAdviser
        ? `Assigned Adviser: ${formatFullName(activeAdviser)}`
        : "No official adviser assigned yet",
      liveDetailsSummary: parts.join(" "),
      currentPageScopeHint: scopeHint,
    };
  }

  // 6. /student/thesis/proposal-defense
  if (pathname.startsWith("/student/thesis/proposal-defense")) {
    const parts: string[] = [];
    if (activeAdviser) {
      parts.push(`Assigned Adviser: ${formatFullName(activeAdviser)}.`);
    }
    if (thesis) {
      parts.push(
        `Current Thesis Stage: ${humanizeThesisStage(thesis.stage)} (${humanizeThesisStatus(thesis.status)}).`,
      );
      if (approvedTitle) {
        parts.push(`Approved Title: "${approvedTitle.slice(0, 220)}".`);
      }
      const schedLine = formatDefenseScheduleLine(activeSchedule);
      if (schedLine) {
        parts.push(`Upcoming Defense Session: ${schedLine}.`);
      }
    } else {
      parts.push("Proposal Defense Status: Not yet started (complete Title Defense and Adviser assignment first).");
    }

    return {
      program: programName,
      activeStatusSummary: thesis
        ? `${humanizeThesisStage(thesis.stage)} — ${humanizeThesisStatus(thesis.status)}`
        : "Proposal Defense not yet started",
      liveDetailsSummary: parts.join(" "),
      currentPageScopeHint: scopeHint,
    };
  }

  // 7. /student/thesis/strike or /student/plagiarism
  if (
    pathname.startsWith("/student/thesis/strike") ||
    pathname.startsWith("/student/plagiarism")
  ) {
    const plagStatus = latestPlag
      ? latestPlag.isEligible
        ? "Cleared for Final Defense (within the 20% similarity threshold)."
        : "Not Yet Cleared (requires revision and re-check)."
      : "No plagiarism clearance result recorded yet.";

    return {
      program: programName,
      activeStatusSummary: latestPlag?.isEligible
        ? "Plagiarism Check Cleared"
        : "Plagiarism Check Pending",
      liveDetailsSummary: `Plagiarism Check (STRIKE): ${plagStatus}${approvedTitle ? ` Approved Title: "${approvedTitle.slice(0, 180)}".` : ""}`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 8. /student/thesis/final-defense
  if (pathname.startsWith("/student/thesis/final-defense")) {
    const parts: string[] = [];
    if (activeAdviser) {
      parts.push(`Assigned Adviser: ${formatFullName(activeAdviser)}.`);
    }
    if (thesis) {
      parts.push(
        `Current Thesis Stage: ${humanizeThesisStage(thesis.stage)} (${humanizeThesisStatus(thesis.status)}).`,
      );
      if (approvedTitle) {
        parts.push(`Approved Title: "${approvedTitle.slice(0, 220)}".`);
      }
      if (latestPlag) {
        parts.push(
          `Plagiarism Clearance Prerequisite: ${latestPlag.isEligible ? "Cleared for Final Defense" : "Not Yet Cleared"}.`,
        );
      }
      const schedLine = formatDefenseScheduleLine(activeSchedule);
      if (schedLine) {
        parts.push(`Upcoming Defense Session: ${schedLine}.`);
      }
    } else {
      parts.push("Final Defense Status: Not yet unlocked.");
    }

    return {
      program: programName,
      activeStatusSummary: thesis
        ? `${humanizeThesisStage(thesis.stage)} — ${humanizeThesisStatus(thesis.status)}`
        : "Final Defense not yet unlocked",
      liveDetailsSummary: parts.join(" "),
      currentPageScopeHint: scopeHint,
    };
  }

  // 9. /student/dashboard, /student/thesis (Hub), /student/journey (overview pages)
  const parts: string[] = [];
  let activeStatusSummary = "Enrolled Graduate Student";

  if (student?.studentNumber) {
    parts.push(`Student Number: ${student.studentNumber}.`);
  }
  parts.push(`Written Comprehensive Exam: ${formatWceStatus(latestComp)}.`);

  if (activeAdviser) {
    parts.push(`Assigned Adviser: ${formatFullName(activeAdviser)}.`);
  } else if (latestReq && latestReq.deanStatus === "PENDING") {
    const reqName = formatFullName(latestReq.requestedAdviser);
    const stageNote =
      latestReq.adviserStatus === "CONFORMED"
        ? "Awaiting Dean Approval"
        : latestReq.adviserStatus === "PENDING"
          ? "Awaiting Adviser Conforme"
          : "Declined by Adviser";
    parts.push(`Latest Adviser Request (${reqName}): ${stageNote}.`);
  }

  if (thesis) {
    const stageLabel = humanizeThesisStage(thesis.stage);
    const statusLabel = humanizeThesisStatus(thesis.status);
    activeStatusSummary = `${stageLabel} — ${statusLabel}`;
    parts.push(`Current Thesis Stage: ${stageLabel} (${statusLabel}).`);
    if (approvedTitle) {
      parts.push(`Approved Title: "${approvedTitle.slice(0, 220)}".`);
    }
    const schedLine = formatDefenseScheduleLine(activeSchedule);
    if (schedLine) {
      parts.push(`Upcoming Defense Session: ${schedLine}.`);
    }
    if (latestPlag) {
      parts.push(
        `Plagiarism Check: ${latestPlag.isEligible ? "Cleared for Final Defense" : "Not Yet Cleared"}.`,
      );
    }
  } else if (latestComp?.status === "PASSED") {
    activeStatusSummary = "Eligible for Title Defense";
    parts.push("Thesis Journey: Eligible to submit a Title Defense application.");
  }

  return {
    program: programName,
    activeStatusSummary,
    liveDetailsSummary: parts.join(" "),
    currentPageScopeHint: scopeHint,
  };
}

/**
 * Builds strict current-page-only live data for Faculty / Panelist portal pages
 * (accepting both /faculty/* and /panelist/* routes). Reuses PanelistDashboardService
 * and authoritative adviser/review services so counts match the UI 1:1.
 */
async function buildFacultyPageLiveContext(
  userId: string,
  rawPathname: string,
  pageTitle: string,
): Promise<PageScopedLiveContext> {
  const pathname = normalizePathname(rawPathname).replace(
    /^\/panelist(?=\/|$)/,
    "/faculty",
  );
  const scopeHint = `Only live data currently displayed on ${pageTitle} is available here. If asked for live counts or records from another Faculty page, politely direct the faculty member to open that page (such as Faculty Dashboard, My Defenses, My Advisees, Essay Evaluations, Rapporteur Signatures, or Faculty Research Repository).`;

  // 1. /faculty/dashboard (or bare /faculty) — exact mirror of PanelistDashboardService
  if (pathname === "/faculty/dashboard" || pathname === "/faculty") {
    const dashboardService = new PanelistDashboardService();
    const [view, panelist] = await Promise.all([
      dashboardService.getDashboard(userId),
      prisma.panelist.findUnique({
        where: { userId },
        select: { canEvaluateEssays: true },
      }),
    ]);

    const attentionSummary =
      view.needsAttention.length > 0
        ? view.needsAttention
            .slice(0, 6)
            .map(
              (t) =>
                `${t.title}${t.studentName ? ` (${t.studentName})` : ""} — ${t.statusText}`,
            )
            .join("; ")
        : "None";

    const activeDefensesText =
      view.activeDefenses.length > 0
        ? view.activeDefenses
            .slice(0, 5)
            .map(
              (d) =>
                `${d.studentName} (${d.stageLabel}, Role: ${d.roleLabel}, Status: ${d.sessionStatusLabel})`,
            )
            .join("; ")
        : "None";

    const upcomingDefensesText =
      view.upcomingDefenses.length > 0
        ? view.upcomingDefenses
            .slice(0, 5)
            .map(
              (d) =>
                `${d.studentName} (${d.stageLabel}, Role: ${d.roleLabel}, ${d.defenseDate} at ${d.defenseTime}${d.venueOrLink ? `, ${d.venueOrLink}` : ""})`,
            )
            .join("; ")
        : "None scheduled";

    const parts = [
      `KPI Cards: Upcoming Defenses: ${view.kpis.upcomingDefenses}; Pending Tasks Needing Attention: ${view.kpis.pendingTasks}.`,
      `Needs Your Attention (${view.needsAttention.length} items): ${attentionSummary}.`,
      `Active Defenses (${view.activeDefenses.length}): ${activeDefensesText}.`,
      `Upcoming Defenses (${view.upcomingDefenses.length}): ${upcomingDefensesText}.`,
      `Waiting on Others: ${view.waitingOnOthers.length} item(s).`,
    ];

    if (panelist?.canEvaluateEssays) {
      const pendingEssays = await prisma.entranceExamApplication.count({
        where: { status: "TAKEN", score: { essayEvaluatedAt: null } },
      });
      parts.push(
        `Entrance Exam Essays Awaiting Evaluation (Essay Evaluator): ${pendingEssays}.`,
      );
    }

    return {
      activeStatusSummary: `${view.kpis.upcomingDefenses} upcoming defenses, ${view.kpis.pendingTasks} pending tasks`,
      liveDetailsSummary: parts.join(" "),
      currentPageScopeHint: scopeHint,
    };
  }

  // 2. /faculty/defenses, /faculty/defense-workspace, /faculty/defense-lobby, /faculty/scoring
  if (
    pathname.startsWith("/faculty/defenses") ||
    pathname.startsWith("/faculty/defense-workspace") ||
    pathname.startsWith("/faculty/defense-lobby") ||
    pathname.startsWith("/faculty/scoring")
  ) {
    const dashboardService = new PanelistDashboardService();
    const view = await dashboardService.getDashboard(userId);

    const scheduleMatch = pathname.match(
      /^\/faculty\/(?:defense-workspace|defense-lobby|scoring)\/([^/]+)$/,
    );
    const scheduleId = scheduleMatch?.[1];

    if (scheduleId) {
      const assignment = await prisma.panelAssignment.findFirst({
        where: { userId, scheduleId, isActive: true },
        include: {
          schedule: {
            include: {
              thesis: {
                include: {
                  student: {
                    include: {
                      user: { select: { firstName: true, lastName: true } },
                      program: { select: { programName: true } },
                    },
                  },
                  thesisTitles: {
                    where: { isSelected: true },
                    take: 1,
                    select: { titleText: true },
                  },
                },
              },
            },
          },
        },
      });

      if (assignment) {
        const studentName =
          `${assignment.schedule.thesis.student.user.firstName} ${assignment.schedule.thesis.student.user.lastName}`.trim();
        const dateStr = formatDateLabel(assignment.schedule.defenseDate);
        const timeStr = formatTimeLabel(assignment.schedule.defenseTime);
        const titleText =
          assignment.schedule.thesis.thesisTitles[0]?.titleText;
        return {
          activeStatusSummary: `${studentName} — ${humanizeThesisStage(assignment.schedule.defenseType)} (${humanizeSessionStatus(assignment.schedule.sessionStatus)})`,
          liveDetailsSummary: `Current Defense Session: Student: ${studentName} (${assignment.schedule.thesis.student.program.programName}); Defense Type: ${humanizeThesisStage(assignment.schedule.defenseType)}; Your Committee Role: ${assignment.role}; Session Status: ${humanizeSessionStatus(assignment.schedule.sessionStatus)}${dateStr ? `; Schedule: ${dateStr}${timeStr ? ` at ${timeStr}` : ""}` : ""}${assignment.schedule.venueOrLink ? `; Venue/Link: ${assignment.schedule.venueOrLink}` : ""}${titleText ? `; Approved Title: "${titleText.slice(0, 180)}"` : ""}.`,
          currentPageScopeHint: scopeHint,
        };
      }
    }

    const activeText =
      view.activeDefenses.length > 0
        ? view.activeDefenses
            .slice(0, 6)
            .map(
              (d) =>
                `${d.studentName} (${d.stageLabel}, Role: ${d.roleLabel}, Status: ${d.sessionStatusLabel})`,
            )
            .join("; ")
        : "None";
    const upcomingText =
      view.upcomingDefenses.length > 0
        ? view.upcomingDefenses
            .slice(0, 6)
            .map(
              (d) =>
                `${d.studentName} (${d.stageLabel}, Role: ${d.roleLabel}, ${d.defenseDate} at ${d.defenseTime})`,
            )
            .join("; ")
        : "None scheduled";

    return {
      activeStatusSummary: `${view.activeDefenses.length} active defenses, ${view.upcomingDefenses.length} upcoming defenses`,
      liveDetailsSummary: `My Assigned Defenses: Active/In-Progress (${view.activeDefenses.length}): ${activeText}. Upcoming Scheduled (${view.upcomingDefenses.length}): ${upcomingText}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 3. /faculty/advisees, /faculty/adviser-requests, /faculty/adviser-reviews
  if (
    pathname.startsWith("/faculty/advisees") ||
    pathname.startsWith("/faculty/adviser-requests") ||
    pathname.startsWith("/faculty/adviser-reviews")
  ) {
    const adviserReqSvc = new AdviserRequestService();
    const proposalReviewSvc = new ProposalAdviserReviewService();
    const finalReviewSvc = new FinalAdviserReviewService();

    const [activeAdvisees, adviserRequests, proposalTasks, finalTasks] =
      await Promise.all([
        prisma.adviserAssignment.findMany({
          where: { adviserId: userId, isActive: true },
          include: {
            student: {
              include: {
                user: { select: { firstName: true, lastName: true } },
                program: { select: { programName: true } },
                thesisRecords: {
                  orderBy: { createdAt: "desc" },
                  take: 1,
                  select: { stage: true, status: true },
                },
              },
            },
          },
        }),
        adviserReqSvc.listMyAdviserRequests(userId),
        proposalReviewSvc.listReviewTasks(userId),
        finalReviewSvc.listReviewTasks(userId),
      ]);

    const pendingIncomingReqs = adviserRequests.filter(
      (r) => String(r.adviserStatus) === "PENDING" && String(r.status) === "PENDING",
    );
    const pendingProposalReviews = proposalTasks.filter(
      (t) => String(t.reviewStatus) === "PENDING",
    );
    const pendingFinalReviews = finalTasks.filter(
      (t) => String(t.reviewStatus) === "PENDING",
    );

    const adviseeSummary =
      activeAdvisees.length > 0
        ? activeAdvisees
            .slice(0, 5)
            .map((a) => {
              const name =
                `${a.student.user.firstName} ${a.student.user.lastName}`.trim();
              const latest = a.student.thesisRecords[0];
              const stageInfo = latest
                ? `${humanizeThesisStage(latest.stage)} (${humanizeThesisStatus(latest.status)})`
                : "No active thesis record";
              return `${name} (${a.student.program.programName} — ${stageInfo})`;
            })
            .join("; ")
        : "None";

    return {
      activeStatusSummary: `${activeAdvisees.length} of 5 active advisees, ${pendingIncomingReqs.length} pending adviser requests`,
      liveDetailsSummary: `My Advisees & Adviser Queues: Active Advisees: ${activeAdvisees.length} of 5 maximum cap (${adviseeSummary}). Pending Incoming Adviser Requests: ${pendingIncomingReqs.length}. Pending Proposal Manuscript Reviews: ${pendingProposalReviews.length}. Pending Final Manuscript Reviews: ${pendingFinalReviews.length}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 4. /faculty/essay-evaluations
  if (pathname.startsWith("/faculty/essay-evaluations")) {
    const panelist = await prisma.panelist.findUnique({
      where: { userId },
      select: { canEvaluateEssays: true },
    });

    if (!panelist?.canEvaluateEssays) {
      return {
        activeStatusSummary: "Not assigned as an entrance exam essay evaluator",
        liveDetailsSummary:
          "Essay Evaluations: Your faculty account is not currently designated as an Entrance Exam Essay Evaluator.",
        currentPageScopeHint: scopeHint,
      };
    }

    const [pendingEssays, evaluatedByMe] = await Promise.all([
      prisma.entranceExamApplication.count({
        where: { status: "TAKEN", score: { essayEvaluatedAt: null } },
      }),
      prisma.entranceExamScore.count({
        where: { gradedById: userId, essayEvaluatedAt: { not: null } },
      }),
    ]);

    return {
      activeStatusSummary: `${pendingEssays} essays awaiting evaluation`,
      liveDetailsSummary: `Essay Evaluations: Entrance Exam Essays Awaiting Evaluation: ${pendingEssays}; Essays Previously Evaluated by You: ${evaluatedByMe}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 5. /faculty/signatures
  if (pathname.startsWith("/faculty/signatures")) {
    const panelistRepo = new PanelistDashboardRepository();
    const [pendingSlots, signedSlots] = await Promise.all([
      panelistRepo.getPendingRapSlots(userId),
      panelistRepo.getSignedRapSlots(userId),
    ]);

    return {
      activeStatusSummary: `${pendingSlots.length} RAP reports awaiting your signature`,
      liveDetailsSummary: `Rapporteur Report Signatures: Pending Your Signature: ${pendingSlots.length}; Already Signed by You: ${signedSlots.length}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 6. /faculty/repository
  if (pathname.startsWith("/faculty/repository")) {
    const publishedCount = await prisma.eLibrary.count({
      where: { isPublic: true },
    });
    return {
      activeStatusSummary: `${publishedCount} published theses/dissertations in repository`,
      liveDetailsSummary: `Faculty Research Repository: Total Published Graduate Research Entries: ${publishedCount}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 7. Non-live-data Faculty pages (/faculty/profile, /faculty/announcements, /faculty/notifications, /faculty/materials)
  return {
    currentPageScopeHint: `No live defense, advisee, or evaluation counts are displayed on ${pageTitle}. If the faculty member asks for live counts or queues, politely explain that you only see live data on the current page and direct them to open Faculty Dashboard, My Defenses, My Advisees, or Essay Evaluations.`,
  };
}

/**
 * Builds strict current-page-only live data for Administrator portal pages.
 * Reuses authoritative read models (AdminDashboardService, DashboardRepository,
 * DefenseApplicationsRepository, CorRepository) so chatbot numbers match the
 * rendered UI containers 1:1 with zero drift.
 */
async function buildAdminPageLiveContext(
  rawPathname: string,
  pageTitle: string,
): Promise<PageScopedLiveContext> {
  const pathname = normalizePathname(rawPathname);
  const scopeHint = `Only live data currently displayed on ${pageTitle} is available here. If asked for live counts or records from another Admin page, politely direct the administrator to open that page (such as Admin Dashboard, Entrance Exam Applications, COR Submissions Verification, Exam Schedules & Slots, Exam Scores & Results, Exam Question Bank, Defense Applications, Defense Scheduling, Adviser Requests & Assignments, Defense Records, Rapporteur Reports, Graduate Students Directory, Applicants Directory, Faculty & Panelists Directory, Administrators Directory, Admin Research Repository, Admin Announcements & Memos, or Admin Email Manager).`;

  // 1. /admin/dashboard (or bare /admin) — exact mirror of AdminDashboardService
  if (pathname === "/admin/dashboard" || pathname === "/admin") {
    const dashboardService = new AdminDashboardService();
    const data = await dashboardService.getDashboardData();

    const mastersCount =
      data.enrollment.byDegreeLevel.find((d) => d.degreeLevel === "MASTERS")
        ?.count ?? 0;
    const doctoralCount =
      data.enrollment.byDegreeLevel.find((d) => d.degreeLevel === "DOCTORAL")
        ?.count ?? 0;

    const topProgramsText =
      data.enrollment.topPrograms.length > 0
        ? data.enrollment.topPrograms
            .map(
              (p) =>
                `${p.programName} (${p.degreeLevel === "DOCTORAL" ? "Doctoral" : "Master's"}: ${p.count})`,
            )
            .join("; ")
        : "None";

    const titleCount =
      data.thesisPipeline.find((row) => row.stage === "TITLE")?.count ?? 0;
    const proposalCount =
      data.thesisPipeline.find((row) => row.stage === "PROPOSAL")?.count ?? 0;
    const finalCount =
      data.thesisPipeline.find((row) => row.stage === "FINAL")?.count ?? 0;
    const totalActiveThesis = titleCount + proposalCount + finalCount;

    const totalAttentionItems =
      data.needsAttention.defenseApplications +
      data.needsAttention.corSubmissions +
      data.needsAttention.defensesReadyForScheduling +
      data.needsAttention.adviserRequestsForDeanReview;

    const upcomingText =
      data.upcomingDefenses.length > 0
        ? data.upcomingDefenses
            .map(
              (d) =>
                `${d.studentName} (${humanizeThesisStage(d.defenseType)}, ${d.defenseDate} at ${d.defenseTime}${d.venueOrLink ? `, ${d.venueOrLink}` : ""})`,
            )
            .join("; ")
        : "None scheduled";

    const parts = [
      `KPI Cards: Enrolled Graduate Students: ${data.kpis.enrolledStudents}; Defense Applications to Review: ${data.kpis.defenseApplicationsToReview}; Defenses Ready for Scheduling: ${data.kpis.defensesReadyForScheduling}; COR Submissions to Review: ${data.kpis.corSubmissionsToReview}.`,
      `Needs Your Attention (${totalAttentionItems} items total): Defense Applications to Review: ${data.needsAttention.defenseApplications}; COR Submissions to Review: ${data.needsAttention.corSubmissions}; Defenses Ready for Scheduling: ${data.needsAttention.defensesReadyForScheduling}; Adviser Requests for Dean Review: ${data.needsAttention.adviserRequestsForDeanReview}.`,
      `Enrollment Snapshot: ${data.enrollment.total} enrolled graduate students (${mastersCount} Master's, ${doctoralCount} Doctoral). Top Programs by Enrollment: ${topProgramsText}.`,
      `Students by Thesis Stage (${totalActiveThesis} students with an active thesis record): Title: ${titleCount}; Proposal: ${proposalCount}; Final: ${finalCount}.`,
      `Upcoming Defenses (${data.upcomingDefenses.length} shown): ${upcomingText}.`,
      `Workflow Monitoring: Defenses Awaiting Conclusion: ${data.workflowMonitoring.defensesAwaitingConclusion}; RAP Reports Awaiting Signatures: ${data.workflowMonitoring.rapReportsAwaitingSignatures}.`,
    ];

    return {
      activeStatusSummary: `${data.kpis.enrolledStudents} enrolled graduate students, ${totalAttentionItems} items needing attention`,
      liveDetailsSummary: parts.join(" "),
      currentPageScopeHint: scopeHint,
    };
  }

  // 2. /admin/exam/applications
  if (pathname.startsWith("/admin/exam/applications")) {
    const [total, pending, approved, taken, passed, failed] = await Promise.all([
      prisma.entranceExamApplication.count(),
      prisma.entranceExamApplication.count({ where: { status: "PENDING" } }),
      prisma.entranceExamApplication.count({ where: { status: "APPROVED" } }),
      prisma.entranceExamApplication.count({ where: { status: "TAKEN" } }),
      prisma.entranceExamApplication.count({ where: { status: "PASSED" } }),
      prisma.entranceExamApplication.count({ where: { status: "FAILED" } }),
    ]);

    return {
      activeStatusSummary: `${total} total entrance exam applications`,
      liveDetailsSummary: `Entrance Exam Applications: Total: ${total}; Pending: ${pending}; Approved / Scheduled: ${approved}; Taken (Awaiting Evaluation/Release): ${taken}; Passed: ${passed}; Failed: ${failed}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 3. /admin/exam/cor
  if (pathname.startsWith("/admin/exam/cor")) {
    const corRepo = new CorRepository();
    const [pendingQueue, verifiedCount, rejectedCount] = await Promise.all([
      corRepo.getPendingUploads(),
      prisma.corUpload.count({ where: { status: "VERIFIED" } }),
      prisma.corUpload.count({ where: { status: "REJECTED" } }),
    ]);

    return {
      activeStatusSummary: `${pendingQueue.length} COR submissions awaiting verification`,
      liveDetailsSummary: `COR Submissions Verification: Pending Verification (actionable queue): ${pendingQueue.length}; Verified: ${verifiedCount}; Rejected: ${rejectedCount}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 4. /admin/exam/slots
  if (pathname.startsWith("/admin/exam/slots")) {
    const slots = await prisma.examSlot.findMany({
      select: { isActive: true, maxSlots: true, slotsTaken: true },
    });
    const activeSlots = slots.filter((s) => s.isActive);
    const totalCapacity = activeSlots.reduce((sum, s) => sum + s.maxSlots, 0);
    const totalBooked = activeSlots.reduce((sum, s) => sum + s.slotsTaken, 0);
    const remaining = Math.max(0, totalCapacity - totalBooked);

    return {
      activeStatusSummary: `${activeSlots.length} active exam slots (${remaining} remaining seats)`,
      liveDetailsSummary: `Exam Schedules & Slots: Total Slots Configured: ${slots.length}; Active Slots: ${activeSlots.length}; Total Active Capacity: ${totalCapacity}; Seats Booked: ${totalBooked}; Remaining Seats: ${remaining}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 5. /admin/exam/scores
  if (pathname.startsWith("/admin/exam/scores")) {
    const [pendingEssayEval, evaluatedAwaitingRelease, passedCount, failedCount] =
      await Promise.all([
        prisma.entranceExamApplication.count({
          where: { status: "TAKEN", score: { essayEvaluatedAt: null } },
        }),
        prisma.entranceExamApplication.count({
          where: { status: "TAKEN", score: { essayEvaluatedAt: { not: null } } },
        }),
        prisma.entranceExamApplication.count({ where: { status: "PASSED" } }),
        prisma.entranceExamApplication.count({ where: { status: "FAILED" } }),
      ]);

    return {
      activeStatusSummary: `${pendingEssayEval} awaiting essay evaluation, ${evaluatedAwaitingRelease} ready for result release`,
      liveDetailsSummary: `Exam Scores & Results: Awaiting Essay Evaluation: ${pendingEssayEval}; Essay Evaluated & Awaiting Official Release: ${evaluatedAwaitingRelease}; Released Passed: ${passedCount}; Released Failed: ${failedCount}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 6. /admin/exam/questions
  if (pathname.startsWith("/admin/exam/questions")) {
    const [totalQuestions, mcQuestions, essayQuestions, activeSelected] =
      await Promise.all([
        prisma.examQuestion.count(),
        prisma.examQuestion.count({ where: { type: "MULTIPLE_CHOICE" } }),
        prisma.examQuestion.count({ where: { type: "ESSAY" } }),
        prisma.examQuestionSelection.count(),
      ]);

    return {
      activeStatusSummary: `${totalQuestions} questions in bank (${activeSelected} active)`,
      liveDetailsSummary: `Exam Question Bank: Total Questions: ${totalQuestions}; Multiple Choice: ${mcQuestions}; Essay: ${essayQuestions}; Selected Active Questions: ${activeSelected}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 7. /admin/thesis/applications
  if (pathname.startsWith("/admin/thesis/applications")) {
    const defenseAppsRepo = new DefenseApplicationsRepository();
    const [needsReview, ready, totalRecords] = await Promise.all([
      defenseAppsRepo.getDefenseApplicationsPaginated({
        page: 1,
        pageSize: 1,
        bucket: "NEEDS_REVIEW",
      }),
      defenseAppsRepo.getDefenseApplicationsPaginated({
        page: 1,
        pageSize: 1,
        bucket: "READY",
      }),
      prisma.thesisRecord.count(),
    ]);

    return {
      activeStatusSummary: `${needsReview.total} defense applications to review, ${ready.total} ready for scheduling`,
      liveDetailsSummary: `Defense Applications: Needs Review: ${needsReview.total}; Approved & Ready for Scheduling: ${ready.total}; Total Thesis Records: ${totalRecords}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 8. /admin/thesis/scheduling
  if (pathname.startsWith("/admin/thesis/scheduling")) {
    const defenseAppsRepo = new DefenseApplicationsRepository();
    const dashboardRepo = new DashboardRepository();
    const [ready, upcoming, awaitingConclusion] = await Promise.all([
      defenseAppsRepo.getDefenseApplicationsPaginated({
        page: 1,
        pageSize: 1,
        bucket: "READY",
      }),
      dashboardRepo.getUpcomingDefenses(5),
      dashboardRepo.getDefensesAwaitingConclusionCount(),
    ]);
    const upcomingText =
      upcoming.length > 0
        ? upcoming
            .map(
              (d) =>
                `${d.studentName} (${humanizeThesisStage(d.defenseType)}, ${d.defenseDate} at ${d.defenseTime})`,
            )
            .join("; ")
        : "None scheduled";

    return {
      activeStatusSummary: `${ready.total} defenses ready for scheduling, ${upcoming.length} upcoming`,
      liveDetailsSummary: `Defense Scheduling: Ready for Scheduling: ${ready.total}; Upcoming Scheduled Defenses (${upcoming.length} shown): ${upcomingText}; Defenses Awaiting Conclusion: ${awaitingConclusion}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 9. /admin/thesis/advisers
  if (pathname.startsWith("/admin/thesis/advisers")) {
    const dashboardRepo = new DashboardRepository();
    const [deanReviewCount, awaitingAdviserCount, activeAssignments] =
      await Promise.all([
        dashboardRepo.getAdviserRequestsForDeanReviewCount(),
        prisma.adviserRequest.count({
          where: { status: "PENDING", adviserStatus: "PENDING" },
        }),
        prisma.adviserAssignment.count({ where: { isActive: true } }),
      ]);

    return {
      activeStatusSummary: `${deanReviewCount} adviser requests awaiting Dean review`,
      liveDetailsSummary: `Adviser Requests & Assignments: Awaiting Dean Review (Adviser Conformed): ${deanReviewCount}; Awaiting Adviser Conforme: ${awaitingAdviserCount}; Active Adviser Assignments: ${activeAssignments}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 10. /admin/thesis/defense-records
  if (pathname.startsWith("/admin/thesis/defense-records")) {
    const [scheduled, inProgress, awaitingConclusion, concluded, cancelled] =
      await Promise.all([
        prisma.defenseSchedule.count({ where: { sessionStatus: "SCHEDULED" } }),
        prisma.defenseSchedule.count({ where: { sessionStatus: "IN_PROGRESS" } }),
        prisma.defenseSchedule.count({
          where: { sessionStatus: "AWAITING_CONCLUSION" },
        }),
        prisma.defenseSchedule.count({ where: { sessionStatus: "CONCLUDED" } }),
        prisma.defenseSchedule.count({ where: { sessionStatus: "CANCELLED" } }),
      ]);

    return {
      activeStatusSummary: `${concluded} concluded defenses, ${scheduled} scheduled`,
      liveDetailsSummary: `Defense Records: Scheduled: ${scheduled}; In Progress: ${inProgress}; Awaiting Conclusion: ${awaitingConclusion}; Concluded: ${concluded}; Cancelled: ${cancelled}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 11. /admin/thesis/rap-reports
  if (pathname.startsWith("/admin/thesis/rap-reports")) {
    const dashboardRepo = new DashboardRepository();
    const [awaitingSignatures, draftCount, finalizedCount, totalReports] =
      await Promise.all([
        dashboardRepo.getRapReportsAwaitingSignaturesCount(),
        prisma.rapReport.count({ where: { status: "DRAFT" } }),
        prisma.rapReport.count({
          where: { status: { in: ["ALL_SIGNED", "FINALIZED"] } },
        }),
        prisma.rapReport.count(),
      ]);

    return {
      activeStatusSummary: `${awaitingSignatures} RAP reports awaiting signatures`,
      liveDetailsSummary: `Rapporteur Reports: Total Reports: ${totalReports}; Draft: ${draftCount}; Awaiting Signatures: ${awaitingSignatures}; All Signed / Finalized: ${finalizedCount}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 12. /admin/users/students
  if (pathname.startsWith("/admin/users/students")) {
    const dashboardRepo = new DashboardRepository();
    const enrolledRows = await dashboardRepo.getEnrolledStudents();
    const snapshot = buildEnrollmentSnapshot(enrolledRows);
    const mastersCount =
      snapshot.byDegreeLevel.find((d) => d.degreeLevel === "MASTERS")?.count ??
      0;
    const doctoralCount =
      snapshot.byDegreeLevel.find((d) => d.degreeLevel === "DOCTORAL")?.count ??
      0;
    const topProgramsText =
      snapshot.topPrograms.length > 0
        ? snapshot.topPrograms
            .map((p) => `${p.programName}: ${p.count}`)
            .join("; ")
        : "None";

    return {
      activeStatusSummary: `${snapshot.total} enrolled graduate students`,
      liveDetailsSummary: `Graduate Students Directory: Total Enrolled Students: ${snapshot.total} (Master's: ${mastersCount}, Doctoral: ${doctoralCount}). Top Programs: ${topProgramsText}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 13. /admin/users/applicants
  if (pathname.startsWith("/admin/users/applicants")) {
    const [totalApplicants, scheduledApps, takenApps, passedApps, failedApps] =
      await Promise.all([
        prisma.student.count({ where: { admissionStatus: "APPLICANT" } }),
        prisma.entranceExamApplication.count({
          where: { status: { in: ["PENDING", "APPROVED"] } },
        }),
        prisma.entranceExamApplication.count({ where: { status: "TAKEN" } }),
        prisma.entranceExamApplication.count({ where: { status: "PASSED" } }),
        prisma.entranceExamApplication.count({ where: { status: "FAILED" } }),
      ]);

    return {
      activeStatusSummary: `${totalApplicants} applicants currently in applicant status`,
      liveDetailsSummary: `Applicants Directory: Active Applicants (Not Yet Promoted to Enrolled): ${totalApplicants}; Entrance Exam Applications — Scheduled/Pending: ${scheduledApps}, Taken (Awaiting Evaluation/Release): ${takenApps}, Passed: ${passedApps}, Failed: ${failedApps}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 14. /admin/users/panelists
  if (pathname.startsWith("/admin/users/panelists")) {
    const [activePanelists, essayEvaluators] = await Promise.all([
      prisma.panelist.count({ where: { user: { isActive: true } } }),
      prisma.panelist.count({
        where: { user: { isActive: true }, canEvaluateEssays: true },
      }),
    ]);

    return {
      activeStatusSummary: `${activePanelists} active faculty/panelists`,
      liveDetailsSummary: `Faculty & Panelists Directory: Active Faculty / Panelists: ${activePanelists}; Authorized Entrance Exam Essay Evaluators: ${essayEvaluators}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 15. /admin/users/administrators
  if (pathname.startsWith("/admin/users/administrators")) {
    const [activeAdmins, fullAdmins, restrictedAdmins] = await Promise.all([
      prisma.user.count({ where: { role: "ADMIN", isActive: true } }),
      prisma.user.count({
        where: { role: "ADMIN", isActive: true, adminAccessLevel: "FULL" },
      }),
      prisma.user.count({
        where: { role: "ADMIN", isActive: true, adminAccessLevel: "RESTRICTED" },
      }),
    ]);

    return {
      activeStatusSummary: `${activeAdmins} active administrators`,
      liveDetailsSummary: `Administrators Directory: Active Administrators: ${activeAdmins} (Full Access: ${fullAdmins}, Restricted Access: ${restrictedAdmins}).`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 16. /admin/users/roles
  if (pathname.startsWith("/admin/users/roles")) {
    const [admins, panelists, students, applicants, customRoles] =
      await Promise.all([
        prisma.user.count({ where: { role: "ADMIN", isActive: true } }),
        prisma.user.count({
          where: { role: { in: ["PANELIST", "FACULTY"] }, isActive: true },
        }),
        prisma.user.count({ where: { role: "STUDENT", isActive: true } }),
        prisma.user.count({ where: { role: "APPLICANT", isActive: true } }),
        prisma.customRole.count(),
      ]);

    return {
      activeStatusSummary: `${admins + panelists + students + applicants} active accounts across 4 roles`,
      liveDetailsSummary: `Roles & Permissions: Active Administrators: ${admins}; Active Faculty/Panelists: ${panelists}; Active Graduate Students: ${students}; Active Applicants: ${applicants}; Custom Roles Configured: ${customRoles}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 17. /admin/repository
  if (pathname.startsWith("/admin/repository")) {
    const [totalEntries, publicEntries, privateEntries] = await Promise.all([
      prisma.eLibrary.count(),
      prisma.eLibrary.count({ where: { isPublic: true } }),
      prisma.eLibrary.count({ where: { isPublic: false } }),
    ]);

    return {
      activeStatusSummary: `${publicEntries} published repository entries (${totalEntries} total)`,
      liveDetailsSummary: `Admin Research Repository: Total Repository Entries: ${totalEntries}; Publicly Published: ${publicEntries}; Unpublished / Pending Review: ${privateEntries}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 18. /admin/memos
  if (pathname.startsWith("/admin/memos")) {
    const [activeMemos, sentMemos, archivedMemos] = await Promise.all([
      prisma.memo.count({ where: { isArchived: false } }),
      prisma.memo.count({ where: { isArchived: false, sentAt: { not: null } } }),
      prisma.memo.count({ where: { isArchived: true } }),
    ]);

    return {
      activeStatusSummary: `${activeMemos} active announcements & memos`,
      liveDetailsSummary: `Admin Announcements & Memos: Active Memos: ${activeMemos}; Sent / Published: ${sentMemos}; Archived: ${archivedMemos}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 19. /admin/emails
  if (pathname.startsWith("/admin/emails")) {
    const [activeTemplates, sentLogs, queuedLogs, failedLogs] =
      await Promise.all([
        prisma.emailTemplate.count({ where: { isActive: true } }),
        prisma.emailLog.count({ where: { status: "SENT" } }),
        prisma.emailLog.count({ where: { status: "QUEUED" } }),
        prisma.emailLog.count({ where: { status: "FAILED" } }),
      ]);

    return {
      activeStatusSummary: `${activeTemplates} active email templates, ${sentLogs} sent logs`,
      liveDetailsSummary: `Admin Email Manager: Active Templates: ${activeTemplates}; Email Delivery Logs — Sent: ${sentLogs}, Queued: ${queuedLogs}, Failed: ${failedLogs}.`,
      currentPageScopeHint: scopeHint,
    };
  }

  // 20. Non-live-data Admin pages (/admin/analytics, /admin/settings, /admin/notifications)
  return {
    currentPageScopeHint: `No live operational database counts are displayed on ${pageTitle}. If the administrator asks for live counts or records (such as enrolled students, pending CORs, defense applications, exam slots, or user totals), politely explain that you only view live data on the current page and direct them to open Admin Dashboard or the relevant Admin management page.`,
  };
}
