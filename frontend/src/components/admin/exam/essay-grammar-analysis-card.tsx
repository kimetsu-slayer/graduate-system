"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClientRequest } from "@/lib/api.client";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  EssayEvaluation,
  EssayGrammarAnalysis,
  EssayGrammarCategory,
  EssayGrammarIssue,
} from "@/types";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  RefreshCw,
  Sparkles,
} from "lucide-react";

type CategoryFilter = "ALL" | EssayGrammarCategory;

const CATEGORY_META: Record<
  EssayGrammarCategory,
  {
    label: string;
    badgeClass: string;
    highlightClass: string;
  }
> = {
  GRAMMAR: {
    label: "Grammar",
    badgeClass: "border-red-200 bg-red-50 text-red-700",
    highlightClass:
      "bg-red-100/80 text-red-950 decoration-red-500 underline decoration-wavy underline-offset-2",
  },
  SPELLING: {
    label: "Spelling",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
    highlightClass:
      "bg-rose-100/80 text-rose-950 decoration-rose-500 underline decoration-wavy underline-offset-2",
  },
  PUNCTUATION: {
    label: "Punctuation",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
    highlightClass:
      "bg-amber-100/85 text-amber-950 decoration-amber-500 underline decoration-dotted underline-offset-2",
  },
  STYLE: {
    label: "Style & Clarity",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
    highlightClass:
      "bg-sky-100/80 text-sky-950 decoration-sky-500 underline decoration-dashed underline-offset-2",
  },
};

function renderHighlightedEssay(
  text: string,
  issues: EssayGrammarIssue[],
  selectedIssueId: string | null,
  onSelectIssue: (id: string) => void,
) {
  const validIssues = [...issues]
    .filter(
      (issue) =>
        issue.offset >= 0 &&
        issue.length > 0 &&
        issue.offset + issue.length <= text.length,
    )
    .sort((a, b) => a.offset - b.offset);

  if (validIssues.length === 0) {
    return <span>{text}</span>;
  }

  const segments: React.ReactNode[] = [];
  let cursor = 0;

  for (const issue of validIssues) {
    if (issue.offset < cursor) continue;
    if (issue.offset > cursor) {
      segments.push(
        <span key={`plain-${cursor}`}>{text.slice(cursor, issue.offset)}</span>,
      );
    }

    const snippet = text.slice(issue.offset, issue.offset + issue.length);
    const meta = CATEGORY_META[issue.category];
    const isSelected = selectedIssueId === issue.id;

    segments.push(
      <button
        key={issue.id}
        type="button"
        onClick={() => onSelectIssue(issue.id)}
        title={`${meta.label}: ${issue.explanation}`}
        className={cn(
          "inline rounded-xs px-0.5 text-left font-normal transition-colors focus:outline-none focus:ring-2 focus:ring-(--earist-primary)/40",
          meta.highlightClass,
          isSelected && "ring-2 ring-(--earist-primary)",
        )}
      >
        {snippet}
      </button>,
    );
    cursor = issue.offset + issue.length;
  }

  if (cursor < text.length) {
    segments.push(<span key={`tail-${cursor}`}>{text.slice(cursor)}</span>);
  }

  return segments;
}

export function EssayGrammarAnalysisCard({
  applicationId,
  evaluation,
}: {
  applicationId: string;
  evaluation: EssayEvaluation | null | undefined;
}) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [showHighlights, setShowHighlights] = useState(false);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  const isEvaluatable =
    evaluation != null &&
    (evaluation.status === "PENDING" || evaluation.status === "COMPLETED");

  const hasSubmittedResponse =
    isEvaluatable &&
    evaluation.responseState === "SUBMITTED" &&
    Boolean(evaluation.responseText?.trim());

  const analysisQuery = useQuery<EssayGrammarAnalysis>({
    queryKey: ["essayGrammarAnalysis", applicationId],
    queryFn: () =>
      apiClientRequest(`/exam/applications/${applicationId}/essay-grammar-analysis`, {
        method: "POST",
        body: JSON.stringify({ mode: "hybrid" }),
      }),
    enabled: hasSubmittedResponse,
    staleTime: 5 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  if (!isEvaluatable) {
    return null;
  }

  if (!hasSubmittedResponse) {
    return (
      <div className="rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray)/50 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-(--earist-secondary)">
          Essay Grammar &amp; Writing Analysis
        </p>
        <p className="mt-1 text-sm text-(--earist-body-text)">
          Grammar analysis is unavailable because no written response was
          submitted.
        </p>
      </div>
    );
  }

  const analysis = analysisQuery.data;
  const responseText = evaluation.responseText ?? "";
  const filteredIssues = (analysis?.issues ?? []).filter(
    (issue) => categoryFilter === "ALL" || issue.category === categoryFilter,
  );
  const grammarMechanicsErrors = analysis
    ? analysis.metrics.categoryCounts.GRAMMAR +
      analysis.metrics.categoryCounts.SPELLING +
      analysis.metrics.categoryCounts.PUNCTUATION
    : 0;
  const styleNotes = analysis ? analysis.metrics.categoryCounts.STYLE : 0;

  const isAdvisorySuggestion = (issue: EssayGrammarIssue): boolean => {
    if (issue.ruleId === "LONG_SENTENCE") return true;
    const s = issue.suggestion.trim();
    if (!s) return false;
    return /^(?:consider|remove|rewrite|split|revise|avoid|clarify|rephrase|omit|shorten|expand|break|\()/i.test(
      s,
    );
  };

  return (
    <div className="space-y-4 rounded-xl border border-(--earist-border-gray) bg-white p-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-(--earist-border-gray) pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-(--earist-primary)">
              Essay Grammar &amp; Writing Analysis
            </h3>
            {analysis ? (
              <Badge
                variant="outline"
                className={cn(
                  "text-[11px] font-medium",
                  analysis.mode === "llm"
                    ? "border-(--earist-primary)/30 bg-(--earist-primary)/5 text-(--earist-primary)"
                    : "border-gray-200 bg-gray-50 text-gray-700",
                )}
              >
                <Sparkles className="mr-1 h-3 w-3" aria-hidden="true" />
                {analysis.mode === "llm"
                  ? "AI-Assisted Analysis"
                  : "Rule-Based Analysis"}
              </Badge>
            ) : null}
          </div>
          <p className="text-xs text-(--earist-body-text)">
            Assistive grammar, mechanics, and writing insight. Final essay score
            remains evaluator-determined.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setSelectedIssueId(null);
            void analysisQuery.refetch();
          }}
          disabled={analysisQuery.isFetching}
        >
          <RefreshCw
            className={cn(
              "mr-1.5 h-3.5 w-3.5",
              analysisQuery.isFetching && "animate-spin",
            )}
            aria-hidden="true"
          />
          {analysisQuery.isFetching ? "Analyzing…" : "Re-analyze"}
        </Button>
      </div>

      {/* Body States */}
      {analysisQuery.isLoading ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
      ) : analysisQuery.isError || !analysis ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50/60 p-4">
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-red-900">
                Unable to load grammar analysis
              </p>
              <p className="text-xs text-red-700">
                You may still review the response and record the official essay
                score.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void analysisQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Quantitative Metrics Strip */}
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray)/60 px-3 py-2.5">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-(--earist-body-text)">
                Words
              </dt>
              <dd className="mt-0.5 text-base font-semibold text-foreground">
                {analysis.metrics.wordCount}
                <span className="ml-1 text-xs font-normal text-(--earist-body-text)">
                  ({analysis.metrics.paragraphCount}{" "}
                  {analysis.metrics.paragraphCount === 1
                    ? "paragraph"
                    : "paragraphs"}
                  )
                </span>
              </dd>
            </div>
            <div className="rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray)/60 px-3 py-2.5">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-(--earist-body-text)">
                Sentences
              </dt>
              <dd className="mt-0.5 text-base font-semibold text-foreground">
                {analysis.metrics.sentenceCount}
                <span className="ml-1 text-xs font-normal text-(--earist-body-text)">
                  ({analysis.metrics.avgWordsPerSentence} avg)
                </span>
              </dd>
            </div>
            <div className="rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray)/60 px-3 py-2.5">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-(--earist-body-text)">
                Grammar &amp; Mechanics
              </dt>
              <dd
                className={cn(
                  "mt-0.5 text-base font-semibold",
                  grammarMechanicsErrors === 0
                    ? "text-emerald-700"
                    : grammarMechanicsErrors <= 3
                      ? "text-amber-700"
                      : "text-red-700",
                )}
              >
                {grammarMechanicsErrors}{" "}
                <span className="text-xs font-normal">
                  {grammarMechanicsErrors === 1 ? "error" : "errors"}
                </span>
              </dd>
            </div>
            <div className="rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray)/60 px-3 py-2.5">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-(--earist-body-text)">
                Style &amp; Clarity
              </dt>
              <dd className="mt-0.5 text-base font-semibold text-foreground">
                {styleNotes}{" "}
                <span className="text-xs font-normal text-(--earist-body-text)">
                  {styleNotes === 1 ? "note" : "notes"}
                </span>
              </dd>
            </div>
            <div className="col-span-2 rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray)/60 px-3 py-2.5 sm:col-span-1">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-(--earist-body-text)">
                Writing Level
              </dt>
              <dd
                className="mt-0.5 truncate text-xs font-semibold text-foreground"
                title={`${analysis.metrics.readabilityLabel} (${analysis.metrics.lexicalDiversity}% lexical diversity)`}
              >
                {analysis.metrics.readabilityLabel}
              </dd>
            </div>
          </dl>

          {/* Writing & Prompt Insight */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray)/40 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-(--earist-secondary)">
                Grammar &amp; Mechanics Insight
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-foreground">
                {analysis.insight.grammarSummary}
              </p>
            </div>
            <div className="rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray)/40 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-(--earist-secondary)">
                Coherence &amp; Prompt Relevance
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-foreground">
                {analysis.insight.coherenceAndRelevance}
              </p>
            </div>
          </div>

          {/* Highlighted Essay Preview + Categorized Issues */}
          {analysis.issues.length === 0 ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-800">
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span>
                No grammar, spelling, or punctuation issues were detected in
                this essay response.
              </span>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Toggle Inline Highlights */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-(--earist-secondary)">
                  Detected Issues ({analysis.issues.length})
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowHighlights((prev) => !prev)}
                  className="h-7 px-2 text-xs"
                >
                  {showHighlights ? (
                    <>
                      <EyeOff className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Hide Highlighted Essay
                    </>
                  ) : (
                    <>
                      <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Highlight Issues in Essay
                    </>
                  )}
                </Button>
              </div>

              {showHighlights ? (
                <div className="rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray)/40 p-4">
                  <p className="text-sm leading-7 break-words whitespace-pre-wrap text-foreground">
                    {renderHighlightedEssay(
                      responseText,
                      filteredIssues,
                      selectedIssueId,
                      (id) =>
                        setSelectedIssueId((current) =>
                          current === id ? null : id,
                        ),
                    )}
                  </p>
                </div>
              ) : null}

              {/* Category Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "ALL", label: "All", count: analysis.issues.length },
                    {
                      key: "GRAMMAR",
                      label: "Grammar",
                      count: analysis.metrics.categoryCounts.GRAMMAR,
                    },
                    {
                      key: "SPELLING",
                      label: "Spelling",
                      count: analysis.metrics.categoryCounts.SPELLING,
                    },
                    {
                      key: "PUNCTUATION",
                      label: "Punctuation",
                      count: analysis.metrics.categoryCounts.PUNCTUATION,
                    },
                    {
                      key: "STYLE",
                      label: "Style & Clarity",
                      count: analysis.metrics.categoryCounts.STYLE,
                    },
                  ] as const
                )
                  .filter((tab) => tab.key === "ALL" || tab.count > 0)
                  .map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setCategoryFilter(tab.key);
                        setSelectedIssueId(null);
                      }}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                        categoryFilter === tab.key
                          ? "border-(--earist-primary) bg-(--earist-primary) text-white"
                          : "border-(--earist-border-gray) bg-white text-(--earist-body-text) hover:bg-(--earist-surface-gray)",
                      )}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  ))}
              </div>

              {/* Issues List */}
              <ul className="space-y-2">
                {filteredIssues.map((issue) => {
                  const meta = CATEGORY_META[issue.category];
                  const isSelected = selectedIssueId === issue.id;
                  const isAdvisory = isAdvisorySuggestion(issue);
                  return (
                    <li
                      key={issue.id}
                      onClick={() =>
                        setSelectedIssueId((current) =>
                          current === issue.id ? null : issue.id,
                        )
                      }
                      className={cn(
                        "cursor-pointer rounded-lg border p-3 transition-colors",
                        isSelected
                          ? "border-(--earist-primary) bg-(--earist-primary)/5"
                          : "border-(--earist-border-gray) bg-white hover:bg-(--earist-surface-gray)/40",
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className={cn("text-[11px]", meta.badgeClass)}
                        >
                          {meta.label}
                        </Badge>
                        {isAdvisory ? (
                          <>
                            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-xs font-medium text-sky-900">
                              &ldquo;{issue.originalText}&hellip;&rdquo;
                            </span>
                            {issue.suggestion ? (
                              <span className="text-xs text-(--earist-body-text)">
                                {issue.suggestion}
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <>
                            <span className="rounded bg-red-50 px-1.5 py-0.5 font-mono text-xs text-red-800 line-through">
                              {issue.originalText}
                            </span>
                            {issue.suggestion ? (
                              <>
                                <span
                                  className="text-xs text-(--earist-body-text)"
                                  aria-hidden="true"
                                >
                                  →
                                </span>
                                <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-xs font-medium text-emerald-800">
                                  {issue.suggestion}
                                </span>
                              </>
                            ) : (
                              <span className="text-xs italic text-(--earist-body-text)">
                                (remove extra space)
                              </span>
                            )}
                          </>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-(--earist-body-text)">
                        {issue.explanation}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
