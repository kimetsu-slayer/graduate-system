import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    count: vi.fn(),
  },
  student: {
    findMany: vi.fn(),
    count: vi.fn(),
  },
  panelist: {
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
  adviserRequest: {
    count: vi.fn(),
  },
  adviserAssignment: {
    count: vi.fn(),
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

vi.mock("../src/config/database", () => ({
  default: mockPrisma,
}));

vi.mock("../src/services/admin-dashboard.service", () => ({
  AdminDashboardService: class {
    getDashboardData = mockGetDashboardData;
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
