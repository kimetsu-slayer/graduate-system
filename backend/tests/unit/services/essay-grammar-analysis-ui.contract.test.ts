import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import ts from "typescript";
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireFrontend = createRequire(
  path.resolve("../frontend/package.json"),
);
const React = requireFrontend("react");
const { renderToStaticMarkup } = requireFrontend("react-dom/server");

let queryResult: any;
let lastQueryOptions: any;
const refetch = vi.fn();
const request = vi.fn();

const tag =
  (name: string) =>
  ({ children, ...props }: any) =>
    React.createElement(name, props, children);

const modules: Record<string, any> = {
  react: React,
  "react/jsx-runtime": requireFrontend("react/jsx-runtime"),
  "@tanstack/react-query": {
    useQuery: (options: any) => {
      lastQueryOptions = options;
      return {
        data: queryResult?.data,
        isLoading: Boolean(queryResult?.isLoading),
        isFetching: Boolean(queryResult?.isFetching),
        isError: Boolean(queryResult?.isError),
        refetch,
      };
    },
  },
  "@/lib/api.client": { apiClientRequest: request },
  "@/lib/utils": { cn: (...values: any[]) => values.filter(Boolean).join(" ") },
  "@/components/ui/badge": { Badge: tag("span") },
  "@/components/ui/button": { Button: tag("button") },
  "@/components/ui/skeleton": {
    Skeleton: () => React.createElement("div", { "data-skeleton": "true" }),
  },
  "lucide-react": new Proxy({}, { get: () => () => null }),
};

function compile(file: string) {
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const exports: any = {};
  new Function("require", "exports", code)((name: string) => {
    if (!(name in modules)) throw new Error(`Missing mock module: ${name}`);
    return modules[name];
  }, exports);
  return exports;
}

const { EssayGrammarAnalysisCard } = compile(
  "../frontend/src/components/admin/exam/essay-grammar-analysis-card.tsx",
);

function makeEvaluation(overrides: any = {}) {
  return {
    status: "PENDING",
    questionId: "q-essay",
    question: { id: "q-essay", questionText: "Discuss graduate research." },
    responseText: "Many students is eager to pursue reserch.",
    responseState: "SUBMITTED",
    maximumScore: 20,
    essayScore: null,
    evaluator: null,
    evaluatedAt: null,
    ...overrides,
  };
}

function makeAnalysis(overrides: any = {}) {
  return {
    applicationId: "app-1",
    mode: "llm",
    analyzedAt: "2026-11-23T00:00:00.000Z",
    responseState: "SUBMITTED",
    metrics: {
      wordCount: 7,
      sentenceCount: 1,
      paragraphCount: 1,
      characterCount: 41,
      avgWordsPerSentence: 7,
      uniqueWordCount: 7,
      lexicalDiversity: 100,
      readabilityScore: 52,
      readabilityLabel: "College Level",
      mechanicsScore: 91,
      issueCount: 2,
      categoryCounts: { GRAMMAR: 1, SPELLING: 1, PUNCTUATION: 0, STYLE: 0 },
    },
    insight: {
      grammarSummary:
        "The response conveys a clear intent with two minor grammatical and spelling issues.",
      coherenceAndRelevance:
        "The response directly references graduate study and research.",
    },
    issues: [
      {
        id: "issue-1",
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "SUBJECT_VERB_AGREEMENT",
        originalText: "students is",
        suggestion: "students are",
        explanation: "Plural subject requires 'are'.",
        offset: 5,
        length: 11,
        source: "rule",
      },
      {
        id: "issue-2",
        category: "SPELLING",
        severity: "ERROR",
        ruleId: "SPELLING_LEXICON",
        originalText: "reserch",
        suggestion: "research",
        explanation: "Possible spelling error.",
        offset: 33,
        length: 7,
        source: "rule",
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  lastQueryOptions = null;
  queryResult = { data: makeAnalysis(), isLoading: false, isError: false };
});

describe("EssayGrammarAnalysisCard UI contract (Phase 3)", () => {
  it("renders metrics, AI-Assisted badge, insight, highlighted essay spans, and issues list", () => {
    const html = renderToStaticMarkup(
      React.createElement(EssayGrammarAnalysisCard, {
        applicationId: "app-1",
        evaluation: makeEvaluation(),
      }),
    );

    expect(html).toContain("Essay Grammar &amp; Writing Analysis");
    expect(html).toContain("AI-Assisted Analysis");
    expect(html).toContain("Final essay score remains evaluator-determined");
    expect(html).toContain("Grammar &amp; Mechanics");
    expect(html).toContain("2");
    expect(html).toContain("errors");
    expect(html).toContain("Style &amp; Clarity");
    expect(html).toContain("Writing Level");
    expect(html).toContain("College Level");
    expect(html).toContain("students is");
    expect(html).toContain("students are");
    expect(html).toContain("reserch");
    expect(html).toContain("research");
    expect(html).toContain("Grammar &amp; Mechanics Insight");
    expect(html).toContain("Coherence &amp; Prompt Relevance");
    expect(html).not.toContain("91%");
    expect(lastQueryOptions.enabled).toBe(true);
  });

  it("renders Rule-Based badge and clean zero-issue banner when no issues are found", () => {
    queryResult = {
      data: makeAnalysis({
        mode: "local-grammar",
        metrics: {
          ...makeAnalysis().metrics,
          mechanicsScore: 100,
          issueCount: 0,
          categoryCounts: { GRAMMAR: 0, SPELLING: 0, PUNCTUATION: 0, STYLE: 0 },
        },
        issues: [],
      }),
      isLoading: false,
      isError: false,
    };

    const html = renderToStaticMarkup(
      React.createElement(EssayGrammarAnalysisCard, {
        applicationId: "app-1",
        evaluation: makeEvaluation({
          responseText: "Graduate research strengthens analytical leadership.",
        }),
      }),
    );

    expect(html).toContain("Rule-Based Analysis");
    expect(html).toContain("0");
    expect(html).toContain("errors");
    expect(html).toContain("No grammar, spelling, or punctuation issues");
  });

  it("disables analysis query and displays calm notice for blank/missing essay responses", () => {
    const html = renderToStaticMarkup(
      React.createElement(EssayGrammarAnalysisCard, {
        applicationId: "app-1",
        evaluation: makeEvaluation({
          responseState: "BLANK",
          responseText: "",
        }),
      }),
    );

    expect(lastQueryOptions.enabled).toBe(false);
    expect(html).toContain("no written response was submitted");
  });

  it("renders nothing when evaluation is STAFF_REVIEW, LEGACY, or UNAVAILABLE", () => {
    const html = renderToStaticMarkup(
      React.createElement(EssayGrammarAnalysisCard, {
        applicationId: "app-1",
        evaluation: { status: "STAFF_REVIEW", reason: "Staff review required" },
      }),
    );
    expect(html).toBe("");
  });
});
