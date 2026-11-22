"use client";

import { useState } from "react";
import { Download, Eye, FileText, Loader2, Printer, Search } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ANALYTICS_REPORT_CATALOG,
  type AnalyticsReportKey,
  type AnalyticsReportPayload,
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

interface ReportsTabProps {
  selectedReportKey: AnalyticsReportKey;
  onReportKeyChange: (key: AnalyticsReportKey) => void;
  search: string;
  onSearchChange: (value: string) => void;
  report: AnalyticsReportPayload | undefined;
  isLoading: boolean;
  isError: boolean;
  downloadingKey: string | null;
  onDownloadCsv: (key: AnalyticsReportKey) => void;
  onDownloadPdf: (key: AnalyticsReportKey) => void;
  onPrint: () => void;
}

export function ReportsTab({
  selectedReportKey,
  onReportKeyChange,
  search,
  onSearchChange,
  report,
  isLoading,
  isError,
  downloadingKey,
  onDownloadCsv,
  onDownloadPdf,
  onPrint,
}: ReportsTabProps) {
  const [categoryFilter, setCategoryFilter] =
    useState<ReportCategoryFilter>("ALL");

  const visibleGroups =
    categoryFilter === "ALL"
      ? ([
          "Entrance Evaluation",
          "Comprehensive Examination",
          "Thesis & Dissertation",
        ] as const)
      : ([categoryFilter] as const);

  return (
    <div className="space-y-6">
      {/* Categorized Downloadable Reports Directory (hidden when printing so only the active report prints cleanly) */}
      <Card className="border-(--earist-border-gray) bg-white shadow-2xs print:hidden">
        <CardHeader className="space-y-3 border-b border-(--earist-border-gray) pb-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm font-bold text-(--earist-primary)">
                Downloadable Institutional Reports by Category
              </CardTitle>
              <CardDescription className="text-xs">
                Preview any report below or download directly as CSV or official PDF using the active global filters.
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_TABS.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "border-(--earist-primary) bg-(--earist-primary) text-white"
                      : "border-(--earist-border-gray) bg-(--earist-surface-gray) text-(--earist-body-text) hover:border-(--earist-primary)/40 hover:text-(--earist-primary)"
                  }`}
                >
                  {cat === "ALL" ? "All Categories (11)" : cat}
                </button>
              );
            })}
          </div>
        </CardHeader>

        <CardContent className="space-y-5 p-4">
          {visibleGroups.map((group) => {
            const items = ANALYTICS_REPORT_CATALOG.filter(
              (r) => r.group === group,
            );
            return (
              <div key={group} className="space-y-2">
                <h3 className="text-xs font-bold tracking-wide text-(--earist-secondary) uppercase">
                  {group}
                </h3>
                <div className="divide-y divide-(--earist-border-gray) rounded-lg border border-(--earist-border-gray)">
                  {items.map((item) => {
                    const isSelected = item.key === selectedReportKey;
                    const isCsvBusy = downloadingKey === `csv:${item.key}`;
                    const isPdfBusy = downloadingKey === `pdf:${item.key}`;

                    return (
                      <div
                        key={item.key}
                        className={`flex flex-col gap-2.5 px-3.5 py-2.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                          isSelected
                            ? "bg-(--earist-surface-light-red)/60"
                            : "bg-white hover:bg-(--earist-surface-gray)/60"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onReportKeyChange(item.key)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p
                            className={`text-xs font-semibold ${
                              isSelected
                                ? "text-(--earist-primary)"
                                : "text-foreground"
                            }`}
                          >
                            {item.label}
                          </p>
                          <p className="mt-0.5 text-[11px] text-(--earist-body-text)">
                            {item.description}
                          </p>
                        </button>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            variant={isSelected ? "default" : "outline"}
                            size="sm"
                            onClick={() => onReportKeyChange(item.key)}
                            className={`h-7 px-2.5 text-[11px] ${
                              isSelected
                                ? "bg-(--earist-primary) text-white hover:bg-(--earist-primary)/90"
                                : "border-(--earist-border-gray) bg-white text-(--earist-body-text)"
                            }`}
                          >
                            <Eye className="mr-1 h-3 w-3" />
                            {isSelected ? "Previewing" : "Preview"}
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={downloadingKey !== null}
                            onClick={() => onDownloadCsv(item.key)}
                            className="h-7 border-(--earist-border-gray) bg-white px-2.5 text-[11px] text-(--earist-body-text) hover:bg-(--earist-surface-gray)"
                          >
                            {isCsvBusy ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : (
                              <Download className="mr-1 h-3 w-3" />
                            )}
                            CSV
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={downloadingKey !== null}
                            onClick={() => onDownloadPdf(item.key)}
                            className="h-7 border-(--earist-border-gray) bg-white px-2.5 text-[11px] text-(--earist-primary) hover:bg-(--earist-surface-light-red)"
                          >
                            {isPdfBusy ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : (
                              <FileText className="mr-1 h-3 w-3" />
                            )}
                            PDF
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Active Report Live Preview Table */}
      <Card className="border-(--earist-border-gray) bg-white shadow-2xs print:border-0 print:shadow-none">
        <CardHeader className="space-y-3 border-b border-(--earist-border-gray) pb-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle className="text-sm font-bold text-(--earist-primary)">
                {report?.title ?? "Report Preview"}
              </CardTitle>
              <CardDescription className="text-xs">
                {report?.description ??
                  "Select a report above to inspect live records."}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <span className="text-xs font-medium text-(--earist-body-text)">
                {report
                  ? `${report.totalRows} record${report.totalRows === 1 ? "" : "s"}`
                  : ""}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={downloadingKey !== null || !report}
                onClick={() => onDownloadCsv(selectedReportKey)}
                className="h-8 border-(--earist-border-gray) bg-white text-xs text-(--earist-body-text)"
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Download CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={downloadingKey !== null || !report}
                onClick={() => onDownloadPdf(selectedReportKey)}
                className="h-8 border-(--earist-border-gray) bg-white text-xs text-(--earist-primary) hover:bg-(--earist-surface-light-red)"
              >
                <FileText className="mr-1.5 h-3.5 w-3.5" />
                Download PDF
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onPrint}
                className="h-8 border-(--earist-border-gray) bg-white text-xs text-(--earist-body-text)"
              >
                <Printer className="mr-1.5 h-3.5 w-3.5" />
                Print
              </Button>
            </div>
          </div>

          <div className="relative max-w-sm print:hidden">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <Input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter rows in this report..."
              className="h-8 pl-8 text-xs"
            />
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-(--earist-body-text)">
              Loading report records...
            </div>
          ) : isError || !report ? (
            <div className="p-8 text-center text-xs text-red-600">
              Unable to load the selected report.
            </div>
          ) : report.rows.length === 0 ? (
            <div className="p-8 text-center text-xs text-(--earist-body-text)">
              No records matched the selected report and filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-(--earist-surface-gray)">
                    {report.columns.map((col) => (
                      <TableHead
                        key={col.key}
                        className="whitespace-nowrap text-xs font-semibold text-(--earist-primary)"
                      >
                        {col.label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.rows.map((row, idx) => (
                    <TableRow key={idx}>
                      {report.columns.map((col) => (
                        <TableCell
                          key={col.key}
                          className="max-w-xs truncate text-xs text-foreground print:max-w-none print:whitespace-normal"
                          title={String(row[col.key] ?? "—")}
                        >
                          {row[col.key] !== null &&
                          row[col.key] !== undefined &&
                          row[col.key] !== ""
                            ? String(row[col.key])
                            : "—"}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
