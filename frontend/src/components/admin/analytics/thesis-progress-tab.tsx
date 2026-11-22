"use client";

import { useMemo } from "react";
import { Bar } from "react-chartjs-2";
import { ArrowRight } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  EARIST_CHART_COLORS,
  baseBarOptions,
  horizontalBarOptions,
} from "@/lib/chartjs-registry";
import type {
  AnalyticsReportKey,
  ThesisMasterlistStatusFilter,
  ThesisProgressAnalytics,
} from "@/types/analytics";

interface ThesisProgressTabProps {
  data: ThesisProgressAnalytics;
  onOpenReport: (
    reportKey: AnalyticsReportKey,
    thesisStatus?: ThesisMasterlistStatusFilter,
  ) => void;
}

export function ThesisProgressTab({
  data,
  onOpenReport,
}: ThesisProgressTabProps) {
  const { stageCounts, defenseSuccessRates, operationalMetrics } = data;

  const totalTracked =
    stageCounts.title +
    stageCounts.proposal +
    stageCounts.final +
    stageCounts.completed;

  const stageChartData = useMemo(
    () => ({
      labels: [
        "Title Defense",
        "Proposal Defense",
        "Final Defense",
        "Completed",
      ],
      datasets: [
        {
          label: "Students",
          data: [
            stageCounts.title,
            stageCounts.proposal,
            stageCounts.final,
            stageCounts.completed,
          ],
          backgroundColor: [
            EARIST_CHART_COLORS.primaryMaroon,
            EARIST_CHART_COLORS.secondaryNavy,
            EARIST_CHART_COLORS.accentGold,
            EARIST_CHART_COLORS.emeraldGreen,
          ],
          borderRadius: 4,
          barPercentage: 0.6,
        },
      ],
    }),
    [stageCounts],
  );

  const defenseVerdictChartData = useMemo(
    () => ({
      labels: defenseSuccessRates.map((r) => r.stageLabel),
      datasets: [
        {
          label: "Passed",
          data: defenseSuccessRates.map((r) => r.passed),
          backgroundColor: EARIST_CHART_COLORS.emeraldGreen,
          borderRadius: 4,
          barPercentage: 0.65,
        },
        {
          label: "Re-defense Required",
          data: defenseSuccessRates.map((r) => r.redefenseRequired),
          backgroundColor: EARIST_CHART_COLORS.amberWarning,
          borderRadius: 4,
          barPercentage: 0.65,
        },
        {
          label: "Revision / Did Not Pass",
          data: defenseSuccessRates.map((r) => r.revisionOrFailed),
          backgroundColor: EARIST_CHART_COLORS.primaryMaroon,
          borderRadius: 4,
          barPercentage: 0.65,
        },
      ],
    }),
    [defenseSuccessRates],
  );

  const hasDefenseConclusions = defenseSuccessRates.some(
    (r) => r.totalConcluded > 0,
  );

  const formatCompletionTime = (days: number | null) => {
    if (days === null) return "—";
    if (days >= 60) {
      const months = (days / 30.4375).toFixed(1);
      return `${months} mos`;
    }
    return `${Math.round(days)} days`;
  };

  return (
    <div className="space-y-6">
      {/* 4 Operational Progress Indicators */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardContent className="space-y-1 p-4">
            <p className="text-xs font-semibold text-(--earist-body-text)">
              Completed Theses / Dissertations
            </p>
            <p className="text-2xl font-bold text-(--earist-success)">
              {operationalMetrics.completedCount}
            </p>
            <button
              type="button"
              onClick={() => onOpenReport("thesis-masterlist", "COMPLETED")}
              className="inline-flex items-center gap-1 text-xs font-medium text-(--earist-primary) hover:underline"
            >
              View completed list <ArrowRight className="h-3 w-3" />
            </button>
          </CardContent>
        </Card>

        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardContent className="space-y-1 p-4">
            <p className="text-xs font-semibold text-(--earist-body-text)">
              Average Completion Time
            </p>
            <p className="text-2xl font-bold text-foreground">
              {formatCompletionTime(operationalMetrics.averageCompletionDays)}
            </p>
            <p className="text-xs text-(--earist-body-text)">
              Title creation to Final Defense conclusion
            </p>
          </CardContent>
        </Card>

        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardContent className="space-y-1 p-4">
            <p className="text-xs font-semibold text-(--earist-body-text)">
              Delayed Students (Residency Risk)
            </p>
            <p className="text-2xl font-bold text-(--earist-warning)">
              {operationalMetrics.delayedStudentsCount}
            </p>
            <p className="text-xs text-(--earist-body-text)">
              {operationalMetrics.overstayingCount} overstaying ·{" "}
              {operationalMetrics.approachingLimitCount} approaching limit
            </p>
            <button
              type="button"
              onClick={() => onOpenReport("thesis-delayed")}
              className="inline-flex items-center gap-1 text-xs font-medium text-(--earist-primary) hover:underline print:hidden"
            >
              View delayed students <ArrowRight className="h-3 w-3" />
            </button>
          </CardContent>
        </Card>

        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardContent className="space-y-1 p-4">
            <p className="text-xs font-semibold text-(--earist-body-text)">
              Pending Thesis Requirements
            </p>
            <p className="text-2xl font-bold text-(--earist-primary)">
              {operationalMetrics.pendingRequirementsCount}
            </p>
            <button
              type="button"
              onClick={() =>
                onOpenReport("thesis-masterlist", "PENDING_REQUIREMENTS")
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-(--earist-primary) hover:underline"
            >
              View pending list <ArrowRight className="h-3 w-3" />
            </button>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row: Stage Pipeline + Defense Success Rates */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-(--earist-primary)">
              Students per Research Stage
            </CardTitle>
            <CardDescription className="text-xs">
              Current authoritative stage per student ({totalTracked} tracked)
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {totalTracked > 0 ? (
              <Bar data={stageChartData} options={horizontalBarOptions} />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-(--earist-body-text)">
                No thesis or dissertation records in the selected period.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-(--earist-primary)">
              Defense Success Rates by Stage
            </CardTitle>
            <CardDescription className="text-xs">
              Concluded defense outcomes across Title, Proposal, and Final Defense
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {hasDefenseConclusions ? (
              <Bar data={defenseVerdictChartData} options={baseBarOptions} />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-(--earist-body-text)">
                No concluded oral defenses recorded in the selected period.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
