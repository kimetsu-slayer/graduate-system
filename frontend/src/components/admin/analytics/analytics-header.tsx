"use client";

import {
  Download,
  FileText,
  Filter,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import type {
  AcademicPeriodOption,
  AnalyticsDegreeLevel,
  AnalyticsProgramRef,
} from "@/types/analytics";

export interface AnalyticsHeaderProps {
  selectedPeriod: string;
  onPeriodChange: (period: string) => void;
  dateFrom: string;
  onDateFromChange: (value: string) => void;
  dateTo: string;
  onDateToChange: (value: string) => void;
  selectedDegreeLevel: "ALL" | AnalyticsDegreeLevel;
  onDegreeLevelChange: (level: "ALL" | AnalyticsDegreeLevel) => void;
  selectedProgramId: string;
  onProgramIdChange: (programId: string) => void;
  availablePeriods: AcademicPeriodOption[];
  programs: AnalyticsProgramRef[];
  activeAcademicYearLabel?: string;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  onExportCsv: () => void;
  onExportPdf: () => void;
  exportDisabled?: boolean;
  isExportingCsv?: boolean;
  isExportingPdf?: boolean;
  isAiAssistantOpen: boolean;
  onToggleAiAssistant: () => void;
}

export function AnalyticsHeader({
  selectedPeriod,
  onPeriodChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  selectedDegreeLevel,
  onDegreeLevelChange,
  selectedProgramId,
  onProgramIdChange,
  availablePeriods,
  programs,
  activeAcademicYearLabel,
  hasActiveFilters,
  onResetFilters,
  onExportCsv,
  onExportPdf,
  exportDisabled = false,
  isExportingCsv = false,
  isExportingPdf = false,
  isAiAssistantOpen,
  onToggleAiAssistant,
}: AnalyticsHeaderProps) {
  const filteredPrograms =
    selectedDegreeLevel === "ALL"
      ? programs
      : programs.filter((p) => p.degreeLevel === selectedDegreeLevel);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Academic Analytics & Reports"
        description="Live institutional metrics for entrance evaluation, comprehensive examinations, and thesis or dissertation progress."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onToggleAiAssistant}
              className={`text-xs border-(--earist-border-gray) ${
                isAiAssistantOpen
                  ? "border-(--earist-primary) bg-(--earist-surface-light-red) text-(--earist-primary)"
                  : "bg-white text-(--earist-body-text) hover:bg-(--earist-surface-gray)"
              }`}
            >
              <Sparkles className="mr-1.5 h-3.5 w-3.5 text-(--earist-primary)" />
              {isAiAssistantOpen
                ? "Hide AI Assistant"
                : "AI Analytics Assistant"}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExportCsv}
              disabled={exportDisabled || isExportingCsv || isExportingPdf}
              className="border-(--earist-border-gray) bg-white text-xs text-(--earist-body-text) hover:bg-(--earist-surface-gray)"
            >
              {isExportingCsv ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin text-gray-500" />
              ) : (
                <Download className="mr-1.5 h-3.5 w-3.5 text-gray-500" />
              )}
              Export CSV
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={onExportPdf}
              disabled={exportDisabled || isExportingCsv || isExportingPdf}
              className="bg-(--earist-primary) text-xs text-white hover:bg-(--earist-primary)/90"
            >
              {isExportingPdf ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileText className="mr-1.5 h-3.5 w-3.5" />
              )}
              Export PDF
            </Button>
          </div>
        }
      />

      {/* Single Global Filter Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-(--earist-border-gray) bg-white p-3 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-(--earist-primary)">
            <Filter className="h-3.5 w-3.5 text-(--earist-secondary)" />
            <span>Filters:</span>
          </div>

          {/* Academic Year / Period */}
          <select
            aria-label="Filter by academic period"
            value={selectedPeriod}
            onChange={(e) => onPeriodChange(e.target.value)}
            className="h-8 rounded-md border border-(--earist-border-gray) bg-white px-2.5 text-xs text-foreground focus:border-(--earist-primary) focus:outline-none"
          >
            {availablePeriods.length > 0 ? (
              availablePeriods.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))
            ) : (
              <option value={selectedPeriod}>
                {selectedPeriod === "ALL"
                  ? "All Academic Years"
                  : "Current Academic Year"}
              </option>
            )}
          </select>

          {/* Custom Date Range inputs */}
          {selectedPeriod === "CUSTOM" && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                aria-label="Start date"
                value={dateFrom}
                onChange={(e) => onDateFromChange(e.target.value)}
                className="h-8 rounded-md border border-(--earist-border-gray) bg-white px-2 text-xs text-foreground focus:border-(--earist-primary) focus:outline-none"
              />
              <span className="text-xs text-(--earist-body-text)">to</span>
              <input
                type="date"
                aria-label="End date"
                value={dateTo}
                onChange={(e) => onDateToChange(e.target.value)}
                className="h-8 rounded-md border border-(--earist-border-gray) bg-white px-2 text-xs text-foreground focus:border-(--earist-primary) focus:outline-none"
              />
            </div>
          )}

          {/* Degree Level */}
          <select
            aria-label="Filter by degree level"
            value={selectedDegreeLevel}
            onChange={(e) =>
              onDegreeLevelChange(
                e.target.value as "ALL" | AnalyticsDegreeLevel,
              )
            }
            className="h-8 rounded-md border border-(--earist-border-gray) bg-white px-2.5 text-xs text-foreground focus:border-(--earist-primary) focus:outline-none"
          >
            <option value="ALL">All Degree Levels</option>
            <option value="MASTERS">Master&apos;s Programs</option>
            <option value="DOCTORAL">Doctoral Programs</option>
          </select>

          {/* Program */}
          <select
            aria-label="Filter by graduate program"
            value={selectedProgramId}
            onChange={(e) => onProgramIdChange(e.target.value)}
            className="h-8 max-w-xs truncate rounded-md border border-(--earist-border-gray) bg-white px-2.5 text-xs text-foreground focus:border-(--earist-primary) focus:outline-none"
          >
            <option value="ALL">All Graduate Programs</option>
            {filteredPrograms.map((prog) => (
              <option key={prog.id} value={prog.id}>
                {prog.programName}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="h-8 px-2 text-xs text-(--earist-body-text) hover:text-(--earist-primary)"
            >
              <RotateCcw className="mr-1 h-3 w-3" />
              Reset
            </Button>
          )}
        </div>

        {activeAcademicYearLabel && (
          <p className="text-[11px] text-(--earist-body-text)">
            Active cycle:{" "}
            <span className="font-semibold text-foreground">
              {activeAcademicYearLabel}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
