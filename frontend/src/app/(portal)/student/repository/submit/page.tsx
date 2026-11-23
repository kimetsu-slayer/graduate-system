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
  Database,
  Download,
  Eye,
  FileCheck,
  FileSpreadsheet,
  FileText,
  Globe,
  Info,
  Lock,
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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { apiClientRequest } from "@/lib/api.client";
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

function reasonMessage(reason: string): string {
  return REASON_MESSAGES[reason] ?? "The requirement is not yet satisfied.";
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

interface UploadSlotProps {
  id: string;
  title: string;
  description: string;
  accept: string;
  acceptLabel: string;
  file: File | null;
  existingFilename?: string | null;
  onFileSelect: (f: File | null) => void;
  required?: boolean;
  isPrivate?: boolean;
}

function UploadSlot({
  id,
  title,
  description,
  accept,
  acceptLabel,
  file,
  existingFilename,
  onFileSelect,
  required = false,
  isPrivate = false,
}: UploadSlotProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-2 rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <Label
            htmlFor={id}
            className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[#333333]"
          >
            {title}
            {required ? (
              <span className="font-bold text-red-500">*</span>
            ) : (
              <Badge variant="outline" className="text-[10px] font-normal text-gray-500">
                Optional
              </Badge>
            )}
            {isPrivate && (
              <Badge
                variant="outline"
                className="gap-1 border-amber-300 bg-amber-50 text-[10px] text-amber-800"
              >
                <Lock className="h-3 w-3" /> Data Privacy Protected
              </Badge>
            )}
          </Label>
          <p className="mt-0.5 text-xs text-gray-500">{description}</p>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-gray-400 uppercase">
          {acceptLabel}
        </span>
      </div>

      {existingFilename && !file && (
        <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50/50 px-3 py-2 text-xs text-blue-900">
          <span className="truncate">
            Currently on file: <strong>{existingFilename}</strong> (upload below to replace)
          </span>
        </div>
      )}

      {!file ? (
        <label
          htmlFor={id}
          className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-200 bg-gray-50/60 p-4 transition-colors hover:border-[#e02b20]"
        >
          <Upload className="mb-1 h-5 w-5 text-gray-400" />
          <p className="text-xs font-medium text-[#333333]">
            {existingFilename
              ? "Click to upload a replacement file"
              : "Click to browse or drop file here"}
          </p>
          <p className="text-[11px] text-gray-500">Max file size: 50 MB</p>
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
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#333333]">
                {file.name}
              </p>
              <p className="text-[10px] text-gray-500">
                {formatFileSize(file.size)}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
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

const MIN_ABSTRACT_WORDS = 50;

export default function DatabankSubmitPage() {
  const queryClient = useQueryClient();

  const [finalTitle, setFinalTitle] = useState("");
  const [initializedTitleKey, setInitializedTitleKey] = useState<string | null>(
    null,
  );
  const [useFinalDefenseManuscript, setUseFinalDefenseManuscript] =
    useState(false);
  const [abstract, setAbstract] = useState("");
  const [keywords, setKeywords] = useState("");
  const [instrumentType, setInstrumentType] = useState<ResearchInstrumentType>(
    "SURVEY_QUESTIONNAIRE",
  );
  const [instrumentTitle, setInstrumentTitle] = useState("");
  const [initializedRevisionId, setInitializedRevisionId] = useState<string | null>(
    null,
  );

  // 4 Archival Upload Slots
  const [manuscriptFile, setManuscriptFile] = useState<File | null>(null);
  const [instrumentsFile, setInstrumentsFile] = useState<File | null>(null);
  const [certificationsFile, setCertificationsFile] = useState<File | null>(null);
  const [respondentDataFile, setRespondentDataFile] = useState<File | null>(null);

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
    Boolean(data?.archive) && data?.archive?.reviewStatus === "REVISION_REQUIRED";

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
      setInstrumentType(archive.instrumentType ?? "SURVEY_QUESTIONNAIRE");
      setInstrumentTitle(archive.instrumentTitle ?? "");
      setUseFinalDefenseManuscript(false);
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

  const wordCount = countWords(abstract);
  const keywordList = keywords
    .split(",")
    .map((k) => k.trim())
    .filter((k) => k.length > 0);

  const instrumentRequired = instrumentType !== "NOT_APPLICABLE";
  const hasEffectiveManuscript = Boolean(
    manuscriptFile ||
      (canReuseFinalDefenseManuscript && useFinalDefenseManuscript) ||
      (isRevisionMode && data?.archive?.hasManuscript),
  );
  const hasEffectiveInstrument =
    !instrumentRequired ||
    Boolean(instrumentsFile || (isRevisionMode && data?.archive?.hasInstrument));

  const isFormValid =
    normalizedFinalTitle.length > 0 &&
    wordCount >= MIN_ABSTRACT_WORDS &&
    keywordList.length >= 3 &&
    hasEffectiveManuscript &&
    hasEffectiveInstrument &&
    (!instrumentRequired || instrumentTitle.trim().length > 0);

  const submitMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.append("finalTitle", normalizedFinalTitle);
      formData.append("abstract", abstract.trim());
      formData.append("keywords", keywords.trim());
      formData.append("instrumentType", instrumentType);
      formData.append(
        "instrumentTitle",
        instrumentRequired ? instrumentTitle.trim() : "",
      );

      if (manuscriptFile) {
        formData.append("manuscript", manuscriptFile);
      } else if (canReuseFinalDefenseManuscript && useFinalDefenseManuscript) {
        formData.append("useFinalDefenseManuscript", "true");
      }
      if (instrumentsFile && instrumentRequired) {
        formData.append("instruments", instrumentsFile);
      }
      if (certificationsFile) formData.append("certifications", certificationsFile);
      if (respondentDataFile) formData.append("respondentData", respondentDataFile);

      return apiClientRequest("/databank/archive", {
        method: isRevisionMode ? "PUT" : "POST",
        body: formData,
      });
    },
    onSuccess: () => {
      setManuscriptFile(null);
      setInstrumentsFile(null);
      setCertificationsFile(null);
      setRespondentDataFile(null);
      setUseFinalDefenseManuscript(false);
      setInitializedRevisionId(null);
      queryClient.invalidateQueries({ queryKey: ["databank-archive-context"] });
      toast.success(
        isRevisionMode
          ? "Revised archival package resubmitted for Graduate School validation."
          : "Archival package submitted for Graduate School validation.",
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
  const showReadOnlyArchive = Boolean(data?.eligible && archive && !isRevisionMode);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/student/repository"
          className="mb-2 inline-flex items-center text-xs font-medium text-gray-500 hover:text-[#333333] hover:underline"
        >
          <ArrowLeft className="mr-1 h-3 w-3" /> Back to Research Repository
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-[#333333]">
          Repository Submission &amp; Archive
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Submit your approved post-defense final manuscript and research
          instrument for Graduate School validation prior to publication.
        </p>
      </div>

      {isLoading && (
        <p className="py-8 text-center text-sm text-gray-500">
          Loading your repository submission status…
        </p>
      )}

      {isError && (
        <Card>
          <CardContent className="py-8 text-center text-sm text-red-600">
            Unable to load your repository status. Please try again.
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
          <CardContent className="space-y-3 text-sm">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Badge
                  className={
                    data.reasons.includes("FINAL_DEFENSE_NOT_PASSED")
                      ? "bg-amber-100 text-amber-800 hover:bg-amber-100"
                      : "bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                  }
                >
                  Final Defense — Passed
                </Badge>
                <span className="text-xs text-gray-600">
                  {data.reasons.includes("FINAL_DEFENSE_NOT_PASSED")
                    ? "Not yet recorded"
                    : "Completed"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  className={
                    data.reasons.includes("FINAL_RAP_NOT_FINALIZED")
                      ? "bg-amber-100 text-amber-800 hover:bg-amber-100"
                      : "bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                  }
                >
                  Final Rapporteur Report — Finalized
                </Badge>
                <span className="text-xs text-gray-600">
                  {data.reasons.includes("FINAL_RAP_NOT_FINALIZED")
                    ? "Awaiting committee signatures"
                    : "Finalized"}
                </span>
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
                    Update the metadata below or upload replacement files only for the items that need correction, then click Resubmit.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Authoritative Defense Context */}
          <Card className="border-t-4 border-t-[#e02b20]">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base text-[#333333]">
                <ShieldCheck className="h-5 w-5 text-[#e02b20]" />
                Confirmed Research Details
              </CardTitle>
              <CardDescription>
                Authoritative title and defense completion verified from your official Graduate School records.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase">
                  Official Research Title
                </p>
                <p className="mt-0.5 text-base font-bold text-[#333333]">
                  {data.researchContext.officialTitle}
                </p>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
                {data.researchContext.programName && (
                  <span>
                    Program: <strong>{data.researchContext.programName}</strong>
                    {formatDegreeLevel(data.researchContext.degreeLevel)
                      ? ` (${formatDegreeLevel(data.researchContext.degreeLevel)})`
                      : ""}
                  </span>
                )}
                {data.researchContext.adviserName && (
                  <span>
                    Adviser: <strong>{data.researchContext.adviserName}</strong>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                  <CheckCircle2 className="mr-1 h-3 w-3" /> Final Defense Passed (
                  {formatDate(data.researchContext.finalDefenseConcludedAt)})
                </Badge>
                <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                  <CheckCircle2 className="mr-1 h-3 w-3" /> Final RAP Finalized (
                  {formatDate(data.researchContext.finalRapFinalizedAt)})
                </Badge>
              </div>
            </CardContent>
          </Card>

          {/* Archival Submission Form */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base text-[#333333]">
                <Database className="h-5 w-5 text-[#e02b20]" />
                {isRevisionMode
                  ? "Revise & Resubmit Archival Package"
                  : "Archival Submission Form"}
              </CardTitle>
              <CardDescription>
                Upload your final panel-approved manuscript and research instrument. The Graduate School Office will validate your submission before publishing it to the Repository.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Final Approved Research Title (editable if revised post-defense) */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="final-title" className="text-sm font-semibold">
                    Final Approved Research Title{" "}
                    <span className="text-red-500">*</span>
                  </Label>
                  {isTitleModified && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-xs text-gray-500 hover:text-[#333333]"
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
                  Pre-filled from your Final Defense record. Update this only if
                  your defense committee approved a revised title on your final
                  approval sheet.
                </p>
                {isTitleModified && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>
                      <strong>Post-defense title revision detected:</strong> Your
                      submitted title differs from your defended title. The
                      Graduate School Administrator will cross-check it against
                      your uploaded approval sheet during validation.
                    </span>
                  </div>
                )}
              </div>

              {/* Abstract */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="abstract" className="text-sm font-semibold">
                    Official Abstract <span className="text-red-500">*</span>
                  </Label>
                  <span
                    className={`text-xs ${
                      wordCount >= MIN_ABSTRACT_WORDS
                        ? "font-semibold text-emerald-600"
                        : "text-gray-500"
                    }`}
                  >
                    {wordCount} / {MIN_ABSTRACT_WORDS} words minimum
                  </span>
                </div>
                <Textarea
                  id="abstract"
                  placeholder={`Paste your final research abstract here (minimum ${MIN_ABSTRACT_WORDS} words)...`}
                  className="min-h-36"
                  value={abstract}
                  onChange={(e) => setAbstract(e.target.value)}
                />
              </div>

              {/* Keywords */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="keywords" className="text-sm font-semibold">
                    Keywords (comma-separated){" "}
                    <span className="text-red-500">*</span>
                  </Label>
                  <span
                    className={`text-xs ${
                      keywordList.length >= 3
                        ? "font-semibold text-emerald-600"
                        : "text-gray-500"
                    }`}
                  >
                    {keywordList.length} / 3 keywords minimum
                  </span>
                </div>
                <Input
                  id="keywords"
                  placeholder="e.g. Educational Management, Blended Learning, Public Secondary Schools"
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                />
              </div>

              {/* Instrument Metadata */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-purple-200/80 bg-purple-50/30 p-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="instrument-type"
                    className="text-xs font-semibold text-[#333333]"
                  >
                    Research Instrument Type{" "}
                    <span className="text-red-500">*</span>
                  </Label>
                  <select
                    id="instrument-type"
                    value={instrumentType}
                    onChange={(e) =>
                      setInstrumentType(e.target.value as ResearchInstrumentType)
                    }
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-[#333333] outline-none focus:border-[#e02b20]"
                  >
                    {INSTRUMENT_TYPE_OPTIONS.map((opt) => (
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
                    Research Instrument Title{" "}
                    {instrumentRequired && (
                      <span className="text-red-500">*</span>
                    )}
                  </Label>
                  <Input
                    id="instrument-title"
                    disabled={!instrumentRequired}
                    placeholder={
                      instrumentRequired
                        ? "e.g. Graduate Student Research Readiness Questionnaire"
                        : "Not applicable for non-empirical study"
                    }
                    value={instrumentRequired ? instrumentTitle : ""}
                    onChange={(e) => setInstrumentTitle(e.target.value)}
                  />
                </div>
              </div>

              {/* Upload Slots */}
              <div className="space-y-3">
                <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#333333]">
                  <Upload className="h-4 w-4 text-[#e02b20]" />
                  Archival Files
                </h4>

                {/* Optional carry-over of existing Final Defense manuscript PDF */}
                {canReuseFinalDefenseManuscript &&
                  data?.researchContext?.finalDefenseManuscript && (
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 text-xs text-blue-950">
                      <input
                        type="checkbox"
                        checked={useFinalDefenseManuscript}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setUseFinalDefenseManuscript(checked);
                          if (checked) setManuscriptFile(null);
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-blue-300 accent-[#e02b20]"
                      />
                      <div className="space-y-0.5">
                        <p className="font-semibold text-blue-950">
                          Use my existing Final Defense manuscript PDF as-is
                        </p>
                        <p className="text-blue-800">
                          On file:{" "}
                          <strong>
                            {data.researchContext.finalDefenseManuscript.filename ??
                              "Final Defense Manuscript.pdf"}
                          </strong>
                          {data.researchContext.finalDefenseManuscript.sizeBytes
                            ? ` (${formatFileSize(data.researchContext.finalDefenseManuscript.sizeBytes)})`
                            : ""}
                          . Leave unchecked if you are uploading a revised
                          post-defense copy with a signed approval sheet.
                        </p>
                      </div>
                    </label>
                  )}

                {(!canReuseFinalDefenseManuscript || !useFinalDefenseManuscript) && (
                  <UploadSlot
                    id="manuscript"
                    title="1. Approved Final Manuscript (Chapters 1–5)"
                    description="Upload your final panel-approved manuscript PDF incorporating all post-defense revisions and signed approval sheet."
                    accept=".pdf"
                    acceptLabel="PDF"
                    file={manuscriptFile}
                    existingFilename={
                      isRevisionMode ? archive?.manuscriptFilename : null
                    }
                    onFileSelect={(f) => {
                      setManuscriptFile(f);
                      if (f) setUseFinalDefenseManuscript(false);
                    }}
                    required
                  />
                )}

                {instrumentRequired && (
                  <UploadSlot
                    id="instruments"
                    title="2. Validated Research Instrument"
                    description="Upload the research questionnaire, interview guide, test tool, or evaluation rubric used in your study."
                    accept=".pdf,.doc,.docx"
                    acceptLabel="PDF / DOCX"
                    file={instrumentsFile}
                    existingFilename={
                      isRevisionMode ? archive?.instrumentFilename : null
                    }
                    onFileSelect={setInstrumentsFile}
                    required
                  />
                )}

                <UploadSlot
                  id="certifications"
                  title="3. Post-Defense Clearances / Certifications"
                  description="Upload Grammarian / Statistician / Adviser final endorsement clearance for internal Graduate School verification (never published publicly)."
                  accept=".pdf"
                  acceptLabel="PDF"
                  file={certificationsFile}
                  existingFilename={
                    isRevisionMode ? archive?.certificationFilename : null
                  }
                  onFileSelect={setCertificationsFile}
                />

                <UploadSlot
                  id="respondentData"
                  title="4. Raw Respondent Data & Datasets"
                  description="Optional raw survey responses or datasets. Protected under the Data Privacy Act (RA 10173) — accessible ONLY to you and Graduate School Administrators."
                  accept=".pdf,.zip,.xlsx,.csv"
                  acceptLabel="PDF / ZIP / XLSX / CSV"
                  file={respondentDataFile}
                  existingFilename={
                    isRevisionMode ? archive?.respondentDataFilename : null
                  }
                  onFileSelect={setRespondentDataFile}
                  isPrivate
                />
              </div>

              {!isFormValid && (
                <div className="space-y-1 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
                  <p className="font-semibold text-[#333333]">
                    Complete the required items before submitting:
                  </p>
                  <ul className="list-disc space-y-0.5 pl-4">
                    {normalizedFinalTitle.length === 0 && (
                      <li>Enter your Final Approved Research Title</li>
                    )}
                    {wordCount < MIN_ABSTRACT_WORDS && (
                      <li>
                        Abstract must contain at least {MIN_ABSTRACT_WORDS} words
                        (current: {wordCount})
                      </li>
                    )}
                    {keywordList.length < 3 && (
                      <li>
                        Provide at least 3 comma-separated keywords (current:{" "}
                        {keywordList.length})
                      </li>
                    )}
                    {!hasEffectiveManuscript && (
                      <li>
                        Attach Approved Final Manuscript (.pdf)
                        {canReuseFinalDefenseManuscript
                          ? " or check the option to reuse your Final Defense manuscript PDF"
                          : ""}
                      </li>
                    )}
                    {instrumentRequired && !instrumentTitle.trim() && (
                      <li>Enter your Research Instrument Title</li>
                    )}
                    {instrumentRequired && !hasEffectiveInstrument && (
                      <li>
                        Attach Validated Research Instrument (.pdf / .docx) or
                        select &ldquo;Not Applicable&rdquo; if non-empirical
                      </li>
                    )}
                  </ul>
                </div>
              )}

              <Button
                disabled={!isFormValid || submitMutation.isPending}
                onClick={() => submitMutation.mutate()}
                className="w-full bg-[#e02b20] py-5 text-sm font-semibold text-white hover:bg-[#b71c1c]"
              >
                <ShieldCheck className="mr-2 h-4 w-4" />
                {submitMutation.isPending
                  ? "Uploading Archival Package…"
                  : isRevisionMode
                    ? "Resubmit Revised Package for Admin Validation"
                    : "Submit to Graduate School for Validation"}
              </Button>
            </CardContent>
          </Card>
        </>
      )}

      {/* Post-Submission Read-Only Archive Status View */}
      {showReadOnlyArchive && archive && (
        <Card className="border-t-4 border-t-emerald-500">
          <CardHeader>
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
                ? "Your archival package has been received and is awaiting validation by the Graduate School Office."
                : archive.reviewStatus === "PUBLISHED"
                  ? "Validated and published in the EARIST Research Repository."
                  : "Validated and safely archived in the Graduate School Databank."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5 text-sm">
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase">
                Final Submitted Research Title
              </p>
              <p className="mt-0.5 text-base font-bold text-[#333333]">
                {archive.submittedTitle || archive.officialTitle}
              </p>
              {archive.titleRevised && archive.officialTitle && (
                <p className="mt-1 rounded-md border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs text-amber-900">
                  <strong>Defended Title (Final Defense):</strong>{" "}
                  {archive.officialTitle}
                </p>
              )}
              <p className="mt-1 text-xs text-gray-500">
                Submitted {formatDate(archive.registeredAt)}
                {archive.publishedAt
                  ? ` · Published ${formatDate(archive.publishedAt)}`
                  : ""}
              </p>
            </div>

            {archive.abstract && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase">
                  Abstract
                </p>
                <p className="mt-1 rounded-lg border border-gray-200 bg-gray-50/70 p-3 text-xs leading-relaxed text-[#333333] whitespace-pre-wrap">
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

            {/* Uploaded Archival Files */}
            <div className="space-y-2.5 border-t border-gray-100 pt-4">
              <p className="text-xs font-semibold text-gray-500 uppercase">
                Submitted Archival Artifacts
              </p>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {archive.hasManuscript && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white p-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-[#e02b20]" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#333333]">
                          Approved Manuscript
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
                        className="h-7 px-2 text-xs"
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
                          className="h-7 px-2 text-xs"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                      </a>
                    </div>
                  </div>
                )}

                {archive.hasInstrument && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-purple-200 bg-purple-50/40 p-3">
                    <div className="flex min-w-0 items-center gap-2">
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
                        className="h-7 px-2 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  </div>
                )}

                {archive.hasCertification && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white p-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <FileCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#333333]">
                          Clearances / Certifications
                        </p>
                        <p className="truncate text-[11px] text-gray-500">
                          {archive.certificationFilename ?? "Certifications.pdf"}
                        </p>
                      </div>
                    </div>
                    <a
                      href={`/api/documents/elibrary-certification/${archive.id}/file`}
                      download
                    >
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  </div>
                )}

                {archive.hasRespondentData && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 shrink-0 text-amber-700" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-amber-950">
                          Respondent Dataset (Private)
                        </p>
                        <p className="truncate text-[11px] text-amber-800">
                          {archive.respondentDataFilename ?? "Respondent Data"}
                        </p>
                      </div>
                    </div>
                    <a
                      href={`/api/documents/elibrary-respondent-data/${archive.id}/file`}
                      download
                    >
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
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
