import type { AnalyticsDegreeLevel } from "./admin-analytics.rules";

export type Tier1TermLabel = "1st Semester" | "2nd Semester" | "Annual";

export type Tier1DataSource = "CALIBRATED_BASELINE" | "CUSTOM_CSV" | "LIVE_MYSQL";

export interface Tier1ProgramSpec {
  readonly code: string;
  readonly degreeLevel: AnalyticsDegreeLevel;
  readonly programName: string;
  readonly degreeName: string;
  readonly majorName: string | null;
  readonly maxResidencyYears: number;
  readonly shareWeight: number;
  readonly aliases: readonly string[];
}

export interface Tier1HistoricalRow {
  academicYear: string;
  term: Tier1TermLabel;
  /** Canonical Proposal Section 7 code (e.g., "MBA", "MAT-Math", "Ed.D.-EM") or "ALL" */
  program: string;
  entranceApplicants: number | null;
  entranceExaminees: number | null;
  entrancePassers: number | null;
  enrolledStudents: number | null;
  wceTakers: number | null;
  wcePassers: number | null;
  completedTheses: number | null;
  source: Tier1DataSource;
}

export interface Tier1CsvParseResult {
  rows: Tier1HistoricalRow[];
  warnings: string[];
  rowCount: number;
  distinctPeriods: number;
  distinctPrograms: number;
}

export interface AggregatedPeriodRecord {
  periodKey: string;
  academicYear: string;
  term: Tier1TermLabel;
  label: string;
  sortIndex: number;
  source: Tier1DataSource;
  entranceApplicants: number | null;
  entranceExaminees: number | null;
  entrancePassers: number | null;
  entrancePassRate: number | null;
  enrolledStudents: number | null;
  wceTakers: number | null;
  wcePassers: number | null;
  wcePassRate: number | null;
  completedTheses: number | null;
}

export type ForecastingModelId =
  | "HOLT_DOUBLE_EXPONENTIAL"
  | "LINEAR_REGRESSION_TREND"
  | "NAIVE_PERSISTENCE";

export interface ForecastSeriesPoint {
  periodKey: string;
  label: string;
  actual: number | null;
  fitted: number | null;
  forecast: number | null;
  lower95: number | null;
  upper95: number | null;
  isForecast: boolean;
  source: Tier1DataSource | "FORECAST";
}

export interface ModelEvaluationMetrics {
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

export type PredictiveMetricKey =
  | "entranceApplicants"
  | "enrolledStudents"
  | "entrancePassRate"
  | "wceTakers"
  | "wcePassRate"
  | "completedTheses";

export interface MetricForecastBundle {
  metricKey: PredictiveMetricKey;
  label: string;
  unit: "count" | "percent";
  selectedModel: ModelEvaluationMetrics;
  modelComparison: ModelEvaluationMetrics[];
  series: ForecastSeriesPoint[];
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

export interface StudentResidencyRiskRow {
  studentId: string;
  studentNumber: string;
  studentName: string;
  programCode: string;
  programName: string;
  degreeLevel: AnalyticsDegreeLevel;
  currentThesisStage: string;
  yearsElapsed: number;
  maxResidencyYears: number;
  percentElapsed: number;
  curriculumCompletedUnits: number;
  curriculumRequiredUnits: number | null;
  curriculumCompletionPercent: number | null;
  wceAttempts: number;
  wceStatus: string;
  redefenseCount: number;
  estimatedRemainingYears: number;
  projectedTotalYears: number;
  projectedOverrunYears: number;
  riskLevel: ResidencyRiskLevel;
  riskScore: number;
  factors: string[];
}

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

export interface StudentResidencyRiskSummary {
  totalActiveStudentsEvaluated: number;
  highRiskCount: number;
  moderateRiskCount: number;
  lowRiskCount: number;
  earlyWarningCount: number;
  averageRiskScore: number;
  byProgram: ProgramResidencyRiskAggregateRow[];
  byStage: StageResidencyRiskAggregateRow[];
}

export interface PredictiveAnalyticsMeta {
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
}

export interface PredictiveAnalyticsPayload {
  meta: PredictiveAnalyticsMeta;
  forecasts: Record<PredictiveMetricKey, MetricForecastBundle>;
  programOutlook: ProgramGrowthOutlookRow[];
  residencyRisk: StudentResidencyRiskSummary;
}
