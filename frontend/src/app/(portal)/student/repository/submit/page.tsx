"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Eye,
  FileCheck,
  FileText,
  Globe,
  Info,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { apiClientRequest } from "@/lib/api.client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  countWords,
  formatDegreeLevel,
  formatFileSize,
  formatInstrumentType,
  INSTRUMENT_TYPE_OPTIONS,
  REVIEW_STATUS_META,
} from "@/lib/repository";
import type { RepositoryReviewStatus, ResearchInstrumentType } from "@/types";

type EligibilityReason =
  | "FINAL_DEFENSE_NOT_PASSED"
  | "FINAL_RAP_NOT_FINALIZED"
  | "OFFICIAL_TITLE_MISSING"
  | "RESEARCH_CONTEXT_MISSING"
  | "RESEARCH_CONTEXT_AMBIGUOUS"
  | string;

interface DatabankArchiveContext {
  eligible: boolean;
  reasons: EligibilityReason[];
  researchContext: {
    thesisId: string;
    officialTitle: string;
    programName: string | null;
    degreeLevel: "MASTERS" | "DOCTORAL" | null;
    adviserName: string | null;
    finalDefenseConcludedAt: string | null;
    finalRapFinalizedAt: string | null;
    finalDefenseManuscript?: {
      available: boolean;
      filename: string | null;
      sizeBytes: number | null;
      uploadedAt: string | null;
    } | null;
  } | null;
  archive: {
    id: string;
    officialTitle: string;
    submittedTitle?: string;
    titleRevised?: boolean;
    abstract: string | null;
    keywords: string | null;
    registeredAt: string;
    updatedAt: string | null;
    reviewStatus: RepositoryReviewStatus;
    reviewRemarks: string | null;
    isPublic: boolean;
    publishedAt: string | null;
    instrumentTitle: string | null;
    instrumentType: ResearchInstrumentType | null;
    hasManuscript: boolean;
    manuscriptFilename: string | null;
    hasInstrument: boolean;
    instrumentFilename: string | null;
    hasCertification: boolean;
    certificationFilename: string | null;
    hasRespondentData: boolean;
    respondentDataFilename: string | null;
  } | null;
  artifactPolicy: { archivalArtifactLinked: boolean; policyResolved: boolean };
}

const REASON_MESSAGES: Record<string, string> = {
  FINAL_DEFENSE_NOT_PASSED:
    "Final Defense is not yet formally Passed and concluded.",
  FINAL_RAP_NOT_FINALIZED:
    "The Final Defense Rapporteur Report is not yet finalized and signed.",
  OFFICIAL_TITLE_MISSING:
    "Your official research title is not yet recorded in your defense records.",
  RESEARCH_CONTEXT_MISSING:
    "No completed Final Defense research context was found for your account.",
  RESEARCH_CONTEXT_AMBIGUOUS:
    "More than one completed research context was found. Please contact the Graduate School to reconcile your records.",
};

const ATTACHABLE_INSTRUMENT_OPTIONS = INSTRUMENT_TYPE_OPTIONS.filter(
  (opt) => opt.value !== "NOT_APPLICABLE",
);

function reasonMessage(reason: string): string {
  return REASON_MESSAGES[reason] ?? "The requirement is not yet satisfied.";
}

function formatReadableDate(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

interface FileDropzoneProps {
  id: string;
  accept: string;
  acceptLabel: string;
  file: File | null;
  existingFilename?: string | null;
  onFileSelect: (f: File | null) => void;
}

function FileDropzone({
  id,
  accept,
  acceptLabel,
  file,
  existingFilename,
  onFileSelect,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-2.5">
      {existingFilename && !file && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-blue-900">
          <FileCheck className="h-4 w-4 shrink-0 text-blue-600" />
          <span className="truncate">
            Currently on file: <strong>{existingFilename}</strong> (upload below
            only if replacing)
          </span>
        </div>
      )}

      {!file ? (
        <label
          htmlFor={id}
          className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-dashed border-gray-300 bg-gray-50/70 px-4 py-4 transition-colors hover:border-[#e02b20] hover:bg-red-50/20"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-[#e02b20] shadow-2xs ring-1 ring-gray-200">
              <Upload className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#333333]">
                {existingFilename
                  ? "Choose replacement file"
                  : "Click to choose a file"}
              </p>
              <p className="text-xs text-gray-500">
                Accepted: {acceptLabel} · Max 50 MB
              </p>
            </div>
          </div>
          <span className="hidden shrink-0 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-[#333333] sm:inline-block">
            Browse
          </span>
          <input
            id={id}
            ref={inputRef}
            type="file"
            accept={accept}
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files?.[0] ?? null;
              onFileSelect(selected);
            }}
          />
        </label>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#333333]">
                {file.name}
              </p>
              <p className="text-xs text-gray-500">{formatFileSize(file.size)}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 shrink-0 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
            onClick={() => {
              onFileSelect(null);
              if (inputRef.current) inputRef.current.value = "";
            }}
          >
            <Trash2 className="mr-1 h-3.5 w-3.5" />
            Remove
          </Button>
        </div>
      )}
    </div>
  );
}

export default function DatabankSubmitPage() {
  const queryClient = useQueryClient();

  const [finalTitle, setFinalTitle] = useState("");
  const [initializedTitleKey, setInitializedTitleKey] = useState<string | null>(
    null,
  );
  const [manuscriptSource, setManuscriptSource] = useState<"UPLOAD" | "REUSE">(
    "UPLOAD",
  );
  const [abstract, setAbstract] = useState("");
  const [keywords, setKeywords] = useState("");
  const [instrumentType, setInstrumentType] = useState<ResearchInstrumentType>(
    "SURVEY_QUESTIONNAIRE",
  );
  const [instrumentTitle, setInstrumentTitle] = useState("");
  const [initializedRevisionId, setInitializedRevisionId] = useState<
    string | null
  >(null);

  // Manual & Objective 4 Archival Uploads (Final Manuscript + Optional Instrument)
  const [manuscriptFile, setManuscriptFile] = useState<File | null>(null);
  const [instrumentsFile, setInstrumentsFile] = useState<File | null>(null);

  // Document viewer
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerUrl, setViewerUrl] = useState("");
  const [viewerTitle, setViewerTitle] = useState("");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["databank-archive-context"],
    queryFn: async () =>
      (await apiClientRequest("/databank/archive/me")) as DatabankArchiveContext,
  });

  const isRevisionMode =
    Boolean(data?.archive) &&
    data?.archive?.reviewStatus === "REVISION_REQUIRED";

  // Pre-fill Final Approved Research Title from Final Defense authority (or existing revision)
  useEffect(() => {
    const ctx = data?.researchContext;
    const arch = data?.archive;
    if (!ctx) return;

    const targetKey =
      arch && arch.reviewStatus === "REVISION_REQUIRED"
        ? `rev:${arch.id}`
        : `ctx:${ctx.thesisId}`;

    if (initializedTitleKey !== targetKey) {
      const seedTitle =
        arch && arch.reviewStatus === "REVISION_REQUIRED"
          ? arch.submittedTitle ?? arch.officialTitle
          : ctx.officialTitle;
      setFinalTitle(seedTitle ?? "");
      setInitializedTitleKey(targetKey);
    }
  }, [data?.researchContext, data?.archive, initializedTitleKey]);

  // Pre-fill existing fields once when entering REVISION_REQUIRED mode
  useEffect(() => {
    const archive = data?.archive;
    if (
      archive &&
      archive.reviewStatus === "REVISION_REQUIRED" &&
      initializedRevisionId !== archive.id
    ) {
      setFinalTitle(archive.submittedTitle ?? archive.officialTitle ?? "");
      setAbstract(archive.abstract ?? "");
      setKeywords(archive.keywords ?? "");
      setInstrumentType(
        archive.instrumentType && archive.instrumentType !== "NOT_APPLICABLE"
          ? archive.instrumentType
          : "SURVEY_QUESTIONNAIRE",
      );
      setInstrumentTitle(archive.instrumentTitle ?? "");
      setManuscriptSource("UPLOAD");
      setInitializedRevisionId(archive.id);
    }
  }, [data?.archive, initializedRevisionId]);

  const defendedTitle = data?.researchContext?.officialTitle ?? "";
  const normalizedFinalTitle = finalTitle.replace(/\s+/g, " ").trim();
  const isTitleModified = Boolean(
    defendedTitle &&
      normalizedFinalTitle &&
      normalizedFinalTitle.toLowerCase() !==
        defendedTitle.replace(/\s+/g, " ").trim().toLowerCase(),
  );

  const canReuseFinalDefenseManuscript = Boolean(
    !isRevisionMode && data?.researchContext?.finalDefenseManuscript?.available,
  );
  const usingExistingFinalPdf =
    canReuseFinalDefenseManuscript && manuscriptSource === "REUSE";

  const wordCount = countWords(abstract);
  const hasEffectiveManuscript = Boolean(
    manuscriptFile ||
      usingExistingFinalPdf ||
      (isRevisionMode && data?.archive?.hasManuscript),
  );
  const hasInstrumentContext = Boolean(
    instrumentsFile || (isRevisionMode && data?.archive?.hasInstrument),
  );

  const isFormValid =
    normalizedFinalTitle.length > 0 &&
    abstract.trim().length > 0 &&
    hasEffectiveManuscript;

  const missingSummary: string[] = [];
  if (normalizedFinalTitle.length === 0) missingSummary.push("research title");
  if (abstract.trim().length === 0) missingSummary.push("abstract");
  if (!hasEffectiveManuscript) missingSummary.push("final manuscript PDF");

  const submitMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.append("finalTitle", normalizedFinalTitle);
      formData.append("abstract", abstract.trim());
      if (keywords.trim()) {
        formData.append("keywords", keywords.trim());
      } else if (isRevisionMode) {
        formData.append("keywords", "");
      }

      if (hasInstrumentContext) {
        formData.append("instrumentType", instrumentType);
        formData.append("instrumentTitle", instrumentTitle.trim());
      } else if (!isRevisionMode) {
        formData.append("instrumentType", "NOT_APPLICABLE");
      }

      if (manuscriptFile) {
        formData.append("manuscript", manuscriptFile);
      } else if (usingExistingFinalPdf) {
        formData.append("useFinalDefenseManuscript", "true");
      }
      if (instrumentsFile) {
        formData.append("instruments", instrumentsFile);
      }

      return apiClientRequest("/databank/archive", {
        method: isRevisionMode ? "PUT" : "POST",
        body: formData,
      });
    },
    onSuccess: () => {
      setManuscriptFile(null);
      setInstrumentsFile(null);
      setManuscriptSource("UPLOAD");
      setInitializedRevisionId(null);
      queryClient.invalidateQueries({ queryKey: ["databank-archive-context"] });
      toast.success(
        isRevisionMode
          ? "Revised submission sent for Graduate School validation."
          : "Manuscript submitted for Graduate School validation.",
      );
    },
    onError: (error: Error) => {
      toast.error(error.message || "Submission could not be completed.");
    },
  });

  const handleOpenViewer = (url: string, title: string) => {
    setViewerUrl(url);
    setViewerTitle(title);
    setViewerOpen(true);
  };

  const archive = data?.archive ?? null;
  const showForm = Boolean(data?.eligible && (!archive || isRevisionMode));
  const showReadOnlyArchive = Boolean(
    data?.eligible && archive && !isRevisionMode,
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-16">
      {/* Page Header */}
      <div className="space-y-1">
        <Link
          href="/student/repository"
          className="inline-flex items-center text-xs font-medium text-gray-500 hover:text-[#333333] hover:underline"
        >
          <ArrowLeft className="mr-1 h-3.5 w-3.5" /> Back to Research Repository
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-[#333333]">
          {isRevisionMode
            ? "Revise Repository Submission"
            : "Submit to Research Repository"}
        </h1>
        <p className="text-sm text-gray-500">
          Submit your panel-approved final manuscript and optional research
          instrument for Graduate School validation prior to publication.
        </p>
      </div>

      {isLoading && (
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#e02b20]" />
            Loading your repository submission status…
          </CardContent>
        </Card>
      )}

      {isError && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-red-600">
            Unable to load your repository status. Please refresh and try again.
          </CardContent>
        </Card>
      )}

      {/* Ineligibility Banner */}
      {data && !data.eligible && (
        <Card className="border-t-4 border-t-amber-400">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg text-[#333333]">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Not Yet Eligible for Repository Submission
            </CardTitle>
            <CardDescription>
              You must pass your Final Defense and have your Final Rapporteur
              Report finalized before submitting to the Research Repository.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50/70 px-3.5 py-2.5">
                <span className="text-xs font-semibold text-[#333333]">
                  Final Defense Passed
                </span>
                <Badge
                  className={
                    data.reasons.includes("FINAL_DEFENSE_NOT_PASSED")
                      ? "bg-amber-100 text-amber-800 hover:bg-amber-100"
                      : "bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                  }
                >
                  {data.reasons.includes("FINAL_DEFENSE_NOT_PASSED")
                    ? "Pending"
                    : "Completed"}
                </Badge>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50/70 px-3.5 py-2.5">
                <span className="text-xs font-semibold text-[#333333]">
                  Final Rapporteur Report
                </span>
                <Badge
                  className={
                    data.reasons.includes("FINAL_RAP_NOT_FINALIZED")
                      ? "bg-amber-100 text-amber-800 hover:bg-amber-100"
                      : "bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                  }
                >
                  {data.reasons.includes("FINAL_RAP_NOT_FINALIZED")
                    ? "Awaiting Signatures"
                    : "Finalized"}
                </Badge>
              </div>
            </div>
            <ul className="list-disc space-y-1 pl-5 text-xs text-amber-800">
              {data.reasons.map((reason) => (
                <li key={reason}>{reasonMessage(reason)}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Initial Submission OR Revision Resubmission Form */}
      {showForm && data?.researchContext && (
        <>
          {isRevisionMode && archive?.reviewRemarks && (
            <Card className="border-amber-300 bg-amber-50/70">
              <CardContent className="flex items-start gap-3 p-4">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-amber-950">
                    Revision Requested by Graduate School Administrator
                  </p>
                  <p className="text-xs leading-relaxed text-amber-900 whitespace-pre-wrap">
                    {archive.reviewRemarks}
                  </p>
                  <p className="text-[11px] text-amber-700">
                    Update the details below or upload replacement files only
                    for the items that need correction, then click Resubmit.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Compact Verified Defense Summary Strip */}
          <Card className="border-l-4 border-l-emerald-500">
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800 uppercase">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Defense Clearance Verified
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
                  {data.researchContext.programName && (
                    <span>
                      Program:{" "}
                      <strong className="font-semibold text-[#333333]">
                        {data.researchContext.programName}
                      </strong>
                      {formatDegreeLevel(data.researchContext.degreeLevel)
                        ? ` (${formatDegreeLevel(data.researchContext.degreeLevel)})`
                        : ""}
                    </span>
                  )}
                  {data.researchContext.adviserName && (
                    <span>
                      Adviser:{" "}
                      <strong className="font-semibold text-[#333333]">
                        {data.researchContext.adviserName}
                      </strong>
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge className="bg-emerald-50 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-50">
                  <CheckCircle2 className="mr-1 h-3 w-3 text-emerald-600" />
                  Final Defense Passed ·{" "}
                  {formatReadableDate(
                    data.researchContext.finalDefenseConcludedAt,
                  )}
                </Badge>
                <Badge className="bg-emerald-50 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-50">
                  <CheckCircle2 className="mr-1 h-3 w-3 text-emerald-600" />
                  Rapporteur Report Finalized ·{" "}
                  {formatReadableDate(data.researchContext.finalRapFinalizedAt)}
                </Badge>
              </div>
            </CardContent>
          </Card>

          {/* Main Submission Card */}
          <Card>
            <CardHeader className="border-b border-gray-100 pb-4">
              <CardTitle className="text-base font-bold text-[#333333]">
                {isRevisionMode
                  ? "Revised Repository Details & Files"
                  : "Research Details & Approved Files"}
              </CardTitle>
              <CardDescription>
                Provide your final approved thesis metadata and upload the
                complete signed manuscript PDF per the Graduate School Manual of
                Operations.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-6 pt-5">
              {/* 1. Final Approved Research Title */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label
                    htmlFor="final-title"
                    className="text-sm font-semibold text-[#333333]"
                  >
                    Final Approved Research Title{" "}
                    <span className="text-red-500">*</span>
                  </Label>
                  {isTitleModified && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs text-gray-500 hover:text-[#333333]"
                      onClick={() => setFinalTitle(defendedTitle)}
                    >
                      <RotateCcw className="mr-1 h-3 w-3" />
                      Reset to defended title
                    </Button>
                  )}
                </div>
                <Input
                  id="final-title"
                  placeholder="Enter your final panel-approved research title..."
                  value={finalTitle}
                  onChange={(e) => setFinalTitle(e.target.value)}
                />
                <p className="text-xs text-gray-500">
                  Pre-filled from your Final Defense record. Edit only if your
                  defense committee approved a revised title on your final
                  approval sheet.
                </p>
                {isTitleModified && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>
                      <strong>Post-defense title revision noted:</strong> The
                      Graduate School Administrator will verify this revised
                      title against your uploaded approval sheet.
                    </span>
                  </div>
                )}
              </div>

              {/* 2. Abstract */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="abstract"
                    className="text-sm font-semibold text-[#333333]"
                  >
                    Abstract <span className="text-red-500">*</span>
                  </Label>
                  <span className="text-xs text-gray-400">
                    {wordCount} {wordCount === 1 ? "word" : "words"}
                  </span>
                </div>
                <Textarea
                  id="abstract"
                  placeholder="Paste the official abstract from your approved final manuscript..."
                  className="min-h-36 resize-y"
                  value={abstract}
                  onChange={(e) => setAbstract(e.target.value)}
                />
              </div>

              {/* 3. Keywords (Optional) */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Label
                    htmlFor="keywords"
                    className="text-sm font-semibold text-[#333333]"
                  >
                    Keywords
                  </Label>
                  <Badge
                    variant="outline"
                    className="text-[10px] font-normal text-gray-500"
                  >
                    Optional
                  </Badge>
                </div>
                <Input
                  id="keywords"
                  placeholder="e.g., Educational Management, Blended Learning, Reading Assessment"
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                />
                <p className="text-xs text-gray-500">
                  Separate keywords with commas to improve searchability in the
                  Research Repository.
                </p>
              </div>

              <div className="border-t border-gray-100" />

              {/* 4. Approved Final Manuscript (Required · §7.18.3 & §7.25.1.3) */}
              <div className="space-y-3">
                <div className="space-y-0.5">
                  <Label className="flex items-center gap-1.5 text-sm font-semibold text-[#333333]">
                    <FileText className="h-4 w-4 text-[#e02b20]" />
                    Approved Final Manuscript (PDF){" "}
                    <span className="text-red-500">*</span>
                  </Label>
                  <p className="text-xs text-gray-500">
                    Complete panel-signed copy including title page,
                    certification/approval/acceptance page, abstract, chapters
                    1–5, references, appendix, and curriculum vitae (Manual
                    §7.18.3 &amp; §7.25.1.3).
                  </p>
                </div>

                {canReuseFinalDefenseManuscript &&
                  data.researchContext.finalDefenseManuscript && (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setManuscriptSource("UPLOAD")}
                        className={cn(
                          "flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors",
                          manuscriptSource === "UPLOAD"
                            ? "border-[#e02b20] bg-red-50/40 ring-1 ring-[#e02b20]/20"
                            : "border-gray-200 bg-white hover:bg-gray-50",
                        )}
                      >
                        <div
                          className={cn(
                            "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                            manuscriptSource === "UPLOAD"
                              ? "border-[#e02b20] bg-[#e02b20]"
                              : "border-gray-300 bg-white",
                          )}
                        >
                          {manuscriptSource === "UPLOAD" && (
                            <span className="h-1.5 w-1.5 rounded-full bg-white" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#333333]">
                            Upload revised final PDF
                          </p>
                          <p className="mt-0.5 text-[11px] text-gray-500">
                            Recommended if you applied post-defense revisions or
                            added the signed approval sheet.
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setManuscriptSource("REUSE");
                          setManuscriptFile(null);
                        }}
                        className={cn(
                          "flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors",
                          manuscriptSource === "REUSE"
                            ? "border-[#e02b20] bg-red-50/40 ring-1 ring-[#e02b20]/20"
                            : "border-gray-200 bg-white hover:bg-gray-50",
                        )}
                      >
                        <div
                          className={cn(
                            "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                            manuscriptSource === "REUSE"
                              ? "border-[#e02b20] bg-[#e02b20]"
                              : "border-gray-300 bg-white",
                          )}
                        >
                          {manuscriptSource === "REUSE" && (
                            <span className="h-1.5 w-1.5 rounded-full bg-white" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#333333]">
                            Use Final Defense PDF on file
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-gray-500">
                            {data.researchContext.finalDefenseManuscript
                              .filename ?? "Final Defense Manuscript.pdf"}
                            {data.researchContext.finalDefenseManuscript
                              .sizeBytes
                              ? ` (${formatFileSize(data.researchContext.finalDefenseManuscript.sizeBytes)})`
                              : ""}
                          </p>
                        </div>
                      </button>
                    </div>
                  )}

                {!usingExistingFinalPdf && (
                  <FileDropzone
                    id="manuscript"
                    accept=".pdf"
                    acceptLabel="PDF"
                    file={manuscriptFile}
                    existingFilename={
                      isRevisionMode ? archive?.manuscriptFilename : null
                    }
                    onFileSelect={setManuscriptFile}
                  />
                )}
              </div>

              <div className="border-t border-gray-100" />

              {/* 5. Research Instrument (Optional · Objective 4) */}
              <div className="space-y-3">
                <div className="space-y-0.5">
                  <Label className="flex items-center gap-2 text-sm font-semibold text-[#333333]">
                    <ClipboardList className="h-4 w-4 text-purple-700" />
                    Research Instrument
                    <Badge
                      variant="outline"
                      className="text-[10px] font-normal text-gray-500"
                    >
                      Optional
                    </Badge>
                  </Label>
                  <p className="text-xs text-gray-500">
                    Attach a separate copy of your validated questionnaire,
                    interview guide, test tool, or evaluation rubric if you want
                    it indexed in the Research Instruments Bank (leave blank if
                    already inside your manuscript appendix or not applicable).
                  </p>
                </div>

                <FileDropzone
                  id="instruments"
                  accept=".pdf,.doc,.docx"
                  acceptLabel="PDF / DOCX"
                  file={instrumentsFile}
                  existingFilename={
                    isRevisionMode ? archive?.instrumentFilename : null
                  }
                  onFileSelect={setInstrumentsFile}
                />

                {hasInstrumentContext && (
                  <div className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-gray-50/70 p-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="instrument-type"
                        className="text-xs font-semibold text-[#333333]"
                      >
                        Instrument Type
                      </Label>
                      <select
                        id="instrument-type"
                        value={instrumentType}
                        onChange={(e) =>
                          setInstrumentType(
                            e.target.value as ResearchInstrumentType,
                          )
                        }
                        className="h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-[#333333] outline-none focus:border-[#e02b20] focus:ring-3 focus:ring-[#e02b20]/15"
                      >
                        {ATTACHABLE_INSTRUMENT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="instrument-title"
                        className="text-xs font-semibold text-[#333333]"
                      >
                        Instrument Title
                      </Label>
                      <Input
                        id="instrument-title"
                        placeholder="e.g., Graduate Student Research Readiness Questionnaire"
                        value={instrumentTitle}
                        onChange={(e) => setInstrumentTitle(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Clean Footer Action Bar */}
              <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-gray-500">
                  {missingSummary.length > 0 ? (
                    <>
                      Required before submitting:{" "}
                      <span className="font-medium text-[#333333]">
                        {missingSummary.join(", ")}
                      </span>
                      .
                    </>
                  ) : (
                    "Your submission will be reviewed by the Graduate School Office prior to publication."
                  )}
                </p>
                <div className="flex shrink-0 items-center justify-end gap-2.5">
                  <Link
                    href="/student/repository"
                    className={buttonVariants({ variant: "outline" })}
                  >
                    Cancel
                  </Link>
                  <Button
                    type="button"
                    disabled={!isFormValid || submitMutation.isPending}
                    onClick={() => submitMutation.mutate()}
                    className="bg-[#e02b20] px-5 text-white hover:bg-[#b71c1c]"
                  >
                    {submitMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Submitting…
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="mr-2 h-4 w-4" />
                        {isRevisionMode
                          ? "Resubmit for Validation"
                          : "Submit for Validation"}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Post-Submission Read-Only Archive Status View */}
      {showReadOnlyArchive && archive && (
        <Card className="border-t-4 border-t-emerald-500">
          <CardHeader className="border-b border-gray-100 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg text-[#333333]">
                {archive.reviewStatus === "PUBLISHED" ? (
                  <Globe className="h-5 w-5 text-emerald-600" />
                ) : archive.reviewStatus === "PENDING_REVIEW" ? (
                  <Clock className="h-5 w-5 text-blue-600" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                )}
                Your Repository Submission
              </CardTitle>
              <Badge
                variant="outline"
                className={REVIEW_STATUS_META[archive.reviewStatus].badgeClass}
              >
                {REVIEW_STATUS_META[archive.reviewStatus].label}
              </Badge>
            </div>
            <CardDescription>
              {archive.reviewStatus === "PENDING_REVIEW"
                ? "Your approved manuscript has been received and is awaiting validation by the Graduate School Office."
                : archive.reviewStatus === "PUBLISHED"
                  ? "Validated and published in the EARIST Research Repository."
                  : "Validated and safely archived in the Graduate School Records."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5 pt-5 text-sm">
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase">
                Final Submitted Research Title
              </p>
              <p className="mt-1 text-base font-bold text-[#333333]">
                {archive.submittedTitle || archive.officialTitle}
              </p>
              {archive.titleRevised && archive.officialTitle && (
                <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs text-amber-900">
                  <strong>Defended Title (Final Defense):</strong>{" "}
                  {archive.officialTitle}
                </p>
              )}
              <p className="mt-1.5 text-xs text-gray-500">
                Submitted {formatReadableDate(archive.registeredAt)}
                {archive.publishedAt
                  ? ` · Published ${formatReadableDate(archive.publishedAt)}`
                  : ""}
              </p>
            </div>

            {archive.abstract && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase">
                  Abstract
                </p>
                <p className="mt-1.5 rounded-lg border border-gray-200 bg-gray-50/70 p-3.5 text-xs leading-relaxed text-[#333333] whitespace-pre-wrap">
                  {archive.abstract}
                </p>
              </div>
            )}

            {archive.keywords && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase">
                  Keywords
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {archive.keywords
                    .split(",")
                    .map((k) => k.trim())
                    .filter(Boolean)
                    .map((kw, i) => (
                      <Badge key={i} variant="outline" className="text-xs">
                        {kw}
                      </Badge>
                    ))}
                </div>
              </div>
            )}

            {/* Submitted Files */}
            <div className="space-y-2.5 border-t border-gray-100 pt-4">
              <p className="text-xs font-semibold text-gray-500 uppercase">
                Submitted Files
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {archive.hasManuscript && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white p-3.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-[#e02b20]" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#333333]">
                          Approved Final Manuscript
                        </p>
                        <p className="truncate text-[11px] text-gray-500">
                          {archive.manuscriptFilename ?? "Final Manuscript.pdf"}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-xs"
                        onClick={() =>
                          handleOpenViewer(
                            `/api/documents/elibrary-manuscript/${archive.id}/file`,
                            "Approved Final Manuscript",
                          )
                        }
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <a
                        href={`/api/documents/elibrary-manuscript/${archive.id}/file`}
                        download
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 px-2 text-xs"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                      </a>
                    </div>
                  </div>
                )}

                {archive.hasInstrument && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-purple-200 bg-purple-50/40 p-3.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ClipboardList className="h-4 w-4 shrink-0 text-purple-700" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#333333]">
                          {archive.instrumentTitle ||
                            formatInstrumentType(archive.instrumentType)}
                        </p>
                        <p className="truncate text-[11px] text-gray-500">
                          {archive.instrumentFilename ?? "Research Instrument"}
                        </p>
                      </div>
                    </div>
                    <a
                      href={`/api/documents/elibrary-instrument/${archive.id}/file`}
                      download
                    >
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 px-2 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <DocumentViewer
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        fetchUrl={viewerUrl}
        title={viewerTitle}
      />
    </div>
  );
}
