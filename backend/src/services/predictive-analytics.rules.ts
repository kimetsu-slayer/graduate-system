import type {
  AggregatedPeriodRecord,
  ForecastSeriesPoint,
  ForecastingModelId,
  MetricForecastBundle,
  ModelEvaluationMetrics,
  PredictiveMetricKey,
  ProgramGrowthOutlookRow,
  ResidencyRiskLevel,
  StudentResidencyRiskRow,
  Tier1HistoricalRow,
  Tier1TermLabel,
} from "./predictive-analytics.types";
import {
  TIER1_CANONICAL_PROGRAMS,
  getTier1ProgramSpec,
} from "./predictive-analytics-baseline";
import type { AnalyticsDegreeLevel } from "./admin-analytics.rules";

const Z_95 = 1.96;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function clampMetric(value: number, isPercent: boolean): number {
  if (!Number.isFinite(value)) return 0;
  if (isPercent) return round1(Math.max(0, Math.min(100, value)));
  return round1(Math.max(0, value));
}

export function buildPeriodMeta(academicYear: string, term: Tier1TermLabel): {
  periodKey: string;
  label: string;
  sortIndex: number;
} {
  const startYear = Number(academicYear.split("-")[0]) || 2020;
  const termOrder =
    term === "1st Semester" ? 1 : term === "2nd Semester" ? 2 : 3;
  const shortTerm =
    term === "1st Semester"
      ? "1st Sem"
      : term === "2nd Semester"
        ? "2nd Sem"
        : "Annual";
  return {
    periodKey: `${academicYear}|${termOrder}`,
    label: `AY ${academicYear} · ${shortTerm}`,
    sortIndex: startYear * 10 + termOrder,
  };
}

export function buildNextForecastPeriods(
  lastAcademicYear: string,
  lastTerm: Tier1TermLabel,
  horizon: number,
): Array<{ periodKey: string; academicYear: string; term: Tier1TermLabel; label: string }> {
  const results: Array<{
    periodKey: string;
    academicYear: string;
    term: Tier1TermLabel;
    label: string;
  }> = [];

  let startYear = Number(lastAcademicYear.split("-")[0]) || 2025;
  let currentTerm: Tier1TermLabel = lastTerm;

  for (let h = 0; h < horizon; h++) {
    if (currentTerm === "Annual") {
      startYear += 1;
      currentTerm = "Annual";
    } else if (currentTerm === "1st Semester") {
      currentTerm = "2nd Semester";
    } else {
      startYear += 1;
      currentTerm = "1st Semester";
    }
    const ay = `${startYear}-${startYear + 1}`;
    const meta = buildPeriodMeta(ay, currentTerm);
    results.push({
      periodKey: meta.periodKey,
      academicYear: ay,
      term: currentTerm,
      label: meta.label,
    });
  }

  return results;
}

function sumNullable(values: Array<number | null>): number | null {
  const present = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (present.length === 0) return null;
  return present.reduce((acc, v) => acc + v, 0);
}

/**
 * Filters and aggregates Tier 1 rows into a chronologically ordered period
 * series respecting `degreeLevel` and optional canonical `programCode`.
 */
export function aggregateTier1Series(
  rows: readonly Tier1HistoricalRow[],
  filter: {
    degreeLevel?: "ALL" | AnalyticsDegreeLevel;
    programCode?: string;
  } = {},
): AggregatedPeriodRecord[] {
  const degreeLevel = filter.degreeLevel ?? "ALL";
  const programCode = filter.programCode ?? "ALL";

  const filtered = rows.filter((row) => {
    if (programCode !== "ALL") {
      return row.program.toLowerCase() === programCode.toLowerCase();
    }
    if (degreeLevel !== "ALL") {
      if (row.program === "ALL") return false;
      const spec = getTier1ProgramSpec(row.program);
      return spec?.degreeLevel === degreeLevel;
    }
    return true;
  });

  // Group by periodKey; if a period has both per-program rows and an explicit
  // "ALL" row, prefer the per-program sum when programCode === "ALL".
  const grouped = new Map<string, Tier1HistoricalRow[]>();
  for (const row of filtered) {
    const meta = buildPeriodMeta(row.academicYear, row.term);
    const list = grouped.get(meta.periodKey) ?? [];
    list.push(row);
    grouped.set(meta.periodKey, list);
  }

  const records: AggregatedPeriodRecord[] = [];
  for (const [, periodRows] of grouped.entries()) {
    const hasSpecificPrograms = periodRows.some((r) => r.program !== "ALL");
    const effectiveRows =
      programCode === "ALL" && hasSpecificPrograms
        ? periodRows.filter((r) => r.program !== "ALL")
        : periodRows;

    if (effectiveRows.length === 0) continue;

    const first = effectiveRows[0];
    const meta = buildPeriodMeta(first.academicYear, first.term);

    const entranceApplicants = sumNullable(
      effectiveRows.map((r) => r.entranceApplicants),
    );
    const entranceExaminees = sumNullable(
      effectiveRows.map((r) => r.entranceExaminees),
    );
    const entrancePassers = sumNullable(
      effectiveRows.map((r) => r.entrancePassers),
    );
    const enrolledStudents = sumNullable(
      effectiveRows.map((r) => r.enrolledStudents),
    );
    const wceTakers = sumNullable(effectiveRows.map((r) => r.wceTakers));
    const wcePassers = sumNullable(effectiveRows.map((r) => r.wcePassers));
    const completedTheses = sumNullable(
      effectiveRows.map((r) => r.completedTheses),
    );

    const entrancePassRate =
      entranceExaminees !== null &&
      entranceExaminees > 0 &&
      entrancePassers !== null
        ? round1((entrancePassers / entranceExaminees) * 100)
        : null;

    const wcePassRate =
      wceTakers !== null && wceTakers > 0 && wcePassers !== null
        ? round1((wcePassers / wceTakers) * 100)
        : null;

    const source = effectiveRows.some((r) => r.source === "LIVE_MYSQL")
      ? "LIVE_MYSQL"
      : effectiveRows.some((r) => r.source === "CUSTOM_CSV")
        ? "CUSTOM_CSV"
        : "CALIBRATED_BASELINE";

    records.push({
      periodKey: meta.periodKey,
      academicYear: first.academicYear,
      term: first.term,
      label: meta.label,
      sortIndex: meta.sortIndex,
      source,
      entranceApplicants,
      entranceExaminees,
      entrancePassers,
      entrancePassRate,
      enrolledStudents,
      wceTakers,
      wcePassers,
      wcePassRate,
      completedTheses,
    });
  }

  return records.sort((a, b) => a.sortIndex - b.sortIndex);
}

interface ModelFitResult {
  modelId: ForecastingModelId;
  modelLabel: string;
  parameters: Record<string, number>;
  fitted: number[];
  forecasts: Array<{ value: number; lower95: number; upper95: number }>;
  evaluation: ModelEvaluationMetrics;
}

function computeErrorStats(
  actuals: readonly number[],
  predictions: readonly number[],
): { mae: number; rmse: number; mape: number; rSquared: number | null } {
  const n = Math.min(actuals.length, predictions.length);
  if (n === 0) {
    return { mae: 0, rmse: 0, mape: 0, rSquared: null };
  }

  let absSum = 0;
  let sqSum = 0;
  let apeSum = 0;
  let apeCount = 0;
  const meanActual =
    actuals.slice(0, n).reduce((acc, v) => acc + v, 0) / n;
  let ssTot = 0;

  for (let i = 0; i < n; i++) {
    const err = actuals[i] - predictions[i];
    absSum += Math.abs(err);
    sqSum += err * err;
    if (Math.abs(actuals[i]) > 1e-9) {
      apeSum += Math.abs(err / actuals[i]) * 100;
      apeCount += 1;
    }
    const diffMean = actuals[i] - meanActual;
    ssTot += diffMean * diffMean;
  }

  const mae = round2(absSum / n);
  const rmse = round2(Math.sqrt(sqSum / n));
  const mape = apeCount > 0 ? round2(apeSum / apeCount) : 0;
  const rSquared =
    ssTot > 1e-9 ? round2(1 - sqSum / ssTot) : null;

  return { mae, rmse, mape, rSquared };
}

/**
 * Pure TypeScript Ordinary Least Squares Linear Regression with Trend:
 *   y(t) = intercept + slope * t
 * Includes exact OLS 95% Prediction Interval for horizon h = 1..H.
 */
function fitLinearRegressionTrend(
  values: readonly number[],
  horizon: number,
  isPercent: boolean,
): ModelFitResult {
  const n = values.length;

  const solveOls = (ys: readonly number[]) => {
    const m = ys.length;
    if (m === 0) return { intercept: 0, slope: 0 };
    if (m === 1) return { intercept: ys[0], slope: 0 };
    const xMean = (m - 1) / 2;
    const yMean = ys.reduce((acc, v) => acc + v, 0) / m;
    let sxx = 0;
    let sxy = 0;
    for (let t = 0; t < m; t++) {
      const dx = t - xMean;
      sxx += dx * dx;
      sxy += dx * (ys[t] - yMean);
    }
    const slope = sxx > 0 ? sxy / sxx : 0;
    const intercept = yMean - slope * xMean;
    return { intercept, slope, xMean, sxx };
  };

  // Walk-forward expanding-window backtest
  const minTrain = Math.min(Math.max(3, Math.floor(n * 0.4)), Math.max(1, n - 1));
  const holdoutActuals: number[] = [];
  const holdoutPreds: number[] = [];
  for (let k = minTrain; k < n; k++) {
    const { intercept, slope } = solveOls(values.slice(0, k));
    holdoutActuals.push(values[k]);
    holdoutPreds.push(clampMetric(intercept + slope * k, isPercent));
  }

  const full = solveOls(values);
  const fitted = values.map((_, t) =>
    clampMetric(full.intercept + full.slope * t, isPercent),
  );

  // Residual standard error (df = n - 2)
  let ssRes = 0;
  for (let t = 0; t < n; t++) {
    const err = values[t] - (full.intercept + full.slope * t);
    ssRes += err * err;
  }
  const stdErr = n > 2 ? Math.sqrt(ssRes / (n - 2)) : Math.sqrt(ssRes / Math.max(1, n));
  const xMean = (n - 1) / 2;
  const sxx =
    values.reduce((acc, _, t) => acc + (t - xMean) * (t - xMean), 0) || 1;

  const forecasts: Array<{ value: number; lower95: number; upper95: number }> = [];
  for (let h = 1; h <= horizon; h++) {
    const tFuture = n - 1 + h;
    const rawPoint = full.intercept + full.slope * tFuture;
    const sePred =
      stdErr * Math.sqrt(1 + 1 / Math.max(1, n) + ((tFuture - xMean) ** 2) / sxx);
    forecasts.push({
      value: clampMetric(rawPoint, isPercent),
      lower95: clampMetric(rawPoint - Z_95 * sePred, isPercent),
      upper95: clampMetric(rawPoint + Z_95 * sePred, isPercent),
    });
  }

  const stats = computeErrorStats(holdoutActuals, holdoutPreds);

  return {
    modelId: "LINEAR_REGRESSION_TREND",
    modelLabel: "Linear Regression with Trend",
    parameters: {
      intercept: round2(full.intercept),
      slopePerTerm: round2(full.slope),
    },
    fitted,
    forecasts,
    evaluation: {
      modelId: "LINEAR_REGRESSION_TREND",
      modelLabel: "Linear Regression with Trend",
      parameters: {
        intercept: round2(full.intercept),
        slopePerTerm: round2(full.slope),
      },
      sampleCount: n,
      holdoutCount: holdoutActuals.length,
      ...stats,
    },
  };
}

/**
 * Pure TypeScript Holt's Double Exponential Smoothing (level + additive trend):
 *   L_t = alpha * y_t + (1 - alpha) * (L_{t-1} + T_{t-1})
 *   T_t = beta * (L_t - L_{t-1}) + (1 - beta) * T_{t-1}
 *   y_hat(t + h) = L_t + h * T_t
 *
 * Grid-searches (alpha, beta) strictly on walk-forward expanding-window RMSE.
 */
function fitHoltDoubleExponential(
  values: readonly number[],
  horizon: number,
  isPercent: boolean,
): ModelFitResult {
  const n = values.length;
  const minTrain = Math.min(Math.max(3, Math.floor(n * 0.4)), Math.max(1, n - 1));

  const runHolt = (ys: readonly number[], alpha: number, beta: number) => {
    const m = ys.length;
    if (m === 0) return { level: 0, trend: 0, fitted: [] as number[] };
    if (m === 1) return { level: ys[0], trend: 0, fitted: [ys[0]] };

    // Initialize level & trend from first 2-3 points for stability
    let level = ys[0];
    let trend =
      m >= 3 ? ((ys[1] - ys[0]) + (ys[2] - ys[1])) / 2 : ys[1] - ys[0];
    const fitted: number[] = [ys[0]];

    for (let t = 1; t < m; t++) {
      const oneStepForecast = level + trend;
      fitted.push(oneStepForecast);
      const prevLevel = level;
      level = alpha * ys[t] + (1 - alpha) * (level + trend);
      trend = beta * (level - prevLevel) + (1 - beta) * trend;
    }

    return { level, trend, fitted };
  };

  const alphaGrid = [0.2, 0.35, 0.5, 0.65, 0.8];
  const betaGrid = [0.05, 0.15, 0.3, 0.45];

  let bestAlpha = 0.5;
  let bestBeta = 0.15;
  let bestHoldoutRmse = Number.POSITIVE_INFINITY;
  let bestHoldoutActuals: number[] = [];
  let bestHoldoutPreds: number[] = [];

  for (const alpha of alphaGrid) {
    for (const beta of betaGrid) {
      const actuals: number[] = [];
      const preds: number[] = [];
      for (let k = minTrain; k < n; k++) {
        const state = runHolt(values.slice(0, k), alpha, beta);
        actuals.push(values[k]);
        preds.push(clampMetric(state.level + state.trend, isPercent));
      }
      const { rmse } = computeErrorStats(actuals, preds);
      if (rmse < bestHoldoutRmse) {
        bestHoldoutRmse = rmse;
        bestAlpha = alpha;
        bestBeta = beta;
        bestHoldoutActuals = actuals;
        bestHoldoutPreds = preds;
      }
    }
  }

  const finalState = runHolt(values, bestAlpha, bestBeta);
  const fitted = finalState.fitted.map((v) => clampMetric(v, isPercent));

  // Compute one-step residual standard deviation (skipping t = 0 initialization)
  let ssRes = 0;
  const residualCount = Math.max(1, n - 1);
  for (let t = 1; t < n; t++) {
    const err = values[t] - finalState.fitted[t];
    ssRes += err * err;
  }
  const residualStd = Math.sqrt(ssRes / Math.max(1, residualCount - 1));

  const forecasts: Array<{ value: number; lower95: number; upper95: number }> = [];
  for (let h = 1; h <= horizon; h++) {
    const rawPoint = finalState.level + h * finalState.trend;
    // Standard multi-step uncertainty growth factor for Holt's additive trend
    const stepScale = Math.sqrt(
      1 + (h - 1) * bestAlpha * bestAlpha * (1 + h * bestBeta + (h * (2 * h - 1) * bestBeta * bestBeta) / 6),
    );
    const margin = Z_95 * residualStd * Math.max(1, stepScale);
    forecasts.push({
      value: clampMetric(rawPoint, isPercent),
      lower95: clampMetric(rawPoint - margin, isPercent),
      upper95: clampMetric(rawPoint + margin, isPercent),
    });
  }

  const stats = computeErrorStats(bestHoldoutActuals, bestHoldoutPreds);

  return {
    modelId: "HOLT_DOUBLE_EXPONENTIAL",
    modelLabel: "Holt's Double Exponential Smoothing",
    parameters: {
      alpha: bestAlpha,
      beta: bestBeta,
    },
    fitted,
    forecasts,
    evaluation: {
      modelId: "HOLT_DOUBLE_EXPONENTIAL",
      modelLabel: "Holt's Double Exponential Smoothing",
      parameters: {
        alpha: bestAlpha,
        beta: bestBeta,
      },
      sampleCount: n,
      holdoutCount: bestHoldoutActuals.length,
      ...stats,
    },
  };
}

/** Naive persistence benchmark: y_hat(t + h) = y(t). */
function fitNaivePersistence(
  values: readonly number[],
  horizon: number,
  isPercent: boolean,
): ModelFitResult {
  const n = values.length;
  const minTrain = Math.min(Math.max(3, Math.floor(n * 0.4)), Math.max(1, n - 1));
  const holdoutActuals: number[] = [];
  const holdoutPreds: number[] = [];

  for (let k = minTrain; k < n; k++) {
    holdoutActuals.push(values[k]);
    holdoutPreds.push(clampMetric(values[k - 1], isPercent));
  }

  const fitted = values.map((v, i) => (i === 0 ? v : values[i - 1]));
  let ssRes = 0;
  for (let t = 1; t < n; t++) {
    const err = values[t] - values[t - 1];
    ssRes += err * err;
  }
  const std = Math.sqrt(ssRes / Math.max(1, n - 2));
  const lastVal = n > 0 ? values[n - 1] : 0;

  const forecasts: Array<{ value: number; lower95: number; upper95: number }> = [];
  for (let h = 1; h <= horizon; h++) {
    const margin = Z_95 * std * Math.sqrt(h);
    forecasts.push({
      value: clampMetric(lastVal, isPercent),
      lower95: clampMetric(lastVal - margin, isPercent),
      upper95: clampMetric(lastVal + margin, isPercent),
    });
  }

  const stats = computeErrorStats(holdoutActuals, holdoutPreds);

  return {
    modelId: "NAIVE_PERSISTENCE",
    modelLabel: "Naive Last-Term Baseline",
    parameters: {},
    fitted,
    forecasts,
    evaluation: {
      modelId: "NAIVE_PERSISTENCE",
      modelLabel: "Naive Last-Term Baseline",
      parameters: {},
      sampleCount: n,
      holdoutCount: holdoutActuals.length,
      ...stats,
    },
  };
}

/**
 * Generates a complete forecast + walk-forward model comparison bundle for a
 * single Tier 1 metric across the aggregated historical series.
 */
export function buildMetricForecastBundle(input: {
  metricKey: PredictiveMetricKey;
  label: string;
  unit: "count" | "percent";
  periods: readonly AggregatedPeriodRecord[];
  horizon?: number;
}): MetricForecastBundle {
  const horizon = input.horizon ?? 2;
  const isPercent = input.unit === "percent";

  const validPeriods = input.periods.filter(
    (p) => p[input.metricKey] !== null && Number.isFinite(p[input.metricKey]),
  );

  const values = validPeriods.map((p) => Number(p[input.metricKey]));

  if (validPeriods.length < 3) {
    const emptyEval: ModelEvaluationMetrics = {
      modelId: "LINEAR_REGRESSION_TREND",
      modelLabel: "Linear Regression with Trend",
      parameters: {},
      sampleCount: validPeriods.length,
      holdoutCount: 0,
      mae: 0,
      rmse: 0,
      mape: 0,
      rSquared: null,
    };

    return {
      metricKey: input.metricKey,
      label: input.label,
      unit: input.unit,
      selectedModel: emptyEval,
      modelComparison: [emptyEval],
      series: validPeriods.map((p) => ({
        periodKey: p.periodKey,
        label: p.label,
        actual: Number(p[input.metricKey]),
        fitted: null,
        forecast: null,
        lower95: null,
        upper95: null,
        isForecast: false,
        source: p.source,
      })),
      lastActual: values.length > 0 ? values[values.length - 1] : null,
      lastActualLabel:
        validPeriods.length > 0
          ? validPeriods[validPeriods.length - 1].label
          : null,
      nextTermForecast: null,
      followingTermForecast: null,
      projectedChangePercent: null,
    };
  }

  const holt = fitHoltDoubleExponential(values, horizon, isPercent);
  const linear = fitLinearRegressionTrend(values, horizon, isPercent);
  const naive = fitNaivePersistence(values, horizon, isPercent);

  // Select the best statistical trend model (Holt vs Linear) by lowest walk-forward RMSE
  const winner =
    holt.evaluation.rmse <= linear.evaluation.rmse ? holt : linear;

  const lastPeriod = validPeriods[validPeriods.length - 1];
  const futurePeriods = buildNextForecastPeriods(
    lastPeriod.academicYear,
    lastPeriod.term,
    horizon,
  );

  const series: ForecastSeriesPoint[] = validPeriods.map((p, idx) => ({
    periodKey: p.periodKey,
    label: p.label,
    actual: clampMetric(Number(p[input.metricKey]), isPercent),
    fitted: winner.fitted[idx] ?? null,
    forecast: null,
    lower95: null,
    upper95: null,
    isForecast: false,
    source: p.source,
  }));

  futurePeriods.forEach((fp, idx) => {
    const fc = winner.forecasts[idx];
    series.push({
      periodKey: fp.periodKey,
      label: fp.label,
      actual: null,
      fitted: null,
      forecast: fc.value,
      lower95: fc.lower95,
      upper95: fc.upper95,
      isForecast: true,
      source: "FORECAST",
    });
  });

  const lastActual = clampMetric(values[values.length - 1], isPercent);
  const nextFc = winner.forecasts[0]
    ? {
        label: futurePeriods[0].label,
        ...winner.forecasts[0],
      }
    : null;
  const followingFc = winner.forecasts[1]
    ? {
        label: futurePeriods[1].label,
        ...winner.forecasts[1],
      }
    : null;

  const projectedChangePercent =
    nextFc !== null && lastActual > 0
      ? round1(((nextFc.value - lastActual) / lastActual) * 100)
      : null;

  return {
    metricKey: input.metricKey,
    label: input.label,
    unit: input.unit,
    selectedModel: winner.evaluation,
    modelComparison: [holt.evaluation, linear.evaluation, naive.evaluation],
    series,
    lastActual,
    lastActualLabel: lastPeriod.label,
    nextTermForecast: nextFc,
    followingTermForecast: followingFc,
    projectedChangePercent,
  };
}

/**
 * Generates Program Growth Outlook across the 16 canonical EARIST programs
 * (filtered by `degreeLevel` or `programCode` when requested).
 */
export function buildProgramGrowthOutlook(
  rows: readonly Tier1HistoricalRow[],
  filter: {
    degreeLevel?: "ALL" | AnalyticsDegreeLevel;
    programCode?: string;
  } = {},
): ProgramGrowthOutlookRow[] {
  const degreeLevel = filter.degreeLevel ?? "ALL";
  const programCode = filter.programCode ?? "ALL";

  const targetSpecs = TIER1_CANONICAL_PROGRAMS.filter((spec) => {
    if (programCode !== "ALL") {
      return spec.code.toLowerCase() === programCode.toLowerCase();
    }
    if (degreeLevel !== "ALL") {
      return spec.degreeLevel === degreeLevel;
    }
    return true;
  });

  const outlook: ProgramGrowthOutlookRow[] = [];

  for (const spec of targetSpecs) {
    const periods = aggregateTier1Series(rows, { programCode: spec.code });
    if (periods.length < 3) continue;

    const enrolledBundle = buildMetricForecastBundle({
      metricKey: "enrolledStudents",
      label: "Enrolled Students",
      unit: "count",
      periods,
      horizon: 1,
    });
    const applicantBundle = buildMetricForecastBundle({
      metricKey: "entranceApplicants",
      label: "Entrance Applicants",
      unit: "count",
      periods,
      horizon: 1,
    });
    const wcePassBundle = buildMetricForecastBundle({
      metricKey: "wcePassRate",
      label: "WCE Pass Rate",
      unit: "percent",
      periods,
      horizon: 1,
    });
    const thesisBundle = buildMetricForecastBundle({
      metricKey: "completedTheses",
      label: "Completed Theses",
      unit: "count",
      periods,
      horizon: 1,
    });

    const lastEnrolled = Math.round(enrolledBundle.lastActual ?? 0);
    const nextEnrolled = Math.round(
      enrolledBundle.nextTermForecast?.value ?? lastEnrolled,
    );
    const growthPercent =
      lastEnrolled > 0
        ? round1(((nextEnrolled - lastEnrolled) / lastEnrolled) * 100)
        : 0;

    const demandSignal: "GROWING" | "STABLE" | "MODERATING" =
      growthPercent >= 3
        ? "GROWING"
        : growthPercent <= -3
          ? "MODERATING"
          : "STABLE";

    const rawWcePassForecast =
      wcePassBundle.nextTermForecast?.value ?? wcePassBundle.lastActual ?? 95;
    // Pooled historical pass rate for this program (empirical-Bayes stabilizer
    // for small cohorts with < 15 WCE takers per term so small-count rounding
    // does not extrapolate to extreme 100% or low-80% outliers).
    const totalProgWceTakers = periods.reduce(
      (acc, p) => acc + (p.wceTakers ?? 0),
      0,
    );
    const totalProgWcePassers = periods.reduce(
      (acc, p) => acc + (p.wcePassers ?? 0),
      0,
    );
    const pooledWcePassRate =
      totalProgWceTakers > 0
        ? (totalProgWcePassers / totalProgWceTakers) * 100
        : 95;
    const avgTermTakers =
      periods.length > 0 ? totalProgWceTakers / periods.length : 0;
    const shrinkageWeight = Math.min(1, avgTermTakers / 15);
    const stabilizedWcePassRate = round1(
      Math.max(
        0,
        Math.min(
          100,
          shrinkageWeight * rawWcePassForecast +
            (1 - shrinkageWeight) * pooledWcePassRate,
        ),
      ),
    );

    outlook.push({
      programCode: spec.code,
      programName: spec.programName,
      degreeLevel: spec.degreeLevel,
      lastTermEnrolled: lastEnrolled,
      forecastNextTermEnrolled: nextEnrolled,
      enrolledGrowthPercent: growthPercent,
      lastTermApplicants: Math.round(applicantBundle.lastActual ?? 0),
      forecastNextTermApplicants: Math.round(
        applicantBundle.nextTermForecast?.value ?? 0,
      ),
      forecastWcePassRate: stabilizedWcePassRate,
      forecastCompletedTheses: Math.round(
        thesisBundle.nextTermForecast?.value ?? 0,
      ),
      demandSignal,
    });
  }

  return outlook.sort(
    (a, b) =>
      b.forecastNextTermEnrolled - a.forecastNextTermEnrolled ||
      b.enrolledGrowthPercent - a.enrolledGrowthPercent,
  );
}

export interface LiveStudentRiskInput {
  studentId: string;
  studentNumber: string;
  studentName: string;
  programCode: string;
  programName: string;
  degreeLevel: AnalyticsDegreeLevel;
  yearsElapsed: number;
  maxResidencyYears: number;
  curriculumCompletedUnits: number;
  curriculumRequiredUnits: number | null;
  wceAttempts: number;
  wcePassed: boolean;
  wceDismissed: boolean;
  currentThesisStage:
    | "NOT_STARTED"
    | "TITLE"
    | "PROPOSAL"
    | "FINAL"
    | "COMPLETED";
  redefenseCount: number;
  hasPendingBlocker: boolean;
}

/**
 * Component C — Pure Live Student Residency Pace & Delay Risk Projection.
 *
 * Uses strictly live GS-IS student records (zero synthetic student data) to
 * estimate remaining time to completion against the EARIST Maximum Residence
 * Rule (4 years Master's / 6 years Doctoral) and flag early-warning delay risk
 * BEFORE students cross the 80% overstay threshold.
 */
export function computeStudentResidencyRiskProjection(
  input: LiveStudentRiskInput,
): StudentResidencyRiskRow {
  const maxYears = Math.max(1, input.maxResidencyYears);
  const yearsElapsed = round2(Math.max(0, input.yearsElapsed));
  const percentElapsed = round1((yearsElapsed / maxYears) * 100);

  const curriculumCompletionPercent =
    input.curriculumRequiredUnits && input.curriculumRequiredUnits > 0
      ? round1(
          Math.min(
            100,
            (input.curriculumCompletedUnits / input.curriculumRequiredUnits) * 100,
          ),
        )
      : null;

  // Estimate remaining academic years based on remaining institutional milestones:
  // 1. Coursework remaining (if tracked via Curriculum Checklist)
  let courseworkRemainingYears = 0;
  if (curriculumCompletionPercent !== null && curriculumCompletionPercent < 100) {
    const remainingFraction = (100 - curriculumCompletionPercent) / 100;
    const typicalCourseworkYears = input.degreeLevel === "DOCTORAL" ? 2.5 : 1.5;
    courseworkRemainingYears = remainingFraction * typicalCourseworkYears;
  } else if (
    input.currentThesisStage === "NOT_STARTED" &&
    !input.wcePassed
  ) {
    // Coursework not encoded yet; conservative baseline estimate
    courseworkRemainingYears = Math.max(
      0.5,
      (input.degreeLevel === "DOCTORAL" ? 2.0 : 1.2) - yearsElapsed * 0.5,
    );
  }

  // 2. WCE remaining time (per EARIST Manual §7.15)
  const wceRemainingYears = input.wcePassed
    ? 0
    : input.wceAttempts >= 2
      ? 0.75
      : 0.5;

  // 3. Thesis / Dissertation stage remaining time (Title -> Proposal -> Final)
  const stageRemainingMap: Record<LiveStudentRiskInput["currentThesisStage"], number> =
    input.degreeLevel === "DOCTORAL"
      ? {
          NOT_STARTED: 2.0,
          TITLE: 1.6,
          PROPOSAL: 1.1,
          FINAL: 0.55,
          COMPLETED: 0,
        }
      : {
          NOT_STARTED: 1.4,
          TITLE: 1.1,
          PROPOSAL: 0.75,
          FINAL: 0.4,
          COMPLETED: 0,
        };

  let thesisRemainingYears = stageRemainingMap[input.currentThesisStage];

  // Re-defense buffer (reflects EARIST policy: no thesis failure, re-defenses extend residency)
  if (input.currentThesisStage !== "COMPLETED" && input.redefenseCount > 0) {
    thesisRemainingYears += Math.min(1.5, input.redefenseCount * 0.4);
  }

  // Pending workflow / adviser blocker adds ~1 term drag
  const blockerDragYears =
    input.currentThesisStage !== "COMPLETED" && input.hasPendingBlocker
      ? 0.35
      : 0;

  const estimatedRemainingYears =
    input.currentThesisStage === "COMPLETED"
      ? 0
      : round2(
          courseworkRemainingYears +
            wceRemainingYears +
            thesisRemainingYears +
            blockerDragYears,
        );

  const projectedTotalYears = round2(yearsElapsed + estimatedRemainingYears);
  const projectedOverrunYears = round2(projectedTotalYears - maxYears);

  // Transparent composite risk score (0 - 100)
  let score = 0;
  const factors: string[] = [];

  if (projectedOverrunYears > 0) {
    score += Math.min(48, 28 + Math.round(projectedOverrunYears * 18));
    factors.push(
      `Projected to exceed ${maxYears}-year MRR by ${projectedOverrunYears.toFixed(1)} yrs`,
    );
  } else if (projectedTotalYears >= maxYears * 0.88) {
    score += 22;
    factors.push(
      `Projected completion (${projectedTotalYears.toFixed(1)} yrs) leaves < 12% residency buffer`,
    );
  }

  if (percentElapsed >= 100) {
    score += 32;
    factors.push(`Currently overstaying (${yearsElapsed.toFixed(1)} / ${maxYears} yrs elapsed)`);
  } else if (percentElapsed >= 80) {
    score += 22;
    factors.push(`Approaching residency ceiling (${percentElapsed.toFixed(0)}% elapsed)`);
  } else if (percentElapsed >= 60 && input.currentThesisStage === "NOT_STARTED") {
    score += 18;
    factors.push(
      `${percentElapsed.toFixed(0)}% residency elapsed with no active Title Defense`,
    );
  }

  if (input.redefenseCount > 0) {
    score += Math.min(20, input.redefenseCount * 10);
    factors.push(
      `${input.redefenseCount} defense re-defense cycle${input.redefenseCount === 1 ? "" : "s"} extending timeline`,
    );
  }

  if (input.wceDismissed) {
    score += 35;
    factors.push("Reached 3-attempt WCE dismissal limit");
  } else if (!input.wcePassed && input.wceAttempts >= 2) {
    score += 22;
    factors.push("2 failed WCE attempts (final attempt remaining)");
  } else if (!input.wcePassed && input.wceAttempts === 1) {
    score += 10;
    factors.push("1 prior failed WCE attempt (retake required)");
  }

  if (
    curriculumCompletionPercent !== null &&
    percentElapsed >= 45 &&
    curriculumCompletionPercent < 50
  ) {
    score += 14;
    factors.push(
      `Coursework pace lagging (${curriculumCompletionPercent.toFixed(0)}% units completed at ${percentElapsed.toFixed(0)}% residency)`,
    );
  }

  if (input.hasPendingBlocker && input.currentThesisStage !== "COMPLETED") {
    score += 10;
    factors.push("Active thesis requirement or adviser assignment blocker");
  }

  if (input.currentThesisStage === "COMPLETED") {
    score = 0;
    factors.length = 0;
    factors.push("Final Defense completed");
  } else if (factors.length === 0) {
    factors.push("On track within Maximum Residence Rule");
  }

  const riskScore = Math.min(100, Math.max(0, Math.round(score)));
  const riskLevel: ResidencyRiskLevel =
    riskScore >= 55 ? "HIGH" : riskScore >= 28 ? "MODERATE" : "LOW";

  const wceStatus = input.wceDismissed
    ? "Dismissed (3rd Attempt)"
    : input.wcePassed
      ? "Passed"
      : input.wceAttempts > 0
        ? `Retake Needed (Attempt ${input.wceAttempts})`
        : "Not Yet Taken";

  const stageLabelMap: Record<LiveStudentRiskInput["currentThesisStage"], string> = {
    NOT_STARTED: "Coursework / Pre-Title",
    TITLE: "Title Defense",
    PROPOSAL: "Proposal Defense",
    FINAL: "Final Defense",
    COMPLETED: "Completed",
  };

  return {
    studentId: input.studentId,
    studentNumber: input.studentNumber,
    studentName: input.studentName,
    programCode: input.programCode,
    programName: input.programName,
    degreeLevel: input.degreeLevel,
    currentThesisStage: stageLabelMap[input.currentThesisStage],
    yearsElapsed,
    maxResidencyYears: maxYears,
    percentElapsed,
    curriculumCompletedUnits: round1(input.curriculumCompletedUnits),
    curriculumRequiredUnits: input.curriculumRequiredUnits,
    curriculumCompletionPercent,
    wceAttempts: input.wceAttempts,
    wceStatus,
    redefenseCount: input.redefenseCount,
    estimatedRemainingYears,
    projectedTotalYears,
    projectedOverrunYears,
    riskLevel,
    riskScore,
    factors,
  };
}
