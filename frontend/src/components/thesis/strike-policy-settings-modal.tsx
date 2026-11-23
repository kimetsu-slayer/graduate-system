"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClientRequest } from "@/lib/api.client";
import {
  strikeAdminQueueQueryKey,
  strikeSettingsQueryKey,
  type StrikeConnectionStatus,
  type StrikeSettingsConfig,
} from "@/lib/strike-plagiarism";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CheckCircle2,
  Loader2,
  PlugZap,
  Save,
  ShieldCheck,
  XCircle,
} from "lucide-react";

interface StrikePolicySettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function StrikePolicySettingsModal({
  open,
  onOpenChange,
}: StrikePolicySettingsModalProps) {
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
    enabled: open,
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
    onSuccess: async (updated) => {
      queryClient.setQueryData(strikeSettingsQueryKey, updated);
      await queryClient.invalidateQueries({
        queryKey: strikeAdminQueueQueryKey,
      });
      setDraft({});
      toast.success("STRIKE Plagiarism & AI Policy settings saved.");
      onOpenChange(false);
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

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && saveMutation.isPending) return;
    if (!nextOpen) {
      setDraft({});
      setConnectionResult(null);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-[#333333]">
              <ShieldCheck className="h-5 w-5 text-[#e02b20]" />
              STRIKE Policy Settings
            </DialogTitle>
            {data && (
              <Badge
                className={
                  data.apiConfigured
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                }
              >
                {data.apiConfigured ? "API Configured" : "API Not Configured"}
              </Badge>
            )}
          </div>
          <DialogDescription className="text-xs">
            Configure Final Defense plagiarism clearance gates, similarity
            thresholds, and StrikePlagiarism.com API health under the Graduate
            School&apos;s Plagiarism and Research Ethics guidelines (Manual
            §7.22.3 &amp; §15).
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#e02b20]" />
            Loading STRIKE policy settings…
          </div>
        ) : (
          <div className="space-y-4">
            {/* Require STRIKE toggle */}
            <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <Label
                  htmlFor="strike-modal-required-toggle"
                  className="text-xs font-semibold text-[#333333]"
                >
                  Require STRIKE Clearance Before Final Defense
                </Label>
                <p className="text-[11px] text-gray-600">
                  Enforces a cleared STRIKE check strictly below the similarity
                  threshold on the exact Chapters 1–5 Final Manuscript before
                  Final Adviser review and defense scheduling.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 shrink-0">
                <input
                  id="strike-modal-required-toggle"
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
                <Label
                  htmlFor="strike-modal-sim-threshold"
                  className="text-xs font-semibold"
                >
                  Maximum Similarity Threshold (%)
                </Label>
                <Input
                  id="strike-modal-sim-threshold"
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
                  Strictly below this % (default &lt; 20%) is marked Cleared.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="strike-modal-ai-threshold"
                  className="text-xs font-semibold"
                >
                  AI Advisory Highlight Threshold (%)
                </Label>
                <Input
                  id="strike-modal-ai-threshold"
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
                  Highlights numeric AI indicators for Adviser &amp; Committee
                  human review (Manual §15.1.6.3).
                </p>
              </div>
            </div>

            {/* Connection test result */}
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
          </div>
        )}

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={testConnectionMutation.isPending || isLoading}
            onClick={() => testConnectionMutation.mutate()}
          >
            {testConnectionMutation.isPending ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <PlugZap className="mr-1.5 h-3.5 w-3.5 text-[#e02b20]" />
            )}
            Test Connection (0 Credits)
          </Button>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saveMutation.isPending}
              onClick={() => handleClose(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-[#e02b20] text-white hover:bg-[#c82319]"
              disabled={saveMutation.isPending || isLoading}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-3.5 w-3.5" />
              )}
              Save Policy
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
