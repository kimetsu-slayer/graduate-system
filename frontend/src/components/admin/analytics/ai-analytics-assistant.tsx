"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronUp,
  Lightbulb,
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

const QUICK_PROMPTS = [
  "Which program has the highest pass rate?",
  "Summarize current thesis delays and pending requirements.",
  "How are students performing in the Comprehensive Examination?",
] as const;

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

  const handleAsk = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || interpretMutation.isPending) return;
    interpretMutation.mutate(trimmed);
  };

  return (
    <Card className="border-(--earist-border-gray) bg-white shadow-2xs print:break-inside-avoid">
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
                Interprets and summarizes the live filtered academic report ({scopeSummary}).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 print:hidden">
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
              Click &ldquo;Generate Summary&rdquo; to synthesize the current filtered analytics report, or ask a question below.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray) p-3.5">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold tracking-wider text-(--earist-primary) uppercase">
                  Report Summary
                </p>
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-(--earist-border-gray) bg-white text-[11px] font-medium text-(--earist-body-text)"
                  >
                    {summary.mode === "llm" ? "AI Summary" : "Standard Summary"}
                  </Badge>
                  <span className="text-[11px] text-(--earist-body-text)">
                    {summary.scopeLabel}
                  </span>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-foreground">
                {summary.executiveSummary}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-2 rounded-lg border border-(--earist-border-gray) border-l-4 border-l-(--earist-success) bg-white p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-(--earist-success)" />
                  <span>Key Findings</span>
                </div>
                <ul className="space-y-1.5 text-xs text-(--earist-body-text)">
                  {summary.keyFindings.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="font-bold text-(--earist-success)">
                        &bull;
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 rounded-lg border border-(--earist-border-gray) border-l-4 border-l-(--earist-warning) bg-white p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-(--earist-warning)" />
                  <span>Areas Needing Attention</span>
                </div>
                <ul className="space-y-1.5 text-xs text-(--earist-body-text)">
                  {summary.areasForAttention.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="font-bold text-(--earist-warning)">
                        &bull;
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 rounded-lg border border-(--earist-border-gray) border-l-4 border-l-(--earist-primary) bg-white p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <Lightbulb className="h-4 w-4 shrink-0 text-(--earist-primary)" />
                  <span>Suggested Actions</span>
                </div>
                <ul className="space-y-1.5 text-xs text-(--earist-body-text)">
                  {summary.suggestedActions.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="font-bold text-(--earist-primary)">
                        &bull;
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Interactive Follow-Up Q&A */}
        <div className="space-y-2.5 border-t border-(--earist-border-gray) pt-3 print:hidden">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_PROMPTS.map((prompt) => (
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
          Summaries are generated strictly from recorded system figures for decision support. Official academic and policy decisions remain under Graduate School administration.
        </p>
      </CardContent>
    </Card>
  );
}
