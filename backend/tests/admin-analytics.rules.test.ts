import { describe, expect, it } from "vitest";
import {
  computeResidencyRisk,
  detectThesisPendingBlocker,
  extractDynamicExamScorePercentages,
  isValidReportKey,
  resolveAuthoritativeManuscriptTitle,
  resolveStudentCompExamOutcome,
  resolveThesisProgressBucket,
} from "../src/services/admin-analytics.rules";

describe("admin-analytics.rules", () => {
  it("extracts dynamic B8 entrance exam percentages strictly from frozen scoringBasis", () => {
    const pct = extractDynamicExamScorePercentages({
      scoringBasis: {
        mcqEarnedPoints: "54",
        mcqMaximumPoints: "72",
        essayScore: "21",
        essayMaximum: "28",
        finalEarnedPoints: "75",
        maximumPossiblePoints: "100",
      },
    });
    expect(pct.mcqPercent).toBe(75);
    expect(pct.essayPercent).toBe(75);
    expect(pct.totalPercent).toBe(75);

    // Without maxima, never invents 50 or 100 denominators
    const unknownMax = extractDynamicExamScorePercentages({
      multipleChoiceScore: 40,
      essayScore: 15,
      totalScore: 55,
    });
    expect(unknownMax.mcqPercent).toBeNull();
    expect(unknownMax.essayPercent).toBeNull();
    expect(unknownMax.totalPercent).toBeNull();
  });

  it("computes Max Residency risk using 4-year Master's and 6-year Doctoral limits", () => {
    const now = new Date("2026-11-22T00:00:00.000Z");

    const normalMasters = computeResidencyRisk({
      startDate: new Date("2025-08-01T00:00:00.000Z"),
      maxResidencyYears: null,
      degreeLevel: "MASTERS",
      now,
    });
    expect(normalMasters?.maxResidencyYears).toBe(4);
    expect(normalMasters?.status).toBe("NORMAL");

    const approachingMasters = computeResidencyRisk({
      startDate: new Date("2023-06-01T00:00:00.000Z"),
      maxResidencyYears: 4,
      degreeLevel: "MASTERS",
      now,
    });
    expect(approachingMasters?.status).toBe("APPROACHING_LIMIT");

    const overstayingDoctoral = computeResidencyRisk({
      startDate: new Date("2019-06-01T00:00:00.000Z"),
      maxResidencyYears: null,
      degreeLevel: "DOCTORAL",
      now,
    });
    expect(overstayingDoctoral?.maxResidencyYears).toBe(6);
    expect(overstayingDoctoral?.status).toBe("OVERSTAYING");
  });

  it("resolves 3-attempt Comprehensive Examination outcomes accurately", () => {
    const passedSecond = resolveStudentCompExamOutcome([
      { attemptNumber: 1, status: "FAILED", examDate: new Date("2026-01-10"), createdAt: new Date("2026-01-10"), remarks: null },
      { attemptNumber: 2, status: "PASSED", examDate: new Date("2026-06-15"), createdAt: new Date("2026-06-15"), remarks: "Cleared" },
    ]);
    expect(passedSecond?.category).toBe("PASSED");
    expect(passedSecond?.latestAttemptNumber).toBe(2);

    const dismissedThird = resolveStudentCompExamOutcome([
      { attemptNumber: 1, status: "FAILED", examDate: new Date("2025-01-10"), createdAt: new Date("2025-01-10"), remarks: null },
      { attemptNumber: 2, status: "FAILED", examDate: new Date("2025-06-10"), createdAt: new Date("2025-06-10"), remarks: null },
      { attemptNumber: 3, status: "FAILED", examDate: new Date("2026-01-10"), createdAt: new Date("2026-01-10"), remarks: "Dismissed" },
    ]);
    expect(dismissedThird?.category).toBe("DISMISSED_THIRD_ATTEMPT");
  });

  it("resolves Thesis progress buckets and pending requirement blockers", () => {
    expect(
      resolveThesisProgressBucket({
        stage: "FINAL",
        status: "PASSED",
        admissionStatus: "ENROLLED",
        hasConcludedFinalPass: true,
      }),
    ).toBe("COMPLETED");

    expect(
      resolveThesisProgressBucket({
        stage: "TITLE",
        status: "FAILED",
        admissionStatus: "ENROLLED",
        hasConcludedFinalPass: false,
      }),
    ).toBe("FAILED_INACTIVE");

    expect(
      detectThesisPendingBlocker({
        bucket: "PROPOSAL",
        stage: "PROPOSAL",
        status: "PENDING",
        hasActiveAdviser: false,
        hasPendingAdviserRequest: true,
        hasScheduledDefenseForStage: false,
      }),
    ).toBe("Pending Adviser Request Approval");

    expect(
      detectThesisPendingBlocker({
        bucket: "TITLE",
        stage: "TITLE",
        status: "SCHEDULED",
        hasActiveAdviser: false,
        hasPendingAdviserRequest: false,
        hasScheduledDefenseForStage: true,
      }),
    ).toBeNull();
  });

  it("validates supported institutional report keys strictly", () => {
    expect(isValidReportKey("entrance-passers")).toBe(true);
    expect(isValidReportKey("comp-exam-passers")).toBe(true);
    expect(isValidReportKey("thesis-masterlist")).toBe(true);
    expect(isValidReportKey("thesis-delayed")).toBe(true);
    expect(isValidReportKey("faculty-adviser-load")).toBe(false);
    expect(isValidReportKey("thesis-completed")).toBe(false);
    expect(isValidReportKey("thesis-pending-requirements")).toBe(false);
    expect(isValidReportKey("alignment-waivers")).toBe(false);
    expect(isValidReportKey("strike-plagiarism")).toBe(false);
  });

  it("derives authoritative manuscript title strictly from Proposal/Final ThesisDocument and never for Title Defense", () => {
    expect(
      resolveAuthoritativeManuscriptTitle({
        bucket: "TITLE",
        documents: [
          { defenseStage: "PROPOSAL", manuscriptTitle: "Should Not Appear At Title" },
        ],
      }),
    ).toBe("—");

    expect(
      resolveAuthoritativeManuscriptTitle({
        bucket: "PROPOSAL",
        documents: [
          { defenseStage: "PROPOSAL", manuscriptTitle: "Digital Inclusion Practices" },
        ],
      }),
    ).toBe("Digital Inclusion Practices");

    expect(
      resolveAuthoritativeManuscriptTitle({
        bucket: "COMPLETED",
        documents: [
          { defenseStage: "PROPOSAL", manuscriptTitle: "Proposal Draft Title" },
          { defenseStage: "FINAL", manuscriptTitle: "Final Approved Dissertation Title" },
        ],
      }),
    ).toBe("Final Approved Dissertation Title");
  });
});
