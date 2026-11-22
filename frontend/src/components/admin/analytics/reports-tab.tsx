"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
} from "@/components/ui/pagination";
import {
  ANALYTICS_REPORT_CATALOG,
  type AnalyticsReportKey,
  type AnalyticsReportPayload,
  type ThesisMasterlistStatusFilter,
} from "@/types/analytics";

type ReportCategoryFilter =
  | "ALL"
  | "Entrance Evaluation"
  | "Comprehensive Examination"
  | "Thesis & Dissertation";

const CATEGORY_TABS: readonly ReportCategoryFilter[] = [
  "ALL",
  "Entrance Evaluation",
  "Comprehensive Examination",
  "Thesis & Dissertation",
];

const THESIS_STATUS_OPTIONS: ReadonlyArray<{
  value: ThesisMasterlistStatusFilter;
  label: string;
}> = [
  { value: "ALL", label: "All Eligible Students" },
  { value: "NOT_YET_FILED", label: "Not Yet Filed" },
  { value: "ACTIVE", label: "Active in Defense" },
  { value: "PENDING_REQUIREMENTS", label: "Pending Requirements" },
  { value: "COMPLETED", label: "Completed" },
];

const PAGE_SIZE = 10;

interface ReportsTabProps {
  selectedReportKey: AnalyticsReportKey;
  onReportKeyChange: (key: AnalyticsReportKey) => void;
  thesisStatus: ThesisMasterlistStatusFilter;
  onThesisStatusChange: (status: ThesisMasterlistStatusFilter) => void;
  search: string;
  onSearchChange: (value: string) => void;
  report: AnalyticsReportPayload | undefined;
  isLoading: boolean;
  isError: boolean;
}

export function ReportsTab({
  selectedReportKey,
  onReportKeyChange,
  thesisStatus,
  onThesisStatusChange,
  search,
  onSearchChange,
  report,
  isLoading,
  isError,
}: ReportsTabProps) {
  const [categoryFilter, setCategoryFilter] =
    useState<ReportCategoryFilter>("ALL");
  const [page, setPage] = useState(1);

  const visibleReports = useMemo(
    () =>
      categoryFilter === "ALL"
        ? ANALYTICS_REPORT_CATALOG
        : ANALYTICS_REPORT_CATALOG.filter((r) => r.group === categoryFilter),
    [categoryFilter],
  );

  const activeMeta =
    ANALYTICS_REPORT_CATALOG.find((r) => r.key === selectedReportKey) ??
    visibleReports[0];

  const handleCategoryChange = (cat: ReportCategoryFilter) => {
    setCategoryFilter(cat);
    setPage(1);
    if (cat !== "ALL") {
      const firstInCategory = ANALYTICS_REPORT_CATALOG.find(
        (r) => r.group === cat,
      );
      const currentMatches = ANALYTICS_REPORT_CATALOG.some(
        (r) => r.key === selectedReportKey && r.group === cat,
      );
      if (!currentMatches && firstInCategory) {
        onReportKeyChange(firstInCategory.key);
      }
    }
  };

  const handleSelectReport = (key: string | null) => {
    if (!key) return;
    setPage(1);
    onReportKeyChange(key as AnalyticsReportKey);
  };

  const handleSearch = (val: string) => {
    setPage(1);
    onSearchChange(val);
  };

  const rows = report?.rows ?? [];
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pagedRows = rows.slice(startIdx, startIdx + PAGE_SIZE);

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    const maxButtons = 5;
    let start = Math.max(1, safePage - 2);
    const end = Math.min(totalPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    for (let i = start; i <= end; i += 1) {
      pages.push(i);
    }
    return pages;
  }, [safePage, totalPages]);

  return (
    <div className="space-y-4">
      {/* Clean Single Toolbar: Category Pills + Report Selector + Search */}
      <div className="space-y-3 rounded-lg border border-(--earist-border-gray) bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-(--earist-primary)">
              {report?.title ?? activeMeta?.label ?? "Institutional Reports"}
            </h2>
            <p className="text-xs text-(--earist-body-text)">
              {report?.description ??
                activeMeta?.description ??
                "Choose a category and report below, then use Export CSV or Export PDF in the header."}
            </p>
          </div>
          {report && (
            <span className="text-xs font-medium text-(--earist-body-text)">
              {total} record{total === 1 ? "" : "s"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_TABS.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryChange(cat)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-(--earist-primary) bg-(--earist-primary) text-white"
                    : "border-(--earist-border-gray) bg-(--earist-surface-gray) text-(--earist-body-text) hover:border-(--earist-primary)/40 hover:text-(--earist-primary)"
                }`}
              >
                {cat === "ALL" ? "All Categories" : cat}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="flex-1 sm:max-w-md">
            <Select
              value={selectedReportKey}
              onValueChange={handleSelectReport}
            >
              <SelectTrigger
                aria-label="Select institutional report"
                className="w-full text-xs font-medium"
              >
                <span className="truncate">
                  {activeMeta?.label ?? "Select report"}
                </span>
              </SelectTrigger>
              <SelectContent align="start">
                {visibleReports.map((item) => (
                  <SelectItem key={item.key} value={item.key}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedReportKey === "thesis-masterlist" && (
            <div className="sm:w-56">
              <Select
                value={thesisStatus}
                onValueChange={(val) => {
                  if (!val) return;
                  setPage(1);
                  onThesisStatusChange(val as ThesisMasterlistStatusFilter);
                }}
              >
                <SelectTrigger
                  aria-label="Filter thesis masterlist status"
                  className="w-full text-xs font-medium"
                >
                  <span className="truncate">
                    {THESIS_STATUS_OPTIONS.find(
                      (o) => o.value === thesisStatus,
                    )?.label ?? "All Thesis Statuses"}
                  </span>
                </SelectTrigger>
                <SelectContent align="start">
                  {THESIS_STATUS_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <Input
              value={search}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search records..."
              className="h-9 pl-8 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Reusable TableCard + Table */}
      <TableCard>
        {isLoading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : isError || !report ? (
          <div className="p-8 text-center text-sm text-destructive">
            Unable to load the selected report.
          </div>
        ) : pagedRows.length === 0 ? (
          <div className="p-10 text-center text-sm text-(--earist-body-text)">
            No records matched the selected report and filters.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {report.columns.map((col) => (
                  <TableHead key={col.key}>{col.label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedRows.map((row, idx) => (
                <TableRow key={startIdx + idx}>
                  {report.columns.map((col) => {
                    const value =
                      row[col.key] !== null &&
                      row[col.key] !== undefined &&
                      row[col.key] !== ""
                        ? String(row[col.key])
                        : "—";
                    return (
                      <TableCell
                        key={col.key}
                        className="max-w-xs truncate"
                        title={value}
                      >
                        {value}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TableCard>

      {/* Reusable Pagination */}
      {!isLoading && total > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <p className="text-sm text-(--earist-body-text)">
            Showing {startIdx + 1} to {Math.min(startIdx + PAGE_SIZE, total)} of{" "}
            {total} record{total === 1 ? "" : "s"}
          </p>
          {totalPages > 1 && (
            <Pagination className="mx-0 w-auto justify-end">
              <PaginationContent>
                <PaginationItem>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Go to previous page"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </PaginationItem>
                {pageNumbers.map((pageNumber) => (
                  <PaginationItem key={pageNumber}>
                    <Button
                      type="button"
                      variant={safePage === pageNumber ? "outline" : "ghost"}
                      size="icon"
                      aria-label={`Go to page ${pageNumber}`}
                      aria-current={
                        safePage === pageNumber ? "page" : undefined
                      }
                      onClick={() => setPage(pageNumber)}
                    >
                      {pageNumber}
                    </Button>
                  </PaginationItem>
                ))}
                <PaginationItem>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Go to next page"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          )}
        </div>
      )}
    </div>
  );
}
