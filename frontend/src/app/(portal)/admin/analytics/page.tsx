"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  FileCheck2,
  FileText,
  GraduationCap,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { apiClientBlob, apiClientRequest } from "@/lib/api.client";
import { AnalyticsHeader } from "@/components/admin/analytics/analytics-header";
import { AnalyticsKpiRow } from "@/components/admin/analytics/analytics-kpi-row";
import { AiAnalyticsAssistant } from "@/components/admin/analytics/ai-analytics-assistant";
import { EntranceEvaluationTab } from "@/components/admin/analytics/entrance-evaluation-tab";
import { ComprehensiveExamTab } from "@/components/admin/analytics/comprehensive-exam-tab";
import { ThesisProgressTab } from "@/components/admin/analytics/thesis-progress-tab";
import { ReportsTab } from "@/components/admin/analytics/reports-tab";
import { PredictiveAnalyticsTab } from "@/components/admin/analytics/predictive-analytics-tab";
import type {
  AnalyticsDashboardPayload,
  AnalyticsDegreeLevel,
  AnalyticsFocusTab,
  AnalyticsReportKey,
  AnalyticsReportPayload,
  PredictiveAnalyticsPayload,
  ThesisMasterlistStatusFilter,
} from "@/types/analytics";

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function downloadUtf8Csv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
) {
  const escape = (v: string | number | null | undefined) =>
    `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    headers.map(escape).join(","),
    ...rows.map((r) => r.map(escape).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  triggerBlobDownload(blob, filename);
}

export default function AdminAnalyticsPage() {
  const [selectedPeriod, setSelectedPeriod] = useState("CURRENT");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedDegreeLevel, setSelectedDegreeLevel] = useState<
    "ALL" | AnalyticsDegreeLevel
  >("ALL");
  const [selectedProgramId, setSelectedProgramId] = useState("ALL");
  const [activeTab, setActiveTab] = useState<
    "entrance" | "comprehensive" | "thesis" | "predictive" | "reports"
  >("entrance");
  const [forecastHorizon, setForecastHorizon] = useState<number>(2);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);

  // Reports tab state
  const [selectedReportKey, setSelectedReportKey] =
    useState<AnalyticsReportKey>("entrance-passers");
  const [thesisStatus, setThesisStatus] =
    useState<ThesisMasterlistStatusFilter>("ALL");
  const [reportSearch, setReportSearch] = useState("");
  const [exportState, setExportState] = useState<"csv" | "pdf" | null>(null);

  const buildFilterQueryString = () => {
    const params = new URLSearchParams();
    params.set("period", selectedPeriod);
    if (selectedPeriod === "CUSTOM") {
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
    }
    if (selectedDegreeLevel !== "ALL") {
      params.set("degreeLevel", selectedDegreeLevel);
    }
    if (selectedProgramId !== "ALL") {
      params.set("programId", selectedProgramId);
    }
    return params.toString();
  };

  const filterQs = buildFilterQueryString();

  const {
    data: analytics,
    isLoading: analyticsLoading,
    isError: analyticsError,
    error: analyticsErrorObj,
    refetch: refetchAnalytics,
  } = useQuery<AnalyticsDashboardPayload>({
    queryKey: ["adminAnalytics", filterQs],
    queryFn: async () =>
      (await apiClientRequest(
        `/admin/analytics?${filterQs}`,
      )) as AnalyticsDashboardPayload,
  });

  const {
    data: activeReport,
    isLoading: reportLoading,
    isError: reportError,
  } = useQuery<AnalyticsReportPayload>({
    queryKey: [
      "adminAnalyticsReport",
      selectedReportKey,
      thesisStatus,
      filterQs,
      reportSearch,
    ],
    queryFn: async () => {
      const qs = new URLSearchParams(filterQs);
      if (reportSearch.trim()) qs.set("search", reportSearch.trim());
      if (selectedReportKey === "thesis-masterlist" && thesisStatus !== "ALL") {
        qs.set("thesisStatus", thesisStatus);
      }
      return (await apiClientRequest(
        `/admin/analytics/reports/${selectedReportKey}?${qs.toString()}`,
      )) as AnalyticsReportPayload;
    },
    enabled: activeTab === "reports",
  });

  const {
    data: predictiveData,
    isLoading: predictiveLoading,
    isError: predictiveError,
    refetch: refetchPredictive,
  } = useQuery<PredictiveAnalyticsPayload>({
    queryKey: [
      "adminAnalyticsPredictive",
      selectedDegreeLevel,
      selectedProgramId,
      forecastHorizon,
    ],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (selectedDegreeLevel !== "ALL") {
        qs.set("degreeLevel", selectedDegreeLevel);
      }
      if (selectedProgramId !== "ALL") {
        qs.set("programId", selectedProgramId);
      }
      qs.set("horizon", String(forecastHorizon));
      return (await apiClientRequest(
        `/admin/analytics/predictive?${qs.toString()}`,
      )) as PredictiveAnalyticsPayload;
    },
    enabled: activeTab === "predictive",
  });

  const handleDegreeLevelChange = (next: "ALL" | AnalyticsDegreeLevel) => {
    setSelectedDegreeLevel(next);
    if (next !== "ALL" && selectedProgramId !== "ALL" && analytics) {
      const prog = analytics.meta.programs.find(
        (p) => p.id === selectedProgramId,
      );
      if (prog && prog.degreeLevel !== next) {
        setSelectedProgramId("ALL");
      }
    }
  };

  const currentPeriodOption = analytics?.meta.availablePeriods.find(
    (p) => p.isCurrent,
  );
  const effectiveSelectedPeriod =
    selectedPeriod === "CURRENT"
      ? (currentPeriodOption?.value ?? "CURRENT")
      : selectedPeriod;

  const isDefaultPeriod =
    selectedPeriod === "CURRENT" ||
    Boolean(currentPeriodOption && selectedPeriod === currentPeriodOption.value);

  const hasActiveFilters =
    !isDefaultPeriod ||
    selectedDegreeLevel !== "ALL" ||
    selectedProgramId !== "ALL";

  const handleResetFilters = () => {
    setSelectedPeriod("CURRENT");
    setDateFrom("");
    setDateTo("");
    setSelectedDegreeLevel("ALL");
    setSelectedProgramId("ALL");
  };

  const handleOpenReport = (
    key: AnalyticsReportKey,
    nextThesisStatus: ThesisMasterlistStatusFilter = "ALL",
  ) => {
    setSelectedReportKey(key);
    setThesisStatus(nextThesisStatus);
    setReportSearch("");
    setActiveTab("reports");
  };

  const resolveActivePdfReportKey = (): AnalyticsReportKey => {
    if (activeTab === "reports") return selectedReportKey;
    if (activeTab === "entrance") return "entrance-program-summary";
    if (activeTab === "comprehensive") return "comp-exam-program-summary";
    return "thesis-masterlist";
  };

  const handleExportPdf = async () => {
    const key = resolveActivePdfReportKey();
    setExportState("pdf");
    try {
      const qs = new URLSearchParams(filterQs);
      if (activeTab === "reports") {
        if (reportSearch.trim()) qs.set("search", reportSearch.trim());
        if (key === "thesis-masterlist" && thesisStatus !== "ALL") {
          qs.set("thesisStatus", thesisStatus);
        }
      }
      const { blob, filename } = await apiClientBlob(
        `/admin/analytics/reports/${key}/pdf?${qs.toString()}`,
      );
      const resolvedPeriod =
        analytics?.meta.appliedFilters.period ?? effectiveSelectedPeriod;
      const safePeriod = resolvedPeriod.replace(/[^A-Za-z0-9_-]/g, "_");
      triggerBlobDownload(blob, filename || `EARIST_${key}_${safePeriod}.pdf`);
      toast.success("Official PDF report downloaded.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to download PDF report.",
      );
    } finally {
      setExportState(null);
    }
  };

  const handleExportCsv = async () => {
    const resolvedPeriod =
      analytics?.meta.appliedFilters.period ?? effectiveSelectedPeriod;
    const safePeriod = resolvedPeriod.replace(/[^A-Za-z0-9_-]/g, "_");

    if (activeTab === "reports") {
      setExportState("csv");
      try {
        const payload =
          activeReport ??
          ((await apiClientRequest(
            `/admin/analytics/reports/${selectedReportKey}?${filterQs}`,
          )) as AnalyticsReportPayload);
        downloadUtf8Csv(
          `EARIST_${payload.reportKey}_${safePeriod}.csv`,
          payload.columns.map((c) => c.label),
          payload.rows.map((row) => payload.columns.map((col) => row[col.key])),
        );
        toast.success(`Downloaded ${payload.title} (CSV).`);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to export CSV report.",
        );
      } finally {
        setExportState(null);
      }
      return;
    }

    if (!analytics) return;

    if (activeTab === "entrance") {
      downloadUtf8Csv(
        `EARIST_Entrance_Evaluation_${safePeriod}.csv`,
        [
          "Program",
          "Degree Level",
          "Applicants",
          "Examinees",
          "Passed",
          "Reconsidered",
          "Failed",
          "Pending",
          "Enrolled",
          "Pass Rate (%)",
          "Avg MCQ (%)",
          "Avg Essay (%)",
          "Avg Total (%)",
        ],
        analytics.entranceEvaluation.programPerformance.map((p) => [
          p.programName,
          p.degreeLevel === "DOCTORAL" ? "Doctoral" : "Master's",
          p.applicants,
          p.examinees,
          p.passed,
          p.passedReconsidered,
          p.failed,
          p.pendingEvaluation,
          p.enrolled,
          p.passRate.toFixed(1),
          p.avgMcqPercent !== null ? p.avgMcqPercent.toFixed(1) : "",
          p.avgEssayPercent !== null ? p.avgEssayPercent.toFixed(1) : "",
          p.avgTotalPercent !== null ? p.avgTotalPercent.toFixed(1) : "",
        ]),
      );
      toast.success("Downloaded Entrance Evaluation summary (CSV).");
      return;
    }

    if (activeTab === "comprehensive") {
      downloadUtf8Csv(
        `EARIST_Comprehensive_Exam_${safePeriod}.csv`,
        [
          "Program",
          "Degree Level",
          "Examinees",
          "Passed",
          "Failed (Retake)",
          "Dismissed (3rd)",
          "Pending",
          "Pass Rate (%)",
        ],
        analytics.comprehensiveExam.byProgram.map((p) => [
          p.programName,
          p.degreeLevel === "DOCTORAL" ? "Doctoral" : "Master's",
          p.examinees,
          p.passed,
          p.failed,
          p.dismissed,
          p.pending,
          p.passRate.toFixed(1),
        ]),
      );
      toast.success("Downloaded Comprehensive Examination summary (CSV).");
      return;
    }

    if (activeTab === "predictive" && predictiveData) {
      downloadUtf8Csv(
        `EARIST_Predictive_Program_Outlook_${safePeriod}.csv`,
        [
          "Program Code",
          "Program Name",
          "Degree Level",
          "Last Term Enrolled",
          "Forecast Next Term Enrolled",
          "Enrolled Growth (%)",
          "Last Term Applicants",
          "Forecast Next Term Applicants",
          "Forecast WCE Pass Rate (%)",
          "Forecast Completed Theses",
          "Demand Signal",
        ],
        predictiveData.programOutlook.map((p) => [
          p.programCode,
          p.programName,
          p.degreeLevel === "DOCTORAL" ? "Doctoral" : "Master's",
          p.lastTermEnrolled,
          p.forecastNextTermEnrolled,
          p.enrolledGrowthPercent.toFixed(1),
          p.lastTermApplicants,
          p.forecastNextTermApplicants,
          p.forecastWcePassRate.toFixed(1),
          p.forecastCompletedTheses,
          p.demandSignal,
        ]),
      );
      toast.success("Downloaded Predictive Program Growth Outlook (CSV).");
      return;
    }

    downloadUtf8Csv(
      `EARIST_Thesis_Progress_${safePeriod}.csv`,
      [
        "Defense Stage",
        "Concluded",
        "Passed",
        "Re-defense",
        "Revision/Failed",
        "Pass Rate (%)",
      ],
      analytics.thesisProgress.defenseSuccessRates.map((r) => [
        r.stageLabel,
        r.totalConcluded,
        r.passed,
        r.redefenseRequired,
        r.revisionOrFailed,
        r.passRate.toFixed(1),
      ]),
    );
    toast.success("Downloaded Thesis & Dissertation progress summary (CSV).");
  };

  const focusTab: AnalyticsFocusTab =
    activeTab === "reports" ? "overview" : activeTab;

  const scopeSummary = analytics
    ? `${analytics.meta.appliedFilters.periodLabel} · ${analytics.meta.appliedFilters.programLabel}`
    : "Current filters";

  return (
    <div className="space-y-6 pb-12">
      {/* Header + Single Global Filter Bar */}
      <AnalyticsHeader
        selectedPeriod={effectiveSelectedPeriod}
        onPeriodChange={setSelectedPeriod}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        selectedDegreeLevel={selectedDegreeLevel}
        onDegreeLevelChange={handleDegreeLevelChange}
        selectedProgramId={selectedProgramId}
        onProgramIdChange={setSelectedProgramId}
        availablePeriods={analytics?.meta.availablePeriods ?? []}
        programs={analytics?.meta.programs ?? []}
        activeAcademicYearLabel={analytics?.meta.activeAcademicYearLabel}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        onExportCsv={() => void handleExportCsv()}
        onExportPdf={() => void handleExportPdf()}
        exportDisabled={!analytics}
        isExportingCsv={exportState === "csv"}
        isExportingPdf={exportState === "pdf"}
        isAiAssistantOpen={isAiAssistantOpen}
        onToggleAiAssistant={() => setIsAiAssistantOpen((prev) => !prev)}
      />

      {/* AI Analytics Assistant Panel (Objective 5) */}
      <AiAnalyticsAssistant
        isOpen={isAiAssistantOpen}
        onToggle={() => setIsAiAssistantOpen((prev) => !prev)}
        filters={{
          period: effectiveSelectedPeriod,
          dateFrom,
          dateTo,
          degreeLevel: selectedDegreeLevel,
          programId: selectedProgramId,
        }}
        focusTab={focusTab}
        scopeSummary={scopeSummary}
      />

      {analyticsLoading ? (
        <Card className="border-(--earist-border-gray) bg-white">
          <CardContent className="p-8 text-center text-xs text-(--earist-body-text)">
            Loading live academic analytics...
          </CardContent>
        </Card>
      ) : analyticsError || !analytics ? (
        <Card className="border-(--earist-border-gray) bg-white">
          <CardContent className="space-y-3 p-6 text-center">
            <p className="text-xs text-red-600">
              {analyticsErrorObj instanceof Error
                ? analyticsErrorObj.message
                : "Unable to load academic analytics."}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetchAnalytics()}
              className="text-xs"
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* 4 Truthful Top KPI Cards */}
          <AnalyticsKpiRow kpis={analytics.kpis} />

          {/* 5 Clean Tabs */}
          <Tabs
            value={activeTab}
            onValueChange={(v) =>
              setActiveTab(
                v as
                  | "entrance"
                  | "comprehensive"
                  | "thesis"
                  | "predictive"
                  | "reports",
              )
            }
            className="space-y-6"
          >
            <div className="rounded-xl border border-(--earist-border-gray) bg-white px-2 py-1.5 shadow-2xs">
              <TabsList className="h-auto flex-wrap gap-1.5 bg-transparent p-0">
                <TabsTrigger
                  value="entrance"
                  className="h-9 gap-1.5 rounded-lg px-3.5 text-xs font-semibold data-[state=active]:bg-(--earist-primary) data-[state=active]:text-white"
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  Entrance Evaluation
                </TabsTrigger>

                <TabsTrigger
                  value="comprehensive"
                  className="h-9 gap-1.5 rounded-lg px-3.5 text-xs font-semibold data-[state=active]:bg-(--earist-primary) data-[state=active]:text-white"
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  Comprehensive Examination
                </TabsTrigger>

                <TabsTrigger
                  value="thesis"
                  className="h-9 gap-1.5 rounded-lg px-3.5 text-xs font-semibold data-[state=active]:bg-(--earist-primary) data-[state=active]:text-white"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Thesis &amp; Dissertation Progress
                </TabsTrigger>

                <TabsTrigger
                  value="predictive"
                  className="h-9 gap-1.5 rounded-lg px-3.5 text-xs font-semibold data-[state=active]:bg-(--earist-primary) data-[state=active]:text-white"
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  Predictive Analytics
                </TabsTrigger>

                <TabsTrigger
                  value="reports"
                  className="h-9 gap-1.5 rounded-lg px-3.5 text-xs font-semibold data-[state=active]:bg-(--earist-primary) data-[state=active]:text-white"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Reports
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="entrance" className="mt-0">
              <EntranceEvaluationTab data={analytics.entranceEvaluation} />
            </TabsContent>

            <TabsContent value="comprehensive" className="mt-0">
              <ComprehensiveExamTab data={analytics.comprehensiveExam} />
            </TabsContent>

            <TabsContent value="thesis" className="mt-0">
              <ThesisProgressTab
                data={analytics.thesisProgress}
                onOpenReport={handleOpenReport}
              />
            </TabsContent>

            <TabsContent value="predictive" className="mt-0">
              <PredictiveAnalyticsTab
                data={predictiveData}
                isLoading={predictiveLoading}
                isError={predictiveError}
                horizon={forecastHorizon}
                onHorizonChange={setForecastHorizon}
                onDatasetChanged={() => {
                  void refetchPredictive();
                }}
              />
            </TabsContent>

            <TabsContent value="reports" className="mt-0">
              <ReportsTab
                selectedReportKey={selectedReportKey}
                onReportKeyChange={(k) => {
                  setSelectedReportKey(k);
                  if (k !== "thesis-masterlist") setThesisStatus("ALL");
                }}
                thesisStatus={thesisStatus}
                onThesisStatusChange={setThesisStatus}
                search={reportSearch}
                onSearchChange={setReportSearch}
                report={activeReport}
                isLoading={reportLoading}
                isError={reportError}
              />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
