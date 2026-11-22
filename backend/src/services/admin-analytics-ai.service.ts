import {
  AdminAnalyticsService,
  type AnalyticsDashboardPayload,
  type AnalyticsQueryFilters,
} from "./admin-analytics.service";
import { getChatbotLlmConfig } from "./chatbot-llm.service";
import { cleanAssistantReply } from "./chatbot-rag.service";

const AI_ANALYTICS_TIMEOUT_MS = 25_000;
const AI_ANALYTICS_MAX_TOKENS = 2400;

export type AnalyticsFocusTab =
  | "overview"
  | "entrance"
  | "comprehensive"
  | "thesis";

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
  executiveSummary: string;
  keyFindings: string[];
  areasForAttention: string[];
  suggestedActions: string[];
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

function sanitizeLine(text: string): string {
  return cleanAssistantReply(text)
    .replace(/\*\*|__|`/g, "")
    .replace(/^[-*•]\s+/, "")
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
      focusTab,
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
      programs: data.entranceEvaluation.programPerformance.map((p) => ({
        program: p.programName,
        code: p.programCode,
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
      programs: data.comprehensiveExam.byProgram.map((p) => ({
        program: p.programName,
        code: p.programCode,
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

/** Deterministic, zero-hallucination fallback summary computed purely from live metrics. */
export function buildDeterministicSummary(
  data: AnalyticsDashboardPayload,
  focusTab: AnalyticsFocusTab,
): AnalyticsAiSummaryResponse {
  const ent = data.entranceEvaluation.summary;
  const comp = data.comprehensiveExam.summary;
  const th = data.thesisProgress;
  const ops = th.operationalMetrics;
  const scopeLabel = `${data.meta.appliedFilters.periodLabel} · ${data.meta.appliedFilters.programLabel}`;

  const summaryParts: string[] = [];
  if (ent.totalApplicants > 0) {
    const passText =
      ent.scoredExaminees > 0
        ? `with an entrance examination pass rate of ${ent.passRate.toFixed(1)}% (${ent.passed + ent.passedReconsidered} of ${ent.scoredExaminees} scored)`
        : "with no scored entrance examinations recorded yet";
    summaryParts.push(
      `Across ${scopeLabel}, ${ent.totalApplicants} applicant${ent.totalApplicants === 1 ? "" : "s"} were recorded (${ent.totalExaminees} examinees, ${ent.promotedToEnrolled} promoted to enrolled), ${passText}.`,
    );
  } else {
    summaryParts.push(
      `No entrance examination applicants were recorded for ${scopeLabel}.`,
    );
  }

  if (comp.totalExaminees > 0) {
    summaryParts.push(
      `In the Written Comprehensive Examination, ${comp.passed} of ${comp.totalExaminees} examinees passed (${comp.passRate.toFixed(1)}% pass rate across decided examinees).`,
    );
  }

  summaryParts.push(
    `In thesis and dissertation monitoring, ${ops.activeStudents} student${ops.activeStudents === 1 ? "" : "s"} ${ops.activeStudents === 1 ? "is" : "are"} active across defense stages (${th.stageCounts.title} Title, ${th.stageCounts.proposal} Proposal, ${th.stageCounts.final} Final) and ${ops.completedCount} ${ops.completedCount === 1 ? "has" : "have"} completed Final Defense.`,
  );

  const keyFindings: string[] = [];
  if (ent.highestPassingProgram) {
    keyFindings.push(
      `${ent.highestPassingProgram.programName} recorded the highest entrance examination pass rate at ${ent.highestPassingProgram.passRate.toFixed(1)}% (${ent.highestPassingProgram.scoredExaminees} scored).`,
    );
  }
  if (ent.averageScorePercent !== null) {
    const breakdown =
      ent.averageMcqPercent !== null && ent.averageEssayPercent !== null
        ? ` (Multiple-Choice avg: ${ent.averageMcqPercent.toFixed(1)}%, Essay avg: ${ent.averageEssayPercent.toFixed(1)}%)`
        : "";
    keyFindings.push(
      `Overall entrance examination average score is ${ent.averageScorePercent.toFixed(1)}%${breakdown}.`,
    );
  }
  if (comp.totalExaminees > 0) {
    const topComp = data.comprehensiveExam.byProgram[0];
    keyFindings.push(
      topComp
        ? `Comprehensive Examination covers ${comp.totalExaminees} examinees across ${comp.totalAttempts} recorded attempts; ${topComp.programName} leads at ${topComp.passRate.toFixed(1)}% pass rate.`
        : `Comprehensive Examination covers ${comp.totalExaminees} examinees across ${comp.totalAttempts} recorded attempts.`,
    );
  }
  const concludedTotal = th.defenseSuccessRates.reduce(
    (acc, r) => acc + r.totalConcluded,
    0,
  );
  if (concludedTotal > 0) {
    const passedDefenses = th.defenseSuccessRates.reduce(
      (acc, r) => acc + r.passed,
      0,
    );
    keyFindings.push(
      `${passedDefenses} of ${concludedTotal} concluded oral defenses resulted in a Passed verdict.`,
    );
  }
  if (keyFindings.length === 0) {
    keyFindings.push(
      "Insufficient scored records in the selected filter window to highlight program-level trends.",
    );
  }

  const areasForAttention: string[] = [];
  if (ent.pendingEvaluation > 0) {
    areasForAttention.push(
      `${ent.pendingEvaluation} entrance examination${ent.pendingEvaluation === 1 ? "" : "s"} remain pending essay evaluation or final scoring.`,
    );
  }
  if (ent.missed > 0) {
    areasForAttention.push(
      `${ent.missed} scheduled entrance examination appointment${ent.missed === 1 ? "" : "s"} were missed.`,
    );
  }
  if (comp.dismissedThirdAttempt > 0) {
    areasForAttention.push(
      `${comp.dismissedThirdAttempt} student${comp.dismissedThirdAttempt === 1 ? "" : "s"} reached the 3rd-attempt dismissal threshold in the Comprehensive Examination.`,
    );
  }
  if (ops.delayedStudentsCount > 0) {
    areasForAttention.push(
      `${ops.delayedStudentsCount} enrolled student${ops.delayedStudentsCount === 1 ? "" : "s"} are flagged for residency risk (${ops.overstayingCount} overstaying, ${ops.approachingLimitCount} approaching limit).`,
    );
  }
  if (ops.pendingRequirementsCount > 0) {
    areasForAttention.push(
      `${ops.pendingRequirementsCount} active thesis student${ops.pendingRequirementsCount === 1 ? "" : "s"} currently have pending requirements or review blockers.`,
    );
  }
  if (areasForAttention.length === 0) {
    areasForAttention.push(
      "No immediate operational bottlenecks or residency flags were detected in the selected scope.",
    );
  }

  const suggestedActions: string[] = [];
  if (ent.pendingEvaluation > 0) {
    suggestedActions.push(
      "Prioritize grading pending entrance examination essays so applicant results and COR enrollment steps can proceed.",
    );
  }
  if (ops.pendingRequirementsCount > 0) {
    suggestedActions.push(
      "Review the Thesis & Dissertation Progress Masterlist filtered to Pending Requirements in the Reports tab to clear adviser assignments and pending defense applications.",
    );
  }
  if (ops.delayedStudentsCount > 0) {
    suggestedActions.push(
      "Follow up with students listed in the Delayed / Residency Risk Students report and coordinate progress reviews with their advisers.",
    );
  }
  if (comp.failedRetakeEligible > 0) {
    suggestedActions.push(
      `Coordinate retake guidance for the ${comp.failedRetakeEligible} student${comp.failedRetakeEligible === 1 ? "" : "s"} eligible for a subsequent Comprehensive Examination attempt.`,
    );
  }
  if (suggestedActions.length === 0) {
    suggestedActions.push(
      "Export the filtered rosters from the Reports tab for routine Graduate School Office documentation and monitoring.",
    );
  }

  return {
    kind: "summary",
    mode: "local-summary",
    generatedAt: new Date().toISOString(),
    scopeLabel,
    focusTab,
    executiveSummary: summaryParts.join(" "),
    keyFindings,
    areasForAttention,
    suggestedActions,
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
    const compTop = data.comprehensiveExam.byProgram[0];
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
  } else if (/(thesis|dissertation|defense|delay|residency|pending|bottleneck)/i.test(lower)) {
    answer = `Within ${scopeLabel}, there are ${ops.activeStudents} active thesis/dissertation students (${th.stageCounts.title} in Title Defense, ${th.stageCounts.proposal} in Proposal Defense, ${th.stageCounts.final} in Final Defense) and ${ops.completedCount} completed. Currently, ${ops.delayedStudentsCount} enrolled students are flagged for residency risk (${ops.overstayingCount} overstaying, ${ops.approachingLimitCount} approaching limit) and ${ops.pendingRequirementsCount} active thesis students have pending requirements.`;
  } else if (/(comprehensive|comp exam|wce|dismiss)/i.test(lower)) {
    answer = `Within ${scopeLabel}, ${comp.totalExaminees} students took the Comprehensive Examination across ${comp.totalAttempts} attempts: ${comp.passed} passed (${comp.passRate.toFixed(1)}% pass rate), ${comp.failedRetakeEligible} did not pass (retake eligible), ${comp.dismissedThirdAttempt} were dismissed on their 3rd attempt, and ${comp.pending} remain pending.`;
  } else {
    const summary = buildDeterministicSummary(data, focusTab);
    answer = `${summary.executiveSummary} ${summary.areasForAttention[0] ?? ""}`.trim();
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

export class AdminAnalyticsAiService {
  private analyticsService = new AdminAnalyticsService();

  async interpret(request: AnalyticsAiRequest): Promise<AnalyticsAiResponse> {
    const focusTab: AnalyticsFocusTab =
      request.focusTab === "entrance" ||
      request.focusTab === "comprehensive" ||
      request.focusTab === "thesis"
        ? request.focusTab
        : "overview";

    const question =
      typeof request.question === "string"
        ? request.question.trim().slice(0, 500)
        : "";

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
    const systemPrompt = `You are the EARIST Graduate School AI Analytics Assistant helping Graduate School administrators interpret and summarize official academic analytics reports.

STRICT RULES:
1. Cite ONLY exact numbers, counts, percentages, and program names present in <LIVE_ANALYTICS_JSON>. Never invent, estimate, or extrapolate any figure or program not in the JSON.
2. Output strictly valid JSON with this exact shape and no extra markdown code fences:
   {"executiveSummary":"2-3 concise sentences","keyFindings":["..."],"areasForAttention":["..."],"suggestedActions":["..."]}
3. Provide 2 to 4 concise, plain-text items in each array (no Markdown symbols like **, *, #, or backticks).
4. Use formal, clear institutional English. Never echo JSON property names (such as highestPassingProgram or focusTab), internal database enums, vendor/AI model names (DeepSeek, OpenAI, Gemini, etc.), "Capstone", or handbook section numbers.
5. Focus your interpretation primarily on the active report section while keeping institutional context accurate.`;

    const userPrompt = `<LIVE_ANALYTICS_JSON>\n${params.metricsJson}\n</LIVE_ANALYTICS_JSON>\n\nReturn ONLY the raw JSON object (no surrounding prose or code fences) summarizing this report.`;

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
        executiveSummary?: unknown;
        keyFindings?: unknown;
        areasForAttention?: unknown;
        suggestedActions?: unknown;
      };

      const executiveSummary =
        typeof parsed.executiveSummary === "string"
          ? sanitizeLine(parsed.executiveSummary)
          : "";
      const keyFindings = Array.isArray(parsed.keyFindings)
        ? parsed.keyFindings
            .filter((v): v is string => typeof v === "string")
            .map(sanitizeLine)
            .filter(Boolean)
            .slice(0, 5)
        : [];
      const areasForAttention = Array.isArray(parsed.areasForAttention)
        ? parsed.areasForAttention
            .filter((v): v is string => typeof v === "string")
            .map(sanitizeLine)
            .filter(Boolean)
            .slice(0, 5)
        : [];
      const suggestedActions = Array.isArray(parsed.suggestedActions)
        ? parsed.suggestedActions
            .filter((v): v is string => typeof v === "string")
            .map(sanitizeLine)
            .filter(Boolean)
            .slice(0, 5)
        : [];

      if (
        !executiveSummary ||
        keyFindings.length === 0 ||
        areasForAttention.length === 0 ||
        suggestedActions.length === 0
      ) {
        return buildDeterministicSummary(params.analytics, params.focusTab);
      }

      return {
        kind: "summary",
        mode: "llm",
        generatedAt: new Date().toISOString(),
        scopeLabel: params.scopeLabel,
        focusTab: params.focusTab,
        executiveSummary,
        keyFindings,
        areasForAttention,
        suggestedActions,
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
3. Plain text only (no Markdown **, *, #, or backticks). Keep the answer concise, formal, and directly actionable (3 to 6 sentences).
4. Never echo JSON property names (such as highestPassingProgram or focusTab), vendor/AI model names (DeepSeek, OpenAI, Gemini, etc.), raw database enums, or "Capstone".`;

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

    const cleaned = cleanAssistantReply(raw).replace(/\*\*|__|`/g, "").trim();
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
      return typeof content === "string" && content.trim() ? content.trim() : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
