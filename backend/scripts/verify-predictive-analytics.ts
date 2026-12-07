import fs from "fs";
import path from "path";
import {
  CALIBRATED_BASELINE_CSV_PATH,
  generateCalibratedTier1Baseline,
  serializeTier1Csv,
} from "../src/services/predictive-analytics-baseline";
import {
  aggregateTier1Series,
  buildMetricForecastBundle,
  buildProgramGrowthOutlook,
} from "../src/services/predictive-analytics.rules";
import type { PredictiveMetricKey } from "../src/services/predictive-analytics.types";

const EVAL_ROOT = path.resolve(
  __dirname,
  "../../docs/evaluation/predictive-analytics-dataset",
);
const RESULTS_DIR = path.join(EVAL_ROOT, "results");

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function escapeCsv(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function main() {
  // 1. Generate & persist deterministic client-calibrated Tier 1 CSV baseline
  const rows = generateCalibratedTier1Baseline();
  const baselineCsv = serializeTier1Csv(rows);

  ensureDir(path.dirname(CALIBRATED_BASELINE_CSV_PATH));
  fs.writeFileSync(CALIBRATED_BASELINE_CSV_PATH, baselineCsv, "utf-8");

  ensureDir(RESULTS_DIR);
  fs.writeFileSync(
    path.join(EVAL_ROOT, "earist-tier1-calibrated-baseline.csv"),
    baselineCsv,
    "utf-8",
  );

  // 2. Aggregate institutional 12-term time series & run walk-forward validation
  const periods = aggregateTier1Series(rows);
  const metricDefs: ReadonlyArray<{
    key: PredictiveMetricKey;
    label: string;
    unit: "count" | "percent";
  }> = [
    { key: "enrolledStudents", label: "Total Enrolled Students", unit: "count" },
    { key: "entranceApplicants", label: "Entrance Exam Applicants", unit: "count" },
    { key: "entrancePassRate", label: "Entrance Exam Pass Rate (%)", unit: "percent" },
    { key: "wceTakers", label: "Comprehensive Exam (WCE) Takers", unit: "count" },
    { key: "wcePassRate", label: "Comprehensive Exam (WCE) Pass Rate (%)", unit: "percent" },
    { key: "completedTheses", label: "Completed Theses & Dissertations", unit: "count" },
  ];

  const bundles = metricDefs.map((m) =>
    buildMetricForecastBundle({
      metricKey: m.key,
      label: m.label,
      unit: m.unit,
      periods,
      horizon: 2,
    }),
  );

  const programOutlook = buildProgramGrowthOutlook(rows);

  // 3. Export model-comparison.csv
  const modelHeaders = [
    "Metric",
    "Unit",
    "Model",
    "Selected",
    "SampleCount",
    "HoldoutPeriods",
    "MAE",
    "RMSE",
    "MAPE (%)",
    "R2",
    "NextTermLabel",
    "NextTermForecast",
    "NextTermLower95",
    "NextTermUpper95",
  ];
  const modelCsvLines = [modelHeaders.join(",")];
  for (const b of bundles) {
    for (const m of b.modelComparison) {
      const isSelected = m.modelId === b.selectedModel.modelId;
      modelCsvLines.push(
        [
          b.label,
          b.unit,
          m.modelLabel,
          isSelected ? "YES" : "NO",
          m.sampleCount,
          m.holdoutCount,
          m.mae.toFixed(2),
          m.rmse.toFixed(2),
          m.mape.toFixed(2),
          m.rSquared !== null ? m.rSquared.toFixed(2) : "",
          b.nextTermForecast?.label ?? "",
          isSelected ? (b.nextTermForecast?.value ?? "") : "",
          isSelected ? (b.nextTermForecast?.lower95 ?? "") : "",
          isSelected ? (b.nextTermForecast?.upper95 ?? "") : "",
        ]
          .map(escapeCsv)
          .join(","),
      );
    }
  }
  fs.writeFileSync(
    path.join(RESULTS_DIR, "model-comparison.csv"),
    `${modelCsvLines.join("\n")}\n`,
    "utf-8",
  );

  // 4. Export program-growth-outlook.csv
  const outlookHeaders = [
    "ProgramCode",
    "ProgramName",
    "DegreeLevel",
    "LastTermEnrolled",
    "ForecastNextTermEnrolled",
    "GrowthPercent",
    "LastTermApplicants",
    "ForecastNextTermApplicants",
    "ForecastWcePassRatePercent",
    "ForecastCompletedTheses",
    "DemandSignal",
  ];
  const outlookLines = [
    outlookHeaders.join(","),
    ...programOutlook.map((p) =>
      [
        p.programCode,
        p.programName,
        p.degreeLevel,
        p.lastTermEnrolled,
        p.forecastNextTermEnrolled,
        p.enrolledGrowthPercent.toFixed(1),
        p.lastTermApplicants,
        p.forecastNextTermApplicants,
        p.forecastWcePassRate.toFixed(1),
        p.forecastCompletedTheses,
        p.demandSignal,
      ]
        .map(escapeCsv)
        .join(","),
    ),
  ];
  fs.writeFileSync(
    path.join(RESULTS_DIR, "program-growth-outlook.csv"),
    `${outlookLines.join("\n")}\n`,
    "utf-8",
  );

  // 5. Export summary.json
  const summary = {
    generatedAt: new Date().toISOString(),
    branchNote: "demo/predictive-analytics (Demonstration Only — Not Merged to main)",
    datasetSummary: {
      academicYears: "AY 2020-2021 to AY 2025-2026",
      periodsCount: periods.length,
      programsCount: 16,
      totalRows: rows.length,
      avgEnrolledPerTerm: Number(
        (
          periods.reduce((a, p) => a + (p.enrolledStudents ?? 0), 0) /
          periods.length
        ).toFixed(1),
      ),
      avgEntranceApplicantsPerTerm: Number(
        (
          periods.reduce((a, p) => a + (p.entranceApplicants ?? 0), 0) /
          periods.length
        ).toFixed(1),
      ),
      maxWceTakersPerTerm: Math.max(...periods.map((p) => p.wceTakers ?? 0)),
      avgWcePassRatePercent: Number(
        (
          periods.reduce((a, p) => a + (p.wcePassRate ?? 0), 0) / periods.length
        ).toFixed(2),
      ),
    },
    metrics: bundles.map((b) => ({
      metricKey: b.metricKey,
      label: b.label,
      selectedModel: b.selectedModel.modelLabel,
      mae: b.selectedModel.mae,
      rmse: b.selectedModel.rmse,
      mape: b.selectedModel.mape,
      nextTermForecast: b.nextTermForecast,
      followingTermForecast: b.followingTermForecast,
    })),
  };
  fs.writeFileSync(
    path.join(RESULTS_DIR, "summary.json"),
    `${JSON.stringify(summary, null, 2)}\n`,
    "utf-8",
  );

  // 6. Generate Chapter 4 Markdown Evaluation Report
  const reportLines = [
    "# Predictive Analytics Walk-Forward Validation Report (Demo Branch)",
    "",
    "**Branch:** `demo/predictive-analytics` *(Demonstration Proof-of-Concept — Not Merged to `main`)*  ",
    "**Scope:** Predictive Analytics Integration Proposal — Option 2 (Macro Statistical Forecasting + Live Student Residency Delay Risk)  ",
    "**Dataset:** Client-Calibrated Tier 1 Institutional Baseline (`AY 2020–2021` through `AY 2025–2026`, 12 Semesters × 16 Official EARIST Programs = 192 rows)  ",
    "",
    "---",
    "",
    "## 1. Client-Calibrated Operational Parameters",
    "",
    "Because EARIST Graduate School does not currently hold an archived multi-year spreadsheet export, the Tier 1 baseline dataset (`earist-tier1-calibrated-baseline.csv`) is deterministically generated (`seed = 20261207`) using verbal operational parameters confirmed by the Graduate School Office:",
    "",
    `- **Average Enrolled Students per Semester:** ${summary.datasetSummary.avgEnrolledPerTerm} *(target: ~500 enrollees/semester)*`,
    `- **Average Entrance Exam Applicants per Term:** ${summary.datasetSummary.avgEntranceApplicantsPerTerm} *(target: 200–250 applicants/term)*`,
    `- **Maximum WCE Takers per Term:** ${summary.datasetSummary.maxWceTakersPerTerm} *(target: strictly ≤ 200 pax)*`,
    `- **Average WCE Pass Rate:** ${summary.datasetSummary.avgWcePassRatePercent}% *(target: ~95% pass / ~5% failure probability)*`,
    "- **Thesis / Dissertation Policy:** Zero permanent thesis failure (students undergo re-defense; delay impact is modeled on live GS-IS records under Component C).",
    "- **Drop-In Production Readiness:** Administrators can upload an official EARIST Tier 1 CSV anytime via `/admin/analytics` → **Predictive Analytics** → **Upload Tier 1 CSV** without code changes.",
    "",
    "---",
    "",
    "## 2. Walk-Forward Expanding-Window Backtest Results (Out-of-Sample)",
    "",
    "| Metric | Selected Model | Holdout Steps | MAE | RMSE | MAPE (%) | Next Term Forecast (95% PI) |",
    "| :--- | :--- | :---: | :---: | :---: | :---: | :--- |",
    ...bundles.map((b) => {
      const unitSuffix = b.unit === "percent" ? "%" : "";
      const fc = b.nextTermForecast
        ? `${b.nextTermForecast.label}: **${b.unit === "percent" ? b.nextTermForecast.value.toFixed(1) : Math.round(b.nextTermForecast.value)}${unitSuffix}** (${b.unit === "percent" ? b.nextTermForecast.lower95.toFixed(1) : Math.round(b.nextTermForecast.lower95)}–${b.unit === "percent" ? b.nextTermForecast.upper95.toFixed(1) : Math.round(b.nextTermForecast.upper95)}${unitSuffix})`
        : "—";
      return `| ${b.label} | ${b.selectedModel.modelLabel} | ${b.selectedModel.holdoutCount} | ${b.selectedModel.mae.toFixed(2)} | ${b.selectedModel.rmse.toFixed(2)} | ${b.selectedModel.mape.toFixed(2)}% | ${fc} |`;
    }),
    "",
    "---",
    "",
    "## 3. Model Comparison Summary (Holt vs. Linear Trend vs. Naive Baseline)",
    "",
    "| Metric | Holt's Double Exp. (MAPE / RMSE) | Linear Trend OLS (MAPE / RMSE) | Naive Persistence (MAPE / RMSE) |",
    "| :--- | :---: | :---: | :---: |",
    ...bundles.map((b) => {
      const holt = b.modelComparison.find(
        (m) => m.modelId === "HOLT_DOUBLE_EXPONENTIAL",
      )!;
      const lin = b.modelComparison.find(
        (m) => m.modelId === "LINEAR_REGRESSION_TREND",
      )!;
      const naive = b.modelComparison.find(
        (m) => m.modelId === "NAIVE_PERSISTENCE",
      )!;
      return `| ${b.label} | ${holt.mape.toFixed(2)}% / ${holt.rmse.toFixed(2)} | ${lin.mape.toFixed(2)}% / ${lin.rmse.toFixed(2)} | ${naive.mape.toFixed(2)}% / ${naive.rmse.toFixed(2)} |`;
    }),
    "",
    "---",
    "",
    "## 4. Program Growth Outlook (Next Term — Top 8 by Projected Enrollment)",
    "",
    "| Program Code | Degree Level | Last Term Enrolled | Forecast Enrolled | Growth | Forecast Applicants | Est. WCE Pass | Signal |",
    "| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |",
    ...programOutlook.slice(0, 8).map(
      (p) =>
        `| ${p.programCode} | ${p.degreeLevel === "DOCTORAL" ? "Doctoral" : "Master's"} | ${p.lastTermEnrolled} | ${p.forecastNextTermEnrolled} | ${p.enrolledGrowthPercent > 0 ? "+" : ""}${p.enrolledGrowthPercent.toFixed(1)}% | ${p.forecastNextTermApplicants} | ${p.forecastWcePassRate.toFixed(1)}% | ${p.demandSignal} |`,
    ),
    "",
    "Full CSV exports are stored in `results/model-comparison.csv`, `results/program-growth-outlook.csv`, and `results/summary.json`.",
    "",
  ];

  fs.writeFileSync(
    path.join(EVAL_ROOT, "PREDICTIVE_ANALYTICS_EVALUATION_REPORT.md"),
    reportLines.join("\n"),
    "utf-8",
  );

  console.log("Generated calibrated baseline CSV and Chapter 4 evaluation pack:");
  console.log(`  - ${CALIBRATED_BASELINE_CSV_PATH}`);
  console.log(`  - ${path.join(EVAL_ROOT, "PREDICTIVE_ANALYTICS_EVALUATION_REPORT.md")}`);
  for (const m of summary.metrics) {
    console.log(
      `  * ${m.label}: ${m.selectedModel} | MAE=${m.mae} RMSE=${m.rmse} MAPE=${m.mape}% | Next=${m.nextTermForecast?.value}`,
    );
  }
}

main();
