export type PlagiarismCheckStatus =
  | "SUBMITTED"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED";

export interface PlagiarismAttemptDto {
  id: string;
  thesisId: string;
  thesisDocumentId: string | null;
  documentFilename: string | null;
  documentTitle: string | null;
  documentChecksumSha256: string | null;
  matchesCurrentManuscript: boolean;
  externalDocumentId: string | null;
  status: PlagiarismCheckStatus;
  similarityPercentage: number;
  factor1: number | null;
  factor2: number | null;
  aiDetectionFactor: number | null;
  aiContentIndicator: number | null;
  aiDetectionPercentage: number | null;
  aiContentPercentage: number | null;
  aiAdvisoryFlagged: boolean;
  similarityThreshold: number;
  isEligible: boolean;
  hasSimilarityReport: boolean;
  reportMimeType: string | null;
  similarityReportUrl: string | null;
  hasAiReport: boolean;
  aiReportUrl: string | null;
  canOpenInteractiveReport: boolean;
  submittedAt: string;
  completedAt: string | null;
  failureReason: string | null;
  submittedBy: {
    id: string;
    name: string;
    role: string;
  } | null;
}

export interface ThesisPlagiarismStatusDto {
  thesisId: string;
  officialTitle: string | null;
  student: {
    id: string;
    userId: string;
    name: string;
    studentNumber: string | null;
    programCode: string | null;
    programName: string | null;
    programType: string | null;
  };
  adviser: {
    id: string;
    name: string;
  } | null;
  policy: {
    requireStrikeBeforeFinal: boolean;
    similarityThreshold: number;
    aiAdvisoryThreshold: number;
    apiEnabled: boolean;
    apiConfigured: boolean;
  };
  proposalStageComplete: boolean;
  currentFinalManuscript: {
    documentId: string;
    manuscriptTitle: string | null;
    originalFilename: string | null;
    uploadedAt: string | null;
    sizeBytes: number | null;
    checksum: string | null;
    documentUrl: string;
  } | null;
  allowance: {
    allowedChecks: number;
    completedChecks: number;
    remainingChecks: number;
    isLocked: boolean;
  };
  hasInFlightCheck: boolean;
  currentManuscriptCleared: boolean;
  currentManuscriptCheckedAlready: boolean;
  canUploadManuscript: boolean;
  canSubmitCheck: boolean;
  submitBlockedReason: string | null;
  latestResult: PlagiarismAttemptDto | null;
  history: PlagiarismAttemptDto[];
}

export interface StudentMyStrikeResponse {
  hasActiveThesis: boolean;
  status: ThesisPlagiarismStatusDto | null;
  policy: StrikeSettingsConfig;
}

export interface StrikeSettingsConfig {
  required: boolean;
  source: "DB" | "ENV" | "DEFAULT";
  similarityThreshold: number;
  aiAdvisoryThreshold: number;
  apiEnabled: boolean;
  apiConfigured: boolean;
}

export interface StrikeConnectionStatus {
  enabled: boolean;
  configured: boolean;
  reachable: boolean;
  httpStatus: number | null;
  apiUrl: string;
  message: string;
}

export interface AdminStrikeQueueItem {
  thesisId: string;
  officialTitle: string | null;
  stage: string;
  student: {
    id: string;
    name: string;
    studentNumber: string | null;
    programCode: string | null;
    programName: string | null;
  };
  adviserName: string | null;
  currentFinalManuscript: {
    documentId: string;
    originalFilename: string | null;
    manuscriptTitle: string | null;
    uploadedAt: string | null;
  } | null;
  allowance: {
    allowedChecks: number;
    completedChecks: number;
    remainingChecks: number;
    isLocked: boolean;
  };
  statusBadge: "PROCESSING" | "CLEARED" | "ABOVE_THRESHOLD" | "NOT_CHECKED";
  latestResult: PlagiarismAttemptDto | null;
}

export interface AdminStrikeQueueResponse {
  policy: StrikeSettingsConfig;
  summary: {
    total: number;
    cleared: number;
    aboveThreshold: number;
    processing: number;
    recheckGranted: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  items: AdminStrikeQueueItem[];
}

export const strikeMyStatusQueryKey = ["student", "strike-plagiarism"] as const;
export const strikeThesisStatusQueryKey = (thesisId: string) =>
  ["thesis", "strike-plagiarism", thesisId] as const;
export const strikeAdminQueueQueryKey = ["admin", "strike-queue"] as const;
export const strikeSettingsQueryKey = ["admin", "strike-settings"] as const;

export function formatStrikePercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "—";
  }
  return `${Number(value).toFixed(1)}%`;
}

export function formatStrikeDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}
