import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    count: vi.fn(),
  },
  student: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  panelist: {
    findUnique: vi.fn(),
    count: vi.fn(),
  },
  corUpload: {
    count: vi.fn(),
  },
  examSlot: {
    findMany: vi.fn(),
  },
  entranceExamApplication: {
    count: vi.fn(),
  },
  entranceExamScore: {
    count: vi.fn(),
  },
  examQuestion: {
    count: vi.fn(),
  },
  examQuestionSelection: {
    count: vi.fn(),
  },
  thesisRecord: {
    count: vi.fn(),
  },
  defenseSchedule: {
    count: vi.fn(),
  },
  panelAssignment: {
    findFirst: vi.fn(),
  },
  adviserRequest: {
    count: vi.fn(),
  },
  adviserAssignment: {
    count: vi.fn(),
    findMany: vi.fn(),
  },
  rapReport: {
    count: vi.fn(),
  },
  eLibrary: {
    count: vi.fn(),
  },
  memo: {
    count: vi.fn(),
  },
  emailTemplate: {
    count: vi.fn(),
  },
  emailLog: {
    count: vi.fn(),
  },
  customRole: {
    count: vi.fn(),
  },
}));

const mockGetDashboardData = vi.hoisted(() => vi.fn());
const mockGetEnrolledStudents = vi.hoisted(() => vi.fn());
const mockGetPanelistDashboard = vi.hoisted(() => vi.fn());
const mockGetStudentChecklist = vi.hoisted(() => vi.fn());

vi.mock("../src/config/database", () => ({
  default: mockPrisma,
}));

vi.mock("../src/services/admin-dashboard.service", () => ({
  AdminDashboardService: class {
    getDashboardData = mockGetDashboardData;
  },
}));

vi.mock("../src/services/panelist-dashboard.service", () => ({
  PanelistDashboardService: class {
    getDashboard = mockGetPanelistDashboard;
  },
}));

vi.mock("../src/services/curriculum.service", () => ({
  CurriculumService: class {
    getStudentChecklistByUserId = mockGetStudentChecklist;
  },
}));

vi.mock("../src/repositories/admin-dashboard.repository", () => ({
  DashboardRepository: class {
    getEnrolledStudents = mockGetEnrolledStudents;
    getAdviserRequestsForDeanReviewCount = vi.fn().mockResolvedValue(0);
    getDefensesAwaitingConclusionCount = vi.fn().mockResolvedValue(1);
    getRapReportsAwaitingSignaturesCount = vi.fn().mockResolvedValue(2);
    getUpcomingDefenses = vi.fn().mockResolvedValue([]);
  },
}));

import {
  buildLivePortalContext,
  resolvePageTitle,
} from "../src/services/chatbot-context.service";

describe("chatbot-context.service — Phase 1 Current-Page-Only Admin Context", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "admin-1",
      title: null,
      firstName: "Registrar",
      lastName: "Admin",
      suffix: null,
      role: "ADMIN",
      adminAccessLevel: "FULL",
    });
  });

  it("resolves specific Admin sub-route titles accurately", () => {
    expect(resolvePageTitle("/admin/dashboard")).toBe("Admin Dashboard");
    expect(resolvePageTitle("/admin/exam/cor")).toBe(
      "COR Submissions Verification",
    );
    expect(resolvePageTitle("/admin/thesis/scheduling")).toBe(
      "Defense Scheduling",
    );
    expect(resolvePageTitle("/admin/users/students")).toBe(
      "Graduate Students Directory",
    );
    expect(resolvePageTitle("/admin/settings/storage")).toBe(
      "Admin Storage Settings",
    );
  });

  it("mirrors authoritative AdminDashboardService metrics 1:1 on /admin/dashboard (no 13 vs 3 drift)", async () => {
    mockGetDashboardData.mockResolvedValueOnce({
      kpis: {
        enrolledStudents: 31,
        defenseApplicationsToReview: 4,
        defensesReadyForScheduling: 3,
        corSubmissionsToReview: 2,
      },
      needsAttention: {
        defenseApplications: 4,
        corSubmissions: 2,
        defensesReadyForScheduling: 3,
        adviserRequestsForDeanReview: 0,
      },
      enrollment: {
        total: 31,
        byDegreeLevel: [
          { degreeLevel: "MASTERS", count: 27 },
          { degreeLevel: "DOCTORAL", count: 4 },
        ],
        topPrograms: [
          {
            programName: "Master in Business Administration (MBA)",
            degreeLevel: "MASTERS",
            count: 3,
          },
          {
            programName: "Master in Public Administration (MPA)",
            degreeLevel: "MASTERS",
            count: 3,
          },
        ],
      },
      thesisPipeline: [
        { stage: "TITLE", count: 13 },
        { stage: "PROPOSAL", count: 7 },
        { stage: "FINAL", count: 3 },
      ],
      upcomingDefenses: [
        {
          scheduleId: "sched-1",
          studentName: "Maricel Valdez",
          studentNumber: "GS-2026-0010",
          programName: "MBA",
          defenseType: "PROPOSAL",
          defenseDate: "2026-11-23",
          defenseTime: "14:00",
          venueOrLink: "GS Room 101",
          sessionStatus: "SCHEDULED",
        },
      ],
      workflowMonitoring: {
        defensesAwaitingConclusion: 1,
        rapReportsAwaitingSignatures: 0,
      },
      recentActivity: [],
    });

    const ctx = await buildLivePortalContext(
      { userId: "admin-1", role: "ADMIN" },
      "/admin/dashboard",
    );

    expect(ctx.role).toBe("admin");
    expect(ctx.userContext.pageTitle).toBe("Admin Dashboard");
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "Enrolled Graduate Students: 31",
    );
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "27 Master's, 4 Doctoral",
    );
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "Defense Applications to Review: 4",
    );
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "Defenses Ready for Scheduling: 3",
    );
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "COR Submissions to Review: 2",
    );
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "Title: 13; Proposal: 7; Final: 3",
    );
    expect(ctx.userContext.liveDetailsSummary).toContain("Maricel Valdez");
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "Defenses Awaiting Conclusion: 1",
    );
  });

  it("scopes /admin/users/students strictly to student directory metrics without leaking dashboard defense queues", async () => {
    mockGetEnrolledStudents.mockResolvedValueOnce([
      { programName: "MBA", programType: "MASTERS" },
      { programName: "MBA", programType: "MASTERS" },
      { programName: "Ed.D.-EM", programType: "DOCTORAL" },
    ]);

    const ctx = await buildLivePortalContext(
      { userId: "admin-1", role: "ADMIN" },
      "/admin/users/students",
    );

    expect(ctx.userContext.pageTitle).toBe("Graduate Students Directory");
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "Total Enrolled Students: 3 (Master's: 2, Doctoral: 1)",
    );
    expect(ctx.userContext.liveDetailsSummary).not.toContain(
      "Defenses Ready for Scheduling",
    );
    expect(mockGetDashboardData).not.toHaveBeenCalled();
  });

  it("does NOT inject live dashboard KPI counts on non-live Admin pages like /admin/settings or /admin/analytics", async () => {
    const settingsCtx = await buildLivePortalContext(
      { userId: "admin-1", role: "ADMIN" },
      "/admin/settings",
    );
    expect(settingsCtx.userContext.pageTitle).toBe("Admin System Settings");
    expect(settingsCtx.userContext.liveDetailsSummary).toBeUndefined();
    expect(settingsCtx.userContext.currentPageScopeHint).toContain(
      "No live operational database counts are displayed",
    );

    const analyticsCtx = await buildLivePortalContext(
      { userId: "admin-1", role: "ADMIN" },
      "/admin/analytics",
    );
    expect(analyticsCtx.userContext.pageTitle).toBe("Admin Academic Analytics");
    expect(analyticsCtx.userContext.liveDetailsSummary).toBeUndefined();
    expect(mockGetDashboardData).not.toHaveBeenCalled();
  });
});

describe("chatbot-context.service — Phase 2 Current-Page-Only Faculty Context", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "faculty-1",
      title: "Dr.",
      firstName: "Elena",
      lastName: "Reyes",
      suffix: null,
      role: "PANELIST",
      adminAccessLevel: null,
    });
  });

  it("mirrors PanelistDashboardService on /panelist/dashboard and /faculty/dashboard", async () => {
    mockGetPanelistDashboard.mockResolvedValueOnce({
      kpis: { upcomingDefenses: 2, pendingTasks: 3 },
      needsAttention: [
        {
          id: "task-1",
          category: "RAP_SIGNATURE",
          title: "Sign Rapporteur Report",
          studentName: "Maricel Valdez",
          scheduleId: "sched-1",
          stage: "Title",
          responsibility: "Chairman",
          statusText: "Awaiting your signature",
          date: "2026-11-23",
          actionLabel: "Sign",
          href: "/panelist/signatures",
          priority: 1,
        },
      ],
      activeDefenses: [],
      upcomingDefenses: [
        {
          scheduleId: "sched-1",
          studentName: "Maricel Valdez",
          studentNumber: "GS-2026-0010",
          programName: "MBA",
          defenseType: "TITLE_DEFENSE",
          stageLabel: "Title",
          defenseDate: "2026-11-23",
          defenseTime: "14:00",
          venueOrLink: "GS Boardroom",
          roleLabel: "Chairman",
          sessionStatusLabel: "Scheduled",
          href: "/panelist/defense-workspace/sched-1",
        },
      ],
      waitingOnOthers: [],
    });
    mockPrisma.panelist.findUnique.mockResolvedValueOnce({
      canEvaluateEssays: true,
    });
    mockPrisma.entranceExamApplication.count.mockResolvedValueOnce(5);

    const ctx = await buildLivePortalContext(
      { userId: "faculty-1", role: "PANELIST" },
      "/panelist/dashboard",
    );

    expect(ctx.role).toBe("faculty");
    expect(ctx.userContext.pageTitle).toBe("Faculty Dashboard");
    expect(ctx.userContext.liveDetailsSummary).toContain("Upcoming Defenses: 2");
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "Pending Tasks Needing Attention: 3",
    );
    expect(ctx.userContext.liveDetailsSummary).toContain("Maricel Valdez");
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "Entrance Exam Essays Awaiting Evaluation (Essay Evaluator): 5",
    );
  });

  it("does NOT inject dashboard counts on /panelist/profile", async () => {
    const ctx = await buildLivePortalContext(
      { userId: "faculty-1", role: "PANELIST" },
      "/panelist/profile",
    );

    expect(ctx.userContext.pageTitle).toBe("Faculty Profile");
    expect(ctx.userContext.liveDetailsSummary).toBeUndefined();
    expect(ctx.userContext.currentPageScopeHint).toContain(
      "No live defense, advisee, or evaluation counts are displayed",
    );
    expect(mockGetPanelistDashboard).not.toHaveBeenCalled();
  });
});

describe("chatbot-context.service — Phase 3 Current-Page-Only Student Context", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "student-1",
      title: null,
      firstName: "Maria",
      lastName: "Santos",
      suffix: null,
      role: "STUDENT",
      adminAccessLevel: null,
    });
  });

  it("mirrors CurriculumService units & GWA strictly on /student/curriculum", async () => {
    mockGetStudentChecklist.mockResolvedValueOnce({
      student: {
        programName: "Master in Business Administration (MBA)",
      },
      curriculumVersion: {
        label: "MBA 2024 Curriculum",
        curriculumType: "NEW",
      },
      summary: {
        totalRequiredUnits: 42,
        totalEarnedUnits: 30,
        totalVerifiedUnits: 27,
        totalInProgressUnits: 6,
        totalRemainingUnits: 12,
        completionPercent: 71,
        wceRequiredUnits: 36,
        wceEarnedUnits: 30,
        wceReadinessStatus: "IN_PROGRESS",
        unofficialGwa: 1.5,
        retentionGwaThreshold: 2.0,
        meetsRetentionGwa: true,
        incCount: 0,
        encodedCourseCount: 10,
        verifiedCourseCount: 9,
      },
    });

    const ctx = await buildLivePortalContext(
      { userId: "student-1", role: "STUDENT" },
      "/student/curriculum",
    );

    expect(ctx.role).toBe("student");
    expect(ctx.userContext.pageTitle).toBe("Curriculum Checklist");
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "Earned Units: 30 of 42 required (71% complete)",
    );
    expect(ctx.userContext.liveDetailsSummary).toContain("Unofficial GWA: 1.50");
    expect(mockPrisma.student.findUnique).not.toHaveBeenCalled();
  });

  it("scopes /student/thesis/adviser-request strictly to adviser assignment without leaking WCE or plagiarism", async () => {
    mockPrisma.student.findUnique.mockResolvedValueOnce({
      id: "stu-1",
      studentNumber: "GS-2026-0042",
      admissionStatus: "ENROLLED",
      program: { programName: "MBA" },
      compExamRecords: [{ attemptNumber: 1, status: "PASSED" }],
      adviserAssignments: [
        {
          adviser: {
            title: "Dr.",
            firstName: "Elena",
            lastName: "Reyes",
            suffix: null,
          },
        },
      ],
      adviserRequests: [],
      thesisRecords: [
        {
          id: "th-1",
          stage: "PROPOSAL",
          status: "PENDING",
          thesisTitles: [{ titleText: "Supply Chain Resilience" }],
          defenseSchedules: [],
          plagiarismResults: [{ isEligible: true }],
        },
      ],
    });

    const ctx = await buildLivePortalContext(
      { userId: "student-1", role: "STUDENT" },
      "/student/thesis/adviser-request",
    );

    expect(ctx.userContext.pageTitle).toBe("Thesis Adviser Request");
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "Assigned Official Adviser: Dr. Elena Reyes",
    );
    expect(ctx.userContext.liveDetailsSummary).not.toContain("Plagiarism");
  });

  it("does NOT inject live thesis or curriculum data on /student/profile", async () => {
    const ctx = await buildLivePortalContext(
      { userId: "student-1", role: "STUDENT" },
      "/student/profile",
    );

    expect(ctx.userContext.pageTitle).toBe("Student Profile");
    expect(ctx.userContext.liveDetailsSummary).toBeUndefined();
    expect(mockPrisma.student.findUnique).not.toHaveBeenCalled();
    expect(mockGetStudentChecklist).not.toHaveBeenCalled();
  });
});

describe("chatbot-context.service — Phase 4 Current-Page-Only Applicant Context", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "applicant-1",
      title: null,
      firstName: "Carlos",
      lastName: "Mendoza",
      suffix: null,
      role: "APPLICANT",
      adminAccessLevel: null,
    });
  });

  it("exposes available upcoming exam slots and booking status strictly on /applicant/schedule", async () => {
    mockPrisma.student.findUnique.mockResolvedValueOnce({
      programId: "prog-mba",
      program: { programName: "Master in Business Administration (MBA)" },
      examApplications: [],
      corUploads: [],
    });
    mockPrisma.examSlot.findMany.mockResolvedValueOnce([
      { maxSlots: 20, slotsTaken: 12 },
      { maxSlots: 15, slotsTaken: 15 },
      { maxSlots: 10, slotsTaken: 4 },
    ]);

    const ctx = await buildLivePortalContext(
      { userId: "applicant-1", role: "APPLICANT" },
      "/applicant/schedule",
    );

    expect(ctx.role).toBe("applicant");
    expect(ctx.userContext.pageTitle).toBe("Entrance Exam Schedule");
    expect(ctx.userContext.liveDetailsSummary).toContain(
      "2 open slot(s) (14 remaining seat(s))",
    );
    expect(ctx.userContext.liveDetailsSummary).not.toContain("COR Upload");
  });

  it("never leaks unreleased exam scores on /applicant/results and isolates /applicant/cor-upload", async () => {
    mockPrisma.student.findUnique.mockResolvedValueOnce({
      programId: "prog-mba",
      program: { programName: "MBA" },
      examApplications: [
        {
          status: "TAKEN",
          examDate: new Date("2026-11-20T00:00:00.000Z"),
          examTime: new Date("1970-01-01T09:00:00.000Z"),
          finalizedAt: new Date("2026-11-20T10:30:00.000Z"),
          resultDecision: null,
        },
      ],
      corUploads: [{ status: "PENDING" }],
    });

    const resCtx = await buildLivePortalContext(
      { userId: "applicant-1", role: "APPLICANT" },
      "/applicant/results",
    );
    expect(resCtx.userContext.pageTitle).toBe("Entrance Exam Results");
    expect(resCtx.userContext.liveDetailsSummary).toContain(
      "awaiting essay evaluation or official result release",
    );
    expect(resCtx.userContext.liveDetailsSummary).not.toContain("COR Upload");

    mockPrisma.student.findUnique.mockResolvedValueOnce({
      programId: "prog-mba",
      program: { programName: "MBA" },
      examApplications: [
        {
          status: "PASSED",
          examDate: new Date("2026-11-20T00:00:00.000Z"),
          examTime: new Date("1970-01-01T09:00:00.000Z"),
          finalizedAt: new Date("2026-11-20T10:30:00.000Z"),
          resultDecision: null,
        },
      ],
      corUploads: [{ status: "PENDING" }],
    });

    const corCtx = await buildLivePortalContext(
      { userId: "applicant-1", role: "APPLICANT" },
      "/applicant/cor-upload",
    );
    expect(corCtx.userContext.pageTitle).toBe("COR Upload");
    expect(corCtx.userContext.liveDetailsSummary).toContain(
      "Pending Administrator Verification",
    );
  });

  it("returns NO live exam data on /applicant/exam or /applicant/profile", async () => {
    const examCtx = await buildLivePortalContext(
      { userId: "applicant-1", role: "APPLICANT" },
      "/applicant/exam",
    );
    expect(examCtx.userContext.liveDetailsSummary).toBeUndefined();

    const profileCtx = await buildLivePortalContext(
      { userId: "applicant-1", role: "APPLICANT" },
      "/applicant/profile",
    );
    expect(profileCtx.userContext.liveDetailsSummary).toBeUndefined();
    expect(mockPrisma.student.findUnique).not.toHaveBeenCalled();
  });
});
