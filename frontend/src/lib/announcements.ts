export type MemoCategory =
  | "OFFICIAL_MEMO"
  | "IMPORTANT_ANNOUNCEMENT"
  | "EXAMINATION_RESULTS"
  | "ENROLLMENT_ADVISORY"
  | "DEFENSE_ADVISORY"
  | "GENERAL";

export type MemoAudience = "ALL" | "STUDENTS" | "PANELISTS" | "PROGRAM";

export interface MemoAttachmentItem {
  id: string;
  kind: "IMAGE" | "PDF";
  url: string;
  originalFilename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  caption: string | null;
  displayOrder: number;
}

export interface MemoItem {
  id: string;
  slug: string | null;
  title: string;
  content: string;
  category: MemoCategory;
  targetAudience: MemoAudience;
  programId: string | null;
  program: {
    id: string;
    programName: string;
    programCode: string | null;
    majorName: string | null;
  } | null;
  isPublic: boolean;
  isPinned: boolean;
  isArchived: boolean;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
  createdBy: {
    firstName: string;
    lastName: string;
  } | null;
  images: MemoAttachmentItem[];
  circular: MemoAttachmentItem | null;
  hasCircular: boolean;
}

export interface PublicAnnouncementItem {
  id: string;
  slug: string | null;
  title: string;
  content: string;
  category: MemoCategory;
  isPinned: boolean;
  publishedAt: string;
  images: Array<{
    id: string;
    url: string;
    caption: string | null;
    originalFilename: string | null;
  }>;
}

export const MEMO_CATEGORY_META: Record<
  MemoCategory,
  { label: string; badgeClass: string }
> = {
  OFFICIAL_MEMO: {
    label: "Official Memo",
    badgeClass: "bg-red-50 text-[#b71c1c] border-red-200",
  },
  IMPORTANT_ANNOUNCEMENT: {
    label: "Important Announcement",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  EXAMINATION_RESULTS: {
    label: "Examination Results",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  ENROLLMENT_ADVISORY: {
    label: "Enrollment Advisory",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
  },
  DEFENSE_ADVISORY: {
    label: "Defense Advisory",
    badgeClass: "bg-purple-50 text-purple-800 border-purple-200",
  },
  GENERAL: {
    label: "General Notice",
    badgeClass: "bg-gray-100 text-gray-700 border-gray-200",
  },
};

export const MEMO_CATEGORY_OPTIONS: Array<{
  value: MemoCategory;
  label: string;
}> = [
  { value: "OFFICIAL_MEMO", label: "Official Memo" },
  { value: "IMPORTANT_ANNOUNCEMENT", label: "Important Announcement" },
  { value: "EXAMINATION_RESULTS", label: "Examination Results" },
  { value: "ENROLLMENT_ADVISORY", label: "Enrollment Advisory" },
  { value: "DEFENSE_ADVISORY", label: "Defense Advisory" },
  { value: "GENERAL", label: "General Notice" },
];

export const MEMO_AUDIENCE_LABELS: Record<MemoAudience, string> = {
  ALL: "Everyone (All Portal Users)",
  STUDENTS: "All Enrolled Students",
  PANELISTS: "Faculty & Panelists",
  PROGRAM: "Specific Program",
};

export function getCategoryMeta(category?: string | null): {
  label: string;
  badgeClass: string;
} {
  if (category && category in MEMO_CATEGORY_META) {
    return MEMO_CATEGORY_META[category as MemoCategory];
  }
  return MEMO_CATEGORY_META.OFFICIAL_MEMO;
}

export function formatAnnouncementDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}
