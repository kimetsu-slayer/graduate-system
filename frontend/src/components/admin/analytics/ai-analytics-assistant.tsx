"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Check,
  ChevronUp,
  Copy,
  Loader2,
  Send,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { apiClientRequest } from "@/lib/api.client";
import type {
  AnalyticsAiAnswerResponse,
  AnalyticsAiResponse,
  AnalyticsAiSummaryResponse,
  AnalyticsDegreeLevel,
  AnalyticsFocusTab,
} from "@/types/analytics";

interface AiAnalyticsAssistantProps {
  isOpen: boolean;
  onToggle: () => void;
  filters: {
    period: string;
    dateFrom: string;
    dateTo: string;
    degreeLevel: "ALL" | AnalyticsDegreeLevel;
    programId: string;
  };
  focusTab: AnalyticsFocusTab;
  scopeSummary: string;
}

const QUICK_PROMPTS_BY_TAB: Record<AnalyticsFocusTab, readonly string[]> = {
  entrance: [
    "Which program has the highest entrance pass rate?",
    "How many applicants are still pending evaluation or missed?",
    "Summarize applicant distribution across programs.",
  ],
  comprehensive: [
    "Which program leads Comprehensive Examination pass rates?",
    "How many examinees failed or reached the 3rd-attempt dismissal limit?",
    "Summarize outcomes across Attempt 1, 2, and 3.",
  ],
  thesis: [
    "Where are most active thesis students currently concentrated?",
    "Summarize concluded defense success rates by stage.",
    "How many students have pending requirements or residency risk?",
  ],
  overview: [
    "Which program has the highest pass rate?",
    "How are students performing in the Comprehensive Examination?",
    "Summarize current thesis stage distribution and pending requirements.",
  ],
  predictive: [
    "Summarize next-term enrollment and entrance applicant forecasts.",
    "What is the walk-forward MAPE and RMSE accuracy of the forecasting models?",
    "How many active students are flagged early for residency delay risk?",
  ],
};

export function AiAnalyticsAssistant({
  isOpen,
  onToggle,
  filters,
  focusTab,
  scopeSummary,
}: AiAnalyticsAssistantProps) {
  const [summary, setSummary] = useState<AnalyticsAiSummaryResponse | null>(
    null,
  );
  const [qaHistory, setQaHistory] = useState<AnalyticsAiAnswerResponse[]>([]);
  const [questionInput, setQuestionInput] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const interpretMutation = useMutation({
    mutationFn: async (question?: string) => {
      return (await apiClientRequest("/admin/analytics/ai-assistant", {
        method: "POST",
        body: JSON.stringify({
          filters: {
            period: filters.period,
            dateFrom:
              filters.period === "CUSTOM" && filters.dateFrom
                ? filters.dateFrom
                : undefined,
            dateTo:
              filters.period === "CUSTOM" && filters.dateTo
                ? filters.dateTo
                : undefined,
            degreeLevel: filters.degreeLevel,
            programId: filters.programId,
          },
          focusTab,
          question: question?.trim() || undefined,
        }),
      })) as AnalyticsAiResponse;
    },
    onSuccess: (res) => {
      setErrorMessage(null);
      if (res.kind === "summary") {
        setSummary(res);
      } else {
        setQaHistory((prev) => [res, ...prev].slice(0, 5));
        setQuestionInput("");
      }
    },
    onError: (err: Error) => {
      setErrorMessage(
        err.message || "Unable to generate analytics interpretation.",
      );
    },
  });

  if (!isOpen) return null;

  const quickPrompts = QUICK_PROMPTS_BY_TAB[focusTab];
  const isSummaryStale =
    Boolean(summary) &&
    (summary!.scopeLabel !== scopeSummary || summary!.focusTab !== focusTab);

  const handleAsk = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || interpretMutation.isPending) return;
    interpretMutation.mutate(trimmed);
  };

  const handleCopySummary = async () => {
    if (!summary || typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    const text = `Report Summary (${summary.scopeLabel})\n\nSummary:\n${summary.summary}\n\nInterpretation:\n${summary.interpretation}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <Card className="border-(--earist-border-gray) bg-white shadow-2xs">
      <CardHeader className="border-b border-(--earist-border-gray) bg-(--earist-surface-gray) px-4 py-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-(--earist-border-gray) bg-white text-(--earist-primary)">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <CardTitle className="text-sm font-bold text-(--earist-primary)">
                AI Analytics Assistant
              </CardTitle>
              <p className="text-xs text-(--earist-body-text)">
                Summarizes and interprets the live filtered academic report ({scopeSummary}).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => interpretMutation.mutate(undefined)}
              disabled={interpretMutation.isPending}
              className="h-8 bg-(--earist-primary) text-xs text-white hover:bg-(--earist-primary)/90"
            >
              {interpretMutation.isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Analyzing...
                </>
              ) : (
                <>
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  {summary ? "Refresh Summary" : "Generate Summary"}
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggle}
              className="h-8 w-8 p-0 text-(--earist-body-text) hover:bg-gray-200"
              aria-label="Collapse AI Analytics Assistant"
            >
              <ChevronUp className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 p-4 text-xs text-(--earist-body-text)">
        {errorMessage && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {errorMessage}
          </div>
        )}

        {!summary ? (
          <div className="rounded-lg border border-dashed border-(--earist-border-gray) bg-(--earist-surface-gray)/50 p-4 text-center">
            <p className="text-xs font-medium text-foreground">
              Click &ldquo;Generate Summary&rdquo; for a concise summary and interpretation of the current filtered report, or ask a question below.
            </p>
          </div>
        ) : (
          <div className="space-y-3 rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray) p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold tracking-wider text-(--earist-primary) uppercase">
                  Report Summary &amp; Interpretation
                </p>
                <Badge
                  variant="outline"
                  className="border-(--earist-border-gray) bg-white text-[11px] font-medium text-(--earist-body-text)"
                >
                  {summary.mode === "llm" ? "AI Summary" : "Standard Summary"}
                </Badge>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-(--earist-body-text)">
                  {summary.scopeLabel}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopySummary()}
                  className="h-7 border-(--earist-border-gray) bg-white px-2 text-[11px] text-(--earist-body-text)"
                >
                  {copied ? (
                    <>
                      <Check className="mr-1 h-3 w-3 text-(--earist-success)" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="mr-1 h-3 w-3" />
                      Copy
                    </>
                  )}
                </Button>
              </div>
            </div>

            {isSummaryStale && (
              <p className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                Active filters or tab changed since this summary was generated. Click &ldquo;Refresh Summary&rdquo; to update.
              </p>
            )}

            <div className="space-y-2.5">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-(--earist-secondary) uppercase">
                  Summary
                </p>
                <p className="mt-1 text-sm leading-relaxed text-foreground">
                  {summary.summary}
                </p>
              </div>

              <div className="border-t border-(--earist-border-gray) pt-2.5">
                <p className="text-[11px] font-semibold tracking-wide text-(--earist-secondary) uppercase">
                  Interpretation
                </p>
                <p className="mt-1 text-sm leading-relaxed text-foreground">
                  {summary.interpretation}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Interactive Follow-Up Q&A */}
        <div className="space-y-2.5 border-t border-(--earist-border-gray) pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={interpretMutation.isPending}
                onClick={() => handleAsk(prompt)}
                className="rounded-full border border-(--earist-border-gray) bg-(--earist-surface-gray) px-2.5 py-1 text-[11px] font-medium text-(--earist-body-text) transition-colors hover:border-(--earist-primary) hover:text-(--earist-primary) disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk(questionInput);
            }}
            className="flex gap-2"
          >
            <Input
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              placeholder="Ask a question about the current filtered report..."
              maxLength={500}
              disabled={interpretMutation.isPending}
              className="h-9 text-xs"
            />
            <Button
              type="submit"
              size="sm"
              disabled={!questionInput.trim() || interpretMutation.isPending}
              className="h-9 bg-(--earist-primary) px-3 text-xs text-white hover:bg-(--earist-primary)/90"
            >
              <Send className="mr-1.5 h-3.5 w-3.5" />
              Ask
            </Button>
          </form>

          {qaHistory.length > 0 && (
            <div className="space-y-2 pt-1">
              {qaHistory.map((item, idx) => (
                <div
                  key={`${item.generatedAt}-${idx}`}
                  className="rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray)/60 p-3"
                >
                  <p className="text-xs font-semibold text-(--earist-primary)">
                    {item.question}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-foreground">
                    {item.answer}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="text-[11px] text-(--earist-body-text)">
          Summaries and interpretations are generated strictly from recorded system figures for administrative reference.
        </p>
      </CardContent>
    </Card>
  );
}
