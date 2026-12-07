import {
  AdminAnalyticsService,
  type AnalyticsDashboardPayload,
  type AnalyticsQueryFilters,
} from "./admin-analytics.service";
import { PredictiveAnalyticsService } from "./predictive-analytics.service";
import type { PredictiveAnalyticsPayload } from "./predictive-analytics.types";
import { getChatbotLlmConfig } from "./chatbot-llm.service";
import { cleanAssistantReply } from "./chatbot-rag.service";

const AI_ANALYTICS_TIMEOUT_MS = 25_000;
const AI_ANALYTICS_MAX_TOKENS = 2000;

export type AnalyticsFocusTab =
  | "overview"
  | "entrance"
  | "comprehensive"
  | "thesis"
  | "predictive";

export interface AnalyticsAiRequest {
  filters?: AnalyticsQueryFilters;
  focusTab?: AnalyticsFocusTab;
  question?: string;
}

export interface AnalyticsAiSummaryResponse {
  kind: "summary";
  mode: "llm" | "local-summary";
  generatedAt: string;
  scopeLabel: string;
  focusTab: AnalyticsFocusTab;
  summary: string;
  interpretation: string;
}

export interface AnalyticsAiAnswerResponse {
  kind: "answer";
  mode: "llm" | "local-summary";
  generatedAt: string;
  scopeLabel: string;
  focusTab: AnalyticsFocusTab;
  question: string;
  answer: string;
}

export type AnalyticsAiResponse =
  | AnalyticsAiSummaryResponse
  | AnalyticsAiAnswerResponse;

function sanitizeProse(text: string): string {
  return cleanAssistantReply(text)
    .replace(/\*\*|__|`/g, "")
    .replace(/^[-*•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function buildCompactMetricsContext(
  data: AnalyticsDashboardPayload,
  focusTab: AnalyticsFocusTab,
) {
  return {
    scope: {
      period: data.meta.appliedFilters.periodLabel,
      programScope: data.meta.appliedFilters.programLabel,
      activeSection:
        focusTab === "entrance"
          ? "Entrance Evaluation"
          : focusTab === "comprehensive"
            ? "Comprehensive Examination"
            : focusTab === "thesis"
              ? "Thesis and Dissertation Progress"
              : "Overall Institutional Overview",
    },
    entranceEvaluation: {
      totalApplicants: data.entranceEvaluation.summary.totalApplicants,
      totalExaminees: data.entranceEvaluation.summary.totalExaminees,
      scoredExaminees: data.entranceEvaluation.summary.scoredExaminees,
      passed: data.entranceEvaluation.summary.passed,
      passedReconsidered: data.entranceEvaluation.summary.passedReconsidered,
      failed: data.entranceEvaluation.summary.failed,
      pendingEvaluation: data.entranceEvaluation.summary.pendingEvaluation,
      missed: data.entranceEvaluation.summary.missed,
      promotedToEnrolled: data.entranceEvaluation.summary.promotedToEnrolled,
      passRatePercent: data.entranceEvaluation.summary.passRate,
      averageScorePercent: data.entranceEvaluation.summary.averageScorePercent,
      averageMcqPercent: data.entranceEvaluation.summary.averageMcqPercent,
      averageEssayPercent: data.entranceEvaluation.summary.averageEssayPercent,
      highestPassingProgram:
        data.entranceEvaluation.summary.highestPassingProgram,
      programsWithActivity: data.entranceEvaluation.programPerformance
        .filter((p) => p.applicants > 0 || p.examinees > 0)
        .map((p) => ({
          program: p.programName,
          level: p.degreeLevel === "DOCTORAL" ? "Doctoral" : "Master's",
          applicants: p.applicants,
          examinees: p.examinees,
          passed: p.passed + p.passedReconsidered,
          failed: p.failed,
          enrolled: p.enrolled,
          passRatePercent: p.passRate,
          avgTotalPercent: p.avgTotalPercent,
        })),
    },
    comprehensiveExamination: {
      totalExaminees: data.comprehensiveExam.summary.totalExaminees,
      totalAttempts: data.comprehensiveExam.summary.totalAttempts,
      passed: data.comprehensiveExam.summary.passed,
      failedRetakeEligible: data.comprehensiveExam.summary.failedRetakeEligible,
      dismissedThirdAttempt:
        data.comprehensiveExam.summary.dismissedThirdAttempt,
      pending: data.comprehensiveExam.summary.pending,
      passRatePercent: data.comprehensiveExam.summary.passRate,
      attemptBreakdown: data.comprehensiveExam.attemptBreakdown,
      programsWithActivity: data.comprehensiveExam.byProgram
        .filter((p) => p.examinees > 0)
        .map((p) => ({
          program: p.programName,
          examinees: p.examinees,
          passed: p.passed,
          failed: p.failed,
          dismissed: p.dismissed,
          passRatePercent: p.passRate,
        })),
    },
    thesisAndDissertationProgress: {
      stageCounts: data.thesisProgress.stageCounts,
      defenseSuccessRates: data.thesisProgress.defenseSuccessRates.map((r) => ({
        stage: r.stageLabel,
        concluded: r.totalConcluded,
        passed: r.passed,
        redefenseRequired: r.redefenseRequired,
        revisionOrFailed: r.revisionOrFailed,
        passRatePercent: r.passRate,
      })),
      operationalMetrics: data.thesisProgress.operationalMetrics,
    },
  };
}

/** Deterministic, zero-hallucination fallback summary + interpretation computed purely from live metrics. */
export function buildDeterministicSummary(
  data: AnalyticsDashboardPayload,
  focusTab: AnalyticsFocusTab,
): AnalyticsAiSummaryResponse {
  const ent = data.entranceEvaluation.summary;
  const comp = data.comprehensiveExam.summary;
  const th = data.thesisProgress;
  const ops = th.operationalMetrics;
  const scopeLabel = `${data.meta.appliedFilters.periodLabel} · ${data.meta.appliedFilters.programLabel}`;

  let summary = "";
  let interpretation = "";

  if (focusTab === "entrance") {
    const passText =
      ent.scoredExaminees > 0
        ? `an entrance examination pass rate of ${ent.passRate.toFixed(1)}% (${ent.passed + ent.passedReconsidered} passed of ${ent.scoredExaminees} scored)`
        : "no scored examinations recorded yet";
    summary = `For ${scopeLabel}, ${ent.totalApplicants} applicant${ent.totalApplicants === 1 ? "" : "s"} and ${ent.totalExaminees} examinee${ent.totalExaminees === 1 ? "" : "s"} were recorded, with ${passText} and ${ent.promotedToEnrolled} promoted to enrolled.`;

    const interpParts: string[] = [];
    if (ent.highestPassingProgram) {
      interpParts.push(
        `${ent.highestPassingProgram.programName} currently shows the highest pass rate at ${ent.highestPassingProgram.passRate.toFixed(1)}% (${ent.highestPassingProgram.scoredExaminees} scored).`,
      );
    }
    if (ent.averageScorePercent !== null) {
      interpParts.push(
        `The average overall score stands at ${ent.averageScorePercent.toFixed(1)}%.`,
      );
    }
    if (ent.pendingEvaluation > 0 || ent.missed > 0) {
      interpParts.push(
        `Completion of the intake pipeline is currently affected by ${ent.pendingEvaluation} examination${ent.pendingEvaluation === 1 ? "" : "s"} awaiting evaluation and ${ent.missed} missed schedule${ent.missed === 1 ? "" : "s"}.`,
      );
    }
    if (interpParts.length === 0) {
      interpParts.push(
        "Additional scored entrance examination records are needed before deeper score-component trends can be observed.",
      );
    }
    interpretation = interpParts.join(" ");
  } else if (focusTab === "comprehensive") {
    const decided =
      comp.passed + comp.failedRetakeEligible + comp.dismissedThirdAttempt;
    summary = `For ${scopeLabel}, ${comp.totalExaminees} student${comp.totalExaminees === 1 ? "" : "s"} took the Written Comprehensive Examination across ${comp.totalAttempts} recorded attempt${comp.totalAttempts === 1 ? "" : "s"}, yielding ${comp.passed} pass${comp.passed === 1 ? "" : "es"} (${decided > 0 ? `${comp.passRate.toFixed(1)}% pass rate` : "no decided results yet"}), ${comp.failedRetakeEligible} retake-eligible failure${comp.failedRetakeEligible === 1 ? "" : "s"}, and ${comp.dismissedThirdAttempt} third-attempt dismissal${comp.dismissedThirdAttempt === 1 ? "" : "s"}.`;

    const topProgram = data.comprehensiveExam.byProgram.find(
      (p) => p.examinees > 0,
    );
    const interpParts: string[] = [];
    if (topProgram) {
      interpParts.push(
        `Among programs with recorded examinees, ${topProgram.programName} reflects a ${topProgram.passRate.toFixed(1)}% pass rate (${topProgram.passed} of ${topProgram.examinees}).`,
      );
    }
    if (comp.dismissedThirdAttempt > 0) {
      interpParts.push(
        `${comp.dismissedThirdAttempt} examinee${comp.dismissedThirdAttempt === 1 ? "" : "s"} reached the maximum three-attempt limit.`,
      );
    } else if (comp.failedRetakeEligible > 0) {
      interpParts.push(
        `${comp.failedRetakeEligible} examinee${comp.failedRetakeEligible === 1 ? "" : "s"} remain${comp.failedRetakeEligible === 1 ? "s" : ""} eligible for a subsequent attempt, with zero third-attempt dismissals recorded.`,
      );
    } else if (comp.totalExaminees > 0) {
      interpParts.push(
        "All evaluated examinees in this filter scope have passed without third-attempt dismissals.",
      );
    } else {
      interpParts.push(
        "No comprehensive examination attempts are present in the selected filter window.",
      );
    }
    interpretation = interpParts.join(" ");
  } else if (focusTab === "thesis") {
    const concludedTotal = th.defenseSuccessRates.reduce(
      (acc, r) => acc + r.totalConcluded,
      0,
    );
    const passedTotal = th.defenseSuccessRates.reduce(
      (acc, r) => acc + r.passed,
      0,
    );
    summary = `For ${scopeLabel}, ${ops.activeStudents} student${ops.activeStudents === 1 ? "" : "s"} ${ops.activeStudents === 1 ? "is" : "are"} actively progressing through research stages (${th.stageCounts.title} Title Defense, ${th.stageCounts.proposal} Proposal Defense, ${th.stageCounts.final} Final Defense) and ${ops.completedCount} ${ops.completedCount === 1 ? "has" : "have"} completed Final Defense. Across concluded defenses, ${passedTotal} of ${concludedTotal} resulted in a Passed verdict.`;

    const interpParts: string[] = [];
    if (ops.activeStudents > 0) {
      const earlyShare = Math.round(
        ((th.stageCounts.title + th.stageCounts.proposal) / ops.activeStudents) *
          100,
      );
      interpParts.push(
        `Active research volume is concentrated in the earlier stages (${earlyShare}% in Title and Proposal Defense compared with ${th.stageCounts.final} in Final Defense).`,
      );
    }
    interpParts.push(
      `${ops.pendingRequirementsCount} active student${ops.pendingRequirementsCount === 1 ? "" : "s"} currently have pending defense or workflow requirements, while ${ops.delayedStudentsCount} enrolled student${ops.delayedStudentsCount === 1 ? "" : "s"} ${ops.delayedStudentsCount === 1 ? "is" : "are"} flagged for residency risk (${ops.overstayingCount} overstaying, ${ops.approachingLimitCount} approaching limit).`,
    );
    interpretation = interpParts.join(" ");
  } else {
    const passText =
      ent.scoredExaminees > 0
        ? `an entrance examination pass rate of ${ent.passRate.toFixed(1)}% (${ent.passed + ent.passedReconsidered} of ${ent.scoredExaminees} scored)`
        : "no scored entrance examinations recorded yet";
    summary = `Across ${scopeLabel}, ${ent.totalApplicants} applicant${ent.totalApplicants === 1 ? "" : "s"} were recorded (${ent.totalExaminees} examinees, ${ent.promotedToEnrolled} enrolled) with ${passText}. In the Written Comprehensive Examination, ${comp.passed} of ${comp.totalExaminees} examinees passed (${comp.passRate.toFixed(1)}%), and thesis monitoring tracks ${ops.activeStudents} active student${ops.activeStudents === 1 ? "" : "s"} (${th.stageCounts.title} Title, ${th.stageCounts.proposal} Proposal, ${th.stageCounts.final} Final) alongside ${ops.completedCount} completed.`;

    const interpParts: string[] = [];
    if (ent.highestPassingProgram) {
      interpParts.push(
        `${ent.highestPassingProgram.programName} leads entrance evaluation pass rates at ${ent.highestPassingProgram.passRate.toFixed(1)}% (${ent.highestPassingProgram.scoredExaminees} scored).`,
      );
    }
    interpParts.push(
      `Current administrative workload is concentrated around ${ent.pendingEvaluation} pending entrance evaluation${ent.pendingEvaluation === 1 ? "" : "s"}, ${ops.pendingRequirementsCount} active thesis student${ops.pendingRequirementsCount === 1 ? "" : "s"} with pending requirements, and ${ops.delayedStudentsCount} residency-risk student${ops.delayedStudentsCount === 1 ? "" : "s"}.`,
    );
    interpretation = interpParts.join(" ");
  }

  return {
    kind: "summary",
    mode: "local-summary",
    generatedAt: new Date().toISOString(),
    scopeLabel,
    focusTab,
    summary,
    interpretation,
  };
}

/** Deterministic fallback for follow-up questions when LLM is unavailable. */
export function buildDeterministicAnswer(
  data: AnalyticsDashboardPayload,
  focusTab: AnalyticsFocusTab,
  question: string,
): AnalyticsAiAnswerResponse {
  const scopeLabel = `${data.meta.appliedFilters.periodLabel} · ${data.meta.appliedFilters.programLabel}`;
  const lower = question.toLowerCase();
  const ent = data.entranceEvaluation.summary;
  const comp = data.comprehensiveExam.summary;
  const th = data.thesisProgress;
  const ops = th.operationalMetrics;

  let answer = "";
  if (/(highest|best|top|lowest).*(program|pass)/i.test(lower)) {
    const entTop = ent.highestPassingProgram;
    const compTop = data.comprehensiveExam.byProgram.find(
      (p) => p.examinees > 0,
    );
    const parts: string[] = [];
    if (entTop) {
      parts.push(
        `For the Entrance Examination, ${entTop.programName} has the highest pass rate at ${entTop.passRate.toFixed(1)}% (${entTop.scoredExaminees} scored).`,
      );
    }
    if (compTop) {
      parts.push(
        `For the Comprehensive Examination, ${compTop.programName} leads at ${compTop.passRate.toFixed(1)}% (${compTop.passed} of ${compTop.examinees} examinees passed).`,
      );
    }
    answer =
      parts.join(" ") ||
      "There are currently no scored program examination records in this filter scope.";
  } else if (
    /(thesis|dissertation|defense|delay|residency|pending|stage|bottleneck)/i.test(
      lower,
    )
  ) {
    answer = `Within ${scopeLabel}, there are ${ops.activeStudents} active thesis/dissertation students (${th.stageCounts.title} in Title Defense, ${th.stageCounts.proposal} in Proposal Defense, ${th.stageCounts.final} in Final Defense) and ${ops.completedCount} completed. Currently, ${ops.delayedStudentsCount} enrolled students are flagged for residency risk (${ops.overstayingCount} overstaying, ${ops.approachingLimitCount} approaching limit) and ${ops.pendingRequirementsCount} active thesis students have pending requirements.`;
  } else if (/(comprehensive|comp exam|wce|dismiss|attempt)/i.test(lower)) {
    answer = `Within ${scopeLabel}, ${comp.totalExaminees} students took the Written Comprehensive Examination across ${comp.totalAttempts} attempts: ${comp.passed} passed (${comp.passRate.toFixed(1)}% pass rate), ${comp.failedRetakeEligible} did not pass (retake eligible), ${comp.dismissedThirdAttempt} were dismissed on their 3rd attempt, and ${comp.pending} remain pending.`;
  } else {
    const fallback = buildDeterministicSummary(data, focusTab);
    answer = `${fallback.summary} ${fallback.interpretation}`.trim();
  }

  return {
    kind: "answer",
    mode: "local-summary",
    generatedAt: new Date().toISOString(),
    scopeLabel,
    focusTab,
    question,
    answer,
  };
}

function buildCompactPredictiveContext(predictive: PredictiveAnalyticsPayload) {
  const f = predictive.forecasts;
  return {
    scope: {
      datasetMode: predictive.meta.datasetLabel,
      programScope: predictive.meta.appliedFilters.programLabel,
      historicalPeriodsCount: predictive.meta.historicalPeriodsCount,
      forecastHorizonTerms: predictive.meta.forecastHorizonTerms,
      activeSection: "Predictive Analytics",
    },
    macroForecasts: {
      entranceApplicants: {
        lastActual: f.entranceApplicants.lastActual,
        nextTerm: f.entranceApplicants.nextTermForecast,
        followingTerm: f.entranceApplicants.followingTermForecast,
        projectedChangePercent: f.entranceApplicants.projectedChangePercent,
        model: f.entranceApplicants.selectedModel.modelLabel,
        validationMapePercent: f.entranceApplicants.selectedModel.mape,
        validationRmse: f.entranceApplicants.selectedModel.rmse,
      },
      enrolledStudents: {
        lastActual: f.enrolledStudents.lastActual,
        nextTerm: f.enrolledStudents.nextTermForecast,
        followingTerm: f.enrolledStudents.followingTermForecast,
        projectedChangePercent: f.enrolledStudents.projectedChangePercent,
        model: f.enrolledStudents.selectedModel.modelLabel,
        validationMapePercent: f.enrolledStudents.selectedModel.mape,
      },
      entrancePassRatePercent: {
        lastActual: f.entrancePassRate.lastActual,
        nextTerm: f.entrancePassRate.nextTermForecast,
        model: f.entrancePassRate.selectedModel.modelLabel,
        validationMapePercent: f.entrancePassRate.selectedModel.mape,
      },
      wceTakers: {
        lastActual: f.wceTakers.lastActual,
        nextTerm: f.wceTakers.nextTermForecast,
        model: f.wceTakers.selectedModel.modelLabel,
        validationMapePercent: f.wceTakers.selectedModel.mape,
      },
      wcePassRatePercent: {
        lastActual: f.wcePassRate.lastActual,
        nextTerm: f.wcePassRate.nextTermForecast,
        model: f.wcePassRate.selectedModel.modelLabel,
        validationMapePercent: f.wcePassRate.selectedModel.mape,
      },
      completedTheses: {
        lastActual: f.completedTheses.lastActual,
        nextTerm: f.completedTheses.nextTermForecast,
        followingTerm: f.completedTheses.followingTermForecast,
        model: f.completedTheses.selectedModel.modelLabel,
        validationMapePercent: f.completedTheses.selectedModel.mape,
      },
    },
    topGrowingPrograms: predictive.programOutlook.slice(0, 5).map((p) => ({
      program: p.programName,
      code: p.programCode,
      lastTermEnrolled: p.lastTermEnrolled,
      forecastNextTermEnrolled: p.forecastNextTermEnrolled,
      growthPercent: p.enrolledGrowthPercent,
      forecastNextTermApplicants: p.forecastNextTermApplicants,
      demandSignal: p.demandSignal,
    })),
    liveStudentResidencyDelayRisk: {
      totalActiveStudentsEvaluated:
        predictive.residencyRisk.totalActiveStudentsEvaluated,
      highRiskCount: predictive.residencyRisk.highRiskCount,
      moderateRiskCount: predictive.residencyRisk.moderateRiskCount,
      lowRiskCount: predictive.residencyRisk.lowRiskCount,
      earlyWarningBefore80PercentMrrCount:
        predictive.residencyRisk.earlyWarningCount,
      averageRiskScore: predictive.residencyRisk.averageRiskScore,
      elevatedRiskPrograms: predictive.residencyRisk.byProgram
        .filter((p) => p.highRiskCount > 0 || p.moderateRiskCount > 0)
        .slice(0, 5)
        .map((p) => ({
          program: p.programCode,
          evaluatedCount: p.evaluatedCount,
          highRiskCount: p.highRiskCount,
          moderateRiskCount: p.moderateRiskCount,
          earlyWarningCount: p.earlyWarningCount,
          avgProjectedTotalYears: p.avgProjectedTotalYears,
          maxResidencyYears: p.maxResidencyYears,
        })),
      byResearchStage: predictive.residencyRisk.byStage,
    },
  };
}

export function buildDeterministicPredictiveSummary(
  predictive: PredictiveAnalyticsPayload,
): AnalyticsAiSummaryResponse {
  const f = predictive.forecasts;
  const scopeLabel = `${predictive.meta.datasetLabel} · ${predictive.meta.appliedFilters.programLabel}`;
  const nextLabel = f.enrolledStudents.nextTermForecast?.label ?? "the next term";
  const nextEnrolled = f.enrolledStudents.nextTermForecast?.value ?? 0;
  const nextApplicants = f.entranceApplicants.nextTermForecast?.value ?? 0;
  const nextWcePass = f.wcePassRate.nextTermForecast?.value ?? 0;
  const nextTheses = f.completedTheses.nextTermForecast?.value ?? 0;
  const risk = predictive.residencyRisk;

  const summary = `For ${nextLabel} (${predictive.meta.appliedFilters.programLabel}), statistical forecasting projects ${Math.round(nextEnrolled)} enrolled students (95% interval ${Math.round(f.enrolledStudents.nextTermForecast?.lower95 ?? nextEnrolled)}–${Math.round(f.enrolledStudents.nextTermForecast?.upper95 ?? nextEnrolled)}), ${Math.round(nextApplicants)} entrance applicants, a ${nextWcePass.toFixed(1)}% Comprehensive Examination pass rate, and ${Math.round(nextTheses)} completed theses/dissertations. Walk-forward backtesting recorded ${f.enrolledStudents.selectedModel.mape.toFixed(2)}% MAPE on enrollment using ${f.enrolledStudents.selectedModel.modelLabel}.`;

  const topProgram = predictive.programOutlook[0];
  const interpParts: string[] = [];
  if (topProgram) {
    interpParts.push(
      `${topProgram.programName} carries the highest projected enrollment at ${topProgram.forecastNextTermEnrolled} students (${topProgram.enrolledGrowthPercent >= 0 ? "+" : ""}${topProgram.enrolledGrowthPercent.toFixed(1)}% vs. last term).`,
    );
  }
  interpParts.push(
    `Across ${risk.totalActiveStudentsEvaluated} live enrolled students evaluated for residency pace, ${risk.highRiskCount} are projected at High Risk and ${risk.moderateRiskCount} at Moderate Risk of exceeding Maximum Residence Rule limits, including ${risk.earlyWarningCount} early-warning students flagged before reaching 80% elapsed residency.`,
  );

  return {
    kind: "summary",
    mode: "local-summary",
    generatedAt: new Date().toISOString(),
    scopeLabel,
    focusTab: "predictive",
    summary,
    interpretation: interpParts.join(" "),
  };
}

export function buildDeterministicPredictiveAnswer(
  predictive: PredictiveAnalyticsPayload,
  question: string,
): AnalyticsAiAnswerResponse {
  const scopeLabel = `${predictive.meta.datasetLabel} · ${predictive.meta.appliedFilters.programLabel}`;
  const lower = question.toLowerCase();
  const f = predictive.forecasts;
  const risk = predictive.residencyRisk;

  let answer = "";
  if (/(accuracy|mape|rmse|mae|model|validation|backtest)/i.test(lower)) {
    answer = `Walk-forward backtesting across ${predictive.meta.historicalPeriodsCount} historical terms achieved ${f.enrolledStudents.selectedModel.mape.toFixed(2)}% MAPE (RMSE ${f.enrolledStudents.selectedModel.rmse}) for Enrolled Students using ${f.enrolledStudents.selectedModel.modelLabel}, ${f.entranceApplicants.selectedModel.mape.toFixed(2)}% MAPE for Entrance Applicants, ${f.wcePassRate.selectedModel.mape.toFixed(2)}% MAPE for WCE Pass Rate, and ${f.completedTheses.selectedModel.mape.toFixed(2)}% MAPE for Completed Theses.`;
  } else if (/(risk|residency|overstay|delay|early|student)/i.test(lower)) {
    answer = `Based on live GS-IS records for ${risk.totalActiveStudentsEvaluated} active enrolled students, ${risk.highRiskCount} are flagged High Risk, ${risk.moderateRiskCount} Moderate Risk, and ${risk.lowRiskCount} Low Risk of residency delay (average risk score ${risk.averageRiskScore}/100). Of the elevated-risk group, ${risk.earlyWarningCount} were detected early before reaching 80% of their Maximum Residence Rule limit.`;
  } else if (/(program|demand|grow|slot|capacity|highest)/i.test(lower)) {
    const top3 = predictive.programOutlook.slice(0, 3);
    answer =
      top3.length > 0
        ? `The highest projected next-term enrollments are in ${top3.map((p) => `${p.programCode} (${p.forecastNextTermEnrolled} enrolled, ${p.forecastNextTermApplicants} applicants)`).join(", ")}. Total institutional entrance exam demand is projected at ${Math.round(f.entranceApplicants.nextTermForecast?.value ?? 0)} applicants for ${f.entranceApplicants.nextTermForecast?.label ?? "next term"}.`
        : "No program-level forecast rows are available in the current filter scope.";
  } else {
    const fallback = buildDeterministicPredictiveSummary(predictive);
    answer = `${fallback.summary} ${fallback.interpretation}`.trim();
  }

  return {
    kind: "answer",
    mode: "local-summary",
    generatedAt: new Date().toISOString(),
    scopeLabel,
    focusTab: "predictive",
    question,
    answer,
  };
}

export class AdminAnalyticsAiService {
  private analyticsService = new AdminAnalyticsService();
  private predictiveService = new PredictiveAnalyticsService();

  async interpret(request: AnalyticsAiRequest): Promise<AnalyticsAiResponse> {
    const focusTab: AnalyticsFocusTab =
      request.focusTab === "entrance" ||
      request.focusTab === "comprehensive" ||
      request.focusTab === "thesis" ||
      request.focusTab === "predictive"
        ? request.focusTab
        : "overview";

    const question =
      typeof request.question === "string"
        ? request.question.trim().slice(0, 500)
        : "";

    if (focusTab === "predictive") {
      const predictive = await this.predictiveService.getPredictiveAnalytics({
        degreeLevel: request.filters?.degreeLevel,
        programId: request.filters?.programId,
      });
      const scopeLabel = `${predictive.meta.datasetLabel} · ${predictive.meta.appliedFilters.programLabel}`;
      const metricsJson = JSON.stringify(buildCompactPredictiveContext(predictive));
      const { apiKey, model, baseUrl } = getChatbotLlmConfig();

      if (!apiKey) {
        return question
          ? buildDeterministicPredictiveAnswer(predictive, question)
          : buildDeterministicPredictiveSummary(predictive);
      }

      if (question) {
        return this.callLlmForPredictiveAnswer({
          apiKey,
          model,
          baseUrl,
          predictive,
          metricsJson,
          scopeLabel,
          question,
        });
      }

      return this.callLlmForPredictiveSummary({
        apiKey,
        model,
        baseUrl,
        predictive,
        metricsJson,
        scopeLabel,
      });
    }

    // Always recompute authoritative metrics server-side from MySQL.
    const analytics = await this.analyticsService.getAnalytics(
      request.filters ?? {},
    );
    const scopeLabel = `${analytics.meta.appliedFilters.periodLabel} · ${analytics.meta.appliedFilters.programLabel}`;
    const metricsJson = JSON.stringify(
      buildCompactMetricsContext(analytics, focusTab),
    );

    const { apiKey, model, baseUrl } = getChatbotLlmConfig();
    if (!apiKey) {
      return question
        ? buildDeterministicAnswer(analytics, focusTab, question)
        : buildDeterministicSummary(analytics, focusTab);
    }

    if (question) {
      return this.callLlmForAnswer({
        apiKey,
        model,
        baseUrl,
        analytics,
        metricsJson,
        scopeLabel,
        focusTab,
        question,
      });
    }

    return this.callLlmForSummary({
      apiKey,
      model,
      baseUrl,
      analytics,
      metricsJson,
      scopeLabel,
      focusTab,
    });
  }

  private async callLlmForSummary(params: {
    apiKey: string;
    model: string;
    baseUrl: string;
    analytics: AnalyticsDashboardPayload;
    metricsJson: string;
    scopeLabel: string;
    focusTab: AnalyticsFocusTab;
  }): Promise<AnalyticsAiSummaryResponse> {
    const systemPrompt = `You are the EARIST Graduate School AI Analytics Assistant helping Graduate School administrators summarize and objectively interpret official academic analytical reports.

STRICT RULES:
1. Cite ONLY exact numbers, counts, percentages, and program names present in <LIVE_ANALYTICS_JSON>. Never invent, estimate, or extrapolate figures not in the JSON.
2. Output strictly valid raw JSON with this exact 2-field shape and NO markdown code fences or bullet lists:
   {"summary":"2 to 3 concise sentences summarizing the key figures for the active report section.","interpretation":"2 to 3 concise sentences objectively interpreting what the numbers indicate (concentrations, pass-rate comparisons, or pending items) without repeating the summary verbatim."}
3. Stay strictly observational — summarize and interpret the data only. Do NOT give prescriptive policy advice, action plans, or workflow recommendations.
4. Respect EARIST Graduate School workflow facts: Thesis Advisers are assigned only AFTER a student passes Title Defense (never mention advising for Title Defense students), and 3rd-attempt dismissal applies ONLY to the Written Comprehensive Examination (never mention dismissals for thesis defenses).
5. Plain institutional English only (no Markdown **, *, #, or backticks). Never echo JSON property names, internal database enums, vendor/AI model names (DeepSeek, OpenAI, Gemini, etc.), "Capstone", or handbook section numbers.`;

    const userPrompt = `<LIVE_ANALYTICS_JSON>\n${params.metricsJson}\n</LIVE_ANALYTICS_JSON>\n\nReturn ONLY the raw JSON object {"summary":"...","interpretation":"..."} for the active report section.`;

    const raw = await this.fetchCompletion(
      params.baseUrl,
      params.apiKey,
      params.model,
      systemPrompt,
      userPrompt,
    );

    if (!raw) {
      return buildDeterministicSummary(params.analytics, params.focusTab);
    }

    try {
      const stripped = raw
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const firstBrace = stripped.indexOf("{");
      const lastBrace = stripped.lastIndexOf("}");
      const jsonText =
        firstBrace !== -1 && lastBrace > firstBrace
          ? stripped.slice(firstBrace, lastBrace + 1)
          : stripped;
      const parsed = JSON.parse(jsonText) as {
        summary?: unknown;
        interpretation?: unknown;
      };

      const summary =
        typeof parsed.summary === "string" ? sanitizeProse(parsed.summary) : "";
      const interpretation =
        typeof parsed.interpretation === "string"
          ? sanitizeProse(parsed.interpretation)
          : "";

      if (!summary || !interpretation) {
        return buildDeterministicSummary(params.analytics, params.focusTab);
      }

      return {
        kind: "summary",
        mode: "llm",
        generatedAt: new Date().toISOString(),
        scopeLabel: params.scopeLabel,
        focusTab: params.focusTab,
        summary,
        interpretation,
      };
    } catch {
      return buildDeterministicSummary(params.analytics, params.focusTab);
    }
  }

  private async callLlmForAnswer(params: {
    apiKey: string;
    model: string;
    baseUrl: string;
    analytics: AnalyticsDashboardPayload;
    metricsJson: string;
    scopeLabel: string;
    focusTab: AnalyticsFocusTab;
    question: string;
  }): Promise<AnalyticsAiAnswerResponse> {
    const systemPrompt = `You are the EARIST Graduate School AI Analytics Assistant helping Graduate School administrators interpret official academic analytical reports.

STRICT RULES:
1. Answer ONLY using the exact numbers, counts, percentages, and program names in <LIVE_ANALYTICS_JSON>. Never invent or guess figures.
2. If the administrator asks for a metric not present in <LIVE_ANALYTICS_JSON>, politely state that the metric is not available in the current filtered report.
3. Respect EARIST Graduate School workflow facts: Thesis Advisers are assigned only AFTER passing Title Defense, and 3rd-attempt dismissal applies ONLY to the Written Comprehensive Examination.
4. Plain text only (no Markdown **, *, #, or backticks). Keep the answer concise, objective, and formal (2 to 5 sentences).
5. Never echo JSON property names, vendor/AI model names (DeepSeek, OpenAI, Gemini, etc.), raw database enums, or "Capstone".`;

    const userPrompt = `<LIVE_ANALYTICS_JSON>\n${params.metricsJson}\n</LIVE_ANALYTICS_JSON>\n\nAdministrator Question: ${params.question}`;

    const raw = await this.fetchCompletion(
      params.baseUrl,
      params.apiKey,
      params.model,
      systemPrompt,
      userPrompt,
    );

    if (!raw) {
      return buildDeterministicAnswer(
        params.analytics,
        params.focusTab,
        params.question,
      );
    }

    const cleaned = sanitizeProse(raw);
    if (!cleaned) {
      return buildDeterministicAnswer(
        params.analytics,
        params.focusTab,
        params.question,
      );
    }

    return {
      kind: "answer",
      mode: "llm",
      generatedAt: new Date().toISOString(),
      scopeLabel: params.scopeLabel,
      focusTab: params.focusTab,
      question: params.question,
      answer: cleaned,
    };
  }

  private async callLlmForPredictiveSummary(params: {
    apiKey: string;
    model: string;
    baseUrl: string;
    predictive: PredictiveAnalyticsPayload;
    metricsJson: string;
    scopeLabel: string;
  }): Promise<AnalyticsAiSummaryResponse> {
    const systemPrompt = `You are the EARIST Graduate School AI Analytics Assistant helping Graduate School administrators interpret backend-verified statistical forecasts and live student residency risk projections.

STRICT RULES:
1. Cite ONLY exact forecasted numbers, confidence intervals, MAPE/RMSE validation metrics, program codes/names, and live residency risk counts present in <PREDICTIVE_ANALYTICS_JSON>. Never invent or alter forecast numbers.
2. Output strictly valid raw JSON with this exact 2-field shape and NO markdown code fences or bullet lists:
   {"summary":"2 to 3 concise sentences summarizing the next-term forecasts and walk-forward validation accuracy.","interpretation":"2 to 3 concise sentences objectively interpreting projected program demand and live student residency delay risk without repeating the summary verbatim."}
3. Respect EARIST Graduate School policy: students do not permanently fail thesis/dissertation defenses (re-defenses extend residency duration), and 3rd-attempt dismissal applies ONLY to the Written Comprehensive Examination.
4. Plain institutional English only (no Markdown **, *, #, or backticks). Never echo JSON property names, vendor/AI model names, or "Capstone".`;

    const userPrompt = `<PREDICTIVE_ANALYTICS_JSON>\n${params.metricsJson}\n</PREDICTIVE_ANALYTICS_JSON>\n\nReturn ONLY the raw JSON object {"summary":"...","interpretation":"..."} for the Predictive Analytics view.`;

    const raw = await this.fetchCompletion(
      params.baseUrl,
      params.apiKey,
      params.model,
      systemPrompt,
      userPrompt,
    );

    if (!raw) {
      return buildDeterministicPredictiveSummary(params.predictive);
    }

    try {
      const stripped = raw
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const firstBrace = stripped.indexOf("{");
      const lastBrace = stripped.lastIndexOf("}");
      const jsonText =
        firstBrace !== -1 && lastBrace > firstBrace
          ? stripped.slice(firstBrace, lastBrace + 1)
          : stripped;
      const parsed = JSON.parse(jsonText) as {
        summary?: unknown;
        interpretation?: unknown;
      };
      const summary =
        typeof parsed.summary === "string" ? sanitizeProse(parsed.summary) : "";
      const interpretation =
        typeof parsed.interpretation === "string"
          ? sanitizeProse(parsed.interpretation)
          : "";
      if (!summary || !interpretation) {
        return buildDeterministicPredictiveSummary(params.predictive);
      }
      return {
        kind: "summary",
        mode: "llm",
        generatedAt: new Date().toISOString(),
        scopeLabel: params.scopeLabel,
        focusTab: "predictive",
        summary,
        interpretation,
      };
    } catch {
      return buildDeterministicPredictiveSummary(params.predictive);
    }
  }

  private async callLlmForPredictiveAnswer(params: {
    apiKey: string;
    model: string;
    baseUrl: string;
    predictive: PredictiveAnalyticsPayload;
    metricsJson: string;
    scopeLabel: string;
    question: string;
  }): Promise<AnalyticsAiAnswerResponse> {
    const systemPrompt = `You are the EARIST Graduate School AI Analytics Assistant helping Graduate School administrators interpret backend-verified statistical forecasts and live student residency risk projections.

STRICT RULES:
1. Answer ONLY using exact forecast numbers, 95% confidence intervals, MAPE/RMSE accuracy figures, program names, and live residency risk counts in <PREDICTIVE_ANALYTICS_JSON>. Never invent figures.
2. If the administrator asks for a metric not present in <PREDICTIVE_ANALYTICS_JSON>, politely state that it is not available in the current forecast snapshot.
3. Plain text only (no Markdown **, *, #, or backticks). Keep the answer concise, objective, and formal (2 to 5 sentences).`;

    const userPrompt = `<PREDICTIVE_ANALYTICS_JSON>\n${params.metricsJson}\n</PREDICTIVE_ANALYTICS_JSON>\n\nAdministrator Question: ${params.question}`;

    const raw = await this.fetchCompletion(
      params.baseUrl,
      params.apiKey,
      params.model,
      systemPrompt,
      userPrompt,
    );

    if (!raw) {
      return buildDeterministicPredictiveAnswer(params.predictive, params.question);
    }

    const cleaned = sanitizeProse(raw);
    if (!cleaned) {
      return buildDeterministicPredictiveAnswer(params.predictive, params.question);
    }

    return {
      kind: "answer",
      mode: "llm",
      generatedAt: new Date().toISOString(),
      scopeLabel: params.scopeLabel,
      focusTab: "predictive",
      question: params.question,
      answer: cleaned,
    };
  }

  private async fetchCompletion(
    baseUrl: string,
    apiKey: string,
    model: string,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AI_ANALYTICS_TIMEOUT_MS);

    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.0,
          max_tokens: AI_ANALYTICS_MAX_TOKENS,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        return null;
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = payload.choices?.[0]?.message?.content;
      return typeof content === "string" && content.trim()
        ? content.trim()
        : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
