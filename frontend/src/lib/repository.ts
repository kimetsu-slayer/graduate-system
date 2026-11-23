import type {
  RepositoryReviewStatus,
  ResearchInstrumentType,
} from "@/types";

export const INSTRUMENT_TYPE_OPTIONS: Array<{
  value: ResearchInstrumentType;
  label: string;
}> = [
  { value: "SURVEY_QUESTIONNAIRE", label: "Survey Questionnaire" },
  { value: "INTERVIEW_GUIDE", label: "Interview Guide / Protocol" },
  { value: "ASSESSMENT_TOOL", label: "Test / Assessment Tool" },
  { value: "OBSERVATION_CHECKLIST", label: "Observation Checklist" },
  { value: "EVALUATION_RUBRIC", label: "Evaluation Rubric / Rating Scale" },
  { value: "OTHER", label: "Other Research Instrument" },
  { value: "NOT_APPLICABLE", label: "Not Applicable (Non-Empirical / Theoretical)" },
];

export const INSTRUMENT_TYPE_LABELS: Record<ResearchInstrumentType, string> =
  INSTRUMENT_TYPE_OPTIONS.reduce(
    (acc, item) => {
      acc[item.value] = item.label;
      return acc;
    },
    {} as Record<ResearchInstrumentType, string>,
  );

export function formatInstrumentType(
  type: ResearchInstrumentType | string | null | undefined,
): string {
  if (!type) return "Research Instrument";
  return (
    INSTRUMENT_TYPE_LABELS[type as ResearchInstrumentType] ??
    type
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

export const REVIEW_STATUS_META: Record<
  RepositoryReviewStatus,
  { label: string; badgeClass: string }
> = {
  PENDING_REVIEW: {
    label: "Pending Review",
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
  },
  REVISION_REQUIRED: {
    label: "Revision Required",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
  },
  APPROVED_PRIVATE: {
    label: "Verified (Private)",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  PUBLISHED: {
    label: "Published",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
};

export function formatDegreeLevel(
  degreeLevel: "MASTERS" | "DOCTORAL" | string | null | undefined,
): string | null {
  if (degreeLevel === "MASTERS") return "Master's";
  if (degreeLevel === "DOCTORAL") return "Doctoral";
  return null;
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || Number.isNaN(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
