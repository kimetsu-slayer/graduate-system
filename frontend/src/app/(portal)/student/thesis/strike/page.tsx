"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClientRequest } from "@/lib/api.client";
import { useStudentThesisJourney } from "@/hooks/use-student-thesis-journey";
import {
  journeyRouteFor,
  journeyStepFor,
  studentThesisJourneyQueryKey,
} from "@/lib/student-thesis-journey";
import {
  formatStrikeDateTime,
  formatStrikePercent,
  strikeMyStatusQueryKey,
  type StudentMyStrikeResponse,
  type ThesisPlagiarismStatusDto,
} from "@/lib/strike-plagiarism";
import {
  ThesisJourneyShell,
  JourneyStepStatusCard,
} from "@/components/student/thesis-journey-shell";
import { DocumentViewer } from "@/components/ui/document-viewer";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function StudentStrikePage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [showReplaceUpload, setShowReplaceUpload] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [viewerState, setViewerState] = useState<{
    open: boolean;
    url: string;
    title: string;
  }>({ open: false, url: "", title: "" });

  const {
    data: journey,
    isLoading: journeyLoading,
    isError: journeyError,
    refetch: refetchJourney,
  } = useStudentThesisJourney();

  const strikeStep = journeyStepFor(journey, "STRIKE");
  const finalStep = journeyStepFor(journey, "FINAL_DEFENSE");
  const isStepLocked = strikeStep?.state === "LOCKED";

  const {
    data: myStrike,
    isLoading: strikeLoading,
    isError: strikeError,
    refetch: refetchStrike,
  } = useQuery<StudentMyStrikeResponse>({
    queryKey: strikeMyStatusQueryKey,
    queryFn: async () =>
      (await apiClientRequest(
        "/thesis/plagiarism/my-status",
      )) as StudentMyStrikeResponse,
    enabled: Boolean(journey) && !isStepLocked,
    refetchInterval: (q) => {
      const resp = q.state.data as StudentMyStrikeResponse | undefined;
      return resp?.status?.hasInFlightCheck ? 15_000 : false;
    },
    refetchOnWindowFocus: true,
  });

  const status: ThesisPlagiarismStatusDto | null = myStrike?.status ?? null;
  const thesisId = status?.thesisId ?? null;

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: strikeMyStatusQueryKey }),
      queryClient.invalidateQueries({ queryKey: studentThesisJourneyQueryKey }),
      queryClient.invalidateQueries({
        queryKey: ["thesisEligibility", "FINAL_DEFENSE"],
      }),
      queryClient.invalidateQueries({
        queryKey: ["student", "final-adviser-review"],
      }),
    ]);
  };

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!thesisId || !selectedFile) {
        throw new Error("Please select a Chapters 1–5 Final Manuscript PDF.");
      }
      const fd = new FormData();
      fd.append("document", selectedFile);
      const effectiveTitle =
        status?.currentFinalManuscript?.manuscriptTitle ||
        status?.officialTitle ||
        selectedFile.name.replace(/\.pdf$/i, "");
      if (effectiveTitle) {
        fd.append("manuscriptTitle", effectiveTitle);
      }
      return (await apiClientRequest(
        `/thesis/plagiarism/${thesisId}/upload-manuscript`,
        {
          method: "POST",
          body: fd,
        },
      )) as ThesisPlagiarismStatusDto;
    },
    onSuccess: async () => {
      setSelectedFile(null);
      setShowReplaceUpload(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast.success("Chapters 1–5 Final Manuscript PDF uploaded.");
      await refreshAll();
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to upload Final Manuscript.");
    },
  });

  const submitCheckMutation = useMutation({
    mutationFn: async () => {
      if (!thesisId) throw new Error("No active thesis record found.");
      return (await apiClientRequest(`/thesis/plagiarism/${thesisId}/submit`, {
        method: "POST",
      })) as ThesisPlagiarismStatusDto;
    },
    onSuccess: async () => {
      setConfirmSubmitOpen(false);
      toast.success(
        "Submitted to StrikePlagiarism for Plagiarism & AI verification. Analysis usually completes in 1–5 minutes.",
      );
      await refreshAll();
    },
    onError: (err: Error) => {
      setConfirmSubmitOpen(false);
      toast.error(err.message || "Failed to submit STRIKE check.");
    },
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      if (!thesisId) throw new Error("No active thesis record found.");
      return (await apiClientRequest(`/thesis/plagiarism/${thesisId}/sync`, {
        method: "POST",
      })) as ThesisPlagiarismStatusDto;
    },
    onSuccess: async (updated) => {
      await refreshAll();
      if (updated.hasInFlightCheck) {
        toast.info(
          "StrikePlagiarism is still analyzing your manuscript. Auto-refreshing every 15 seconds.",
        );
      } else if (updated.currentManuscriptCleared) {
        toast.success(
          "STRIKE verification cleared! You may now proceed to Final Defense.",
        );
      } else {
        toast.warning(
          "STRIKE report is ready. Review your similarity & AI report details below.",
        );
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || "Unable to sync STRIKE status.");
    },
  });

  const interactiveMutation = useMutation({
    mutationFn: async (resultId?: string) => {
      if (!thesisId) throw new Error("No active thesis record found.");
      return (await apiClientRequest(
        `/thesis/plagiarism/${thesisId}/interactive-token`,
        {
          method: "POST",
          body: JSON.stringify(resultId ? { resultId } : {}),
        },
      )) as { url: string };
    },
    onSuccess: ({ url }) => {
      window.open(url, "_blank", "noopener,noreferrer");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Unable to open Interactive Report.");
    },
  });

  if (journeyLoading) {
    return (
      <div className="space-y-4">
        <h2 className="text-2xl font-bold text-(--earist-primary)">
          STRIKE Plagiarism &amp; AI Verification
        </h2>
        <div className="flex items-center gap-2 text-sm text-(--earist-body-text)">
          <Loader2 className="h-4 w-4 animate-spin text-[#e02b20]" />
          Loading thesis journey status…
        </div>
      </div>
    );
  }

  if (journeyError || !journey) {
    return (
      <div className="space-y-4">
        <h2 className="text-2xl font-bold text-(--earist-primary)">
          STRIKE Plagiarism &amp; AI Verification
        </h2>
        <Card>
          <CardContent className="space-y-3 pt-6">
            <p className="text-sm text-red-600">
              Unable to load STRIKE verification status.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetchJourney()}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const latest = status?.latestResult ?? null;
  const aiScorePct =
    latest?.aiContentPercentage ?? latest?.aiDetectionPercentage ?? null;
  const strikeRequired =
    status?.policy.requireStrikeBeforeFinal ??
    journey.policy?.strikeRequired === true;

  const canProceedToFinal =
    finalStep?.state === "CURRENT" ||
    finalStep?.state === "AVAILABLE" ||
    finalStep?.state === "WAITING" ||
    finalStep?.state === "COMPLETED";

  return (
    <ThesisJourneyShell
      activeStep="STRIKE"
      title="STRIKE Plagiarism & AI Verification"
      description="Upload your Chapters 1–5 Final Manuscript PDF for official StrikePlagiarism.com similarity and AI-generated content verification before Final Defense."
      journey={journey}
    >
      {isStepLocked && (
        <JourneyStepStatusCard
          variant="locked"
          title="STRIKE Verification is Locked"
          badgeText="Locked"
          description={
            strikeStep?.lockReason ||
            "Complete Proposal Defense (PASSED with finalized Proposal RAP) before submitting your Final Manuscript for STRIKE verification."
          }
          nextStepHref="/student/thesis"
          nextStepLabel="Back to Thesis Journey"
        />
      )}

      {!isStepLocked && strikeLoading && !status && (
        <Card>
          <CardContent className="flex items-center gap-2 pt-6 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#e02b20]" />
            Loading STRIKE verification details…
          </CardContent>
        </Card>
      )}

      {!isStepLocked && strikeError && (
        <Card>
          <CardContent className="space-y-3 pt-6">
            <p className="text-sm text-red-600">
              Unable to load STRIKE verification record.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetchStrike()}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {!isStepLocked && status && (
        <div className="space-y-6 pb-20">
          {/* Policy & Allowance Banner */}
          <Card>
            <CardHeader className="border-b border-gray-100 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base font-bold text-[#333333]">
                  <ShieldCheck className="h-5 w-5 text-[#e02b20]" />
                  Verification Policy &amp; 1-to-1 Allowance
                </CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    className={
                      strikeRequired
                        ? "border-red-200 bg-red-50 text-red-700"
                        : "border-gray-200 bg-gray-50 text-gray-700"
                    }
                  >
                    {strikeRequired
                      ? `Required (< ${status.policy.similarityThreshold}% Similarity)`
                      : `Optional (< ${status.policy.similarityThreshold}% Target)`}
                  </Badge>
                  <Badge
                    className={
                      status.allowance.remainingChecks > 0
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }
                  >
                    {status.allowance.remainingChecks > 0
                      ? `${status.allowance.remainingChecks} of ${status.allowance.allowedChecks} check available`
                      : `Allowance used (${status.allowance.completedChecks}/${status.allowance.allowedChecks})`}
                  </Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-4 text-sm text-[#333333]">
              <div className="flex items-start gap-2.5 rounded-lg border border-blue-100 bg-blue-50/70 p-3 text-xs text-blue-950">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                <div className="space-y-1">
                  <p>
                    <strong>Strict 1-to-1 Check Policy:</strong> Each thesis is
                    allocated <strong>1 completed STRIKE check</strong> covering
                    both <strong>Plagiarism Similarity</strong> and{" "}
                    <strong>AI-Generated Content Detection</strong>. Upload your
                    complete, polished Chapters 1–5 PDF before running the
                    check.
                  </p>
                  <p>
                    If your similarity score is{" "}
                    <strong>
                      &ge; {status.policy.similarityThreshold}%
                    </strong>
                    , revise your manuscript with your Adviser and request a{" "}
                    <strong>Re-Check Grant</strong> from the Graduate School
                    Office.
                  </p>
                </div>
              </div>

              {!strikeRequired && canProceedToFinal && !status.currentManuscriptCleared && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
                  <span>
                    STRIKE clearance is currently configured as optional before
                    Final Defense. You may still run a check here or continue
                    directly to Step 5.
                  </span>
                  <Link
                    href={journeyRouteFor("FINAL_DEFENSE")}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Continue to Final Defense
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>

          {/* In-Flight Async Tracking Banner */}
          {status.hasInFlightCheck && (
            <Card className="border-amber-200 bg-amber-50/60">
              <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <Loader2 className="mt-0.5 h-5 w-5 animate-spin text-amber-700 shrink-0" />
                  <div className="space-y-1 text-sm">
                    <p className="font-bold text-amber-950">
                      STRIKE Analysis In Progress
                    </p>
                    <p className="text-xs text-amber-900">
                      Your Final Manuscript is currently being analyzed by
                      StrikePlagiarism.com for plagiarism similarity and
                      AI-generated content. You may safely leave this page —
                      your status is saved and refreshes automatically every 15
                      seconds.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 bg-white"
                  disabled={syncMutation.isPending}
                  onClick={() => syncMutation.mutate()}
                >
                  <RefreshCw
                    className={`mr-1.5 h-3.5 w-3.5 ${syncMutation.isPending ? "animate-spin" : ""}`}
                  />
                  {syncMutation.isPending ? "Checking…" : "Check Status Now"}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Latest Result Summary Card */}
          {latest && latest.status === "COMPLETED" && (
            <Card
              className={
                status.currentManuscriptCleared
                  ? "border-emerald-200"
                  : "border-red-200"
              }
            >
              <CardHeader className="border-b border-gray-100 pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base font-bold text-[#333333]">
                    {status.currentManuscriptCleared ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                    ) : (
                      <XCircle className="h-5 w-5 text-red-600" />
                    )}
                    Latest STRIKE Verification Result
                  </CardTitle>
                  {status.currentManuscriptCleared ? (
                    <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
                      Cleared for Final Defense (&lt;
                      {latest.similarityThreshold}%)
                    </Badge>
                  ) : !latest.isEligible ? (
                    <Badge className="border-red-200 bg-red-50 text-red-700">
                      Above Threshold (&ge;{latest.similarityThreshold}%) —
                      Revision Required
                    </Badge>
                  ) : (
                    <Badge className="border-amber-200 bg-amber-50 text-amber-800">
                      Older Manuscript Version — Re-Check Needed
                    </Badge>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* Similarity Metric */}
                  <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-4">
                    <p className="text-xs font-medium text-gray-500">
                      Plagiarism Similarity Score
                    </p>
                    <p
                      className={`mt-1 text-3xl font-bold ${
                        latest.isEligible
                          ? "text-emerald-700"
                          : "text-red-700"
                      }`}
                    >
                      {formatStrikePercent(latest.similarityPercentage)}
                    </p>
                    <p className="mt-1 text-xs text-gray-600">
                      Institutional threshold: strictly below{" "}
                      <strong>{latest.similarityThreshold}%</strong>
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-500">
                      Checked PDF: {latest.documentFilename || "Final Manuscript"}
                    </p>
                  </div>

                  {/* AI Content Detection Indicator */}
                  <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
                      <Bot className="h-4 w-4 text-[#e02b20]" />
                      AI-Generated Content Indicator
                    </p>
                    <p
                      className={`mt-1 text-3xl font-bold ${
                        latest.aiAdvisoryFlagged
                          ? "text-amber-700"
                          : "text-[#333333]"
                      }`}
                    >
                      {aiScorePct !== null
                        ? formatStrikePercent(aiScorePct)
                        : "Included in Report"}
                    </p>
                    <p className="mt-1 text-xs text-gray-600">
                      Advisory probability indicator from StrikePlagiarism AI
                      Content Detection. Reviewed alongside Adviser &amp;
                      Graduate School human judgment (Manual §15).
                    </p>
                  </div>
                </div>

                {/* Official Report Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {latest.hasSimilarityReport && latest.similarityReportUrl && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setViewerState({
                          open: true,
                          url: latest.similarityReportUrl!,
                          title: "STRIKE Similarity Report (PDF)",
                        })
                      }
                    >
                      <FileText className="mr-1.5 h-4 w-4 text-[#e02b20]" />
                      View Similarity PDF
                    </Button>
                  )}

                  {latest.hasAiReport && latest.aiReportUrl && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setViewerState({
                          open: true,
                          url: latest.aiReportUrl!,
                          title: "STRIKE AI Content Detection Report (PDF)",
                        })
                      }
                    >
                      <Bot className="mr-1.5 h-4 w-4 text-[#e02b20]" />
                      View AI Detection PDF
                    </Button>
                  )}

                  {latest.canOpenInteractiveReport && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={interactiveMutation.isPending}
                      onClick={() => interactiveMutation.mutate(latest.id)}
                    >
                      <ExternalLink className="mr-1.5 h-4 w-4 text-[#e02b20]" />
                      {interactiveMutation.isPending
                        ? "Generating secure link…"
                        : "Open Interactive Report (View-Only)"}
                    </Button>
                  )}
                </div>

                {/* Next Step Guidance */}
                {status.currentManuscriptCleared ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5 text-xs text-emerald-950">
                      <p className="font-bold">
                        Ready for Step 5 — Final Defense
                      </p>
                      <p>
                        Your exact Chapters 1–5 Final Manuscript is STRIKE-cleared
                        and will be automatically available to send to your
                        Thesis Adviser on Step 5 without re-uploading.
                      </p>
                    </div>
                    <Link
                      href={journeyRouteFor("FINAL_DEFENSE")}
                      className={buttonVariants({
                        className:
                          "shrink-0 bg-[#e02b20] text-white hover:bg-[#c82319]",
                      })}
                    >
                      Continue to Final Defense
                      <ArrowRight className="ml-1.5 h-4 w-4" />
                    </Link>
                  </div>
                ) : !latest.isEligible ? (
                  <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/70 p-4 text-xs text-red-950">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                    <div className="space-y-1">
                      <p className="font-bold">
                        Action Required: Revise Manuscript &amp; Request Re-Check
                      </p>
                      <p>
                        Because your similarity score is{" "}
                        <strong>
                          {formatStrikePercent(latest.similarityPercentage)}
                        </strong>{" "}
                        (threshold is strictly below {latest.similarityThreshold}
                        %), Final Defense remains locked until cleared.
                      </p>
                      <ol className="list-decimal space-y-0.5 pl-4 pt-1">
                        <li>
                          Open your Similarity &amp; AI Reports above and revise
                          flagged sections with your Thesis Adviser.
                        </li>
                        <li>
                          {status.allowance.remainingChecks > 0
                            ? "Your Graduate School Office has already granted a re-check! Upload your newly revised PDF below and run your re-check."
                            : "Coordinate with the Graduate School Office to request a Re-Check Allowance (+1). Once approved, upload your newly revised PDF below."}
                        </li>
                      </ol>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          )}

          {/* Step 4A & 4B: Final Manuscript Upload + Submit Check */}
          <Card>
            <CardHeader className="border-b border-gray-100 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base font-bold text-[#333333]">
                  <Upload className="h-4 w-4 text-[#e02b20]" />
                  Chapters 1–5 Final Manuscript &amp; STRIKE Submission
                </CardTitle>
                {status.allowance.isLocked && (
                  <Badge
                    variant="outline"
                    className="border-gray-300 text-gray-600"
                  >
                    <Lock className="mr-1 h-3 w-3" /> Self-Submit Locked
                  </Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-5 pt-4">
              {/* Current Final Manuscript Box */}
              {status.currentFinalManuscript ? (
                <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <FileText className="mt-0.5 h-5 w-5 text-[#e02b20] shrink-0" />
                    <div className="space-y-0.5 text-xs">
                      <p className="font-bold text-[#333333]">
                        {status.currentFinalManuscript.originalFilename ||
                          "Final Manuscript PDF"}
                      </p>
                      {status.currentFinalManuscript.manuscriptTitle && (
                        <p className="text-gray-600">
                          {status.currentFinalManuscript.manuscriptTitle}
                        </p>
                      )}
                      <p className="text-gray-500">
                        Uploaded{" "}
                        {formatStrikeDateTime(
                          status.currentFinalManuscript.uploadedAt,
                        )}
                        {status.currentFinalManuscript.sizeBytes
                          ? ` · ${formatBytes(status.currentFinalManuscript.sizeBytes)}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="bg-white"
                      onClick={() =>
                        setViewerState({
                          open: true,
                          url: status.currentFinalManuscript!.documentUrl,
                          title:
                            status.currentFinalManuscript!.originalFilename ||
                            "Current Final Manuscript",
                        })
                      }
                    >
                      View PDF
                    </Button>
                    {status.canUploadManuscript &&
                      !status.currentManuscriptCheckedAlready && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="bg-white"
                          onClick={() => setShowReplaceUpload((prev) => !prev)}
                        >
                          <Upload className="mr-1.5 h-3.5 w-3.5" />
                          {showReplaceUpload ? "Cancel Replace" : "Replace PDF"}
                        </Button>
                      )}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50/50 p-4 text-xs text-gray-600">
                  No Chapters 1–5 Final Manuscript PDF uploaded yet. Upload your
                  complete manuscript PDF below before running STRIKE
                  verification.
                </div>
              )}

              {/* Upload / Replace Form — PDF only (no redundant title input) */}
              {status.canUploadManuscript &&
                (!status.currentFinalManuscript ||
                  status.currentManuscriptCheckedAlready ||
                  showReplaceUpload) && (
                  <div className="space-y-3 rounded-xl border border-gray-100 bg-white p-4">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="strike-manuscript-file"
                        className="text-xs font-semibold text-[#333333]"
                      >
                        {status.currentFinalManuscript
                          ? "Upload Revised Chapters 1–5 Final Manuscript (PDF)"
                          : "Upload Chapters 1–5 Final Manuscript (PDF)"}
                      </Label>
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                        <Input
                          ref={fileInputRef}
                          id="strike-manuscript-file"
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={(e) =>
                            setSelectedFile(e.target.files?.[0] ?? null)
                          }
                          className="sm:flex-1"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="shrink-0"
                          disabled={!selectedFile || uploadMutation.isPending}
                          onClick={() => uploadMutation.mutate()}
                        >
                          {uploadMutation.isPending ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          {uploadMutation.isPending
                            ? "Uploading…"
                            : status.currentFinalManuscript
                              ? "Upload Revised PDF"
                              : "Upload PDF"}
                        </Button>
                      </div>
                    </div>
                    <p className="text-[11px] text-gray-500">
                      Only PDF files are accepted. Your existing thesis title is
                      preserved automatically.
                    </p>
                  </div>
                )}

              {/* Submit to STRIKE Action Row */}
              <div className="flex flex-col gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-gray-600">
                  {status.submitBlockedReason ? (
                    <span className="flex items-center gap-1.5 text-amber-800">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      {status.submitBlockedReason}
                    </span>
                  ) : (
                    <span>
                      Ready to submit{" "}
                      <strong>
                        {status.currentFinalManuscript?.originalFilename}
                      </strong>{" "}
                      to StrikePlagiarism.com (Plagiarism + AI Detection).
                    </span>
                  )}
                </div>

                <Button
                  type="button"
                  className="shrink-0 bg-[#e02b20] text-white hover:bg-[#c82319]"
                  disabled={
                    !status.canSubmitCheck || submitCheckMutation.isPending
                  }
                  onClick={() => setConfirmSubmitOpen(true)}
                >
                  {submitCheckMutation.isPending ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="mr-1.5 h-4 w-4" />
                  )}
                  Run STRIKE Plagiarism &amp; AI Check
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Attempt History Table */}
          {status.history.length > 0 && (
            <Card>
              <CardHeader className="border-b border-gray-100 pb-3">
                <CardTitle className="text-sm font-bold text-[#333333]">
                  STRIKE Verification History
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Submitted</TableHead>
                        <TableHead>Manuscript File</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Similarity</TableHead>
                        <TableHead>AI Indicator</TableHead>
                        <TableHead className="text-right">Reports</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {status.history.map((item) => {
                        const itemAiPct =
                          item.aiContentPercentage ??
                          item.aiDetectionPercentage ??
                          null;
                        return (
                          <TableRow key={item.id}>
                            <TableCell className="whitespace-nowrap text-xs text-gray-600">
                              {formatStrikeDateTime(item.submittedAt)}
                            </TableCell>
                            <TableCell className="max-w-[200px] truncate text-xs font-medium text-[#333333]">
                              {item.documentFilename || "Final Manuscript"}
                            </TableCell>
                            <TableCell>
                              {item.status === "COMPLETED" ? (
                                item.isEligible ? (
                                  <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
                                    Cleared
                                  </Badge>
                                ) : (
                                  <Badge className="border-red-200 bg-red-50 text-red-700">
                                    Above Threshold
                                  </Badge>
                                )
                              ) : item.status === "FAILED" ? (
                                <Badge variant="outline" className="text-red-600">
                                  Failed (Not Counted)
                                </Badge>
                              ) : (
                                <Badge className="border-amber-200 bg-amber-50 text-amber-800">
                                  Processing
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-xs font-semibold">
                              {item.status === "COMPLETED"
                                ? formatStrikePercent(item.similarityPercentage)
                                : "—"}
                            </TableCell>
                            <TableCell className="text-xs">
                              {item.status === "COMPLETED"
                                ? itemAiPct !== null
                                  ? formatStrikePercent(itemAiPct)
                                  : "See Report"
                                : "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1.5">
                                {item.hasSimilarityReport &&
                                  item.similarityReportUrl && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className="h-7 px-2 text-xs"
                                      onClick={() =>
                                        setViewerState({
                                          open: true,
                                          url: item.similarityReportUrl!,
                                          title:
                                            "STRIKE Similarity Report (PDF)",
                                        })
                                      }
                                    >
                                      PDF
                                    </Button>
                                  )}
                                {item.hasAiReport && item.aiReportUrl && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 px-2 text-xs"
                                    onClick={() =>
                                      setViewerState({
                                        open: true,
                                        url: item.aiReportUrl!,
                                        title: "STRIKE AI Report (PDF)",
                                      })
                                    }
                                  >
                                    AI PDF
                                  </Button>
                                )}
                                {item.canOpenInteractiveReport && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 px-2 text-xs"
                                    onClick={() =>
                                      interactiveMutation.mutate(item.id)
                                    }
                                  >
                                    Interactive
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Strict 1-to-1 Confirmation Dialog */}
      <Dialog open={confirmSubmitOpen} onOpenChange={setConfirmSubmitOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm STRIKE Plagiarism &amp; AI Submission</DialogTitle>
            <DialogDescription>
              Under the Graduate School&apos;s strict 1-to-1 policy, completing
              this check consumes your remaining allowance (
              {status?.allowance.remainingChecks ?? 0} of{" "}
              {status?.allowance.allowedChecks ?? 1}). Please confirm that{" "}
              <strong>
                {status?.currentFinalManuscript?.originalFilename ||
                  "your uploaded PDF"}
              </strong>{" "}
              is your complete, ready Chapters 1–5 Final Manuscript.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Both <strong>Plagiarism Similarity</strong> (&lt;{" "}
            {status?.policy.similarityThreshold ?? 20}% required) and{" "}
            <strong>AI-Generated Content Detection</strong> will be evaluated by
            StrikePlagiarism.com.
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitCheckMutation.isPending}
              onClick={() => setConfirmSubmitOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-[#e02b20] text-white hover:bg-[#c82319]"
              disabled={submitCheckMutation.isPending}
              onClick={() => submitCheckMutation.mutate()}
            >
              {submitCheckMutation.isPending
                ? "Submitting…"
                : "Submit to STRIKE"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DocumentViewer
        open={viewerState.open}
        onOpenChange={(open) => setViewerState((prev) => ({ ...prev, open }))}
        fetchUrl={viewerState.url}
        title={viewerState.title}
      />
    </ThesisJourneyShell>
  );
}
