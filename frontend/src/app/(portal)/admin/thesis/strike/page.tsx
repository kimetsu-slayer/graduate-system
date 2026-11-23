"use client";

import { useState } from "react";
import Link from "next/link";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClientRequest } from "@/lib/api.client";
import {
  formatStrikeDateTime,
  formatStrikePercent,
  strikeAdminQueueQueryKey,
  type AdminStrikeQueueItem,
  type AdminStrikeQueueResponse,
} from "@/lib/strike-plagiarism";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { StrikePolicySettingsModal } from "@/components/thesis/strike-policy-settings-modal";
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
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  XCircle,
} from "lucide-react";

type FilterKey =
  | "ALL"
  | "ABOVE_THRESHOLD"
  | "PROCESSING"
  | "CLEARED"
  | "RECHECK_GRANTED";

const FILTER_TABS: Array<{ key: FilterKey; label: string }> = [
  { key: "ALL", label: "All Records" },
  { key: "ABOVE_THRESHOLD", label: "Above Threshold" },
  { key: "PROCESSING", label: "Processing" },
  { key: "CLEARED", label: "Cleared" },
  { key: "RECHECK_GRANTED", label: "Re-Check Granted" },
];

export default function AdminStrikeVerificationPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);

  const [recheckTarget, setRecheckTarget] =
    useState<AdminStrikeQueueItem | null>(null);
  const [recheckReason, setRecheckReason] = useState("");
  const [viewerState, setViewerState] = useState<{
    open: boolean;
    url: string;
    title: string;
  }>({ open: false, url: "", title: "" });

  const { data, isLoading, isFetching, isError, refetch } =
    useQuery<AdminStrikeQueueResponse>({
      queryKey: [...strikeAdminQueueQueryKey, filter, search, page],
      queryFn: async () => {
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: "15",
          filter,
        });
        if (search.trim()) qs.set("search", search.trim());
        return (await apiClientRequest(
          `/thesis/plagiarism/admin/queue?${qs.toString()}`,
        )) as AdminStrikeQueueResponse;
      },
      placeholderData: keepPreviousData,
      refetchInterval: (q) => {
        const d = q.state.data as AdminStrikeQueueResponse | undefined;
        return (d?.summary.processing ?? 0) > 0 ? 20_000 : false;
      },
    });

  const syncMutation = useMutation({
    mutationFn: async (thesisId: string) =>
      apiClientRequest(`/thesis/plagiarism/${thesisId}/sync`, {
        method: "POST",
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: strikeAdminQueueQueryKey,
      });
      toast.success("STRIKE verification status synced.");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to sync STRIKE status.");
    },
  });

  const interactiveMutation = useMutation({
    mutationFn: async (params: { thesisId: string; resultId?: string }) =>
      (await apiClientRequest(
        `/thesis/plagiarism/${params.thesisId}/interactive-token`,
        {
          method: "POST",
          body: JSON.stringify(
            params.resultId ? { resultId: params.resultId } : {},
          ),
        },
      )) as { url: string },
    onSuccess: ({ url }) => {
      window.open(url, "_blank", "noopener,noreferrer");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Unable to open Interactive Report.");
    },
  });

  const grantRecheckMutation = useMutation({
    mutationFn: async () => {
      if (!recheckTarget) throw new Error("No student thesis selected.");
      return apiClientRequest(
        `/thesis/plagiarism/${recheckTarget.thesisId}/grant-recheck`,
        {
          method: "POST",
          body: JSON.stringify({ reason: recheckReason.trim() }),
        },
      );
    },
    onSuccess: async () => {
      toast.success(
        `Granted +1 STRIKE re-check allowance for ${recheckTarget?.student.name}.`,
      );
      setRecheckTarget(null);
      setRecheckReason("");
      await queryClient.invalidateQueries({
        queryKey: strikeAdminQueueQueryKey,
      });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to grant STRIKE re-check.");
    },
  });

  const summary = data?.summary ?? {
    total: 0,
    cleared: 0,
    aboveThreshold: 0,
    processing: 0,
    recheckGranted: 0,
  };

  const selectFilter = (next: FilterKey) => {
    setFilter(next);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="STRIKE Plagiarism & AI Verification"
        description="Monitor Final Manuscript similarity scores, AI-generated content reports, and approve audited re-check grants under the strict 1-to-1 student policy."
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPolicyModalOpen(true)}
            >
              <Settings2 className="mr-1.5 h-3.5 w-3.5 text-[#e02b20]" />
              STRIKE Policy Settings
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              <RefreshCw
                className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          </div>
        }
      />

      {/* KPI Row — stable across tab switches via keepPreviousData */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => selectFilter("ALL")}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e02b20] rounded-xl"
        >
          <Card
            className={`transition-colors hover:border-gray-300 ${
              filter === "ALL" ? "border-gray-300" : ""
            }`}
          >
            <CardContent className="p-4">
              <p className="text-xs font-medium text-gray-500">Total Tracked</p>
              <p className="mt-1 text-2xl font-bold text-[#333333]">
                {summary.total}
              </p>
              <p className="text-[11px] text-gray-500">
                Threshold: &lt; {data?.policy.similarityThreshold ?? 20}% ·{" "}
                {data?.policy.required ? "Required" : "Optional"}
              </p>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => selectFilter("CLEARED")}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e02b20] rounded-xl"
        >
          <Card
            className={`transition-colors hover:border-emerald-300 ${
              filter === "CLEARED" ? "border-emerald-300" : ""
            }`}
          >
            <CardContent className="p-4">
              <p className="text-xs font-medium text-emerald-700">
                Cleared for Final Defense
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {summary.cleared}
              </p>
              <p className="text-[11px] text-gray-500">
                Exact current PDF verified
              </p>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => selectFilter("ABOVE_THRESHOLD")}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e02b20] rounded-xl"
        >
          <Card
            className={`transition-colors hover:border-red-300 ${
              filter === "ABOVE_THRESHOLD" ? "border-red-300" : ""
            }`}
          >
            <CardContent className="p-4">
              <p className="text-xs font-medium text-red-700">
                Above Threshold (Needs Revision)
              </p>
              <p className="mt-1 text-2xl font-bold text-red-700">
                {summary.aboveThreshold}
              </p>
              <p className="text-[11px] text-gray-500">
                May request Admin Re-Check (+1)
              </p>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => selectFilter("PROCESSING")}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e02b20] rounded-xl"
        >
          <Card
            className={`transition-colors hover:border-amber-300 ${
              filter === "PROCESSING" ? "border-amber-300" : ""
            }`}
          >
            <CardContent className="p-4">
              <p className="text-xs font-medium text-amber-700">
                Currently Processing
              </p>
              <p className="mt-1 text-2xl font-bold text-amber-700">
                {summary.processing}
              </p>
              <p className="text-[11px] text-gray-500">
                Re-check granted: {summary.recheckGranted}
              </p>
            </CardContent>
          </Card>
        </button>
      </div>

      {/* Filter Tabs & Search */}
      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => selectFilter(tab.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    filter === tab.key
                      ? "bg-[#e02b20] text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search student, title, or program…"
                className="pl-8 text-xs"
              />
            </div>
          </div>

          {isLoading && !data ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin text-[#e02b20]" />
              Loading STRIKE verification queue…
            </div>
          ) : isError && !data ? (
            <div className="py-10 text-center text-sm text-red-600">
              Failed to load STRIKE monitoring queue.
            </div>
          ) : (data?.items.length ?? 0) === 0 ? (
            <div className="py-12 text-center text-sm text-gray-500">
              <ShieldCheck className="mx-auto mb-2 h-8 w-8 text-gray-300" />
              No STRIKE verification records match the selected filter.
            </div>
          ) : (
            <div
              className={`overflow-x-auto transition-opacity ${
                isFetching ? "opacity-70" : "opacity-100"
              }`}
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student &amp; Program</TableHead>
                    <TableHead>Verification Result</TableHead>
                    <TableHead>1:1 Allowance</TableHead>
                    <TableHead>Reports</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data!.items.map((item) => {
                    const latest = item.latestResult;
                    const aiPct =
                      latest?.aiContentPercentage ??
                      latest?.aiDetectionPercentage ??
                      null;
                    const hasReports = Boolean(
                      (latest?.hasSimilarityReport &&
                        latest.similarityReportUrl) ||
                        (latest?.hasAiReport && latest.aiReportUrl) ||
                        latest?.canOpenInteractiveReport,
                    );

                    return (
                      <TableRow key={item.thesisId}>
                        <TableCell>
                          <div className="space-y-0.5">
                            <Link
                              href={`/admin/thesis/applications/${item.thesisId}`}
                              className="text-sm font-semibold text-[#333333] hover:text-[#e02b20] hover:underline"
                            >
                              {item.student.name}
                            </Link>
                            <p className="text-[11px] text-gray-500">
                              {item.student.studentNumber || "—"} ·{" "}
                              {item.student.programCode ||
                                item.student.programName ||
                                "Graduate Program"}
                            </p>
                            {item.adviserName && (
                              <p className="text-[11px] text-gray-500">
                                Adviser: {item.adviserName}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.statusBadge === "CLEARED" && (
                                <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
                                  <CheckCircle2 className="mr-1 h-3 w-3" />
                                  Cleared ·{" "}
                                  {formatStrikePercent(
                                    latest?.similarityPercentage,
                                  )}
                                </Badge>
                              )}
                              {item.statusBadge === "ABOVE_THRESHOLD" && (
                                <Badge className="border-red-200 bg-red-50 text-red-700">
                                  <XCircle className="mr-1 h-3 w-3" />
                                  Above Threshold ·{" "}
                                  {formatStrikePercent(
                                    latest?.similarityPercentage,
                                  )}
                                </Badge>
                              )}
                              {item.statusBadge === "PROCESSING" && (
                                <Badge className="border-amber-200 bg-amber-50 text-amber-800">
                                  <Clock className="mr-1 h-3 w-3" />
                                  Processing…
                                </Badge>
                              )}
                              {item.statusBadge === "NOT_CHECKED" && (
                                <Badge
                                  variant="outline"
                                  className="text-gray-600"
                                >
                                  Not Checked
                                </Badge>
                              )}

                              {latest?.status === "COMPLETED" &&
                                aiPct !== null && (
                                  <Badge
                                    variant="outline"
                                    className={
                                      latest.aiAdvisoryFlagged
                                        ? "border-amber-300 bg-amber-50 text-amber-800"
                                        : "border-gray-200 bg-gray-50 text-gray-700"
                                    }
                                  >
                                    {latest.aiAdvisoryFlagged ? (
                                      <AlertTriangle className="mr-1 h-3 w-3" />
                                    ) : (
                                      <Bot className="mr-1 h-3 w-3" />
                                    )}
                                    AI: {formatStrikePercent(aiPct)}
                                  </Badge>
                                )}
                            </div>

                            {latest?.completedAt && (
                              <p className="text-[11px] text-gray-400">
                                Checked {formatStrikeDateTime(latest.completedAt)}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="space-y-0.5">
                            <Badge
                              variant="outline"
                              className={
                                item.allowance.remainingChecks > 0
                                  ? "border-emerald-200 text-emerald-700"
                                  : "border-gray-300 text-gray-600"
                              }
                            >
                              {item.allowance.completedChecks} /{" "}
                              {item.allowance.allowedChecks}
                            </Badge>
                            {item.allowance.allowedChecks > 1 && (
                              <p className="text-[10px] text-gray-500">
                                Re-check granted
                              </p>
                            )}
                          </div>
                        </TableCell>

                        <TableCell>
                          {hasReports ? (
                            <div className="flex flex-wrap gap-1.5">
                              {latest?.hasSimilarityReport &&
                                latest.similarityReportUrl && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 px-2 text-xs"
                                    onClick={() =>
                                      setViewerState({
                                        open: true,
                                        url: latest.similarityReportUrl!,
                                        title: `${item.student.name} — STRIKE Similarity Report`,
                                      })
                                    }
                                  >
                                    <FileText className="mr-1 h-3 w-3" />
                                    PDF
                                  </Button>
                                )}
                              {latest?.hasAiReport && latest.aiReportUrl && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2 text-xs"
                                  onClick={() =>
                                    setViewerState({
                                      open: true,
                                      url: latest.aiReportUrl!,
                                      title: `${item.student.name} — STRIKE AI Report`,
                                    })
                                  }
                                >
                                  <Bot className="mr-1 h-3 w-3" />
                                  AI PDF
                                </Button>
                              )}
                              {latest?.canOpenInteractiveReport && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2 text-xs"
                                  onClick={() =>
                                    interactiveMutation.mutate({
                                      thesisId: item.thesisId,
                                      resultId: latest.id,
                                    })
                                  }
                                >
                                  <ExternalLink className="mr-1 h-3 w-3" />
                                  Interactive
                                </Button>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-gray-400">—</span>
                          )}
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1.5">
                            {item.statusBadge === "PROCESSING" && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                disabled={syncMutation.isPending}
                                onClick={() =>
                                  syncMutation.mutate(item.thesisId)
                                }
                              >
                                <RefreshCw className="mr-1 h-3 w-3" />
                                Sync
                              </Button>
                            )}

                            {item.allowance.isLocked ? (
                              <Button
                                type="button"
                                size="sm"
                                variant={
                                  item.statusBadge === "ABOVE_THRESHOLD"
                                    ? "default"
                                    : "outline"
                                }
                                className={
                                  item.statusBadge === "ABOVE_THRESHOLD"
                                    ? "h-7 bg-[#e02b20] px-2.5 text-xs text-white hover:bg-[#c82319]"
                                    : "h-7 px-2.5 text-xs"
                                }
                                onClick={() => {
                                  setRecheckTarget(item);
                                  setRecheckReason("");
                                }}
                              >
                                <RotateCcw className="mr-1 h-3 w-3" />
                                Grant Re-Check (+1)
                              </Button>
                            ) : (
                              <Link
                                href={`/admin/thesis/applications/${item.thesisId}`}
                                className="inline-flex h-7 items-center rounded-md border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-600 hover:bg-gray-50 hover:text-[#333333]"
                              >
                                View Thesis
                              </Link>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Pagination */}
          {data && data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs text-gray-600">
              <span>
                Page {data.pagination.page} of {data.pagination.totalPages} (
                {data.pagination.total} records)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* STRIKE Policy Settings Modal */}
      <StrikePolicySettingsModal
        open={policyModalOpen}
        onOpenChange={setPolicyModalOpen}
      />

      {/* Audited Grant Re-Check Dialog */}
      <Dialog
        open={Boolean(recheckTarget)}
        onOpenChange={(open) => {
          if (!open && !grantRecheckMutation.isPending) {
            setRecheckTarget(null);
            setRecheckReason("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Grant STRIKE Re-Check Allowance (+1)</DialogTitle>
            <DialogDescription>
              Approve one additional STRIKE Plagiarism &amp; AI check for{" "}
              <strong>{recheckTarget?.student.name}</strong>. The student will
              be notified and must upload a newly revised Chapters 1–5 Final
              Manuscript PDF before re-submitting.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="admin-queue-recheck-reason" className="text-xs">
              Institutional Approval Reason{" "}
              <span className="text-red-600">*</span>
            </Label>
            <Textarea
              id="admin-queue-recheck-reason"
              rows={3}
              value={recheckReason}
              onChange={(e) => setRecheckReason(e.target.value)}
              placeholder="e.g., Approved re-check after student revised Chapters 2–4 to address similarity per Adviser endorsement."
            />
            {recheckTarget && (
              <p className="text-[11px] text-gray-500">
                Allowance: {recheckTarget.allowance.completedChecks} used of{" "}
                {recheckTarget.allowance.allowedChecks} → New limit:{" "}
                {recheckTarget.allowance.allowedChecks + 1}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={grantRecheckMutation.isPending}
              onClick={() => setRecheckTarget(null)}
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
                : "Approve Re-Check (+1)"}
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
    </div>
  );
}
