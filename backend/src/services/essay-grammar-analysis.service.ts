import { ExamRepository } from "../repositories/exam.repository";
import { AppError } from "../utils/AppError";
import { getChatbotLlmConfig } from "./chatbot-llm.service";
import { cleanAssistantReply } from "./chatbot-rag.service";
import {
  analyzeEssayDeterministically,
  computeEssayMetrics,
  mergeAndDeduplicateIssues,
  type EssayGrammarAnalysis,
  type EssayGrammarCategory,
  type EssayGrammarIssue,
  type EssayGrammarSeverity,
} from "./essay-grammar-analyzer.rules";

const ESSAY_LLM_TIMEOUT_MS = 45_000;
const ESSAY_LLM_MAX_TOKENS = 8192;
const MAX_ESSAY_CHARS_FOR_LLM = 8000;
const MAX_LLM_ISSUES = 25;

export interface EssayGrammarAnalysisOptions {
  mode?: "hybrid" | "local";
}

interface RawLlmIssue {
  category?: unknown;
  originalText?: unknown;
  suggestion?: unknown;
  explanation?: unknown;
}

interface RawLlmResponse {
  grammarSummary?: unknown;
  coherenceAndRelevance?: unknown;
  issues?: unknown;
}

function sanitizeProse(text: string): string {
  return cleanAssistantReply(text)
    .replace(/\*\*|__|`/g, "")
    .replace(/^[-*•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeIssueText(text: string): string {
  return text
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Rejects prose that attempts to recommend a numeric score or PASS/FAIL verdict. */
function containsScoreRecommendation(text: string): boolean {
  return /\b(?:recommend(?:ed)?\s+(?:score|grade|rating)|suggested\s+score|score\s+of\s+\d|deserves?\s+(?:a\s+)?\d|\d+\s*(?:out\s+of|\/)\s*\d+\s*points?|should\s+(?:pass|fail))\b/i.test(
    text,
  );
}

function normalizeCategory(raw: unknown): EssayGrammarCategory {
  const upper = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  if (upper === "GRAMMAR" || upper === "SYNTAX" || upper === "USAGE") {
    return "GRAMMAR";
  }
  if (upper === "SPELLING" || upper === "TYPO" || upper === "ORTHOGRAPHY") {
    return "SPELLING";
  }
  if (
    upper === "PUNCTUATION" ||
    upper === "MECHANICS" ||
    upper === "CAPITALIZATION"
  ) {
    return "PUNCTUATION";
  }
  return "STYLE";
}

function defaultSeverityForCategory(
  category: EssayGrammarCategory,
): EssayGrammarSeverity {
  if (category === "GRAMMAR" || category === "SPELLING") return "ERROR";
  if (category === "PUNCTUATION") return "WARNING";
  return "INFO";
}

function parseLlmJson(raw: string): RawLlmResponse | null {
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
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return parsed as RawLlmResponse;
  } catch {
    return null;
  }
}

/**
 * Verifies every LLM-reported issue verbatim against `responseText` so zero
 * hallucinated spans can enter the highlight view.
 */
export function groundLlmIssues(
  responseText: string,
  rawIssues: unknown,
): Array<Omit<EssayGrammarIssue, "id">> {
  if (!Array.isArray(rawIssues) || !responseText) return [];

  const grounded: Array<Omit<EssayGrammarIssue, "id">> = [];
  const usedOffsets = new Set<string>();

  for (const item of rawIssues.slice(0, MAX_LLM_ISSUES)) {
    if (!item || typeof item !== "object") continue;
    const candidate = item as RawLlmIssue;
    const rawOriginal =
      typeof candidate.originalText === "string" ? candidate.originalText : "";
    const trimmedOriginal = rawOriginal.trim();
    const suggestion =
      typeof candidate.suggestion === "string"
        ? sanitizeIssueText(candidate.suggestion)
        : "";
    const explanation =
      typeof candidate.explanation === "string"
        ? sanitizeProse(candidate.explanation)
        : "";

    if (!trimmedOriginal || trimmedOriginal.length > 140) continue;
    if (!suggestion || !explanation) continue;
    if (trimmedOriginal === suggestion) continue;

    // Locate verbatim span in responseText (skip already-used exact occurrences)
    let searchFrom = 0;
    let foundIndex = -1;
    while (searchFrom < responseText.length) {
      const idx = responseText.indexOf(trimmedOriginal, searchFrom);
      if (idx === -1) break;
      const key = `${idx}:${trimmedOriginal.length}`;
      if (!usedOffsets.has(key)) {
        foundIndex = idx;
        usedOffsets.add(key);
        break;
      }
      searchFrom = idx + 1;
    }

    if (foundIndex === -1) continue;

    const category = normalizeCategory(candidate.category);
    grounded.push({
      category,
      severity: defaultSeverityForCategory(category),
      ruleId: `LLM_${category}`,
      originalText: trimmedOriginal,
      suggestion,
      explanation,
      offset: foundIndex,
      length: trimmedOriginal.length,
      source: "llm",
    });
  }

  return grounded;
}

async function fetchLlmEssayCompletion(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  questionText: string;
  responseText: string;
}): Promise<string | null> {
  const systemPrompt = `You are an objective academic writing and English grammar analyzer assisting Graduate School faculty evaluators at EARIST.

STRICT RULES:
1. Analyze ONLY the applicant's written response inside <ESSAY_RESPONSE> with reference to <ESSAY_PROMPT>.
2. Output strictly valid raw JSON with this exact shape and NO markdown code fences:
   {
     "grammarSummary": "2 to 3 concise plain-text sentences objectively summarizing grammar accuracy, sentence structure, mechanics, and academic tone.",
     "coherenceAndRelevance": "1 to 2 concise plain-text sentences objectively noting idea organization and how completely the response addresses the prompt (including whether all numbered prompt items were addressed if the prompt contains multiple questions).",
     "issues": [
       {
         "category": "GRAMMAR | SPELLING | PUNCTUATION | STYLE",
         "originalText": "exact verbatim substring copied character-for-character from ESSAY_RESPONSE",
         "suggestion": "concise corrected wording",
         "explanation": "brief objective explanation of the rule or improvement"
       }
     ]
   }
3. ZERO HALLUCINATION & STRICT PRECISION: Every "originalText" MUST appear verbatim in <ESSAY_RESPONSE> (short focused phrase of 1 to 10 words). Do NOT invent errors on grammatically correct sentences. If the essay has no clear grammar, spelling, or punctuation errors, return "issues": [].
4. ASSISTIVE ONLY (NO GRADING): NEVER suggest, estimate, or recommend a numerical score, grade, percentage, or PASS/FAIL verdict. Final scoring belongs exclusively to the human evaluator.
5. PLAIN INSTITUTIONAL ENGLISH ONLY: No Markdown (*, **, #, backticks), no bullet lists, and NEVER mention AI model or vendor names (DeepSeek, OpenAI, Gemini, GPT, Claude, etc.).`;

  const truncatedResponse = params.responseText.slice(0, MAX_ESSAY_CHARS_FOR_LLM);
  const userPrompt = `<ESSAY_PROMPT>\n${params.questionText.slice(0, 1500)}\n</ESSAY_PROMPT>\n\n<ESSAY_RESPONSE>\n${truncatedResponse}\n</ESSAY_RESPONSE>\n\nReturn ONLY the raw JSON object.`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ESSAY_LLM_TIMEOUT_MS);

  try {
    const response = await fetch(`${params.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify({
        model: params.model,
        temperature: 0.0,
        max_tokens: ESSAY_LLM_MAX_TOKENS,
        response_format: { type: "json_object" },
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
      choices?: Array<{ message?: { content?: string | null } }>;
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

/**
 * Pure hybrid essay analyzer used by both the authenticated API endpoint and
 * the empirical evaluation benchmark (`verify-essay-grammar.mjs`).
 */
export async function analyzeEssayTextHybrid(params: {
  applicationId: string;
  questionText: string;
  responseText: string;
  responseState: "SUBMITTED" | "BLANK" | "MISSING";
  mode?: "hybrid" | "local";
  llmFetcher?: typeof fetchLlmEssayCompletion;
}): Promise<EssayGrammarAnalysis> {
  const analyzedAt = new Date().toISOString();
  const deterministic = analyzeEssayDeterministically(
    params.questionText,
    params.responseText,
  );

  // Blank/missing responses or explicit local mode never invoke the LLM
  if (
    params.responseState !== "SUBMITTED" ||
    !params.responseText.trim() ||
    params.mode === "local"
  ) {
    return {
      applicationId: params.applicationId,
      mode: "local-grammar",
      analyzedAt,
      responseState: params.responseState,
      metrics: deterministic.metrics,
      insight: deterministic.insight,
      issues: deterministic.issues,
    };
  }

  const { apiKey, model, baseUrl } = getChatbotLlmConfig();
  const fetcher = params.llmFetcher ?? fetchLlmEssayCompletion;
  if (!apiKey && !params.llmFetcher) {
    return {
      applicationId: params.applicationId,
      mode: "local-grammar",
      analyzedAt,
      responseState: params.responseState,
      metrics: deterministic.metrics,
      insight: deterministic.insight,
      issues: deterministic.issues,
    };
  }

  const rawLlm = await fetcher({
    baseUrl,
    apiKey,
    model,
    questionText: params.questionText,
    responseText: params.responseText,
  });

  if (!rawLlm) {
    return {
      applicationId: params.applicationId,
      mode: "local-grammar",
      analyzedAt,
      responseState: params.responseState,
      metrics: deterministic.metrics,
      insight: deterministic.insight,
      issues: deterministic.issues,
    };
  }

  const parsed = parseLlmJson(rawLlm);
  if (!parsed) {
    return {
      applicationId: params.applicationId,
      mode: "local-grammar",
      analyzedAt,
      responseState: params.responseState,
      metrics: deterministic.metrics,
      insight: deterministic.insight,
      issues: deterministic.issues,
    };
  }

  const rawGrammarSummary =
    typeof parsed.grammarSummary === "string"
      ? sanitizeProse(parsed.grammarSummary)
      : "";
  const rawCoherence =
    typeof parsed.coherenceAndRelevance === "string"
      ? sanitizeProse(parsed.coherenceAndRelevance)
      : "";

  const safeGrammarSummary =
    rawGrammarSummary && !containsScoreRecommendation(rawGrammarSummary)
      ? rawGrammarSummary
      : deterministic.insight.grammarSummary;
  const safeCoherence =
    rawCoherence && !containsScoreRecommendation(rawCoherence)
      ? rawCoherence
      : deterministic.insight.coherenceAndRelevance;

  const llmGroundedIssues = groundLlmIssues(params.responseText, parsed.issues);
  const mergedIssues = mergeAndDeduplicateIssues([
    ...deterministic.issues.map(({ id: _id, ...rest }) => rest),
    ...llmGroundedIssues,
  ]);
  const updatedMetrics = computeEssayMetrics(params.responseText, mergedIssues);

  return {
    applicationId: params.applicationId,
    mode: "llm",
    analyzedAt,
    responseState: params.responseState,
    metrics: updatedMetrics,
    insight: {
      grammarSummary: safeGrammarSummary,
      coherenceAndRelevance: safeCoherence,
    },
    issues: mergedIssues,
  };
}

export class EssayGrammarAnalysisService {
  constructor(private readonly examRepo = new ExamRepository()) {}

  async analyzeApplicationEssay(
    applicationId: string,
    options: EssayGrammarAnalysisOptions = {},
  ): Promise<EssayGrammarAnalysis> {
    const app = await this.examRepo.getApplicationDetail(applicationId);
    if (!app) {
      throw new AppError("Exam record not found.", 404);
    }

    const evaluation = app.essayEvaluation;
    if (
      evaluation.status !== "PENDING" &&
      evaluation.status !== "COMPLETED"
    ) {
      throw new AppError(
        ("reason" in evaluation && evaluation.reason) ||
          "Essay grammar analysis is unavailable for this examination record.",
        409,
      );
    }

    const requestedMode = options.mode === "local" ? "local" : "hybrid";
    return analyzeEssayTextHybrid({
      applicationId: app.id,
      questionText: evaluation.question.questionText,
      responseText: evaluation.responseText ?? "",
      responseState: evaluation.responseState,
      mode: requestedMode,
    });
  }
}
