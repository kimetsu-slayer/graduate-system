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
  | "thesis-delayed";

export type ThesisMasterlistStatusFilter =
  | "ALL"
  | "NOT_YET_FILED"
  | "ACTIVE"
  | "COMPLETED"
  | "PENDING_REQUIREMENTS";

export type AnalyticsFocusTab =
  | "overview"
  | "entrance"
  | "comprehensive"
  | "thesis"
  | "predictive";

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
  summary: string;
  interpretation: string;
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

export type PredictiveMetricKey =
  | "entranceApplicants"
  | "enrolledStudents"
  | "entrancePassRate"
  | "wceTakers"
  | "wcePassRate"
  | "completedTheses";

export type ForecastingModelId =
  | "HOLT_DOUBLE_EXPONENTIAL"
  | "LINEAR_REGRESSION_TREND"
  | "NAIVE_PERSISTENCE";

export interface PredictiveForecastPoint {
  periodKey: string;
  label: string;
  actual: number | null;
  fitted: number | null;
  forecast: number | null;
  lower95: number | null;
  upper95: number | null;
  isForecast: boolean;
  source: "CALIBRATED_BASELINE" | "CUSTOM_CSV" | "LIVE_MYSQL" | "FORECAST";
}

export interface PredictiveModelEvaluation {
  modelId: ForecastingModelId;
  modelLabel: string;
  parameters: Record<string, number>;
  sampleCount: number;
  holdoutCount: number;
  mae: number;
  rmse: number;
  mape: number;
  rSquared: number | null;
}

export interface PredictiveMetricForecastBundle {
  metricKey: PredictiveMetricKey;
  label: string;
  unit: "count" | "percent";
  selectedModel: PredictiveModelEvaluation;
  modelComparison: PredictiveModelEvaluation[];
  series: PredictiveForecastPoint[];
  lastActual: number | null;
  lastActualLabel: string | null;
  nextTermForecast: {
    label: string;
    value: number;
    lower95: number;
    upper95: number;
  } | null;
  followingTermForecast: {
    label: string;
    value: number;
    lower95: number;
    upper95: number;
  } | null;
  projectedChangePercent: number | null;
}

export interface ProgramGrowthOutlookRow {
  programCode: string;
  programName: string;
  degreeLevel: AnalyticsDegreeLevel;
  lastTermEnrolled: number;
  forecastNextTermEnrolled: number;
  enrolledGrowthPercent: number;
  lastTermApplicants: number;
  forecastNextTermApplicants: number;
  forecastWcePassRate: number;
  forecastCompletedTheses: number;
  demandSignal: "GROWING" | "STABLE" | "MODERATING";
}

export type ResidencyRiskLevel = "LOW" | "MODERATE" | "HIGH";

export interface ProgramResidencyRiskAggregateRow {
  programCode: string;
  programName: string;
  degreeLevel: AnalyticsDegreeLevel;
  maxResidencyYears: number;
  evaluatedCount: number;
  highRiskCount: number;
  moderateRiskCount: number;
  lowRiskCount: number;
  earlyWarningCount: number;
  avgYearsElapsed: number;
  avgProjectedTotalYears: number;
  avgRiskScore: number;
  topRiskDrivers: string[];
}

export interface StageResidencyRiskAggregateRow {
  stage: string;
  evaluatedCount: number;
  highRiskCount: number;
  moderateRiskCount: number;
  lowRiskCount: number;
  earlyWarningCount: number;
  avgYearsElapsed: number;
  avgProjectedTotalYears: number;
  avgRiskScore: number;
}

export interface PredictiveAnalyticsPayload {
  meta: {
    datasetMode: "CALIBRATED_BASELINE" | "CUSTOM_CSV";
    datasetLabel: string;
    datasetNotice: string;
    liveMergedPeriodsCount: number;
    historicalPeriodsCount: number;
    forecastHorizonTerms: number;
    totalBaselineRows: number;
    lastDatasetUpdatedAt: string;
    calibrationParameters: {
      enrolleesPerSemesterTarget: string;
      entranceApplicantsTarget: string;
      wceMaxTakersCap: number;
      wceExpectedPassRatePercent: number;
      thesisPolicyNote: string;
    };
    appliedFilters: {
      degreeLevel: "ALL" | AnalyticsDegreeLevel;
      programId: string;
      programCode: string;
      programLabel: string;
    };
    generatedAt: string;
  };
  forecasts: Record<PredictiveMetricKey, PredictiveMetricForecastBundle>;
  programOutlook: ProgramGrowthOutlookRow[];
  residencyRisk: {
    totalActiveStudentsEvaluated: number;
    highRiskCount: number;
    moderateRiskCount: number;
    lowRiskCount: number;
    earlyWarningCount: number;
    averageRiskScore: number;
    byProgram: ProgramResidencyRiskAggregateRow[];
    byStage: StageResidencyRiskAggregateRow[];
  };
}

export const ANALYTICS_REPORT_CATALOG: ReadonlyArray<{
  key: AnalyticsReportKey;
  group: "Entrance Evaluation" | "Comprehensive Examination" | "Thesis & Dissertation";
  label: string;
  description: string;
}> = [
  {
    key: "entrance-passers",
    group: "Entrance Evaluation",
    label: "Entrance Examination Passers",
    description: "Applicants who passed (including reconsidered passes) and their enrollment status.",
  },
  {
    key: "entrance-non-passers",
    group: "Entrance Evaluation",
    label: "Entrance Examination Non-Passers, Pending & Missed",
    description: "Applicants who did not pass, await essay grading, or missed their schedule.",
  },
  {
    key: "entrance-program-summary",
    group: "Entrance Evaluation",
    label: "Entrance Evaluation Program Summary",
    description: "Applicant counts, pass rates, and score averages aggregated by program.",
  },
  {
    key: "comp-exam-passers",
    group: "Comprehensive Examination",
    label: "Comprehensive Examination Passers",
    description: "Students who passed the Written Comprehensive Examination.",
  },
  {
    key: "comp-exam-non-passers",
    group: "Comprehensive Examination",
    label: "Comprehensive Examination Non-Passers & Dismissals",
    description: "Students eligible for retake or dismissed after their 3rd failed attempt.",
  },
  {
    key: "comp-exam-program-summary",
    group: "Comprehensive Examination",
    label: "Comprehensive Examination Program Summary",
    description: "Written Comprehensive Examination pass rates and outcomes per program.",
  },
  {
    key: "thesis-masterlist",
    group: "Thesis & Dissertation",
    label: "Thesis & Dissertation Progress Masterlist",
    description: "Comprehensive Exam-eligible students with their current thesis stage, manuscript title, adviser, and status.",
  },
  {
    key: "thesis-delayed",
    group: "Thesis & Dissertation",
    label: "Delayed / Residency Risk Students",
    description: "Enrolled students approaching or exceeding 4-year Master's / 6-year Doctoral residency.",
  },
];
