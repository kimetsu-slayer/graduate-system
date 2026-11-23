"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  FileCheck2,
  FileWarning,
  HardDrive,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { apiClientRequest } from "@/lib/api.client";
import type {
  IntegrityScanResult,
  StorageHealth,
} from "@/types/storage-health";

/**
 * DL-11: read-only Admin storage health + integrity diagnostics.
 *
 * Detect / report / diagnose only. There is deliberately no delete, repair,
 * move, rename, checksum-rewrite, or backfill control.
 */

const ISSUE_TYPE_LABELS: Record<string, string> = {
  INVALID_STORAGE_KEY: "Invalid File Key",
  PROVIDER_MISMATCH: "Storage Provider Mismatch",
  MISSING_OBJECT: "Missing File on Disk",
  SIZE_MISMATCH: "File Size Mismatch",
  CHECKSUM_MISMATCH: "Corrupted / Modified File (Checksum)",
  DUPLICATE_REFERENCE: "Duplicate Database Reference",
  ORPHAN_MANAGED_OBJECT: "Unlinked File on Disk",
  SYMLINK_DETECTED: "Unsafe Symlink Detected",
};

const HIDDEN_LEGACY_ISSUE_TYPES = new Set([
  "LEGACY_FILE_MISSING",
  "LEGACY_FILE_UNSAFE",
]);

const SOURCE_LABELS: Record<string, string> = {
  COR_UPLOAD: "COR Submission",
  THESIS_DOCUMENT: "Thesis / Defense Document",
  EXAM_MEDIA: "Applicant Entrance Exam Media",
  PHYSICAL_OBJECT: "Disk Storage File",
};

function formatIssueType(type: string): string {
  return (
    ISSUE_TYPE_LABELS[type] ??
    type
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

function formatIssueSource(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}

function formatBytes(value: number | undefined | null): string {
  if (value === undefined || value === null || Number.isNaN(value)) return "—";
  if (value < 1024) return `${value} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(1)} ${units[unit]}`;
}

function formatPercent(value: number | undefined | null): string {
  if (value === undefined || value === null || Number.isNaN(value)) return "—";
  return `${value.toFixed(1)}%`;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

export default function AdminStorageHealthPage() {
  const queryClient = useQueryClient();
  const [scanResult, setScanResult] = useState<IntegrityScanResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["storage-health"],
    queryFn: async () =>
      (await apiClientRequest("/admin/storage/health")) as StorageHealth,
  });

  const scanMutation = useMutation({
    mutationFn: async () =>
      (await apiClientRequest("/admin/storage/integrity-scan", {
        method: "POST",
      })) as IntegrityScanResult,
    onSuccess: (result) => {
      setScanError(null);
      setScanResult(result);
      queryClient.invalidateQueries({ queryKey: ["storage-health"] });
      toast.success("Storage diagnostic scan completed.");
    },
    onError: (error: Error) => {
      const msg = error.message || "Integrity scan could not be completed.";
      setScanError(msg);
      toast.error(msg);
    },
  });

  if (isLoading) {
    return (
      <div className="p-8 text-center text-gray-500">
        Loading storage health…
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="p-8 text-center text-sm text-red-600">
        Unable to load storage health. Please try again.
      </div>
    );
  }

  const { capacity, temp, references, uploadTelemetry } = data;
  const lastScan = scanResult ?? data.lastIntegrityScan;

  const totalLinkedDocuments =
    references.managedCorUploads +
    references.managedThesisDocuments +
    (references.managedExamMedia ?? 0);

  const usedPercent =
    capacity.available && typeof capacity.freePercent === "number"
      ? Math.max(0, Math.min(100, 100 - capacity.freePercent))
      : null;

  const visibleSummaryEntries = lastScan
    ? Object.entries(lastScan.summary).filter(
        ([type]) => !HIDDEN_LEGACY_ISSUE_TYPES.has(type),
      )
    : [];

  const visibleIssues = scanResult
    ? scanResult.issues.filter(
        (issue) => !HIDDEN_LEGACY_ISSUE_TYPES.has(issue.issueType),
      )
    : [];

  const visibleIssueCount = visibleSummaryEntries.reduce(
    (sum, [, count]) => sum + count,
    0,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Storage & File Health"
        description="Monitor uploaded document storage, server disk space, and file integrity."
        actions={
          <Button
            className="bg-[#e02b20] text-white hover:bg-[#e02b20]/90"
            onClick={() => scanMutation.mutate()}
            disabled={scanMutation.isPending}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${scanMutation.isPending ? "animate-spin" : ""}`}
            />
            {scanMutation.isPending ? "Checking Files…" : "Run File Integrity Check"}
          </Button>
        }
      />

      {scanError && (
        <Card className="border-red-200 bg-red-50/50">
          <CardContent className="flex items-center gap-2 py-3 text-sm text-red-600">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {scanError}
          </CardContent>
        </Card>
      )}

      {/* Primary KPI Cards (Consolidated from 4 redundant cards into 3 clean cards) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500">
                Stored System Files
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e02b20]/10 text-[#e02b20]">
                <Database className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold text-[#333333]">
              {data.managedObjects.count.toLocaleString()} files
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Total size: {formatBytes(data.managedObjects.totalBytes)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500">
                Server Disk Space
              </span>
              {capacity.pressure ? (
                <Badge className="bg-amber-100 text-amber-700">
                  <AlertTriangle className="mr-1 h-3 w-3" /> Low Space
                </Badge>
              ) : capacity.available ? (
                <Badge className="bg-green-100 text-green-700">Healthy</Badge>
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e02b20]/10 text-[#e02b20]">
                  <HardDrive className="h-4 w-4" />
                </span>
              )}
            </div>
            <p className="mt-2 text-2xl font-bold text-[#333333]">
              {capacity.available
                ? `${formatBytes(capacity.freeBytes)} free`
                : "Unavailable"}
            </p>
            {usedPercent !== null ? (
              <div className="mt-2 space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                  <div
                    className={`h-full rounded-full ${
                      capacity.pressure ? "bg-amber-500" : "bg-green-600"
                    }`}
                    style={{ width: `${usedPercent}%` }}
                  />
                </div>
                <p className="text-xs text-gray-500">
                  {formatPercent(capacity.freePercent)} available
                  {capacity.totalBytes
                    ? ` of ${formatBytes(capacity.totalBytes)}`
                    : ""}
                </p>
              </div>
            ) : (
              <p className="mt-1 text-xs text-gray-500">
                Disk capacity reporting unavailable on this host
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500">
                Upload Activity (Current Session)
              </span>
              {uploadTelemetry.failures > 0 ? (
                <Badge className="bg-amber-100 text-amber-700">
                  {uploadTelemetry.failures} failed
                </Badge>
              ) : (
                <Badge className="bg-green-100 text-green-700">
                  No Errors
                </Badge>
              )}
            </div>
            <p className="mt-2 text-2xl font-bold text-[#333333]">
              {uploadTelemetry.successes} / {uploadTelemetry.attempts}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Successful uploads since {formatDate(uploadTelemetry.startedAt)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Document Breakdown + Temporary Upload Cache */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#333333]">
                <FileCheck2 className="h-4 w-4 text-[#e02b20]" />
                Uploaded Documents by Category
              </CardTitle>
              <Badge variant="outline" className="text-xs font-semibold">
                {totalLinkedDocuments.toLocaleString()} total
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50/60 px-3.5 py-2.5">
              <div>
                <p className="font-medium text-[#333333]">
                  Thesis &amp; Defense Documents
                </p>
                <p className="text-xs text-gray-500">
                  Manuscripts, forms, and defense attachments
                </p>
              </div>
              <span className="text-base font-bold text-[#333333]">
                {references.managedThesisDocuments.toLocaleString()}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50/60 px-3.5 py-2.5">
              <div>
                <p className="font-medium text-[#333333]">
                  Certificate of Registration (COR)
                </p>
                <p className="text-xs text-gray-500">
                  Student enrollment &amp; COR verification uploads
                </p>
              </div>
              <span className="text-base font-bold text-[#333333]">
                {references.managedCorUploads.toLocaleString()}
              </span>
            </div>

            {typeof references.managedExamMedia === "number" && (
              <div className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50/60 px-3.5 py-2.5">
                <div>
                  <p className="font-medium text-[#333333]">
                    Applicant Entrance Exam Media
                  </p>
                  <p className="text-xs text-gray-500">
                    Entrance examination question images and attachments
                  </p>
                </div>
                <span className="text-base font-bold text-[#333333]">
                  {references.managedExamMedia.toLocaleString()}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-[#333333]">
              <Clock className="h-4 w-4 text-[#e02b20]" />
              Temporary Upload Cache &amp; Recent Errors
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-gray-100 bg-gray-50/60 p-3">
                <p className="text-xs text-gray-500">Active Temp Files</p>
                <p className="mt-0.5 text-lg font-bold text-[#333333]">
                  {temp.fileCount}{" "}
                  <span className="text-xs font-normal text-gray-500">
                    ({formatBytes(temp.totalBytes)})
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-gray-100 bg-gray-50/60 p-3">
                <p className="text-xs text-gray-500">
                  Leftover Temp Files (&gt;{temp.thresholdHours}h)
                </p>
                <p
                  className={`mt-0.5 text-lg font-bold ${
                    temp.staleFiles > 0 ? "text-amber-600" : "text-[#333333]"
                  }`}
                >
                  {temp.staleFiles}
                </p>
              </div>
            </div>

            {temp.unsafeRootDetected && (
              <p className="flex items-center gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Temporary storage folder failed security containment check and
                was skipped.
              </p>
            )}

            {uploadTelemetry.recentFailures.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-gray-600">
                  Recent Failed Uploads
                </p>
                <ul className="space-y-1 text-xs">
                  {uploadTelemetry.recentFailures
                    .slice(-4)
                    .reverse()
                    .map((event, index) => (
                      <li
                        key={`${event.timestamp}-${index}`}
                        className="flex items-center justify-between rounded bg-red-50/70 px-2.5 py-1.5 text-red-700"
                      >
                        <span className="font-medium">{event.stage}</span>
                        <span>
                          {event.statusClass ?? "Error"} ·{" "}
                          {formatDate(event.timestamp)}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-gray-100 bg-gray-50/60 px-3 py-2.5 text-xs text-gray-600">
                <Activity className="h-4 w-4 shrink-0 text-green-600" />
                No upload errors recorded since the server started.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* File Integrity Check */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#333333]">
                {lastScan && visibleIssueCount === 0 ? (
                  <ShieldCheck className="h-4 w-4 text-green-600" />
                ) : (
                  <FileWarning className="h-4 w-4 text-[#e02b20]" />
                )}
                File Integrity Check
              </CardTitle>
              <p className="mt-0.5 text-xs text-gray-500">
                Verifies that every document record in the database matches its
                actual file on disk.
              </p>
            </div>
            {lastScan && (
              <Badge
                className={
                  visibleIssueCount === 0
                    ? "bg-green-100 text-green-700"
                    : "bg-amber-100 text-amber-700"
                }
              >
                {visibleIssueCount === 0
                  ? "All files verified"
                  : `${visibleIssueCount} ${
                      visibleIssueCount === 1 ? "issue" : "issues"
                    } found`}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {!lastScan ? (
            <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-dashed border-gray-200 bg-gray-50/50 p-6 text-center sm:flex-row sm:text-left">
              <div className="space-y-1">
                <p className="font-semibold text-[#333333]">
                  No integrity check has been run yet
                </p>
                <p className="text-xs text-gray-500">
                  Click &ldquo;Run File Integrity Check&rdquo; above to verify
                  missing files, size mismatches, or unlinked uploads.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                  Last checked: {formatDate(lastScan.completedAt)}
                </span>
                <span>Duration: {lastScan.durationMs} ms</span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {visibleSummaryEntries.map(([type, count]) => (
                  <div
                    key={type}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                      count > 0
                        ? "border-amber-200 bg-amber-50/60"
                        : "border-gray-100 bg-gray-50/40"
                    }`}
                  >
                    <span className="text-xs font-medium text-[#333333]">
                      {formatIssueType(type)}
                    </span>
                    <span
                      className={`text-sm font-bold ${
                        count > 0 ? "text-amber-700" : "text-green-600"
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                ))}
              </div>

              {scanResult && visibleIssues.length > 0 && (
                <div className="space-y-2">
                  <div className="overflow-hidden rounded-lg border border-gray-200">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-gray-50/80">
                          <TableHead>Problem</TableHead>
                          <TableHead>Category</TableHead>
                          <TableHead>Record ID</TableHead>
                          <TableHead>Details</TableHead>
                          <TableHead>Expected / Actual Size</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {visibleIssues.map((issue, index) => (
                          <TableRow
                            key={`${issue.issueType}-${issue.recordId ?? index}`}
                          >
                            <TableCell className="font-medium text-[#333333]">
                              {formatIssueType(issue.issueType)}
                            </TableCell>
                            <TableCell>
                              {formatIssueSource(issue.source)}
                            </TableCell>
                            <TableCell className="font-mono text-xs">
                              {issue.recordId ?? "—"}
                            </TableCell>
                            <TableCell className="text-xs text-gray-600">
                              {[
                                issue.docType,
                                issue.defenseStage,
                                issue.namespace,
                              ]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </TableCell>
                            <TableCell className="text-xs">
                              {issue.expectedSize ?? issue.actualSize
                                ? `${formatBytes(issue.expectedSize)} / ${formatBytes(issue.actualSize)}`
                                : "—"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  {scanResult.issuesTruncated && (
                    <p className="text-xs text-amber-700">
                      Showing first {visibleIssues.length} issues.
                    </p>
                  )}
                </div>
              )}

              {scanResult && visibleIssues.length === 0 && (
                <div className="flex items-center gap-2 rounded-lg bg-green-50 p-3 text-xs font-medium text-green-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  All stored documents match their database records with zero
                  integrity issues.
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
