"use client";

import { useMemo } from "react";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EARIST_CHART_COLORS,
  baseDoughnutOptions,
  baseLineOptions,
  horizontalBarOptions,
} from "@/lib/chartjs-registry";
import type { ComprehensiveExamAnalytics } from "@/types/analytics";

interface ComprehensiveExamTabProps {
  data: ComprehensiveExamAnalytics;
}

export function ComprehensiveExamTab({ data }: ComprehensiveExamTabProps) {
  const { summary, byProgram, historicalTrend, attemptBreakdown } = data;

  const outcomeChart = useMemo(() => {
    const items = [
      {
        label: "Passed",
        value: summary.passed,
        color: EARIST_CHART_COLORS.emeraldGreen,
      },
      {
        label: "Did Not Pass (Retake Eligible)",
        value: summary.failedRetakeEligible,
        color: EARIST_CHART_COLORS.amberWarning,
      },
      {
        label: "Dismissed (3rd Attempt)",
        value: summary.dismissedThirdAttempt,
        color: EARIST_CHART_COLORS.primaryMaroon,
      },
      {
        label: "Pending",
        value: summary.pending,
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
  }, [summary]);

  const byProgramChartData = useMemo(
    () => ({
      labels: byProgram.map((p) => p.programCode),
      datasets: [
        {
          label: "Pass Rate (%)",
          data: byProgram.map((p) => p.passRate),
          backgroundColor: EARIST_CHART_COLORS.primaryMaroon,
          borderRadius: 4,
          barPercentage: 0.6,
        },
      ],
    }),
    [byProgram],
  );

  const byProgramBarOptions = useMemo(
    () => ({
      ...horizontalBarOptions,
      scales: {
        ...horizontalBarOptions.scales,
        x: {
          ...horizontalBarOptions.scales?.x,
          beginAtZero: true,
          max: 100,
          ticks: {
            ...horizontalBarOptions.scales?.x?.ticks,
            callback: (val: string | number) => `${val}%`,
          },
        },
        y: {
          ...horizontalBarOptions.scales?.y,
          ticks: {
            ...horizontalBarOptions.scales?.y?.ticks,
            autoSkip: false,
          },
        },
      },
    }),
    [],
  );

  const byProgramChartHeight = Math.max(300, byProgram.length * 30);

  const trendChartData = useMemo(
    () => ({
      labels: historicalTrend.map((t) => t.label),
      datasets: [
        {
          label: "Total Attempts",
          data: historicalTrend.map((t) => t.attempts),
          borderColor: EARIST_CHART_COLORS.secondaryNavy,
          backgroundColor: EARIST_CHART_COLORS.secondaryNavySoft,
          fill: false,
          tension: 0.3,
        },
        {
          label: "Passed",
          data: historicalTrend.map((t) => t.passed),
          borderColor: EARIST_CHART_COLORS.emeraldGreen,
          backgroundColor: EARIST_CHART_COLORS.emeraldGreenSoft,
          fill: true,
          tension: 0.3,
        },
        {
          label: "Did Not Pass",
          data: historicalTrend.map((t) => t.failed),
          borderColor: EARIST_CHART_COLORS.primaryMaroon,
          backgroundColor: EARIST_CHART_COLORS.primaryMaroonSoft,
          fill: false,
          tension: 0.3,
        },
      ],
    }),
    [historicalTrend],
  );

  return (
    <div className="space-y-6">
      {/* Row 1: Outcome Doughnut + Pass Rate by Program */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="border-(--earist-border-gray) bg-white shadow-2xs lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-(--earist-primary)">
              Comprehensive Examination Outcomes
            </CardTitle>
            <CardDescription className="text-xs">
              Latest standing across {summary.totalExaminees} examinees ({summary.totalAttempts} recorded attempts)
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {outcomeChart.hasData ? (
              <Doughnut
                data={outcomeChart.chartData}
                options={baseDoughnutOptions}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-(--earist-body-text)">
                No Comprehensive Examination records in the selected period.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-(--earist-border-gray) bg-white shadow-2xs lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-(--earist-primary)">
              Pass Rate by Program ({byProgram.length} Active Programs)
            </CardTitle>
            <CardDescription className="text-xs">
              Percentage of evaluated examinees who passed per active graduate program
            </CardDescription>
          </CardHeader>
          <CardContent style={{ height: byProgramChartHeight }}>
            {byProgram.length > 0 ? (
              <Bar data={byProgramChartData} options={byProgramBarOptions} />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-(--earist-body-text)">
                No program-level Comprehensive Examination results yet.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Historical Trends + 3-Attempt Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="border-(--earist-border-gray) bg-white shadow-2xs lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-(--earist-primary)">
              Historical Examination Trends
            </CardTitle>
            <CardDescription className="text-xs">
              Recorded attempts and pass/fail volume over time
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {historicalTrend.length > 0 ? (
              <Line data={trendChartData} options={baseLineOptions} />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-(--earist-body-text)">
                No dated examination history available in the selected period.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-(--earist-border-gray) bg-white shadow-2xs lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-(--earist-primary)">
              Outcomes by Attempt Number
            </CardTitle>
            <CardDescription className="text-xs">
              Sequential tracking across up to three allowed attempts
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Attempt</TableHead>
                  <TableHead className="text-right text-xs">Total</TableHead>
                  <TableHead className="text-right text-xs">Passed</TableHead>
                  <TableHead className="text-right text-xs">Did Not Pass</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attemptBreakdown.map((row) => (
                  <TableRow key={row.attemptNumber}>
                    <TableCell className="text-xs font-medium text-foreground">
                      {row.label}
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      {row.total}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold text-(--earist-success)">
                      {row.passed}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold text-(--earist-primary)">
                      {row.failed}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
