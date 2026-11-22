import { describe, expect, it, vi } from "vitest";
import {
  analyzeEssayTextHybrid,
  EssayGrammarAnalysisService,
  groundLlmIssues,
} from "../../../src/services/essay-grammar-analysis.service";
import examRoutes from "../../../src/routes/exam.routes";

const PROMPT =
  "Discuss how graduate research will strengthen your professional leadership and analytical capacity.";

describe("essay-grammar-analysis.service (Phase 2 hybrid LLM + deterministic engine)", () => {
  it("grounds valid LLM issues verbatim and discards hallucinated or no-op spans", () => {
    const responseText =
      "Graduate research allow leaders to evaluate institutional problems objectively.";
    const grounded = groundLlmIssues(responseText, [
      {
        category: "GRAMMAR",
        originalText: "research allow",
        suggestion: "research allows",
        explanation:
          "Singular subject 'research' requires the singular verb 'allows'.",
      },
      {
        category: "GRAMMAR",
        originalText: "this phrase is not in the essay",
        suggestion: "corrected phrase",
        explanation: "Hallucinated span must be discarded.",
      },
      {
        category: "STYLE",
        originalText: "objectively",
        suggestion: "objectively",
        explanation: "No-op suggestion must be discarded.",
      },
    ]);

    expect(grounded).toHaveLength(1);
    expect(grounded[0]).toMatchObject({
      category: "GRAMMAR",
      originalText: "research allow",
      suggestion: "research allows",
      offset: responseText.indexOf("research allow"),
      length: "research allow".length,
      source: "llm",
    });
  });

  it("combines deterministic baseline with grounded LLM insight and deduplicates overlapping detections", async () => {
    const responseText =
      "Many students is eager to pursue graduate study, and research allow deeper reflection on policy decisions.";

    const mockFetcher = vi.fn().mockResolvedValue(
      JSON.stringify({
        grammarSummary:
          "The response communicates a clear academic goal but contains two subject-verb agreement errors that reduce grammatical precision.",
        coherenceAndRelevance:
          "The essay directly connects graduate study and research to policy reflection, aligning with the prompt.",
        issues: [
          {
            category: "GRAMMAR",
            originalText: "students is",
            suggestion: "students are",
            explanation: "Plural subject requires plural verb.",
          },
          {
            category: "GRAMMAR",
            originalText: "research allow",
            suggestion: "research allows",
            explanation: "Singular uncountable noun 'research' takes 'allows'.",
          },
        ],
      }),
    );

    const result = await analyzeEssayTextHybrid({
      applicationId: "app-1",
      questionText: PROMPT,
      responseText,
      responseState: "SUBMITTED",
      mode: "hybrid",
      llmFetcher: mockFetcher,
    });

    expect(mockFetcher).toHaveBeenCalledTimes(1);
    expect(result.mode).toBe("llm");
    expect(result.issues).toHaveLength(2);
    expect(result.issues.map((i) => i.originalText)).toEqual([
      "students is",
      "research allow",
    ]);
    // Rule engine takes priority for "students is", LLM adds "research allow"
    expect(result.issues[0].source).toBe("rule");
    expect(result.issues[1].source).toBe("llm");
    expect(result.metrics.issueCount).toBe(2);
    expect(result.metrics.categoryCounts.GRAMMAR).toBe(2);
    expect(result.insight.grammarSummary).toContain("subject-verb agreement");
  });

  it("blocks LLM insight text that attempts to recommend a numerical score or PASS/FAIL verdict", async () => {
    const responseText =
      "Graduate research strengthens evidence-based decision-making across educational institutions.";

    const mockFetcher = vi.fn().mockResolvedValue(
      JSON.stringify({
        grammarSummary:
          "The writing is strong and deserves a recommended score of 19/20 points.",
        coherenceAndRelevance:
          "The applicant should pass because the essay answers the prompt clearly.",
        issues: [],
      }),
    );

    const result = await analyzeEssayTextHybrid({
      applicationId: "app-2",
      questionText: PROMPT,
      responseText,
      responseState: "SUBMITTED",
      mode: "hybrid",
      llmFetcher: mockFetcher,
    });

    expect(result.mode).toBe("llm");
    expect(result.insight.grammarSummary).not.toMatch(/19\/20|recommended score/i);
    expect(result.insight.coherenceAndRelevance).not.toMatch(/should pass/i);
  });

  it("falls back seamlessly to local-grammar when LLM fails or returns malformed JSON", async () => {
    const responseText = "Reserch helps graduate studnets grow.";
    const failingFetcher = vi.fn().mockResolvedValue("not valid json {{{");

    const result = await analyzeEssayTextHybrid({
      applicationId: "app-3",
      questionText: PROMPT,
      responseText,
      responseState: "SUBMITTED",
      mode: "hybrid",
      llmFetcher: failingFetcher,
    });

    expect(result.mode).toBe("local-grammar");
    expect(result.issues).toHaveLength(2);
    expect(result.issues.map((i) => i.suggestion)).toEqual([
      "Research",
      "students",
    ]);
  });

  it("skips LLM invocation for BLANK/MISSING responses and explicit local mode", async () => {
    const mockFetcher = vi.fn();

    const blankResult = await analyzeEssayTextHybrid({
      applicationId: "app-4",
      questionText: PROMPT,
      responseText: "",
      responseState: "BLANK",
      mode: "hybrid",
      llmFetcher: mockFetcher,
    });
    expect(blankResult.mode).toBe("local-grammar");
    expect(blankResult.metrics.wordCount).toBe(0);
    expect(mockFetcher).not.toHaveBeenCalled();

    const localResult = await analyzeEssayTextHybrid({
      applicationId: "app-5",
      questionText: PROMPT,
      responseText: "Graduate study fosters rigorous analytical thinking.",
      responseState: "SUBMITTED",
      mode: "local",
      llmFetcher: mockFetcher,
    });
    expect(localResult.mode).toBe("local-grammar");
    expect(mockFetcher).not.toHaveBeenCalled();
  });

  it("validates application authority in EssayGrammarAnalysisService (404 missing, 409 unavailable, 200 valid)", async () => {
    const fakeRepo = {
      getApplicationDetail: vi.fn(),
    };
    const service = new EssayGrammarAnalysisService(fakeRepo as any);

    fakeRepo.getApplicationDetail.mockResolvedValueOnce(null);
    await expect(service.analyzeApplicationEssay("missing")).rejects.toMatchObject({
      statusCode: 404,
    });

    fakeRepo.getApplicationDetail.mockResolvedValueOnce({
      id: "staff-review-id",
      essayEvaluation: {
        status: "STAFF_REVIEW",
        reason: "Essay evaluation is unavailable.",
      },
    });
    await expect(
      service.analyzeApplicationEssay("staff-review-id"),
    ).rejects.toMatchObject({ statusCode: 409 });

    fakeRepo.getApplicationDetail.mockResolvedValueOnce({
      id: "valid-app",
      essayEvaluation: {
        status: "PENDING",
        questionId: "q-essay",
        question: { questionText: PROMPT },
        responseText:
          "Graduate research strengthens evidence-based decision-making.",
        responseState: "SUBMITTED",
        maximumScore: 20,
        essayScore: null,
        evaluator: null,
        evaluatedAt: null,
      },
    });
    const analysis = await service.analyzeApplicationEssay("valid-app", {
      mode: "local",
    });
    expect(analysis.applicationId).toBe("valid-app");
    expect(analysis.mode).toBe("local-grammar");
    expect(analysis.metrics.wordCount).toBe(5);
    expect(analysis.issues).toEqual([]);
  });

  it("registers POST essay grammar analysis endpoints behind authenticateJWT and requireEssayEvaluationAccess", () => {
    const layers = (examRoutes as any).stack ?? [];
    const routes = layers
      .filter((l: any) => l.route)
      .map((l: any) => ({
        path: l.route.path,
        methods: Object.keys(l.route.methods),
        handlers: l.route.stack.map((s: any) => s.name),
      }));

    const primary = routes.find(
      (r: any) =>
        r.path === "/applications/:id/essay-grammar-analysis" &&
        r.methods.includes("post"),
    );
    const alias = routes.find(
      (r: any) =>
        r.path === "/essay-evaluations/:id/grammar-analysis" &&
        r.methods.includes("post"),
    );

    expect(primary).toBeDefined();
    expect(primary.handlers).toContain("authenticateJWT");
    expect(primary.handlers).toContain("requireEssayEvaluationAccess");
    expect(alias).toBeDefined();
    expect(alias.handlers).toContain("authenticateJWT");
    expect(alias.handlers).toContain("requireEssayEvaluationAccess");
  });
});
