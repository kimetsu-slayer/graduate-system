"use client";

import { useMemo } from "react";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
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
  baseDoughnutOptions,
  baseLineOptions,
  horizontalBarOptions,
} from "@/lib/chartjs-registry";
import type { EntranceEvaluationAnalytics } from "@/types/analytics";

interface EntranceEvaluationTabProps {
  data: EntranceEvaluationAnalytics;
}

export function EntranceEvaluationTab({ data }: EntranceEvaluationTabProps) {
  const { summary, monthlyTrend, passFailBreakdown, programPerformance } = data;

  const trendChartData = useMemo(
    () => ({
      labels: monthlyTrend.map((m) => m.label),
      datasets: [
        {
          label: "Applicants",
          data: monthlyTrend.map((m) => m.applicants),
          borderColor: EARIST_CHART_COLORS.primaryMaroon,
          backgroundColor: EARIST_CHART_COLORS.primaryMaroonSoft,
          fill: true,
          tension: 0.3,
        },
        {
          label: "Examinees",
          data: monthlyTrend.map((m) => m.examinees),
          borderColor: EARIST_CHART_COLORS.secondaryNavy,
          backgroundColor: EARIST_CHART_COLORS.secondaryNavySoft,
          fill: false,
          tension: 0.3,
        },
        {
          label: "Enrolled",
          data: monthlyTrend.map((m) => m.enrolled),
          borderColor: EARIST_CHART_COLORS.emeraldGreen,
          backgroundColor: EARIST_CHART_COLORS.emeraldGreenSoft,
          fill: false,
          tension: 0.3,
        },
      ],
    }),
    [monthlyTrend],
  );

  const passFailChartData = useMemo(() => {
    const items = [
      {
        label: "Passed",
        value: passFailBreakdown.passed,
        color: EARIST_CHART_COLORS.emeraldGreen,
      },
      {
        label: "Passed (Reconsidered)",
        value: passFailBreakdown.passedReconsidered,
        color: EARIST_CHART_COLORS.cyanBlue,
      },
      {
        label: "Did Not Pass",
        value: passFailBreakdown.failed,
        color: EARIST_CHART_COLORS.primaryMaroon,
      },
      {
        label: "Pending Evaluation",
        value: passFailBreakdown.pendingEvaluation,
        color: EARIST_CHART_COLORS.accentGold,
      },
      {
        label: "Missed",
        value: passFailBreakdown.missed,
        color: EARIST_CHART_COLORS.slateNeutral,
      },
    ].filter((i) => i.value > 0);

    return {
      hasData: items.length > 0,
      chartData: {
        labels: items.map((i) => i.label),
        datasets: [
          {
            data: items.map((i) => i.value),
            backgroundColor: items.map((i) => i.color),
            borderWidth: 1,
            borderColor: "#FFFFFF",
          },
        ],
      },
    };
  }, [passFailBreakdown]);

  const scoredPrograms = useMemo(
    () =>
      programPerformance.filter(
        (p) =>
          p.avgMcqPercent !== null ||
          p.avgEssayPercent !== null ||
          p.avgTotalPercent !== null,
      ),
    [programPerformance],
  );

  const scoreComparisonData = useMemo(
    () => ({
      labels: scoredPrograms.map((p) => p.programCode),
      datasets: [
        {
          label: "Multiple-Choice Avg (%)",
          data: scoredPrograms.map((p) => p.avgMcqPercent ?? 0),
          backgroundColor: EARIST_CHART_COLORS.primaryMaroon,
          borderRadius: 4,
          barPercentage: 0.7,
        },
        {
          label: "Essay Avg (%)",
          data: scoredPrograms.map((p) => p.avgEssayPercent ?? 0),
          backgroundColor: EARIST_CHART_COLORS.secondaryNavy,
          borderRadius: 4,
          barPercentage: 0.7,
        },
        {
          label: "Overall Avg (%)",
          data: scoredPrograms.map((p) => p.avgTotalPercent ?? 0),
          backgroundColor: EARIST_CHART_COLORS.accentGold,
          borderRadius: 4,
          barPercentage: 0.7,
        },
      ],
    }),
    [scoredPrograms],
  );

  const programDistData = useMemo(
    () => ({
      labels: programPerformance.map((p) => p.programCode),
      datasets: [
        {
          label: "Applicants",
          data: programPerformance.map((p) => p.applicants),
          backgroundColor: EARIST_CHART_COLORS.primaryMaroon,
          borderRadius: 4,
          barPercentage: 0.65,
        },
        {
          label: "Passed",
          data: programPerformance.map(
            (p) => p.passed + p.passedReconsidered,
          ),
          backgroundColor: EARIST_CHART_COLORS.emeraldGreen,
          borderRadius: 4,
          barPercentage: 0.65,
        },
        {
          label: "Enrolled",
          data: programPerformance.map((p) => p.enrolled),
          backgroundColor: EARIST_CHART_COLORS.secondaryNavy,
          borderRadius: 4,
          barPercentage: 0.65,
        },
      ],
    }),
    [programPerformance],
  );

  const scorePercentBarOptions = useMemo(
    () => ({
      ...baseBarOptions,
      scales: {
        ...baseBarOptions.scales,
        y: {
          ...baseBarOptions.scales?.y,
          beginAtZero: true,
          max: 100,
          ticks: {
            ...baseBarOptions.scales?.y?.ticks,
            callback: (val: string | number) => `${val}%`,
          },
        },
      },
    }),
    [],
  );

  const programDistOptions = useMemo<ChartOptions<"bar">>(
    () => ({
      ...horizontalBarOptions,
      scales: {
        x: {
          type: "linear",
          beginAtZero: true,
          grid: { color: EARIST_CHART_COLORS.gridBorder },
          ticks: {
            precision: 0,
            color: "#4A4A5A",
          },
        },
        y: {
          type: "category",
          grid: { display: false },
          ticks: {
            autoSkip: false,
            color: "#4A4A5A",
          },
        },
      },
    }),
    [],
  );

  const programDistHeight = Math.max(320, programPerformance.length * 32);

  return (
    <div className="space-y-6">
      {/* Score & Top-Program Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-(--earist-body-text)">
              Average Entrance Exam Score
            </p>
            <p className="mt-1 text-xl font-bold text-(--earist-primary)">
              {summary.averageScorePercent !== null
                ? `${summary.averageScorePercent.toFixed(1)}%`
                : "—"}
            </p>
            <p className="mt-0.5 text-xs text-(--earist-body-text)">
              Across scored examinations with frozen maxima
            </p>
          </CardContent>
        </Card>

        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-(--earist-body-text)">
              Multiple-Choice Average
            </p>
            <p className="mt-1 text-xl font-bold text-foreground">
              {summary.averageMcqPercent !== null
                ? `${summary.averageMcqPercent.toFixed(1)}%`
                : "—"}
            </p>
            <p className="mt-0.5 text-xs text-(--earist-body-text)">
              Automated multiple-choice component
            </p>
          </CardContent>
        </Card>

        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-(--earist-body-text)">
              Essay Evaluation Average
            </p>
            <p className="mt-1 text-xl font-bold text-foreground">
              {summary.averageEssayPercent !== null
                ? `${summary.averageEssayPercent.toFixed(1)}%`
                : "—"}
            </p>
            <p className="mt-0.5 text-xs text-(--earist-body-text)">
              {summary.pendingEvaluation} pending essay evaluation
            </p>
          </CardContent>
        </Card>

        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-(--earist-body-text)">
              Highest Passing Program
            </p>
            <p className="mt-1 truncate text-base font-bold text-(--earist-primary)">
              {summary.highestPassingProgram
                ? summary.highestPassingProgram.programCode
                : "—"}
            </p>
            <p className="mt-0.5 truncate text-xs text-(--earist-body-text)">
              {summary.highestPassingProgram
                ? `${summary.highestPassingProgram.passRate.toFixed(1)}% pass rate (${summary.highestPassingProgram.scoredExaminees} scored)`
                : "No scored programs yet"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Row 1: Monthly Intake Trend + Pass/Fail Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="border-(--earist-border-gray) bg-white shadow-2xs lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-(--earist-primary)">
              Applicants &amp; Examinees Trend
            </CardTitle>
            <CardDescription className="text-xs">
              Monthly intake, examination participation, and enrollment promotion
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {monthlyTrend.length > 0 ? (
              <Line data={trendChartData} options={baseLineOptions} />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-(--earist-body-text)">
                No applicant records in the selected period.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-(--earist-border-gray) bg-white shadow-2xs lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-(--earist-primary)">
              Pass &amp; Fail Rate Breakdown
            </CardTitle>
            <CardDescription className="text-xs">
              Distribution of entrance examination outcomes
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {passFailChartData.hasData ? (
              <Doughnut
                data={passFailChartData.chartData}
                options={baseDoughnutOptions}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-(--earist-body-text)">
                No examination results recorded in the selected period.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 2: MCQ vs Essay Performance + Program-wise Applicant Distribution */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-(--earist-primary)">
              Multiple-Choice vs. Essay Performance by Program
            </CardTitle>
            <CardDescription className="text-xs">
              Dynamic percentage averages derived from each attempt&apos;s frozen scoring basis
            </CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            {scoredPrograms.length > 0 ? (
              <Bar
                data={scoreComparisonData}
                options={scorePercentBarOptions}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-(--earist-body-text)">
                No scored multiple-choice and essay averages available for the selected filters.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-(--earist-primary)">
              Program-Wise Applicant Distribution ({programPerformance.length} Active Programs)
            </CardTitle>
            <CardDescription className="text-xs">
              Applicants, passed examinees, and enrolled students per active graduate program
            </CardDescription>
          </CardHeader>
          <CardContent style={{ height: programDistHeight }}>
            {programPerformance.length > 0 ? (
              <Bar data={programDistData} options={programDistOptions} />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-(--earist-body-text)">
                No program applicant data in the selected period.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
