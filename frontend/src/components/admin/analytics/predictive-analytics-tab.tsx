"use client";

import { useMemo, useRef, useState } from "react";
import { Line } from "react-chartjs-2";
import type { ChartOptions } from "chart.js";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RotateCcw,
  TrendingUp,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EARIST_CHART_COLORS,
  baseLineOptions,
} from "@/lib/chartjs-registry";
import { apiClientBlob, apiClientRequest } from "@/lib/api.client";
import type {
  PredictiveAnalyticsPayload,
  PredictiveMetricKey,
} from "@/types/analytics";

interface PredictiveAnalyticsTabProps {
  data: PredictiveAnalyticsPayload | undefined;
  isLoading: boolean;
  isError: boolean;
  horizon: number;
  onHorizonChange: (next: number) => void;
  onDatasetChanged: () => void;
}

const METRIC_OPTIONS: ReadonlyArray<{
  key: PredictiveMetricKey;
  shortLabel: string;
}> = [
  { key: "enrolledStudents", shortLabel: "Enrolled Students" },
  { key: "entranceApplicants", shortLabel: "Entrance Applicants" },
  { key: "entrancePassRate", shortLabel: "Entrance Pass Rate (%)" },
  { key: "wceTakers", shortLabel: "WCE Takers" },
  { key: "wcePassRate", shortLabel: "WCE Pass Rate (%)" },
  { key: "completedTheses", shortLabel: "Thesis Completions" },
];

function formatValue(val: number | null | undefined, unit: "count" | "percent"): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  if (unit === "percent") return `${val.toFixed(1)}%`;
  return Math.round(val).toLocaleString();
}

function formatDelta(delta: number | null): string {
  if (delta === null || !Number.isFinite(delta)) return "—";
  const sign = delta > 0 ? "+" : "";
  return `${sign}${delta.toFixed(1)}% vs. last term`;
}

export function PredictiveAnalyticsTab({
  data,
  isLoading,
  isError,
  horizon,
  onHorizonChange,
  onDatasetChanged,
}: PredictiveAnalyticsTabProps) {
  const [selectedMetric, setSelectedMetric] =
    useState<PredictiveMetricKey>("enrolledStudents");
  const [riskBreakdownView, setRiskBreakdownView] = useState<
    "program" | "stage"
  >("program");
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [csvDraft, setCsvDraft] = useState("");
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeBundle = data?.forecasts[selectedMetric];

  const chartData = useMemo(() => {
    if (!activeBundle) return null;

    const series = activeBundle.series;
    const labels = series.map((pt) => pt.label);
    const lastHistIdx = series.reduce(
      (acc, pt, idx) => (!pt.isForecast ? idx : acc),
      -1,
    );

    const actualSeries = series.map((pt) => (pt.isForecast ? null : pt.actual));
    // Anchor forecast line & interval smoothly on the last historical actual point
    const forecastSeries = series.map((pt, idx) => {
      if (pt.isForecast) return pt.forecast;
      if (idx === lastHistIdx) return pt.actual;
      return null;
    });
    const upperBand = series.map((pt, idx) => {
      if (pt.isForecast) return pt.upper95;
      if (idx === lastHistIdx) return pt.actual;
      return null;
    });
    const lowerBand = series.map((pt, idx) => {
      if (pt.isForecast) return pt.lower95;
      if (idx === lastHistIdx) return pt.actual;
      return null;
    });

    return {
      labels,
      datasets: [
        {
          label: "95% Upper Bound",
          data: upperBand,
          borderColor: "rgba(30, 58, 138, 0.22)",
          backgroundColor: "rgba(30, 58, 138, 0.11)",
          borderWidth: 1,
          borderDash: [3, 3],
          pointRadius: 0,
          fill: "+1" as const,
          tension: 0.25,
        },
        {
          label: "95% Lower Bound",
          data: lowerBand,
          borderColor: "rgba(30, 58, 138, 0.22)",
          backgroundColor: "rgba(30, 58, 138, 0.0)",
          borderWidth: 1,
          borderDash: [3, 3],
          pointRadius: 0,
          fill: false,
          tension: 0.25,
        },
        {
          label: "Historical Actual",
          data: actualSeries,
          borderColor: EARIST_CHART_COLORS.primaryMaroon,
          backgroundColor: EARIST_CHART_COLORS.primaryMaroonSoft,
          borderWidth: 2.25,
          pointRadius: 3.5,
          pointBackgroundColor: EARIST_CHART_COLORS.primaryMaroon,
          fill: false,
          tension: 0.25,
        },
        {
          label: `Forecast (${activeBundle.selectedModel.modelLabel})`,
          data: forecastSeries,
          borderColor: EARIST_CHART_COLORS.secondaryNavy,
          backgroundColor: EARIST_CHART_COLORS.secondaryNavySoft,
          borderWidth: 2.5,
          borderDash: [6, 4],
          pointRadius: 4,
          pointBackgroundColor: EARIST_CHART_COLORS.secondaryNavy,
          fill: false,
          tension: 0.25,
        },
      ],
    };
  }, [activeBundle]);

  const chartOptions = useMemo<ChartOptions<"line">>(() => {
    const isPercent = activeBundle?.unit === "percent";
    return {
      ...baseLineOptions,
      scales: {
        ...baseLineOptions.scales,
        y: {
          ...(baseLineOptions.scales?.y ?? {}),
          beginAtZero: !isPercent,
          min: isPercent ? 50 : 0,
          max: isPercent ? 100 : undefined,
          ticks: {
            color: "#6B7280",
            font: { size: 11 },
            callback: (val) => (isPercent ? `${val}%` : `${val}`),
          },
        },
      },
    };
  }, [activeBundle?.unit]);

  const handleDownloadBaseline = async () => {
    setDownloadBusy(true);
    try {
      const { blob, filename } = await apiClientBlob(
        "/admin/analytics/predictive/baseline.csv",
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename || "EARIST_GS_Tier1_Calibrated_Baseline.csv";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success("Tier 1 historical CSV downloaded.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to download baseline CSV.",
      );
    } finally {
      setDownloadBusy(false);
    }
  };

  const handleFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Please select a .csv file.");
      return;
    }
    const text = await file.text();
    setCsvDraft(text);
    setCsvFileName(file.name);
    setImportWarnings([]);
  };

  const handleImportCsv = async () => {
    if (!csvDraft.trim()) {
      toast.error("Select a CSV file or paste Tier 1 CSV rows first.");
      return;
    }
    setImportBusy(true);
    try {
      const res = (await apiClientRequest(
        "/admin/analytics/predictive/import-csv",
        {
          method: "POST",
          body: JSON.stringify({ csvText: csvDraft }),
        },
      )) as {
        imported: {
          rowCount: number;
          distinctPeriods: number;
          distinctPrograms: number;
          warnings: string[];
        };
      };
      setImportWarnings(res.imported.warnings ?? []);
      toast.success(
        `Imported ${res.imported.rowCount} rows across ${res.imported.distinctPeriods} periods. Forecasts updated.`,
      );
      onDatasetChanged();
      if ((res.imported.warnings ?? []).length === 0) {
        setIsImportOpen(false);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to import Tier 1 CSV.",
      );
    } finally {
      setImportBusy(false);
    }
  };

  const handleResetBaseline = async () => {
    setResetBusy(true);
    try {
      await apiClientRequest("/admin/analytics/predictive/reset-baseline", {
        method: "POST",
      });
      toast.success("Reverted to Client-Calibrated Institutional Baseline.");
      onDatasetChanged();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to reset baseline.",
      );
    } finally {
      setResetBusy(false);
    }
  };

  if (isLoading) {
    return (
      <Card className="border-(--earist-border-gray) bg-white">
        <CardContent className="p-8 text-center text-xs text-(--earist-body-text)">
          Computing statistical time-series forecasts and live student residency risk...
        </CardContent>
      </Card>
    );
  }

  if (isError || !data || !activeBundle) {
    return (
      <Card className="border-(--earist-border-gray) bg-white">
        <CardContent className="p-6 text-center text-xs text-red-600">
          Unable to compute predictive analytics for the current selection.
        </CardContent>
      </Card>
    );
  }

  const { forecasts, programOutlook, residencyRisk, meta } = data;
  const isCustomCsv = meta.datasetMode === "CUSTOM_CSV";

  return (
    <div className="space-y-6">
      {/* Institutional Dataset Status Bar & Tier 1 CSV Controls */}
      <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={
                  isCustomCsv
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-slate-300 bg-slate-50 text-(--earist-dark-text)"
                }
              >
                {meta.datasetLabel}
              </Badge>
              <span className="text-[11px] font-medium text-(--earist-muted-text)">
                {meta.historicalPeriodsCount} semesters ·{" "}
                {meta.totalBaselineRows} program records · Horizon: Next{" "}
                {meta.forecastHorizonTerms} term
                {meta.forecastHorizonTerms === 1 ? "" : "s"}
                {meta.liveMergedPeriodsCount > 0
                  ? ` · +${meta.liveMergedPeriodsCount} live term merged`
                  : ""}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-(--earist-body-text)">
              {meta.datasetNotice}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={downloadBusy}
              onClick={() => void handleDownloadBaseline()}
              className="h-8 gap-1.5 bg-white text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              {downloadBusy ? "Exporting..." : "Download CSV"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setImportWarnings([]);
                setIsImportOpen(true);
              }}
              className="h-8 gap-1.5 border-(--earist-primary)/40 bg-white text-xs text-(--earist-primary) hover:bg-(--earist-primary)/5"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Historical CSV
            </Button>
            {isCustomCsv && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={resetBusy}
                onClick={() => void handleResetBaseline()}
                className="h-8 gap-1.5 bg-white text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {resetBusy ? "Resetting..." : "Reset Baseline"}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 4 Next-Term Forecast Outlook KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            title: "Projected Enrolled Students",
            bundle: forecasts.enrolledStudents,
            subExtra: forecasts.enrolledStudents.nextTermForecast
              ? `95% PI: ${Math.round(forecasts.enrolledStudents.nextTermForecast.lower95)}–${Math.round(forecasts.enrolledStudents.nextTermForecast.upper95)}`
              : "Insufficient series",
          },
          {
            title: "Projected Entrance Applicants",
            bundle: forecasts.entranceApplicants,
            subExtra: forecasts.entranceApplicants.nextTermForecast
              ? `95% PI: ${Math.round(forecasts.entranceApplicants.nextTermForecast.lower95)}–${Math.round(forecasts.entranceApplicants.nextTermForecast.upper95)}`
              : "Insufficient series",
          },
          {
            title: "Projected WCE Pass Rate",
            bundle: forecasts.wcePassRate,
            subExtra: forecasts.wceTakers.nextTermForecast
              ? `Est. ${Math.round(forecasts.wceTakers.nextTermForecast.value)} WCE takers`
              : "Insufficient series",
          },
          {
            title: "Projected Thesis Completions",
            bundle: forecasts.completedTheses,
            subExtra: forecasts.completedTheses.nextTermForecast
              ? `95% PI: ${Math.round(forecasts.completedTheses.nextTermForecast.lower95)}–${Math.round(forecasts.completedTheses.nextTermForecast.upper95)}`
              : "Insufficient series",
          },
        ].map((card) => (
          <Card
            key={card.title}
            className="border-(--earist-border-gray) bg-white shadow-2xs"
          >
            <CardContent className="space-y-1.5 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-(--earist-muted-text)">
                  {card.title}
                </p>
                <Badge
                  variant="outline"
                  title="Estimated backtest accuracy computed as 100% minus Mean Absolute Percentage Error (MAPE). Under 10% MAPE indicates highly accurate forecasting."
                  className="border-emerald-200 bg-emerald-50/70 px-1.5 py-0 text-[10px] font-medium text-emerald-800"
                >
                  {Math.max(0, 100 - card.bundle.selectedModel.mape).toFixed(1)}%
                  {" "}Acc · MAPE {card.bundle.selectedModel.mape.toFixed(1)}%
                </Badge>
              </div>
              <p className="text-2xl font-bold tracking-tight text-(--earist-dark-text)">
                {formatValue(
                  card.bundle.nextTermForecast?.value,
                  card.bundle.unit,
                )}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-(--earist-muted-text)">
                <span>{card.bundle.nextTermForecast?.label ?? "Next Term"}</span>
                <span className="font-medium text-(--earist-secondary)">
                  {formatDelta(card.bundle.projectedChangePercent)}
                </span>
              </div>
              <p className="text-[11px] text-(--earist-muted-text)">
                {card.subExtra}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Main Forecast Chart + Walk-Forward Model Validation */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="border-(--earist-border-gray) bg-white shadow-2xs xl:col-span-2">
          <CardHeader className="space-y-3 pb-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-(--earist-dark-text)">
                  <TrendingUp className="h-4 w-4 text-(--earist-primary)" />
                  {activeBundle.label} — Historical Trend &amp; Forecast
                </CardTitle>
                <CardDescription className="text-xs">
                  Selected model:{" "}
                  <strong className="text-(--earist-dark-text)">
                    {activeBundle.selectedModel.modelLabel}
                  </strong>{" "}
                  · Solid maroon = historical actual · Dashed navy = point
                  forecast · Shaded band = 95% prediction interval
                </CardDescription>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-(--earist-border-gray) bg-(--earist-light-gray)/60 p-0.5 shrink-0">
                {[1, 2, 4].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onHorizonChange(h)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      horizon === h
                        ? "bg-(--earist-primary) text-white"
                        : "text-(--earist-body-text) hover:bg-white"
                    }`}
                  >
                    +{h} {h === 1 ? "Term" : "Terms"}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {METRIC_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSelectedMetric(opt.key)}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    selectedMetric === opt.key
                      ? "border-(--earist-primary) bg-(--earist-primary)/10 text-(--earist-primary)"
                      : "border-(--earist-border-gray) bg-white text-(--earist-body-text) hover:bg-(--earist-light-gray)"
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent>
            <div className="h-72 w-full">
              {chartData ? (
                <Line data={chartData} options={chartOptions} />
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Walk-Forward Model Validation Card */}
        <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-(--earist-dark-text)">
              Walk-Forward Backtest Validation
            </CardTitle>
            <CardDescription className="text-xs">
              Out-of-sample expanding-window accuracy on{" "}
              <strong>{activeBundle.selectedModel.holdoutCount}</strong> holdout
              periods ({activeBundle.label}). Lowest RMSE wins.
              <span className="mt-1 block text-[11px] text-(--earist-muted-text)">
                <strong>MAE</strong> = avg. unit error · <strong>RMSE</strong> =
                penalizes large errors · <strong>MAPE</strong> = Mean Absolute
                Percentage Error (&lt;10% = highly accurate).
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              {activeBundle.modelComparison.map((m) => {
                const isWinner =
                  m.modelId === activeBundle.selectedModel.modelId;
                const isBenchmark = m.modelId === "NAIVE_PERSISTENCE";
                return (
                  <div
                    key={m.modelId}
                    className={`rounded-lg border p-3 ${
                      isWinner
                        ? "border-emerald-300 bg-emerald-50/50"
                        : isBenchmark
                          ? "border-dashed border-slate-300 bg-slate-50/60"
                          : "border-(--earist-border-gray) bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-(--earist-dark-text)">
                        {m.modelLabel}
                      </span>
                      {isWinner ? (
                        <Badge className="bg-emerald-700 text-[10px] text-white hover:bg-emerald-700">
                          Auto-Selected (Best Fit)
                        </Badge>
                      ) : isBenchmark ? (
                        <Badge
                          variant="outline"
                          className="border-slate-300 bg-white text-[10px] text-slate-600"
                        >
                          Benchmark Only
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-slate-200 bg-slate-50 text-[10px] text-slate-700"
                        >
                          Candidate Model
                        </Badge>
                      )}
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded bg-white/80 px-2 py-1 border border-slate-100">
                        <p className="text-[10px] text-(--earist-muted-text)">
                          MAE
                        </p>
                        <p className="text-xs font-bold text-(--earist-dark-text)">
                          {m.mae.toFixed(2)}
                        </p>
                      </div>
                      <div className="rounded bg-white/80 px-2 py-1 border border-slate-100">
                        <p className="text-[10px] text-(--earist-muted-text)">
                          RMSE
                        </p>
                        <p className="text-xs font-bold text-(--earist-dark-text)">
                          {m.rmse.toFixed(2)}
                        </p>
                      </div>
                      <div className="rounded bg-white/80 px-2 py-1 border border-slate-100">
                        <p className="text-[10px] text-(--earist-muted-text)">
                          MAPE
                        </p>
                        <p className="text-xs font-bold text-(--earist-dark-text)">
                          {m.mape.toFixed(2)}%
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {activeBundle.nextTermForecast && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1">
                <p className="font-semibold text-(--earist-dark-text)">
                  Forecast Summary
                </p>
                <p className="text-(--earist-body-text)">
                  <strong>{activeBundle.nextTermForecast.label}:</strong>{" "}
                  {formatValue(
                    activeBundle.nextTermForecast.value,
                    activeBundle.unit,
                  )}{" "}
                  (95% PI:{" "}
                  {formatValue(
                    activeBundle.nextTermForecast.lower95,
                    activeBundle.unit,
                  )}{" "}
                  –{" "}
                  {formatValue(
                    activeBundle.nextTermForecast.upper95,
                    activeBundle.unit,
                  )}
                  )
                </p>
                {activeBundle.followingTermForecast && (
                  <p className="text-(--earist-body-text)">
                    <strong>{activeBundle.followingTermForecast.label}:</strong>{" "}
                    {formatValue(
                      activeBundle.followingTermForecast.value,
                      activeBundle.unit,
                    )}{" "}
                    (95% PI:{" "}
                    {formatValue(
                      activeBundle.followingTermForecast.lower95,
                      activeBundle.unit,
                    )}{" "}
                    –{" "}
                    {formatValue(
                      activeBundle.followingTermForecast.upper95,
                      activeBundle.unit,
                    )}
                    )
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Program Growth Outlook Table (16 Official Programs) */}
      <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-(--earist-dark-text)">
            Program Growth Outlook (Next-Term Forecast)
          </CardTitle>
          <CardDescription className="text-xs">
            Per-program enrollment, entrance applicant demand, WCE pass-rate,
            and thesis completion projections across the active filter scope.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-(--earist-border-gray) bg-(--earist-light-gray)/60 text-[11px] font-semibold uppercase tracking-wide text-(--earist-muted-text)">
                  <th className="px-3 py-2.5">Program</th>
                  <th className="px-3 py-2.5">Level</th>
                  <th className="px-3 py-2.5 text-right">Last Term Enrolled</th>
                  <th className="px-3 py-2.5 text-right">Forecast Enrolled</th>
                  <th className="px-3 py-2.5 text-right">Growth</th>
                  <th className="px-3 py-2.5 text-right">Forecast Applicants</th>
                  <th className="px-3 py-2.5 text-right">Est. WCE Pass</th>
                  <th className="px-3 py-2.5 text-right">Est. Completions</th>
                  <th className="px-3 py-2.5 text-center">Signal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--earist-border-gray)">
                {programOutlook.map((row) => (
                  <tr key={row.programCode} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2">
                      <p className="font-semibold text-(--earist-dark-text)">
                        {row.programCode}
                      </p>
                      <p className="max-w-xs truncate text-[11px] text-(--earist-muted-text)">
                        {row.programName}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-(--earist-body-text)">
                      {row.degreeLevel === "DOCTORAL" ? "Doctoral" : "Master's"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {row.lastTermEnrolled}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-(--earist-dark-text)">
                      {row.forecastNextTermEnrolled}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-mono font-medium ${
                        row.enrolledGrowthPercent >= 3
                          ? "text-emerald-700"
                          : row.enrolledGrowthPercent <= -3
                            ? "text-amber-700"
                            : "text-(--earist-body-text)"
                      }`}
                    >
                      {row.enrolledGrowthPercent > 0 ? "+" : ""}
                      {row.enrolledGrowthPercent.toFixed(1)}%
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {row.forecastNextTermApplicants}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {row.forecastWcePassRate.toFixed(1)}%
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {row.forecastCompletedTheses}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <Badge
                        variant="outline"
                        className={
                          row.demandSignal === "GROWING"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : row.demandSignal === "MODERATING"
                              ? "border-amber-200 bg-amber-50 text-amber-800"
                              : "border-slate-200 bg-slate-50 text-slate-700"
                        }
                      >
                        {row.demandSignal === "GROWING"
                          ? "Growing"
                          : row.demandSignal === "MODERATING"
                            ? "Moderating"
                            : "Stable"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Component C: Aggregate Residency Pace & Delay Risk Projection (Numbers Only — RA 10173 Privacy-Safe) */}
      <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-sm font-semibold text-(--earist-dark-text)">
                  Residency Pace &amp; Delay Risk Projection (Aggregate Summary)
                </CardTitle>
                <Badge
                  variant="outline"
                  className="border-emerald-200 bg-emerald-50 text-[10px] text-emerald-800"
                >
                  <CheckCircle2 className="mr-1 h-3 w-3" />
                  Live MySQL Counts · Aggregate Only (RA 10173)
                </Badge>
              </div>
              <CardDescription className="mt-1 text-xs">
                Projects aggregate residency delay risk against EARIST Maximum
                Residence Rule limits (4 yrs Master&apos;s / 6 yrs Doctoral)
                using live elapsed residency, coursework completion, WCE
                attempts, and thesis re-defense cycles — displaying aggregate
                program and stage counts only (zero personal names).
              </CardDescription>
            </div>
          </div>

          {/* Risk Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-lg border border-(--earist-border-gray) bg-slate-50/70 p-2.5">
              <p className="text-[10px] font-semibold uppercase text-(--earist-muted-text)">
                Active Evaluated
              </p>
              <p className="text-lg font-bold text-(--earist-dark-text)">
                {residencyRisk.totalActiveStudentsEvaluated}
              </p>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50/60 p-2.5">
              <p className="text-[10px] font-semibold uppercase text-red-700">
                High Risk
              </p>
              <p className="text-lg font-bold text-red-800">
                {residencyRisk.highRiskCount}
              </p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
              <p className="text-[10px] font-semibold uppercase text-amber-800">
                Moderate Risk
              </p>
              <p className="text-lg font-bold text-amber-900">
                {residencyRisk.moderateRiskCount}
              </p>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5">
              <p className="text-[10px] font-semibold uppercase text-emerald-800">
                Low Risk
              </p>
              <p className="text-lg font-bold text-emerald-900">
                {residencyRisk.lowRiskCount}
              </p>
            </div>
            <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-2.5">
              <p className="text-[10px] font-semibold uppercase text-blue-800">
                Early Warning (&lt;80% MRR)
              </p>
              <p className="text-lg font-bold text-blue-900">
                {residencyRisk.earlyWarningCount}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRiskBreakdownView("program")}
              className={`rounded-md border px-3 py-1 text-[11px] font-medium transition-colors ${
                riskBreakdownView === "program"
                  ? "border-(--earist-primary) bg-(--earist-primary)/10 text-(--earist-primary)"
                  : "border-(--earist-border-gray) bg-white text-(--earist-body-text) hover:bg-(--earist-light-gray)"
              }`}
            >
              Breakdown by Program ({residencyRisk.byProgram.length})
            </button>
            <button
              type="button"
              onClick={() => setRiskBreakdownView("stage")}
              className={`rounded-md border px-3 py-1 text-[11px] font-medium transition-colors ${
                riskBreakdownView === "stage"
                  ? "border-(--earist-primary) bg-(--earist-primary)/10 text-(--earist-primary)"
                  : "border-(--earist-border-gray) bg-white text-(--earist-body-text) hover:bg-(--earist-light-gray)"
              }`}
            >
              Breakdown by Research Stage ({residencyRisk.byStage.length})
            </button>
          </div>
        </CardHeader>

        <CardContent>
          {residencyRisk.totalActiveStudentsEvaluated === 0 ? (
            <p className="py-8 text-center text-xs text-(--earist-muted-text)">
              No active enrolled students found in the selected filter scope.
            </p>
          ) : riskBreakdownView === "program" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-(--earist-border-gray) bg-(--earist-light-gray)/60 text-[11px] font-semibold uppercase tracking-wide text-(--earist-muted-text)">
                    <th className="px-3 py-2.5">Program</th>
                    <th className="px-3 py-2.5 text-right">Evaluated</th>
                    <th className="px-3 py-2.5 text-right">High Risk</th>
                    <th className="px-3 py-2.5 text-right">Moderate</th>
                    <th className="px-3 py-2.5 text-right">Low Risk</th>
                    <th className="px-3 py-2.5 text-right">Early Warning</th>
                    <th className="px-3 py-2.5 text-right">Avg Projected / MRR</th>
                    <th className="px-3 py-2.5 text-right">Avg Score</th>
                    <th className="px-3 py-2.5">Primary Institutional Drivers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-(--earist-border-gray)">
                  {residencyRisk.byProgram.map((row) => (
                    <tr key={row.programCode} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-(--earist-dark-text)">
                          {row.programCode}
                        </p>
                        <p className="max-w-xs truncate text-[11px] text-(--earist-muted-text)">
                          {row.programName}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold">
                        {row.evaluatedCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-red-700">
                        {row.highRiskCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-amber-800">
                        {row.moderateRiskCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-emerald-700">
                        {row.lowRiskCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-blue-800">
                        {row.earlyWarningCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {row.avgProjectedTotalYears.toFixed(1)} /{" "}
                        {row.maxResidencyYears} yrs
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {row.avgRiskScore.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-(--earist-body-text)">
                        {row.topRiskDrivers.join(" · ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-(--earist-border-gray) bg-(--earist-light-gray)/60 text-[11px] font-semibold uppercase tracking-wide text-(--earist-muted-text)">
                    <th className="px-3 py-2.5">Research / Academic Stage</th>
                    <th className="px-3 py-2.5 text-right">Evaluated</th>
                    <th className="px-3 py-2.5 text-right">High Risk</th>
                    <th className="px-3 py-2.5 text-right">Moderate</th>
                    <th className="px-3 py-2.5 text-right">Low Risk</th>
                    <th className="px-3 py-2.5 text-right">Early Warning</th>
                    <th className="px-3 py-2.5 text-right">Avg Elapsed</th>
                    <th className="px-3 py-2.5 text-right">Avg Projected Total</th>
                    <th className="px-3 py-2.5 text-right">Avg Risk Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-(--earist-border-gray)">
                  {residencyRisk.byStage.map((row) => (
                    <tr key={row.stage} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-semibold text-(--earist-dark-text)">
                        {row.stage}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold">
                        {row.evaluatedCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-red-700">
                        {row.highRiskCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-amber-800">
                        {row.moderateRiskCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-emerald-700">
                        {row.lowRiskCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-blue-800">
                        {row.earlyWarningCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {row.avgYearsElapsed.toFixed(1)} yrs
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {row.avgProjectedTotalYears.toFixed(1)} yrs
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {row.avgRiskScore.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tier 1 CSV Upload Dialog */}
      <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base">
              Upload Tier 1 Historical Summary CSV
            </DialogTitle>
            <DialogDescription className="text-xs">
              Replace the demonstration baseline with official multi-year EARIST
              Graduate School aggregate summary rows (zero personal student data
              required). Required columns:{" "}
              <code>academic_year, term, program</code> plus optional metric
              columns (leave unavailable cells blank, never enter 0).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleFileSelected(e)}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 gap-1.5 text-xs"
              >
                <Upload className="h-3.5 w-3.5" />
                Choose .csv File
              </Button>
              {csvFileName && (
                <span className="text-xs text-(--earist-body-text)">
                  Selected: <strong>{csvFileName}</strong>
                </span>
              )}
            </div>

            <textarea
              value={csvDraft}
              onChange={(e) => setCsvDraft(e.target.value)}
              rows={8}
              placeholder="academic_year,term,program,entrance_applicants,entrance_examinees,entrance_passers,enrolled_students,wce_takers,wce_passers,completed_theses"
              className="w-full rounded-md border border-(--earist-border-gray) p-2.5 font-mono text-[11px] text-(--earist-dark-text) focus:border-(--earist-primary) focus:outline-none"
            />

            {importWarnings.length > 0 && (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                <p className="mb-1 flex items-center gap-1 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Import Warnings ({importWarnings.length})
                </p>
                <ul className="max-h-24 list-disc space-y-0.5 overflow-y-auto pl-4">
                  {importWarnings.slice(0, 8).map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsImportOpen(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={importBusy || !csvDraft.trim()}
              onClick={() => void handleImportCsv()}
              className="bg-(--earist-primary) text-xs text-white hover:bg-(--earist-primary)/90"
            >
              {importBusy ? "Validating & Recomputing..." : "Import & Recompute Forecasts"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
