"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClientRequest } from "@/lib/api.client";
import {
  formatStrikeDateTime,
  formatStrikePercent,
  strikeAdminQueueQueryKey,
  strikeThesisStatusQueryKey,
  type ThesisPlagiarismStatusDto,
} from "@/lib/strike-plagiarism";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DocumentViewer } from "@/components/ui/document-viewer";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";

interface StrikeClearanceCardProps {
  thesisId: string;
  allowAdminRecheck?: boolean;
  compact?: boolean;
  onStatusChanged?: () => void;
}

export function StrikeClearanceCard({
  thesisId,
  allowAdminRecheck = false,
  compact = false,
  onStatusChanged,
}: StrikeClearanceCardProps) {
  const queryClient = useQueryClient();
  const [viewerState, setViewerState] = useState<{
    open: boolean;
    url: string;
    title: string;
  }>({ open: false, url: "", title: "" });
  const [recheckOpen, setRecheckOpen] = useState(false);
  const [recheckReason, setRecheckReason] = useState("");

  const { data, isLoading, isError, refetch } =
    useQuery<ThesisPlagiarismStatusDto>({
      queryKey: strikeThesisStatusQueryKey(thesisId),
      queryFn: async () =>
        (await apiClientRequest(
          `/thesis/plagiarism/${thesisId}`,
        )) as ThesisPlagiarismStatusDto,
      enabled: Boolean(thesisId),
      refetchInterval: (q) => {
        const d = q.state.data as ThesisPlagiarismStatusDto | undefined;
        return d?.hasInFlightCheck ? 15_000 : false;
      },
      retry: false,
    });

  const syncMutation = useMutation({
    mutationFn: async () =>
      (await apiClientRequest(`/thesis/plagiarism/${thesisId}/sync`, {
        method: "POST",
      })) as ThesisPlagiarismStatusDto,
    onSuccess: async (updated) => {
      queryClient.setQueryData(strikeThesisStatusQueryKey(thesisId), updated);
      await queryClient.invalidateQueries({ queryKey: strikeAdminQueueQueryKey });
      onStatusChanged?.();
      toast.success(
        updated.hasInFlightCheck
          ? "Analysis is still processing on StrikePlagiarism."
          : "STRIKE plagiarism & AI result synced.",
      );
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to sync STRIKE status.");
    },
  });

  const interactiveMutation = useMutation({
    mutationFn: async (resultId?: string) =>
      (await apiClientRequest(
        `/thesis/plagiarism/${thesisId}/interactive-token`,
        {
          method: "POST",
          body: JSON.stringify(resultId ? { resultId } : {}),
        },
      )) as { url: string },
    onSuccess: ({ url }) => {
      window.open(url, "_blank", "noopener,noreferrer");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Unable to open interactive STRIKE report.");
    },
  });

  const grantRecheckMutation = useMutation({
    mutationFn: async () =>
      (await apiClientRequest(`/thesis/plagiarism/${thesisId}/grant-recheck`, {
        method: "POST",
        body: JSON.stringify({ reason: recheckReason.trim() }),
      })) as ThesisPlagiarismStatusDto,
    onSuccess: async (updated) => {
      queryClient.setQueryData(strikeThesisStatusQueryKey(thesisId), updated);
      await queryClient.invalidateQueries({ queryKey: strikeAdminQueueQueryKey });
      setRecheckOpen(false);
      setRecheckReason("");
      onStatusChanged?.();
      toast.success(
        "Granted +1 STRIKE re-check allowance. The student and adviser have been notified.",
      );
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to grant STRIKE re-check.");
    },
  });

  if (isLoading) {
    return (
      <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#e02b20]" />
          Loading STRIKE plagiarism &amp; AI verification record…
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-gray-600">
            STRIKE Plagiarism &amp; AI Verification record unavailable.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const latest = data.latestResult;
  const aiScorePct =
    latest?.aiContentPercentage ?? latest?.aiDetectionPercentage ?? null;

  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#e02b20]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#333333]">
            STRIKE Plagiarism &amp; AI Verification
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {data.hasInFlightCheck ? (
            <Badge className="border-amber-200 bg-amber-50 text-amber-800">
              <Clock className="mr-1 h-3 w-3" /> Processing
            </Badge>
          ) : data.currentManuscriptCleared ? (
            <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="mr-1 h-3 w-3" /> Cleared (&lt;
              {data.policy.similarityThreshold}%)
            </Badge>
          ) : latest?.status === "COMPLETED" && !latest.isEligible ? (
            <Badge className="border-red-200 bg-red-50 text-red-700">
              <XCircle className="mr-1 h-3 w-3" /> Above Threshold (&ge;
              {latest.similarityThreshold}%)
            </Badge>
          ) : (
            <Badge variant="outline" className="text-gray-600">
              Not Yet Checked
            </Badge>
          )}

          <Badge variant="outline" className="text-[11px] text-gray-600">
            Checks: {data.allowance.completedChecks}/{data.allowance.allowedChecks}
          </Badge>
        </div>
      </div>

      {latest ? (
        <div className="space-y-3">
          <div
            className={
              compact
                ? "grid grid-cols-2 gap-2"
                : "grid grid-cols-1 gap-3 sm:grid-cols-2"
            }
          >
            <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3">
              <p className="text-[11px] font-medium text-gray-500">
                Similarity Score
              </p>
              <p
                className={`mt-0.5 text-lg font-bold ${
                  latest.status !== "COMPLETED"
                    ? "text-amber-700"
                    : latest.isEligible
                      ? "text-emerald-700"
                      : "text-red-700"
                }`}
              >
                {latest.status === "COMPLETED"
                  ? formatStrikePercent(latest.similarityPercentage)
                  : latest.status === "FAILED"
                    ? "Failed"
                    : "Analyzing…"}
              </p>
              <p className="text-[11px] text-gray-500">
                Required: &lt; {latest.similarityThreshold}%
                {latest.matchesCurrentManuscript
                  ? " · Matches current PDF"
                  : " · Older manuscript version"}
              </p>
            </div>

            <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3">
              <p className="flex items-center gap-1 text-[11px] font-medium text-gray-500">
                <Bot className="h-3.5 w-3.5 text-gray-500" />
                AI Content Indicator
              </p>
              <p
                className={`mt-0.5 text-lg font-bold ${
                  latest.aiAdvisoryFlagged ? "text-amber-700" : "text-[#333333]"
                }`}
              >
                {latest.status !== "COMPLETED"
                  ? "Pending"
                  : aiScorePct !== null
                    ? formatStrikePercent(aiScorePct)
                    : "See Report"}
              </p>
              <p className="text-[11px] text-gray-500">
                Advisory indicator for Adviser &amp; Admin review (Manual §15)
              </p>
            </div>
          </div>

          {!latest.matchesCurrentManuscript &&
            latest.status === "COMPLETED" && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  A newer Final Manuscript PDF was uploaded after this STRIKE
                  report. Exact-document clearance requires checking the current
                  manuscript version.
                </span>
              </div>
            )}

          <div className="flex flex-wrap items-center gap-2">
            {data.hasInFlightCheck && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={syncMutation.isPending}
                onClick={() => syncMutation.mutate()}
              >
                <RefreshCw
                  className={`mr-1.5 h-3.5 w-3.5 ${syncMutation.isPending ? "animate-spin" : ""}`}
                />
                {syncMutation.isPending ? "Syncing…" : "Sync Status"}
              </Button>
            )}

            {latest.hasSimilarityReport && latest.similarityReportUrl && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setViewerState({
                    open: true,
                    url: latest.similarityReportUrl!,
                    title: "STRIKE Similarity Report (PDF)",
                  })
                }
              >
                <FileText className="mr-1.5 h-3.5 w-3.5" />
                Similarity PDF
              </Button>
            )}

            {latest.hasAiReport && latest.aiReportUrl && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setViewerState({
                    open: true,
                    url: latest.aiReportUrl!,
                    title: "STRIKE AI Content Detection Report (PDF)",
                  })
                }
              >
                <Bot className="mr-1.5 h-3.5 w-3.5" />
                AI Report PDF
              </Button>
            )}

            {latest.canOpenInteractiveReport && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={interactiveMutation.isPending}
                onClick={() => interactiveMutation.mutate(latest.id)}
              >
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                {interactiveMutation.isPending
                  ? "Opening…"
                  : "Interactive Report"}
              </Button>
            )}

            {allowAdminRecheck && (
              <Button
                type="button"
                size="sm"
                className="bg-[#e02b20] text-white hover:bg-[#c82319]"
                onClick={() => setRecheckOpen(true)}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Grant Re-Check (+1)
              </Button>
            )}
          </div>

          <p className="text-[11px] text-gray-500">
            Last submitted: {formatStrikeDateTime(latest.submittedAt)}
            {latest.completedAt
              ? ` · Completed: ${formatStrikeDateTime(latest.completedAt)}`
              : ""}
          </p>
        </div>
      ) : (
        <div className="space-y-2 text-xs text-gray-600">
          <p>
            No STRIKE plagiarism &amp; AI verification has been submitted yet
            for this thesis.
          </p>
          <p className="text-[11px] text-gray-500">
            Policy:{" "}
            {data.policy.requireStrikeBeforeFinal
              ? `Required before Final Defense (< ${data.policy.similarityThreshold}% similarity, strict 1-to-1 check policy).`
              : `Currently optional before Final Defense (threshold < ${data.policy.similarityThreshold}%).`}
          </p>
        </div>
      )}

      <DocumentViewer
        open={viewerState.open}
        onOpenChange={(open) => setViewerState((prev) => ({ ...prev, open }))}
        fetchUrl={viewerState.url}
        title={viewerState.title}
      />

      {allowAdminRecheck && (
        <Dialog open={recheckOpen} onOpenChange={setRecheckOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Grant STRIKE Re-Check Allowance (+1)</DialogTitle>
              <DialogDescription>
                Under the strict 1-to-1 student policy, granting a re-check
                unlocks one additional STRIKE submission for{" "}
                <strong>{data.student.name}</strong>. The student must upload a
                newly revised Final Manuscript PDF before re-submitting. This
                action is recorded in the institutional audit log.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2">
              <Label htmlFor={`recheck-reason-${thesisId}`} className="text-xs">
                Institutional Reason <span className="text-red-600">*</span>
              </Label>
              <Textarea
                id={`recheck-reason-${thesisId}`}
                rows={3}
                value={recheckReason}
                onChange={(e) => setRecheckReason(e.target.value)}
                placeholder="e.g., Student revised Chapters 2 and 4 to reduce similarity below 20% after adviser consultation."
              />
              <p className="text-[11px] text-gray-500">
                Current allowance: {data.allowance.completedChecks} used of{" "}
                {data.allowance.allowedChecks}. New total will be{" "}
                {data.allowance.allowedChecks + 1}.
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={grantRecheckMutation.isPending}
                onClick={() => setRecheckOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="bg-[#e02b20] text-white hover:bg-[#c82319]"
                disabled={
                  grantRecheckMutation.isPending ||
                  recheckReason.trim().length < 5
                }
                onClick={() => grantRecheckMutation.mutate()}
              >
                {grantRecheckMutation.isPending
                  ? "Granting…"
                  : "Confirm Grant (+1)"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
