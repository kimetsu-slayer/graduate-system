"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClientRequest } from "@/lib/api.client";
import {
  strikeSettingsQueryKey,
  type StrikeConnectionStatus,
  type StrikeSettingsConfig,
} from "@/lib/strike-plagiarism";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CheckCircle2,
  Loader2,
  PlugZap,
  Save,
  ShieldCheck,
  XCircle,
} from "lucide-react";

export function StrikeSettingsTab() {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<{
    requireBeforeFinal?: boolean;
    similarityThreshold?: string;
    aiAdvisoryThreshold?: string;
  }>({});
  const [connectionResult, setConnectionResult] =
    useState<StrikeConnectionStatus | null>(null);

  const { data, isLoading } = useQuery<StrikeSettingsConfig>({
    queryKey: strikeSettingsQueryKey,
    queryFn: async () =>
      (await apiClientRequest(
        "/thesis/plagiarism/settings",
      )) as StrikeSettingsConfig,
  });

  const requireBeforeFinal = draft.requireBeforeFinal ?? data?.required ?? false;
  const similarityThreshold =
    draft.similarityThreshold ?? String(data?.similarityThreshold ?? 20);
  const aiAdvisoryThreshold =
    draft.aiAdvisoryThreshold ?? String(data?.aiAdvisoryThreshold ?? 20);

  const saveMutation = useMutation({
    mutationFn: async () =>
      (await apiClientRequest("/thesis/plagiarism/settings", {
        method: "PUT",
        body: JSON.stringify({
          requireStrikeBeforeFinal: requireBeforeFinal,
          similarityThreshold: Number(similarityThreshold),
          aiAdvisoryThreshold: Number(aiAdvisoryThreshold),
        }),
      })) as StrikeSettingsConfig,
    onSuccess: (updated) => {
      queryClient.setQueryData(strikeSettingsQueryKey, updated);
      setDraft({});
      toast.success("STRIKE Plagiarism & AI Policy settings saved.");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to save STRIKE settings.");
    },
  });

  const testConnectionMutation = useMutation({
    mutationFn: async () =>
      (await apiClientRequest(
        "/thesis/plagiarism/health",
      )) as StrikeConnectionStatus,
    onSuccess: (result) => {
      setConnectionResult(result);
      if (result.reachable) {
        toast.success("StrikePlagiarism API connection verified.");
      } else {
        toast.error(result.message);
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || "Connection test failed.");
    },
  });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 pt-6 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#e02b20]" />
          Loading STRIKE Plagiarism &amp; AI Policy…
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="border-b border-gray-100 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#333333]">
                <ShieldCheck className="h-5 w-5 text-[#e02b20]" />
                STRIKE Plagiarism &amp; AI-Generated Content Policy
              </CardTitle>
              <p className="mt-1 text-xs text-gray-500">
                Configure institutional Final Defense clearance gates,
                similarity thresholds, and StrikePlagiarism.com API health.
              </p>
            </div>
            <Badge
              className={
                data?.apiConfigured
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }
            >
              {data?.apiConfigured
                ? "API Key Configured"
                : "API Not Configured"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          {/* Require STRIKE toggle */}
          <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <Label
                htmlFor="strike-required-toggle"
                className="text-sm font-semibold text-[#333333]"
              >
                Require STRIKE Clearance Before Final Defense
              </Label>
              <p className="text-xs text-gray-600">
                When enabled, students must achieve a STRIKE similarity score
                strictly below the maximum threshold on their exact Chapters
                1–5 Final Manuscript before Final Adviser review, Final Defense
                application, and scheduling.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 shrink-0">
              <input
                id="strike-required-toggle"
                type="checkbox"
                checked={requireBeforeFinal}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    requireBeforeFinal: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-gray-300 accent-[#e02b20]"
              />
              <span className="text-xs font-semibold text-[#333333]">
                {requireBeforeFinal ? "Required" : "Optional"}
              </span>
            </label>
          </div>

          {/* Thresholds */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="strike-sim-threshold" className="text-xs font-semibold">
                Maximum Similarity Threshold (%)
              </Label>
              <Input
                id="strike-sim-threshold"
                type="number"
                min={1}
                max={50}
                step={0.5}
                value={similarityThreshold}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    similarityThreshold: e.target.value,
                  }))
                }
              />
              <p className="text-[11px] text-gray-500">
                Manuscripts strictly below this percentage (default &lt; 20%)
                are marked Eligible / Cleared.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="strike-ai-threshold" className="text-xs font-semibold">
                AI Content Advisory Highlight Threshold (%)
              </Label>
              <Input
                id="strike-ai-threshold"
                type="number"
                min={1}
                max={100}
                step={1}
                value={aiAdvisoryThreshold}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    aiAdvisoryThreshold: e.target.value,
                  }))
                }
              />
              <p className="text-[11px] text-gray-500">
                Highlights StrikePlagiarism AI indicators for Adviser &amp;
                Admin human review per EARIST Manual §15 (advisory only).
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-blue-100 bg-blue-50/70 p-3 text-xs text-blue-900">
            <strong>Strict 1-to-1 Student Check Policy:</strong> Every thesis
            starts with 1 allowed completed STRIKE check. If a student&apos;s
            manuscript exceeds the similarity threshold, Administrators can
            review and grant a <strong>+1 Re-Check</strong> from{" "}
            <strong>Thesis Management → STRIKE Verification</strong>.
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={testConnectionMutation.isPending}
              onClick={() => testConnectionMutation.mutate()}
            >
              {testConnectionMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <PlugZap className="mr-2 h-4 w-4 text-[#e02b20]" />
              )}
              Test STRIKE Connection (0 Credits)
            </Button>

            <Button
              type="button"
              className="bg-[#e02b20] text-white hover:bg-[#c82319]"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Save STRIKE Policy
            </Button>
          </div>

          {connectionResult && (
            <div
              className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs ${
                connectionResult.reachable
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-red-200 bg-red-50 text-red-900"
              }`}
            >
              {connectionResult.reachable ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              )}
              <div className="space-y-0.5">
                <p className="font-semibold">{connectionResult.message}</p>
                <p className="text-[11px] opacity-80">
                  Endpoint: {connectionResult.apiUrl}
                  {connectionResult.httpStatus !== null
                    ? ` · HTTP ${connectionResult.httpStatus}`
                    : ""}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
