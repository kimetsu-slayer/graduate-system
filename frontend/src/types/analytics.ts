/**
 * Live Academic Analytics, Institutional Reports & AI Analytics Assistant
 * TypeScript contracts aligned with `/api/admin/analytics`.
 */

export type AnalyticsDegreeLevel = "MASTERS" | "DOCTORAL";

export type AnalyticsReportKey =
  | "entrance-passers"
  | "entrance-non-passers"
  | "entrance-program-summary"
  | "comp-exam-passers"
  | "comp-exam-non-passers"
  | "comp-exam-program-summary"
  | "thesis-masterlist"
  | "thesis-completed"
  | "thesis-delayed"
  | "thesis-pending-requirements"
  | "faculty-adviser-load";

export type AnalyticsFocusTab =
  | "overview"
  | "entrance"
  | "comprehensive"
  | "thesis";

export interface AcademicYearCycleConfig {
  startMonth: number | null;
  startDay: number | null;
  isConfigured: boolean;
}

export interface AcademicPeriodOption {
  value: string;
  label: string;
  startDateIso: string | null;
  endDateIso: string | null;
  isCurrent?: boolean;
}

export interface AnalyticsProgramRef {
  id: string;
  programCode: string;
  programName: string;
  degreeLevel: AnalyticsDegreeLevel;
}

export interface AnalyticsAppliedFilters {
  period: string;
  periodLabel: string;
  dateFrom: string | null;
  dateTo: string | null;
  degreeLevel: "ALL" | AnalyticsDegreeLevel;
  programId: string;
  programLabel: string;
}

export interface AnalyticsKpiItem {
  id: string;
  label: string;
  value: string;
  sublabel: string;
}

export interface EntranceProgramPerformance {
  programId: string;
  programCode: string;
  programName: string;
  degreeLevel: AnalyticsDegreeLevel;
  applicants: number;
  examinees: number;
  passed: number;
  passedReconsidered: number;
  failed: number;
  pendingEvaluation: number;
  missed: number;
  enrolled: number;
  passRate: number;
  avgMcqPercent: number | null;
  avgEssayPercent: number | null;
  avgTotalPercent: number | null;
}

export interface EntranceEvaluationAnalytics {
  summary: {
    totalApplicants: number;
    totalExaminees: number;
    scoredExaminees: number;
    passed: number;
    passedReconsidered: number;
    failed: number;
    pendingEvaluation: number;
    missed: number;
    promotedToEnrolled: number;
    passRate: number;
    averageScorePercent: number | null;
    averageMcqPercent: number | null;
    averageEssayPercent: number | null;
    highestPassingProgram: {
      programCode: string;
      programName: string;
      passRate: number;
      scoredExaminees: number;
    } | null;
  };
  monthlyTrend: Array<{
    monthKey: string;
    label: string;
    applicants: number;
    examinees: number;
    enrolled: number;
  }>;
  passFailBreakdown: {
    passed: number;
    passedReconsidered: number;
    failed: number;
    pendingEvaluation: number;
    missed: number;
  };
  programPerformance: EntranceProgramPerformance[];
}

export interface CompExamProgramSummary {
  programId: string;
  programCode: string;
  programName: string;
  degreeLevel: AnalyticsDegreeLevel;
  examinees: number;
  passed: number;
  failed: number;
  dismissed: number;
  pending: number;
  passRate: number;
}

export interface ComprehensiveExamAnalytics {
  summary: {
    totalExaminees: number;
    totalAttempts: number;
    passed: number;
    failedRetakeEligible: number;
    dismissedThirdAttempt: number;
    pending: number;
    passRate: number;
  };
  byProgram: CompExamProgramSummary[];
  historicalTrend: Array<{
    monthKey: string;
    label: string;
    attempts: number;
    passed: number;
    failed: number;
  }>;
  attemptBreakdown: Array<{
    attemptNumber: number;
    label: string;
    total: number;
    passed: number;
    failed: number;
    pending: number;
  }>;
}

export interface DefenseStageSuccessRow {
  stage: "TITLE" | "PROPOSAL" | "FINAL";
  stageLabel: string;
  totalConcluded: number;
  passed: number;
  redefenseRequired: number;
  revisionOrFailed: number;
  passRate: number;
}

export interface ThesisProgressAnalytics {
  stageCounts: {
    title: number;
    proposal: number;
    final: number;
    completed: number;
  };
  defenseSuccessRates: DefenseStageSuccessRow[];
  operationalMetrics: {
    activeStudents: number;
    completedCount: number;
    averageCompletionDays: number | null;
    delayedStudentsCount: number;
    approachingLimitCount: number;
    overstayingCount: number;
    pendingRequirementsCount: number;
  };
}

export interface AnalyticsDashboardPayload {
  meta: {
    cycleConfig: AcademicYearCycleConfig;
    activeAcademicYearLabel: string;
    activeAcademicYearRange: string;
    availablePeriods: AcademicPeriodOption[];
    programs: AnalyticsProgramRef[];
    appliedFilters: AnalyticsAppliedFilters;
    generatedAt: string;
  };
  kpis: AnalyticsKpiItem[];
  entranceEvaluation: EntranceEvaluationAnalytics;
  comprehensiveExam: ComprehensiveExamAnalytics;
  thesisProgress: ThesisProgressAnalytics;
}

export interface AnalyticsReportColumn {
  key: string;
  label: string;
}

export interface AnalyticsReportPayload {
  reportKey: AnalyticsReportKey;
  title: string;
  description: string;
  generatedAt: string;
  appliedFilters: AnalyticsAppliedFilters;
  columns: AnalyticsReportColumn[];
  rows: Array<Record<string, string | number | null>>;
  totalRows: number;
}

export interface AnalyticsAiSummaryResponse {
  kind: "summary";
  mode: "llm" | "local-summary";
  generatedAt: string;
  scopeLabel: string;
  focusTab: AnalyticsFocusTab;
  executiveSummary: string;
  keyFindings: string[];
  areasForAttention: string[];
  suggestedActions: string[];
}

export interface AnalyticsAiAnswerResponse {
  kind: "answer";
  mode: "llm" | "local-summary";
  generatedAt: string;
  scopeLabel: string;
  focusTab: AnalyticsFocusTab;
  question: string;
  answer: string;
}

export type AnalyticsAiResponse =
  | AnalyticsAiSummaryResponse
  | AnalyticsAiAnswerResponse;

export const ANALYTICS_REPORT_CATALOG: ReadonlyArray<{
  key: AnalyticsReportKey;
  group: string;
  label: string;
}> = [
  {
    key: "entrance-passers",
    group: "Entrance Evaluation",
    label: "Entrance Examination Passers",
  },
  {
    key: "entrance-non-passers",
    group: "Entrance Evaluation",
    label: "Entrance Examination Non-Passers, Pending & Missed",
  },
  {
    key: "entrance-program-summary",
    group: "Entrance Evaluation",
    label: "Entrance Evaluation Program Summary",
  },
  {
    key: "comp-exam-passers",
    group: "Comprehensive Examination",
    label: "Comprehensive Examination Passers",
  },
  {
    key: "comp-exam-non-passers",
    group: "Comprehensive Examination",
    label: "Comprehensive Examination Non-Passers & Dismissals",
  },
  {
    key: "comp-exam-program-summary",
    group: "Comprehensive Examination",
    label: "Comprehensive Examination Program Summary",
  },
  {
    key: "thesis-masterlist",
    group: "Thesis & Dissertation",
    label: "Thesis & Dissertation Progress Masterlist",
  },
  {
    key: "thesis-completed",
    group: "Thesis & Dissertation",
    label: "Completed Theses & Dissertations",
  },
  {
    key: "thesis-delayed",
    group: "Thesis & Dissertation",
    label: "Delayed / Residency Risk Students",
  },
  {
    key: "thesis-pending-requirements",
    group: "Thesis & Dissertation",
    label: "Students with Pending Thesis Requirements",
  },
  {
    key: "faculty-adviser-load",
    group: "Thesis & Dissertation",
    label: "Faculty Adviser Load Summary",
  },
];
