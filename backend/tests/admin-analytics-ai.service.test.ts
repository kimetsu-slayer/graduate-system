import { describe, expect, it } from "vitest";
import {
  buildDeterministicAnswer,
  buildDeterministicSummary,
} from "../src/services/admin-analytics-ai.service";
import type { AnalyticsDashboardPayload } from "../src/services/admin-analytics.service";

const SAMPLE_PAYLOAD: AnalyticsDashboardPayload = {
  meta: {
    cycleConfig: { startMonth: 8, startDay: 1, isConfigured: true },
    activeAcademicYearLabel: "AY 2026–2027",
    activeAcademicYearRange: "Aug 1, 2026 – Jul 31, 2027",
    availablePeriods: [],
    programs: [],
    appliedFilters: {
      period: "ALL",
      periodLabel: "All Academic Years",
      dateFrom: null,
      dateTo: null,
      degreeLevel: "ALL",
      programId: "ALL",
      programLabel: "All Graduate Programs",
    },
    generatedAt: "2026-11-22T01:00:00.000Z",
  },
  kpis: [],
  entranceEvaluation: {
    summary: {
      totalApplicants: 20,
      totalExaminees: 18,
      scoredExaminees: 16,
      passed: 12,
      passedReconsidered: 1,
      failed: 3,
      pendingEvaluation: 2,
      missed: 1,
      promotedToEnrolled: 10,
      passRate: 81.3,
      averageScorePercent: 79.5,
      averageMcqPercent: 80.2,
      averageEssayPercent: 77.4,
      highestPassingProgram: {
        programCode: "MBA",
        programName: "Master in Business Administration",
        passRate: 90,
        scoredExaminees: 10,
      },
    },
    monthlyTrend: [],
    passFailBreakdown: {
      passed: 12,
      passedReconsidered: 1,
      failed: 3,
      pendingEvaluation: 2,
      missed: 1,
    },
    programPerformance: [],
  },
  comprehensiveExam: {
    summary: {
      totalExaminees: 12,
      totalAttempts: 15,
      passed: 10,
      failedRetakeEligible: 1,
      dismissedThirdAttempt: 1,
      pending: 0,
      passRate: 83.3,
    },
    byProgram: [
      {
        programId: "p1",
        programCode: "MPA",
        programName: "Master in Public Administration",
        degreeLevel: "MASTERS",
        examinees: 6,
        passed: 6,
        failed: 0,
        dismissed: 0,
        pending: 0,
        passRate: 100,
      },
    ],
    historicalTrend: [],
    attemptBreakdown: [],
  },
  thesisProgress: {
    stageCounts: { title: 4, proposal: 3, final: 2, completed: 5 },
    defenseSuccessRates: [
      {
        stage: "TITLE",
        stageLabel: "Title Defense",
        totalConcluded: 6,
        passed: 5,
        redefenseRequired: 1,
        revisionOrFailed: 0,
        passRate: 83.3,
      },
    ],
    operationalMetrics: {
      activeStudents: 9,
      completedCount: 5,
      averageCompletionDays: 180,
      delayedStudentsCount: 2,
      approachingLimitCount: 1,
      overstayingCount: 1,
      pendingRequirementsCount: 3,
    },
  },
};

describe("admin-analytics-ai.service deterministic grounding", () => {
  it("builds a concise summary and objective interpretation citing exact live numbers with zero vendor/capstone text", () => {
    const res = buildDeterministicSummary(SAMPLE_PAYLOAD, "overview");
    expect(res.kind).toBe("summary");
    expect(res.mode).toBe("local-summary");
    expect(res.summary).toContain("20 applicants");
    expect(res.summary).toContain("81.3%");
    expect(res.summary).toContain("83.3%");
    expect(res.interpretation).toContain("Master in Business Administration");
    expect(res.interpretation).toContain("2 pending entrance evaluations");
    expect(res.interpretation).toContain("3 active thesis students");

    const thesisView = buildDeterministicSummary(SAMPLE_PAYLOAD, "thesis");
    expect(thesisView.summary).toContain("9 students are actively progressing");
    expect(thesisView.interpretation).toContain("Title and Proposal Defense");

    const combined = JSON.stringify({ res, thesisView }).toLowerCase();
    expect(combined).not.toContain("deepseek");
    expect(combined).not.toContain("capstone");
    expect(combined).not.toContain("alignment");
  });

  it("answers follow-up questions strictly from live metrics", () => {
    const topProg = buildDeterministicAnswer(
      SAMPLE_PAYLOAD,
      "entrance",
      "Which program has the highest pass rate?",
    );
    expect(topProg.kind).toBe("answer");
    expect(topProg.answer).toContain("Master in Business Administration");
    expect(topProg.answer).toContain("90.0%");

    const thesisQ = buildDeterministicAnswer(
      SAMPLE_PAYLOAD,
      "thesis",
      "Summarize current thesis delays and bottlenecks",
    );
    expect(thesisQ.answer).toContain("9 active thesis/dissertation students");
    expect(thesisQ.answer).toContain(
      "3 active thesis students have pending requirements",
    );
  });
});
