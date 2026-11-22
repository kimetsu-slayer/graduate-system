"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClientRequest } from "@/lib/api.client";

interface AcademicYearCycleState {
  startMonth: number | null;
  startDay: number | null;
  isConfigured: boolean;
  updatedAt: string | null;
  currentPeriod: {
    value: string;
    label: string;
    rangeLabel: string;
    startDateIso: string;
    endDateIso: string;
  };
}

const MONTH_OPTIONS = [
  { value: 1, label: "January", maxDay: 31 },
  { value: 2, label: "February", maxDay: 28 },
  { value: 3, label: "March", maxDay: 31 },
  { value: 4, label: "April", maxDay: 30 },
  { value: 5, label: "May", maxDay: 31 },
  { value: 6, label: "June", maxDay: 30 },
  { value: 7, label: "July", maxDay: 31 },
  { value: 8, label: "August", maxDay: 31 },
  { value: 9, label: "September", maxDay: 30 },
  { value: 10, label: "October", maxDay: 31 },
  { value: 11, label: "November", maxDay: 30 },
  { value: 12, label: "December", maxDay: 31 },
] as const;

export function AcademicYearCycleCard() {
  const queryClient = useQueryClient();
  const [draftMonth, setDraftMonth] = useState<string | null>(null);
  const [draftDay, setDraftDay] = useState<string | null>(null);

  const { data, isLoading } = useQuery<AcademicYearCycleState>({
    queryKey: ["academicYearCycle"],
    queryFn: async () =>
      (await apiClientRequest(
        "/settings/academic-year-cycle",
      )) as AcademicYearCycleState,
  });

  const effectiveMonth =
    draftMonth ?? (data?.startMonth ? String(data.startMonth) : "");
  const effectiveDay =
    draftDay ?? (data?.startDay ? String(data.startDay) : "");

  const selectedMonthMeta = MONTH_OPTIONS.find(
    (m) => String(m.value) === effectiveMonth,
  );
  const maxDay = selectedMonthMeta?.maxDay ?? 31;

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      startMonth: number | null;
      startDay: number | null;
    }) =>
      (await apiClientRequest("/settings/academic-year-cycle", {
        method: "PUT",
        body: JSON.stringify(payload),
      })) as AcademicYearCycleState,
    onSuccess: (updated) => {
      queryClient.setQueryData(["academicYearCycle"], updated);
      queryClient.invalidateQueries({ queryKey: ["adminAnalytics"] });
      setDraftMonth(null);
      setDraftDay(null);
      toast.success(
        updated.isConfigured
          ? `Academic year cycle saved (${updated.currentPeriod.label}).`
          : "Academic year cycle cleared. Analytics now uses Calendar Year.",
      );
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to save academic year cycle.");
    },
  });

  const handleSave = () => {
    if (!effectiveMonth && !effectiveDay) {
      saveMutation.mutate({ startMonth: null, startDay: null });
      return;
    }
    const m = Number(effectiveMonth);
    const d = Number(effectiveDay);
    if (!Number.isInteger(m) || m < 1 || m > 12) {
      toast.error("Select a valid start month.");
      return;
    }
    if (!Number.isInteger(d) || d < 1 || d > maxDay) {
      toast.error(`Enter a start day between 1 and ${maxDay}.`);
      return;
    }
    saveMutation.mutate({ startMonth: m, startDay: d });
  };

  const handleClear = () => {
    saveMutation.mutate({ startMonth: null, startDay: null });
  };

  return (
    <Card className="border-(--earist-border-gray)">
      <CardHeader className="border-b border-(--earist-border-gray) pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold text-(--earist-primary)">
            <Calendar className="h-4 w-4 text-(--earist-secondary)" />
            Recurring Academic Year Cycle
          </CardTitle>
          {data && (
            <Badge
              variant="outline"
              className="border-(--earist-border-gray) bg-(--earist-surface-gray) text-xs font-medium text-(--earist-body-text)"
            >
              {data.isConfigured ? "Auto-Rollover Active" : "Calendar Year Fallback"}
            </Badge>
          )}
        </div>
        <p className="text-xs text-(--earist-body-text)">
          Set the annual start month and day once. Academic years roll over automatically each year for Analytics &amp; Reports.
        </p>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {isLoading ? (
          <p className="text-xs text-(--earist-body-text)">Loading cycle configuration...</p>
        ) : (
          <>
            {data && (
              <div className="rounded-lg border border-(--earist-border-gray) bg-(--earist-surface-gray) px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-(--earist-primary)">
                  Active Period: {data.currentPeriod.label}
                </span>
                <span className="ml-2 text-(--earist-body-text)">
                  ({data.currentPeriod.rangeLabel})
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ay-start-month"
                  className="mb-1 block text-xs font-medium text-(--earist-secondary)"
                >
                  Academic Year Start Month
                </label>
                <select
                  id="ay-start-month"
                  value={effectiveMonth}
                  onChange={(e) => {
                    const nextMonth = e.target.value;
                    setDraftMonth(nextMonth);
                    if (nextMonth && !effectiveDay) {
                      setDraftDay("1");
                    } else if (nextMonth) {
                      const nextMax =
                        MONTH_OPTIONS.find((m) => String(m.value) === nextMonth)
                          ?.maxDay ?? 31;
                      if (Number(effectiveDay) > nextMax) {
                        setDraftDay(String(nextMax));
                      }
                    }
                  }}
                  className="w-full rounded-lg border border-(--earist-border-gray) bg-white px-3 py-2 text-sm text-foreground focus:border-(--earist-primary) focus:ring-2 focus:ring-(--earist-primary)/20 focus:outline-none"
                >
                  <option value="">Not set (Use Calendar Year)</option>
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={String(m.value)}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ay-start-day"
                  className="mb-1 block text-xs font-medium text-(--earist-secondary)"
                >
                  Start Day (1–{maxDay})
                </label>
                <input
                  id="ay-start-day"
                  type="number"
                  min={1}
                  max={maxDay}
                  disabled={!effectiveMonth}
                  value={effectiveMonth ? effectiveDay : ""}
                  onChange={(e) => setDraftDay(e.target.value)}
                  placeholder="1"
                  className="w-full rounded-lg border border-(--earist-border-gray) bg-white px-3 py-2 text-sm text-foreground disabled:bg-gray-50 disabled:text-gray-400 focus:border-(--earist-primary) focus:ring-2 focus:ring-(--earist-primary)/20 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {data?.isConfigured && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleClear}
                  disabled={saveMutation.isPending}
                  className="border-(--earist-border-gray) text-xs text-(--earist-body-text)"
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Use Calendar Year
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={handleSave}
                disabled={saveMutation.isPending}
                className="bg-(--earist-primary) text-xs text-white hover:bg-(--earist-primary)/90"
              >
                <Save className="mr-1.5 h-3.5 w-3.5" />
                {saveMutation.isPending ? "Saving..." : "Save Cycle"}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
