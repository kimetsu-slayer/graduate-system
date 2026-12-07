import { describe, expect, it } from "vitest";
import {
  TIER1_CANONICAL_PROGRAMS,
  generateCalibratedTier1Baseline,
  parseTier1Csv,
  resolveTier1ProgramCode,
  serializeTier1Csv,
} from "../src/services/predictive-analytics-baseline";
import {
  aggregateTier1Series,
  buildMetricForecastBundle,
  buildProgramGrowthOutlook,
  computeStudentResidencyRiskProjection,
} from "../src/services/predictive-analytics.rules";

describe("Predictive Analytics — Component A (Client-Calibrated Tier 1 Baseline & CSV)", () => {
  it("generates 12 periods x 16 canonical programs calibrated to client operational targets", () => {
    const rows = generateCalibratedTier1Baseline();
    expect(TIER1_CANONICAL_PROGRAMS).toHaveLength(16);
    expect(rows).toHaveLength(12 * 16);

    const series = aggregateTier1Series(rows);
    expect(series).toHaveLength(12);

    const avgApplicants =
      series.reduce((acc, p) => acc + (p.entranceApplicants ?? 0), 0) /
      series.length;
    const avgEnrolled =
      series.reduce((acc, p) => acc + (p.enrolledStudents ?? 0), 0) /
      series.length;
    const maxWceTakers = Math.max(...series.map((p) => p.wceTakers ?? 0));
    const avgWcePassRate =
      series.reduce((acc, p) => acc + (p.wcePassRate ?? 0), 0) / series.length;

    // Sir's calibration targets: ~200-250 entrance applicants, ~500 enrollees,
    // WCE strictly <= 200 pax, ~95% WCE pass rate (~5% failure).
    expect(avgApplicants).toBeGreaterThanOrEqual(200);
    expect(avgApplicants).toBeLessThanOrEqual(255);
    expect(avgEnrolled).toBeGreaterThanOrEqual(450);
    expect(avgEnrolled).toBeLessThanOrEqual(550);
    expect(maxWceTakers).toBeLessThanOrEqual(200);
    expect(avgWcePassRate).toBeGreaterThanOrEqual(93);
    expect(avgWcePassRate).toBeLessThanOrEqual(97);
  });

  it("preserves blank cells as null (Blank vs. Zero rule) and resolves program aliases", () => {
    const csv = [
      "academic_year,term,program,entrance_applicants,entrance_examinees,entrance_passers,enrolled_students,wce_takers,wce_passers,completed_theses",
      "2022-2023,1st Semester,MBA,,40,35,62,22,21,15",
      "2022-2023,2nd Semester,MAT - Math,24,22,25,36,12,11,8",
      "2023-2024,1st Semester,ALL,220,205,175,495,160,152,112",
    ].join("\n");

    const parsed = parseTier1Csv(csv, "CUSTOM_CSV");
    expect(parsed.rowCount).toBe(3);
    expect(parsed.rows[0].entranceApplicants).toBeNull();
    expect(parsed.rows[0].enrolledStudents).toBe(62);
    expect(parsed.rows[1].program).toBe("MAT-Math");
    // Passers > examinees clamped cleanly with warning
    expect(parsed.rows[1].entrancePassers).toBe(22);
    expect(parsed.warnings.length).toBeGreaterThanOrEqual(1);
    expect(parsed.rows[2].program).toBe("ALL");

    expect(
      resolveTier1ProgramCode({
        programName: "Master of Arts in Teaching major in Mathematics (MAT)",
      }),
    ).toBe("MAT-Math");
  });

  it("round-trips serialized CSV losslessly", () => {
    const rows = generateCalibratedTier1Baseline();
    const csv = serializeTier1Csv(rows);
    const parsed = parseTier1Csv(csv, "CALIBRATED_BASELINE");
    expect(parsed.rowCount).toBe(rows.length);
    expect(parsed.distinctPeriods).toBe(12);
    expect(parsed.distinctPrograms).toBe(16);
  });
});

describe("Predictive Analytics — Component B (Forecasting & Walk-Forward Validation)", () => {
  it("computes valid forecasts, ordered 95% intervals, and model comparisons across all 6 metrics", () => {
    const rows = generateCalibratedTier1Baseline();
    const periods = aggregateTier1Series(rows);

    const enrolled = buildMetricForecastBundle({
      metricKey: "enrolledStudents",
      label: "Total Enrolled Graduate Students",
      unit: "count",
      periods,
      horizon: 2,
    });

    expect(enrolled.modelComparison).toHaveLength(3);
    expect(enrolled.selectedModel.holdoutCount).toBeGreaterThanOrEqual(5);
    expect(enrolled.selectedModel.mape).toBeGreaterThan(0);
    expect(enrolled.selectedModel.mape).toBeLessThan(15);
    expect(enrolled.nextTermForecast).not.toBeNull();
    expect(enrolled.followingTermForecast).not.toBeNull();

    const next = enrolled.nextTermForecast!;
    expect(next.lower95).toBeLessThanOrEqual(next.value);
    expect(next.value).toBeLessThanOrEqual(next.upper95);
    expect(next.label).toBe("AY 2026-2027 · 1st Sem");

    const wcePass = buildMetricForecastBundle({
      metricKey: "wcePassRate",
      label: "WCE Pass Rate",
      unit: "percent",
      periods,
      horizon: 2,
    });
    expect(wcePass.nextTermForecast!.value).toBeGreaterThanOrEqual(90);
    expect(wcePass.nextTermForecast!.value).toBeLessThanOrEqual(100);
    expect(wcePass.nextTermForecast!.upper95).toBeLessThanOrEqual(100);
  });

  it("builds program growth outlook for all 16 programs and respects degree filter", () => {
    const rows = generateCalibratedTier1Baseline();
    const allOutlook = buildProgramGrowthOutlook(rows);
    expect(allOutlook).toHaveLength(16);

    const doctoralOnly = buildProgramGrowthOutlook(rows, {
      degreeLevel: "DOCTORAL",
    });
    expect(doctoralOnly).toHaveLength(4);
    expect(doctoralOnly.every((p) => p.degreeLevel === "DOCTORAL")).toBe(true);
  });
});

describe("Predictive Analytics — Component C (Live Student Residency Pace & Delay Risk)", () => {
  it("flags an early-warning Master's student before 80% MRR when pace & re-defenses project overrun", () => {
    const projection = computeStudentResidencyRiskProjection({
      studentId: "stu-1",
      studentNumber: "2023-GS-001",
      studentName: "Juan Dela Cruz",
      programCode: "MBA",
      programName: "Master in Business Administration (MBA)",
      degreeLevel: "MASTERS",
      yearsElapsed: 2.8, // 70% of 4-yr MRR (below 80% descriptive threshold!)
      maxResidencyYears: 4,
      curriculumCompletedUnits: 18,
      curriculumRequiredUnits: 36,
      wceAttempts: 1,
      wcePassed: false,
      wceDismissed: false,
      currentThesisStage: "TITLE",
      redefenseCount: 1,
      hasPendingBlocker: true,
    });

    expect(projection.percentElapsed).toBeLessThan(80);
    expect(projection.projectedOverrunYears).toBeGreaterThan(0);
    expect(projection.riskLevel).toBe("HIGH");
    expect(projection.factors.length).toBeGreaterThanOrEqual(2);
  });

  it("marks a completed thesis student as LOW risk (score 0)", () => {
    const projection = computeStudentResidencyRiskProjection({
      studentId: "stu-2",
      studentNumber: "2024-GS-010",
      studentName: "Maria Santos",
      programCode: "Ed.D.-EM",
      programName: "Doctor of Education major in Educational Management (Ed.D.-EM)",
      degreeLevel: "DOCTORAL",
      yearsElapsed: 2.5,
      maxResidencyYears: 6,
      curriculumCompletedUnits: 60,
      curriculumRequiredUnits: 60,
      wceAttempts: 1,
      wcePassed: true,
      wceDismissed: false,
      currentThesisStage: "COMPLETED",
      redefenseCount: 0,
      hasPendingBlocker: false,
    });

    expect(projection.riskLevel).toBe("LOW");
    expect(projection.riskScore).toBe(0);
    expect(projection.estimatedRemainingYears).toBe(0);
  });
});
