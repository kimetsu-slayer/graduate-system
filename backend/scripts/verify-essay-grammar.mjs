#!/usr/bin/env node
/**
 * EARIST GS-IS — Objective 1 (Essay Grammar Analysis):
 * Stratified Empirical Evaluation & Benchmark Verification Suite
 * (`backend/scripts/verify-essay-grammar.mjs`)
 *
 * Evaluates the Entrance Examination Essay Grammar & Writing Analysis engine
 * across 20 stratified graduate admission essays (`EG-01` through `EG-05`):
 *   - EG-01: Clean Academic Essays (4 essays, 0 errors — Specificity / FPR)
 *   - EG-02: Grammar & Morphosyntactic Errors (4 essays)
 *   - EG-03: Spelling & Typographical Errors (4 essays)
 *   - EG-04: Punctuation & Mechanics Errors (4 essays)
 *   - EG-05: Mixed Multi-Error & Academic Style Essays (4 essays)
 *
 * Usage:
 *   node backend/scripts/verify-essay-grammar.mjs                # deterministic local baseline
 *   node backend/scripts/verify-essay-grammar.mjs --mode=hybrid  # live Hybrid LLM + deterministic
 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const DATASET_DIR = path.join(
  REPO_ROOT,
  "docs",
  "evaluation",
  "essay-grammar-dataset",
);
const DATASET_PATH = path.join(DATASET_DIR, "dataset.json");

const modeArg = process.argv.find((arg) => arg.startsWith("--mode="));
const requestedMode =
  modeArg && modeArg.split("=")[1] === "hybrid" ? "hybrid" : "local";

if (requestedMode === "hybrid") {
  const dotenv = require("dotenv");
  dotenv.config({ path: path.resolve(__dirname, "..", ".env") });
}

const {
  analyzeEssayTextHybrid,
} = require("../dist/services/essay-grammar-analysis.service.js");

const VENDOR_LEAK_REGEX =
  /\b(?:deepseek|openai|chatgpt|gpt-4|gpt-3|gemini|claude|anthropic|large language model)\b/i;
const SCORE_LEAK_REGEX =
  /\b(?:recommend(?:ed)?\s+(?:score|grade|rating)|suggested\s+score|score\s+of\s+\d|deserves?\s+(?:a\s+)?\d|\d+\s*(?:out\s+of|\/)\s*\d+\s*points?|should\s+(?:pass|fail))\b/i;

function csvEscape(value) {
  const str = value == null ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h])).join(","));
  }
  return lines.join("\n") + "\n";
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function pct(num, den) {
  if (den === 0) return 0;
  return round2((num / den) * 100);
}

/**
 * Matches predicted issues against ground-truth expected issues using verbatim
 * originalText (or substring containment for contextual LLM spans).
 */
function evaluateEssayIssues(expectedIssues, predictedIssues) {
  const usedPred = new Set();
  let tp = 0;
  let categoryMatches = 0;
  let suggestionMatches = 0;
  const perCategory = {
    GRAMMAR: { expected: 0, tp: 0, fp: 0, fn: 0 },
    SPELLING: { expected: 0, tp: 0, fp: 0, fn: 0 },
    PUNCTUATION: { expected: 0, tp: 0, fp: 0, fn: 0 },
    STYLE: { expected: 0, tp: 0, fp: 0, fn: 0 },
  };

  for (const exp of expectedIssues) {
    perCategory[exp.category].expected++;

    // Pass 1: exact originalText + category match
    let matchIdx = predictedIssues.findIndex(
      (pred, idx) =>
        !usedPred.has(idx) &&
        pred.category === exp.category &&
        pred.originalText === exp.originalText,
    );

    // Pass 2: exact originalText regardless of category
    if (matchIdx === -1) {
      matchIdx = predictedIssues.findIndex(
        (pred, idx) =>
          !usedPred.has(idx) && pred.originalText === exp.originalText,
      );
    }

    // Pass 3: overlapping textual containment (useful for LLM multi-word spans)
    if (matchIdx === -1) {
      const expLower = exp.originalText.trim().toLowerCase();
      if (expLower.length >= 2) {
        matchIdx = predictedIssues.findIndex((pred, idx) => {
          if (usedPred.has(idx)) return false;
          const predLower = pred.originalText.trim().toLowerCase();
          return (
            predLower.length >= 2 &&
            (predLower.includes(expLower) || expLower.includes(predLower))
          );
        });
      }
    }

    if (matchIdx !== -1) {
      usedPred.add(matchIdx);
      const matched = predictedIssues[matchIdx];
      tp++;
      perCategory[exp.category].tp++;
      if (matched.category === exp.category) {
        categoryMatches++;
      }
      if (
        matched.suggestion.trim().toLowerCase() ===
          exp.expectedSuggestion.trim().toLowerCase() ||
        matched.suggestion
          .trim()
          .toLowerCase()
          .includes(exp.expectedSuggestion.trim().toLowerCase())
      ) {
        suggestionMatches++;
      }
    } else {
      perCategory[exp.category].fn++;
    }
  }

  let fp = 0;
  predictedIssues.forEach((pred, idx) => {
    if (!usedPred.has(idx)) {
      fp++;
      if (perCategory[pred.category]) {
        perCategory[pred.category].fp++;
      }
    }
  });

  const fn = expectedIssues.length - tp;
  return { tp, fp, fn, categoryMatches, suggestionMatches, perCategory };
}

function checkSpanIntegrity(responseText, issues) {
  let validOffsets = true;
  let nonOverlapping = true;
  const sorted = [...issues].sort((a, b) => a.offset - b.offset);

  for (let i = 0; i < sorted.length; i++) {
    const issue = sorted[i];
    if (
      issue.offset < 0 ||
      issue.length <= 0 ||
      issue.offset + issue.length > responseText.length ||
      responseText.slice(issue.offset, issue.offset + issue.length) !==
        issue.originalText
    ) {
      validOffsets = false;
    }
    if (i > 0) {
      const prev = sorted[i - 1];
      if (issue.offset < prev.offset + prev.length) {
        nonOverlapping = false;
      }
    }
  }
  return { validOffsets, nonOverlapping };
}

async function main() {
  if (!fs.existsSync(DATASET_PATH)) {
    throw new Error(`Dataset not found at ${DATASET_PATH}`);
  }
  const dataset = JSON.parse(await fsp.readFile(DATASET_PATH, "utf8"));
  const resultsDir =
    requestedMode === "hybrid"
      ? path.join(DATASET_DIR, "results-hybrid")
      : path.join(DATASET_DIR, "results");
  await fsp.mkdir(resultsDir, { recursive: true });

  console.log(
    `\n=== EARIST GS-IS Essay Grammar Evaluation Suite (mode=${requestedMode}) ===\n`,
  );

  const perEssayRows = [];
  const conditionAgg = new Map();
  const categoryAgg = {
    GRAMMAR: { expected: 0, tp: 0, fp: 0, fn: 0 },
    SPELLING: { expected: 0, tp: 0, fp: 0, fn: 0 },
    PUNCTUATION: { expected: 0, tp: 0, fp: 0, fn: 0 },
    STYLE: { expected: 0, tp: 0, fp: 0, fn: 0 },
  };

  let totalTp = 0;
  let totalFp = 0;
  let totalFn = 0;
  let totalExpected = 0;
  let totalCategoryMatches = 0;
  let totalSuggestionMatches = 0;
  let totalCleanEssays = 0;
  let cleanEssaysCorrect = 0;
  let essayLevelCorrect = 0;
  let totalLatencyMs = 0;
  let llmRunsCount = 0;

  let allOffsetsValid = true;
  let allNonOverlapping = true;
  let zeroScoreLeaks = true;
  let zeroVendorLeaks = true;
  let allMetricsConsistent = true;

  for (const item of dataset.essays) {
    const start = performance.now();
    const analysis = await analyzeEssayTextHybrid({
      applicationId: item.id,
      questionText: item.prompt,
      responseText: item.responseText,
      responseState: "SUBMITTED",
      mode: requestedMode,
    });
    const elapsedMs = round2(performance.now() - start);
    totalLatencyMs += elapsedMs;
    if (analysis.mode === "llm") llmRunsCount++;

    const evalRes = evaluateEssayIssues(item.expectedIssues, analysis.issues);
    const { validOffsets, nonOverlapping } = checkSpanIntegrity(
      item.responseText,
      analysis.issues,
    );
    if (!validOffsets) allOffsetsValid = false;
    if (!nonOverlapping) allNonOverlapping = false;

    const insightText = `${analysis.insight.grammarSummary} ${analysis.insight.coherenceAndRelevance}`;
    if (SCORE_LEAK_REGEX.test(insightText)) zeroScoreLeaks = false;
    if (
      VENDOR_LEAK_REGEX.test(insightText) ||
      /\*\*|##|```/.test(insightText)
    ) {
      zeroVendorLeaks = false;
    }

    const catSum =
      analysis.metrics.categoryCounts.GRAMMAR +
      analysis.metrics.categoryCounts.SPELLING +
      analysis.metrics.categoryCounts.PUNCTUATION +
      analysis.metrics.categoryCounts.STYLE;
    if (
      analysis.metrics.issueCount !== analysis.issues.length ||
      catSum !== analysis.issues.length ||
      analysis.metrics.wordCount <= 0
    ) {
      allMetricsConsistent = false;
    }

    totalTp += evalRes.tp;
    totalFp += evalRes.fp;
    totalFn += evalRes.fn;
    totalExpected += item.expectedIssues.length;
    totalCategoryMatches += evalRes.categoryMatches;
    totalSuggestionMatches += evalRes.suggestionMatches;

    const predictedClean = analysis.issues.length === 0;
    if (item.expectedClean) {
      totalCleanEssays++;
      if (predictedClean) cleanEssaysCorrect++;
    }
    if (predictedClean === item.expectedClean) {
      essayLevelCorrect++;
    }

    for (const cat of Object.keys(categoryAgg)) {
      categoryAgg[cat].expected += evalRes.perCategory[cat].expected;
      categoryAgg[cat].tp += evalRes.perCategory[cat].tp;
      categoryAgg[cat].fp += evalRes.perCategory[cat].fp;
      categoryAgg[cat].fn += evalRes.perCategory[cat].fn;
    }

    if (!conditionAgg.has(item.condition)) {
      conditionAgg.set(item.condition, {
        condition: item.condition,
        conditionLabel: item.conditionLabel,
        essays: 0,
        expectedIssues: 0,
        tp: 0,
        fp: 0,
        fn: 0,
        essayClassificationCorrect: 0,
        latencySumMs: 0,
      });
    }
    const cAgg = conditionAgg.get(item.condition);
    cAgg.essays++;
    cAgg.expectedIssues += item.expectedIssues.length;
    cAgg.tp += evalRes.tp;
    cAgg.fp += evalRes.fp;
    cAgg.fn += evalRes.fn;
    if (predictedClean === item.expectedClean) cAgg.essayClassificationCorrect++;
    cAgg.latencySumMs += elapsedMs;

    const precision =
      evalRes.tp + evalRes.fp > 0
        ? pct(evalRes.tp, evalRes.tp + evalRes.fp)
        : item.expectedClean
          ? 100
          : 0;
    const recall =
      item.expectedIssues.length > 0
        ? pct(evalRes.tp, item.expectedIssues.length)
        : predictedClean
          ? 100
          : 0;
    const f1 =
      precision + recall > 0
        ? round2((2 * precision * recall) / (precision + recall))
        : 0;

    perEssayRows.push({
      id: item.id,
      condition: item.condition,
      conditionLabel: item.conditionLabel,
      program: item.program,
      executionMode: analysis.mode,
      wordCount: analysis.metrics.wordCount,
      sentenceCount: analysis.metrics.sentenceCount,
      mechanicsScore: analysis.metrics.mechanicsScore,
      expectedIssues: item.expectedIssues.length,
      detectedIssues: analysis.issues.length,
      tp: evalRes.tp,
      fp: evalRes.fp,
      fn: evalRes.fn,
      precisionPct: precision,
      recallPct: recall,
      f1Pct: f1,
      cleanDefectiveMatch: predictedClean === item.expectedClean ? "PASS" : "FAIL",
      latencyMs: elapsedMs,
    });

    console.log(
      `  [${item.id}] (${analysis.mode}) words=${analysis.metrics.wordCount} mechanics=${analysis.metrics.mechanicsScore}% expected=${item.expectedIssues.length} detected=${analysis.issues.length} TP=${evalRes.tp} FP=${evalRes.fp} FN=${evalRes.fn} (${elapsedMs} ms)`,
    );
  }

  // Blank essay fail-safe verification (TC-06)
  const blankCheck = await analyzeEssayTextHybrid({
    applicationId: "TC-BLANK-01",
    questionText: "Discuss graduate leadership.",
    responseText: "   \n  ",
    responseState: "BLANK",
    mode: requestedMode,
  });
  const blankFailSafePass =
    blankCheck.mode === "local-grammar" &&
    blankCheck.metrics.wordCount === 0 &&
    blankCheck.issues.length === 0;

  const overallPrecision = pct(totalTp, totalTp + totalFp);
  const overallRecall = pct(totalTp, totalExpected);
  const overallF1 =
    overallPrecision + overallRecall > 0
      ? round2(
          (2 * overallPrecision * overallRecall) /
            (overallPrecision + overallRecall),
        )
      : 0;
  const categoryAccuracy = pct(totalCategoryMatches, totalTp);
  const suggestionAccuracy = pct(totalSuggestionMatches, totalTp);
  const cleanSpecificity = pct(cleanEssaysCorrect, totalCleanEssays);
  const cleanFalsePositiveRate = round2(100 - cleanSpecificity);
  const essayClassificationAccuracy = pct(
    essayLevelCorrect,
    dataset.essays.length,
  );
  const avgLatencyMs = round2(totalLatencyMs / dataset.essays.length);

  const perConditionRows = Array.from(conditionAgg.values()).map((c) => {
    const p =
      c.tp + c.fp > 0 ? pct(c.tp, c.tp + c.fp) : c.expectedIssues === 0 ? 100 : 0;
    const r =
      c.expectedIssues > 0
        ? pct(c.tp, c.expectedIssues)
        : c.fp === 0
          ? 100
          : 0;
    const f = p + r > 0 ? round2((2 * p * r) / (p + r)) : 0;
    return {
      condition: c.condition,
      conditionLabel: c.conditionLabel,
      essays: c.essays,
      expectedIssues: c.expectedIssues,
      tp: c.tp,
      fp: c.fp,
      fn: c.fn,
      precisionPct: p,
      recallPct: r,
      f1Pct: f,
      essayClassificationAccuracyPct: pct(
        c.essayClassificationCorrect,
        c.essays,
      ),
      avgLatencyMs: round2(c.latencySumMs / c.essays),
    };
  });

  const perCategoryRows = Object.entries(categoryAgg).map(([category, c]) => {
    const p = pct(c.tp, c.tp + c.fp);
    const r = pct(c.tp, c.expected);
    const f = p + r > 0 ? round2((2 * p * r) / (p + r)) : 0;
    return {
      category,
      expectedIssues: c.expected,
      tp: c.tp,
      fp: c.fp,
      fn: c.fn,
      precisionPct: p,
      recallPct: r,
      f1Pct: f,
    };
  });

  const technicalChecklist = [
    {
      code: "TC-01",
      check: "Exact Verbatim Span Offset Grounding",
      status: allOffsetsValid ? "PASS" : "FAIL",
    },
    {
      code: "TC-02",
      check: "Zero Overlapping Inline Highlight Spans",
      status: allNonOverlapping ? "PASS" : "FAIL",
    },
    {
      code: "TC-03",
      check: "Clean Academic Essay Specificity (0 False Positives on EG-01)",
      status: cleanEssaysCorrect === totalCleanEssays ? "PASS" : "FAIL",
    },
    {
      code: "TC-04",
      check: "Assistive-Only Ethics Guardrail (Zero Score/Verdict Recommendations)",
      status: zeroScoreLeaks ? "PASS" : "FAIL",
    },
    {
      code: "TC-05",
      check: "Zero AI Vendor/Model Leakage & Plain Institutional Prose",
      status: zeroVendorLeaks ? "PASS" : "FAIL",
    },
    {
      code: "TC-06",
      check: "Blank Response Fail-Safe & Quantitative Metric Consistency",
      status: blankFailSafePass && allMetricsConsistent ? "PASS" : "FAIL",
    },
  ];
  const technicalChecklistPassed = technicalChecklist.filter(
    (t) => t.status === "PASS",
  ).length;

  const summary = {
    evaluatedAt: new Date().toISOString(),
    requestedMode,
    llmActiveEssays: llmRunsCount,
    totalEssays: dataset.essays.length,
    totalExpectedIssues: totalExpected,
    truePositives: totalTp,
    falsePositives: totalFp,
    falseNegatives: totalFn,
    precisionPct: overallPrecision,
    recallPct: overallRecall,
    f1ScorePct: overallF1,
    categoryClassificationAccuracyPct: categoryAccuracy,
    suggestionMatchAccuracyPct: suggestionAccuracy,
    cleanEssaySpecificityPct: cleanSpecificity,
    cleanEssayFalsePositiveRatePct: cleanFalsePositiveRate,
    essayClassificationAccuracyPct: essayClassificationAccuracy,
    avgLatencyMs,
    technicalChecklistPassed,
    technicalChecklistTotal: technicalChecklist.length,
    technicalChecklist,
    perCondition: perConditionRows,
    perCategory: perCategoryRows,
  };

  await fsp.writeFile(
    path.join(resultsDir, "per-essay.csv"),
    toCsv(Object.keys(perEssayRows[0]), perEssayRows),
    "utf8",
  );
  await fsp.writeFile(
    path.join(resultsDir, "per-condition.csv"),
    toCsv(Object.keys(perConditionRows[0]), perConditionRows),
    "utf8",
  );
  await fsp.writeFile(
    path.join(resultsDir, "per-category.csv"),
    toCsv(Object.keys(perCategoryRows[0]), perCategoryRows),
    "utf8",
  );
  await fsp.writeFile(
    path.join(resultsDir, "summary.json"),
    JSON.stringify(summary, null, 2) + "\n",
    "utf8",
  );

  // Also export synchronized human-readable CSV copies of the input dataset
  // and ground-truth error annotations for thesis appendices & Excel review.
  const essaysDatasetRows = dataset.essays.map((item) => ({
    id: item.id,
    condition: item.condition,
    conditionLabel: item.conditionLabel,
    program: item.program,
    expectedClean: item.expectedClean ? "YES" : "NO",
    expectedIssueCount: item.expectedIssues.length,
    prompt: item.prompt,
    responseText: item.responseText,
  }));
  const groundTruthRows = [];
  for (const item of dataset.essays) {
    item.expectedIssues.forEach((exp, idx) => {
      groundTruthRows.push({
        essayId: item.id,
        condition: item.condition,
        conditionLabel: item.conditionLabel,
        program: item.program,
        issueNumber: idx + 1,
        category: exp.category,
        ruleType: exp.ruleType,
        originalText: exp.originalText,
        expectedSuggestion: exp.expectedSuggestion,
      });
    });
  }
  await fsp.writeFile(
    path.join(DATASET_DIR, "essays-dataset.csv"),
    toCsv(Object.keys(essaysDatasetRows[0]), essaysDatasetRows),
    "utf8",
  );
  await fsp.writeFile(
    path.join(DATASET_DIR, "ground-truth-annotations.csv"),
    toCsv(Object.keys(groundTruthRows[0]), groundTruthRows),
    "utf8",
  );

  console.log("\n--- Overall Empirical Results ---");
  console.log(`  Essays Evaluated            : ${summary.totalEssays} (LLM active: ${llmRunsCount})`);
  console.log(`  Expected Issues             : ${totalExpected}`);
  console.log(`  True Positives / FP / FN    : ${totalTp} / ${totalFp} / ${totalFn}`);
  console.log(`  Precision                   : ${overallPrecision}%`);
  console.log(`  Recall                      : ${overallRecall}%`);
  console.log(`  F1-Score                    : ${overallF1}%`);
  console.log(`  Category Accuracy (on TP)   : ${categoryAccuracy}%`);
  console.log(`  Suggestion Match (on TP)    : ${suggestionAccuracy}%`);
  console.log(`  Clean Essay Specificity     : ${cleanSpecificity}% (${cleanEssaysCorrect}/${totalCleanEssays}, FPR=${cleanFalsePositiveRate}%)`);
  console.log(`  Essay Clean/Defective Acc.  : ${essayClassificationAccuracy}% (${essayLevelCorrect}/${dataset.essays.length})`);
  console.log(`  Average Latency             : ${avgLatencyMs} ms`);
  console.log(`  Technical Checklist         : ${technicalChecklistPassed}/${technicalChecklist.length} PASS`);
  console.log(`  Exports written to          : ${resultsDir}\n`);

  if (technicalChecklistPassed < technicalChecklist.length) {
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});
