/**
 * Pure Academic Analytics & Reporting calculation rules (no I/O).
 *
 * Every metric is derived strictly from authoritative domain records:
 * - Dynamic B8 Entrance Exam percentages from frozen `scoringBasis`
 * - Effective pass status matching `hasEffectiveExamPass` (`PASSED` + `PASSED_RECONSIDERED`)
 * - Sequential 3-attempt Written Comprehensive Examination tracking
 * - Latest non-failed ThesisRecord stage & completion tracking
 * - Max Residency Risk (4 yrs Master's / 6 yrs Doctoral)
 */

export type AnalyticsDegreeLevel = "MASTERS" | "DOCTORAL";
export type ResidencyRiskStatus = "NORMAL" | "APPROACHING_LIMIT" | "OVERSTAYING";
export type ThesisProgressBucket =
  | "TITLE"
  | "PROPOSAL"
  | "FINAL"
  | "COMPLETED"
  | "FAILED_INACTIVE";

export const VALID_ANALYTICS_REPORT_KEYS = [
  "entrance-passers",
  "entrance-non-passers",
  "entrance-program-summary",
  "comp-exam-passers",
  "comp-exam-non-passers",
  "comp-exam-program-summary",
  "thesis-masterlist",
  "thesis-delayed",
] as const;

export type AnalyticsReportKey = (typeof VALID_ANALYTICS_REPORT_KEYS)[number];

export type ThesisMasterlistStatusFilter =
  | "ALL"
  | "NOT_YET_FILED"
  | "ACTIVE"
  | "COMPLETED"
  | "PENDING_REQUIREMENTS";

export function normalizeThesisMasterlistFilter(
  raw: string | undefined,
): ThesisMasterlistStatusFilter {
  const upper = String(raw ?? "ALL").trim().toUpperCase();
  if (
    upper === "NOT_YET_FILED" ||
    upper === "ACTIVE" ||
    upper === "COMPLETED" ||
    upper === "PENDING_REQUIREMENTS"
  ) {
    return upper;
  }
  return "ALL";
}

/**
 * Authoritative manuscript title exists ONLY from Proposal Defense onward
 * via `ThesisDocument.manuscriptTitle`. Title Defense uses a PDF package
 * without a structured title, and legacy `thesis_titles` rows are never read.
 */
export function resolveAuthoritativeManuscriptTitle(input: {
  bucket: ThesisProgressBucket;
  documents: Array<{
    defenseStage: string | null;
    manuscriptTitle: string | null;
  }>;
}): string {
  if (input.bucket === "TITLE" || input.bucket === "FAILED_INACTIVE") {
    return "—";
  }

  const withTitle = input.documents
    .map((d) => ({
      stage: String(d.defenseStage ?? "").toUpperCase(),
      title: (d.manuscriptTitle ?? "").trim(),
    }))
    .filter((d) => d.title.length > 0);

  if (input.bucket === "FINAL" || input.bucket === "COMPLETED") {
    const finalDoc = withTitle.find((d) => d.stage === "FINAL");
    if (finalDoc) return finalDoc.title;
    const proposalDoc = withTitle.find((d) => d.stage === "PROPOSAL");
    if (proposalDoc) return proposalDoc.title;
    return "—";
  }

  const proposalDoc = withTitle.find((d) => d.stage === "PROPOSAL");
  return proposalDoc?.title ?? "—";
}

export function isValidReportKey(value: string): value is AnalyticsReportKey {
  return (VALID_ANALYTICS_REPORT_KEYS as readonly string[]).includes(value);
}

export function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

export function safePercent(numerator: number, denominator: number): number {
  if (!denominator || denominator <= 0) return 0;
  return round1((numerator / denominator) * 100);
}

export function averageNumbers(values: number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return null;
  const sum = valid.reduce((acc, v) => acc + v, 0);
  return round1(sum / valid.length);
}

export interface DynamicExamPercentages {
  mcqPercent: number | null;
  essayPercent: number | null;
  totalPercent: number | null;
  mcqEarned: number | null;
  mcqMax: number | null;
  essayEarned: number | null;
  essayMax: number | null;
  totalEarned: number | null;
  totalMax: number | null;
}

function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Extract dynamic Entrance Examination percentages from frozen B8 `scoringBasis`
 * (or fallback `executionConfiguration` / `program` maxima if explicitly stored).
 * Never invents arbitrary 50/100 denominators when maxima are unknown.
 */
export function extractDynamicExamScorePercentages(input: {
  scoringBasis?: unknown;
  multipleChoiceScore?: unknown;
  essayScore?: unknown;
  totalScore?: unknown;
  programMcqTotal?: number | null;
  programEssayTotal?: number | null;
}): DynamicExamPercentages {
  const basis =
    input.scoringBasis &&
    typeof input.scoringBasis === "object" &&
    !Array.isArray(input.scoringBasis)
      ? (input.scoringBasis as Record<string, unknown>)
      : null;

  const mcqEarned =
    toFiniteNumber(basis?.mcqEarnedPoints) ??
    toFiniteNumber(input.multipleChoiceScore);
  const mcqMax =
    toFiniteNumber(basis?.mcqMaximumPoints) ??
    (input.programMcqTotal && input.programMcqTotal > 0
      ? input.programMcqTotal
      : null);

  const essayEarned =
    toFiniteNumber(basis?.essayScore) ?? toFiniteNumber(input.essayScore);
  const essayMax =
    toFiniteNumber(basis?.essayMaximum) ??
    (input.programEssayTotal && input.programEssayTotal > 0
      ? input.programEssayTotal
      : null);

  const totalEarned =
    toFiniteNumber(basis?.finalEarnedPoints) ?? toFiniteNumber(input.totalScore);
  const totalMax =
    toFiniteNumber(basis?.maximumPossiblePoints) ??
    (mcqMax !== null && essayMax !== null ? mcqMax + essayMax : null);

  const mcqPercent =
    mcqEarned !== null && mcqMax !== null && mcqMax > 0
      ? round1((mcqEarned / mcqMax) * 100)
      : null;
  const essayPercent =
    essayEarned !== null && essayMax !== null && essayMax > 0
      ? round1((essayEarned / essayMax) * 100)
      : null;
  const totalPercent =
    totalEarned !== null && totalMax !== null && totalMax > 0
      ? round1((totalEarned / totalMax) * 100)
      : null;

  return {
    mcqPercent,
    essayPercent,
    totalPercent,
    mcqEarned,
    mcqMax,
    essayEarned,
    essayMax,
    totalEarned,
    totalMax,
  };
}

/**
 * Compute student Max Residency risk strictly from authoritative start date
 * and program residency limit (4 years Master's / 6 years Doctoral).
 */
export function computeResidencyRisk(input: {
  startDate: Date | null | undefined;
  maxResidencyYears: number | null | undefined;
  degreeLevel: AnalyticsDegreeLevel;
  now?: Date;
}): {
  elapsedYears: number;
  maxResidencyYears: number;
  remainingMonths: number;
  status: ResidencyRiskStatus;
} | null {
  if (!input.startDate || !(input.startDate instanceof Date) || !Number.isFinite(input.startDate.getTime())) {
    return null;
  }

  const maxYears =
    input.maxResidencyYears && input.maxResidencyYears > 0
      ? input.maxResidencyYears
      : input.degreeLevel === "DOCTORAL"
        ? 6
        : 4;

  const now = input.now ?? new Date();
  const msPerDay = 24 * 60 * 60 * 1000;
  const elapsedDays = Math.max(0, (now.getTime() - input.startDate.getTime()) / msPerDay);
  const elapsedYears = round1(elapsedDays / 365.25);
  const maxMonths = maxYears * 12;
  const elapsedMonths = elapsedDays / 30.4375;
  const remainingMonths = Math.round(maxMonths - elapsedMonths);

  let status: ResidencyRiskStatus = "NORMAL";
  if (elapsedYears > maxYears || remainingMonths < 0) {
    status = "OVERSTAYING";
  } else if (remainingMonths <= 12 || elapsedYears / maxYears >= 0.8) {
    status = "APPROACHING_LIMIT";
  }

  return {
    elapsedYears,
    maxResidencyYears: maxYears,
    remainingMonths,
    status,
  };
}

/**
 * Resolve a student's latest WCE status across sequential attempts (1..3).
 */
export function resolveStudentCompExamOutcome(
  attempts: Array<{
    attemptNumber: number;
    status: string;
    examDate: Date | null;
    createdAt: Date;
    remarks: string | null;
  }>,
): {
  latestAttemptNumber: number;
  category: "PASSED" | "DISMISSED_THIRD_ATTEMPT" | "FAILED_RETAKE_ELIGIBLE" | "PENDING";
  latestExamDate: Date | null;
  latestRemarks: string | null;
} | null {
  if (attempts.length === 0) return null;
  const sorted = [...attempts].sort((a, b) => {
    if (b.attemptNumber !== a.attemptNumber) return b.attemptNumber - a.attemptNumber;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });

  const latest = sorted[0];
  const upperStatus = String(latest.status ?? "").toUpperCase();

  if (upperStatus === "PASSED") {
    return {
      latestAttemptNumber: latest.attemptNumber,
      category: "PASSED",
      latestExamDate: latest.examDate ?? latest.createdAt,
      latestRemarks: latest.remarks,
    };
  }
  if (upperStatus === "FAILED") {
    return {
      latestAttemptNumber: latest.attemptNumber,
      category:
        latest.attemptNumber >= 3
          ? "DISMISSED_THIRD_ATTEMPT"
          : "FAILED_RETAKE_ELIGIBLE",
      latestExamDate: latest.examDate ?? latest.createdAt,
      latestRemarks: latest.remarks,
    };
  }

  return {
    latestAttemptNumber: latest.attemptNumber,
    category: "PENDING",
    latestExamDate: latest.examDate ?? latest.createdAt,
    latestRemarks: latest.remarks,
  };
}

/**
 * Resolve the current Thesis/Dissertation progress bucket for a student's
 * latest ThesisRecord (matching `buildThesisPipeline` semantics).
 */
export function resolveThesisProgressBucket(input: {
  stage: string;
  status: string;
  admissionStatus: string;
  hasConcludedFinalPass: boolean;
}): ThesisProgressBucket {
  if (
    input.hasConcludedFinalPass ||
    String(input.admissionStatus).toUpperCase() === "GRADUATED" ||
    (String(input.stage).toUpperCase() === "FINAL" &&
      String(input.status).toUpperCase() === "PASSED")
  ) {
    return "COMPLETED";
  }

  const upperStatus = String(input.status).toUpperCase();
  if (upperStatus === "FAILED") {
    return "FAILED_INACTIVE";
  }

  const upperStage = String(input.stage).toUpperCase();
  if (upperStage === "FINAL") return "FINAL";
  if (upperStage === "PROPOSAL") return "PROPOSAL";
  return "TITLE";
}

/**
 * Determine whether an active thesis student currently has a pending
 * administrative/workflow requirement blocker.
 */
export function detectThesisPendingBlocker(input: {
  bucket: ThesisProgressBucket;
  stage: string;
  status: string;
  hasActiveAdviser: boolean;
  hasPendingAdviserRequest: boolean;
  hasScheduledDefenseForStage: boolean;
}): string | null {
  if (input.bucket === "COMPLETED" || input.bucket === "FAILED_INACTIVE") {
    return null;
  }

  const upperStage = String(input.stage).toUpperCase();
  const upperStatus = String(input.status).toUpperCase();

  if (
    (upperStage === "PROPOSAL" || upperStage === "FINAL") &&
    !input.hasActiveAdviser
  ) {
    return input.hasPendingAdviserRequest
      ? "Pending Adviser Request Approval"
      : "Pending Adviser Assignment";
  }

  if (upperStatus === "REJECTED") {
    return "Rejected Application — Resubmission Needed";
  }

  if (upperStatus === "REVISION") {
    return "Revisions Pending Before Re-Defense";
  }

  if (upperStatus === "PENDING") {
    return "Pending Defense Application Review";
  }

  if (upperStatus === "APPROVED" && !input.hasScheduledDefenseForStage) {
    return "Approved Application — Awaiting Defense Schedule";
  }

  return null;
}

export function formatDefenseOutcomeLabel(outcome: string | null | undefined): string {
  switch (String(outcome ?? "").toUpperCase()) {
    case "PASSED":
      return "Passed";
    case "REDEFENSE_REQUIRED":
      return "Re-defense Required";
    case "REVISION_REQUIRED":
      return "Revision Required";
    case "FAILED":
      return "Failed";
    default:
      return "Not Concluded";
  }
}

export function formatThesisStageLabel(stage: string | null | undefined): string {
  switch (String(stage ?? "").toUpperCase()) {
    case "TITLE":
      return "Title Defense";
    case "PROPOSAL":
      return "Proposal Defense";
    case "FINAL":
      return "Final Defense";
    case "COMPLETED":
      return "Completed";
    default:
      return "Title Defense";
  }
}

export function formatThesisStatusLabel(status: string | null | undefined): string {
  switch (String(status ?? "").toUpperCase()) {
    case "PENDING":
      return "Pending Review";
    case "APPROVED":
      return "Approved for Scheduling";
    case "REJECTED":
      return "Rejected (Resubmission Needed)";
    case "SCHEDULED":
      return "Defense Scheduled";
    case "PASSED":
      return "Stage Passed";
    case "REVISION":
      return "Revision Required";
    case "FAILED":
      return "Did Not Pass";
    default:
      return "In Progress";
  }
}
