"use client";

import { Search } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

interface ReportsTabProps {
  selectedReportKey: AnalyticsReportKey;
  onReportKeyChange: (key: AnalyticsReportKey) => void;
  search: string;
  onSearchChange: (value: string) => void;
  report: AnalyticsReportPayload | undefined;
  isLoading: boolean;
  isError: boolean;
}

const REPORT_GROUPS = [
  "Entrance Evaluation",
  "Comprehensive Examination",
  "Thesis & Dissertation",
] as const;

export function ReportsTab({
  selectedReportKey,
  onReportKeyChange,
  search,
  onSearchChange,
  report,
  isLoading,
  isError,
}: ReportsTabProps) {
  return (
    <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
      <CardHeader className="space-y-3 border-b border-(--earist-border-gray) pb-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="text-sm font-bold text-(--earist-primary)">
              {report?.title ?? "Institutional Reports"}
            </CardTitle>
            <CardDescription className="text-xs">
              {report?.description ??
                "Select an official report below to preview, export as CSV, or print."}
            </CardDescription>
          </div>

          <p className="text-xs font-medium text-(--earist-body-text)">
            {report ? `${report.totalRows} record${report.totalRows === 1 ? "" : "s"}` : ""}
          </p>
        </div>

        {/* Single Clean Selector + Search Row */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center print:hidden">
          <select
            aria-label="Select institutional report"
            value={selectedReportKey}
            onChange={(e) =>
              onReportKeyChange(e.target.value as AnalyticsReportKey)
            }
            className="h-9 flex-1 rounded-md border border-(--earist-border-gray) bg-white px-3 text-xs font-medium text-foreground focus:border-(--earist-primary) focus:outline-none sm:max-w-md"
          >
            {REPORT_GROUPS.map((group) => (
              <optgroup key={group} label={group}>
                {ANALYTICS_REPORT_CATALOG.filter((r) => r.group === group).map(
                  (item) => (
                    <option key={item.key} value={item.key}>
                      {item.label}
                    </option>
                  ),
                )}
              </optgroup>
            ))}
          </select>

          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <Input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search report rows..."
              className="h-9 pl-8 text-xs"
            />
          </div>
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
                        className="max-w-xs truncate text-xs text-foreground"
                        title={String(row[col.key] ?? "—")}
                      >
                        {row[col.key] !== null && row[col.key] !== undefined && row[col.key] !== ""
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
  );
}
