"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCheck,
  FileSpreadsheet,
  FileText,
  Filter,
  Globe,
  GlobeLock,
  GraduationCap,
  Library,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  User,
  UserCheck,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { cn } from "@/lib/utils";
import { apiClientRequest } from "@/lib/api.client";
import {
  countWords,
  formatDegreeLevel,
  formatFileSize,
  formatInstrumentType,
  INSTRUMENT_TYPE_OPTIONS,
  REVIEW_STATUS_META,
} from "@/lib/repository";
import type {
  RepositoryAdminEntry,
  RepositoryAwaitingStudent,
  RepositoryReviewStatus,
  ResearchInstrumentType,
} from "@/types";

interface ProgramOption {
  id: string;
  programName: string;
}

/**
 * Objective 4 (P3): Admin Research Repository Validation & Curation Console.
 *
 * Allows Graduate School Administrators to:
 * 1. Validate student post-defense submissions (Approve & Publish, Verify Private,
 *    or Return for Revision with mandatory remarks + Student notification).
 * 2. Directly catalog approved historical theses/dissertations or validated
 *    research instruments via "+ Add Repository Entry".
 * 3. Inspect cleanly separated archival artifacts (Approved Manuscript,
 *    Research Instrument, Internal Certifications, DPA Respondent Dataset).
 * 4. Edit metadata & replace/attach missing archival files with immutable audit logs.
 */
export default function AdminRepositoryPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<
    "VALIDATION" | "AWAITING" | "CATALOG"
  >("VALIDATION");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<RepositoryReviewStatus | "ALL">("ALL");
  const [programFilter, setProgramFilter] = useState("ALL");
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [remindingThesisId, setRemindingThesisId] = useState<string | null>(null);

  // Return for Revision Modal
  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [revisionRemarks, setRevisionRemarks] = useState("");

  // Edit Metadata & Replace Files Modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState("");
  const [editingAuthor, setEditingAuthor] = useState("");
  const [editingAdviser, setEditingAdviser] = useState("");
  const [editingProgramId, setEditingProgramId] = useState("");
  const [editingYear, setEditingYear] = useState("");
  const [editingAbstract, setEditingAbstract] = useState("");
  const [editingKeywords, setEditingKeywords] = useState("");
  const [editingInstrumentType, setEditingInstrumentType] =
    useState<ResearchInstrumentType | "">("");
  const [editingInstrumentTitle, setEditingInstrumentTitle] = useState("");
  const [replaceManuscript, setReplaceManuscript] = useState<File | null>(null);
  const [replaceInstrument, setReplaceInstrument] = useState<File | null>(null);

  // Add New Direct Catalog Entry Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newAuthor, setNewAuthor] = useState("");
  const [newAdviser, setNewAdviser] = useState("");
  const [newProgramId, setNewProgramId] = useState("");
  const [newYear, setNewYear] = useState(String(new Date().getFullYear()));
  const [newAbstract, setNewAbstract] = useState("");
  const [newKeywords, setNewKeywords] = useState("");
  const [newInstrumentType, setNewInstrumentType] =
    useState<ResearchInstrumentType>("SURVEY_QUESTIONNAIRE");
  const [newInstrumentTitle, setNewInstrumentTitle] = useState("");
  const [newPublishImmediately, setNewPublishImmediately] = useState(true);
  const [newManuscriptFile, setNewManuscriptFile] = useState<File | null>(null);
  const [newInstrumentFile, setNewInstrumentFile] = useState<File | null>(null);

  // Document Viewer Modal
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerUrl, setViewerUrl] = useState("");
  const [viewerTitle, setViewerTitle] = useState("");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["admin-repository-entries"],
    queryFn: async () =>
      (await apiClientRequest(
        "/repository/admin/entries",
      )) as RepositoryAdminEntry[],
  });

  const { data: awaitingData = [], isLoading: awaitingLoading } = useQuery<
    RepositoryAwaitingStudent[]
  >({
    queryKey: ["admin-repository-awaiting"],
    queryFn: async () =>
      (await apiClientRequest(
        "/repository/admin/awaiting-submissions",
      )) as RepositoryAwaitingStudent[],
  });

  const { data: programs = [] } = useQuery<ProgramOption[]>({
    queryKey: ["programs"],
    queryFn: async () => {
      const res = await apiClientRequest("/programs");
      return (res.graduatePrograms || []) as ProgramOption[];
    },
  });

  const entries: RepositoryAdminEntry[] = useMemo(() => data ?? [], [data]);

  const remindMutation = useMutation({
    mutationFn: (thesisId: string) =>
      apiClientRequest(`/repository/admin/awaiting-submissions/${thesisId}/remind`, {
        method: "POST",
      }) as Promise<{ reminded: true; studentName: string }>,
    onMutate: (thesisId) => setRemindingThesisId(thesisId),
    onSuccess: (res) => {
      toast.success(
        `Repository submission reminder sent to ${res.studentName}.`,
      );
    },
    onError: (err: Error) => toast.error(err.message || "Failed to send reminder."),
    onSettled: () => setRemindingThesisId(null),
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, publish }: { id: string; publish: boolean }) =>
      apiClientRequest(`/repository/admin/entries/${id}/approve`, {
        method: "PUT",
        body: JSON.stringify({ publish }),
      }),
    onSuccess: (_data, vars) => {
      toast.success(
        vars.publish
          ? "Submission validated and published in the Research Repository."
          : "Submission validated and kept in private Databank archive.",
      );
      queryClient.invalidateQueries({ queryKey: ["admin-repository-entries"] });
    },
    onError: (err: Error) => toast.error(err.message || "Validation failed."),
  });

  const revisionMutation = useMutation({
    mutationFn: ({ id, remarks }: { id: string; remarks: string }) =>
      apiClientRequest(`/repository/admin/entries/${id}/request-revision`, {
        method: "PUT",
        body: JSON.stringify({ remarks }),
      }),
    onSuccess: () => {
      toast.success("Submission returned to student with revision remarks.");
      setRevisionModalOpen(false);
      setRevisionRemarks("");
      queryClient.invalidateQueries({ queryKey: ["admin-repository-entries"] });
    },
    onError: (err: Error) => toast.error(err.message || "Action failed."),
  });

  const publishMutation = useMutation({
    mutationFn: (id: string) =>
      apiClientRequest(`/repository/admin/entries/${id}/publish`, {
        method: "PUT",
      }),
    onSuccess: () => {
      toast.success("Research entry published to the Research Repository.");
      queryClient.invalidateQueries({ queryKey: ["admin-repository-entries"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const unpublishMutation = useMutation({
    mutationFn: (id: string) =>
      apiClientRequest(`/repository/admin/entries/${id}/unpublish`, {
        method: "PUT",
      }),
    onSuccess: () => {
      toast.success("Research entry unpublished (private archive retained).");
      queryClient.invalidateQueries({ queryKey: ["admin-repository-entries"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const updateMetadataMutation = useMutation({
    mutationFn: async (id: string) => {
      const formData = new FormData();
      formData.append("title", editingTitle.trim());
      formData.append("authorName", editingAuthor.trim());
      formData.append("adviserName", editingAdviser.trim());
      if (editingProgramId) formData.append("programId", editingProgramId);
      if (editingYear.trim()) formData.append("defenseYear", editingYear.trim());
      formData.append("abstract", editingAbstract.trim());
      formData.append("keywords", editingKeywords.trim());
      if (editingInstrumentType) {
        formData.append("instrumentType", editingInstrumentType);
      }
      formData.append("instrumentTitle", editingInstrumentTitle.trim());
      if (replaceManuscript) formData.append("manuscript", replaceManuscript);
      if (replaceInstrument) formData.append("instruments", replaceInstrument);

      return apiClientRequest(`/repository/admin/entries/${id}/metadata`, {
        method: "PUT",
        body: formData,
      });
    },
    onSuccess: () => {
      toast.success("Repository metadata and artifacts updated.");
      setEditModalOpen(false);
      setReplaceManuscript(null);
      setReplaceInstrument(null);
      queryClient.invalidateQueries({ queryKey: ["admin-repository-entries"] });
    },
    onError: (err: Error) => toast.error(err.message || "Update failed."),
  });

  const createEntryMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.append("title", newTitle.trim());
      formData.append("authorName", newAuthor.trim());
      if (newAdviser.trim()) formData.append("adviserName", newAdviser.trim());
      if (newProgramId) formData.append("programId", newProgramId);
      if (newYear.trim()) formData.append("defenseYear", newYear.trim());
      if (newAbstract.trim()) formData.append("abstract", newAbstract.trim());
      if (newKeywords.trim()) formData.append("keywords", newKeywords.trim());
      formData.append("instrumentType", newInstrumentType);
      if (newInstrumentTitle.trim() && newInstrumentType !== "NOT_APPLICABLE") {
        formData.append("instrumentTitle", newInstrumentTitle.trim());
      }
      formData.append("publishImmediately", String(newPublishImmediately));
      if (newManuscriptFile) formData.append("manuscript", newManuscriptFile);
      if (newInstrumentFile && newInstrumentType !== "NOT_APPLICABLE") {
        formData.append("instruments", newInstrumentFile);
      }

      return apiClientRequest("/repository/admin/entries", {
        method: "POST",
        body: formData,
      }) as Promise<RepositoryAdminEntry>;
    },
    onSuccess: (created) => {
      toast.success(
        newPublishImmediately
          ? "Repository entry cataloged and published."
          : "Repository entry saved to private archive.",
      );
      setCreateModalOpen(false);
      setNewTitle("");
      setNewAuthor("");
      setNewAdviser("");
      setNewProgramId("");
      setNewYear(String(new Date().getFullYear()));
      setNewAbstract("");
      setNewKeywords("");
      setNewInstrumentType("SURVEY_QUESTIONNAIRE");
      setNewInstrumentTitle("");
      setNewManuscriptFile(null);
      setNewInstrumentFile(null);
      setSelectedEntryId(created.id);
      setActiveTab("CATALOG");
      queryClient.invalidateQueries({ queryKey: ["admin-repository-entries"] });
    },
    onError: (err: Error) => toast.error(err.message || "Failed to add entry."),
  });

  const handleOpenEditModal = (entry: RepositoryAdminEntry) => {
    setEditingTitle(entry.title);
    setEditingAuthor(entry.author ?? "");
    setEditingAdviser(entry.adviser ?? "");
    setEditingProgramId(entry.programId ?? "");
    setEditingYear(entry.year ? String(entry.year) : "");
    setEditingAbstract(entry.abstract ?? "");
    setEditingKeywords(entry.keywords.join(", "));
    setEditingInstrumentType(entry.instrumentType ?? "");
    setEditingInstrumentTitle(entry.instrumentTitle ?? "");
    setReplaceManuscript(null);
    setReplaceInstrument(null);
    setEditModalOpen(true);
  };

  const handleOpenViewer = (url: string, docTitle: string) => {
    setViewerUrl(url);
    setViewerTitle(docTitle);
    setViewerOpen(true);
  };

  const stats = useMemo(() => {
    return {
      total: entries.length,
      pendingReview: entries.filter((e) => e.reviewStatus === "PENDING_REVIEW")
        .length,
      forValidationCount: entries.filter(
        (e) =>
          e.reviewStatus === "PENDING_REVIEW" ||
          e.reviewStatus === "REVISION_REQUIRED",
      ).length,
      catalogCount: entries.filter(
        (e) =>
          e.reviewStatus === "PUBLISHED" ||
          e.reviewStatus === "APPROVED_PRIVATE",
      ).length,
      awaitingCount: awaitingData.length,
      published: entries.filter((e) => e.publication.isPublished).length,
      instruments: entries.filter((e) => e.hasInstrument).length,
    };
  }, [entries, awaitingData.length]);

  const filteredEntries = useMemo(() => {
    return entries.filter((entry) => {
      if (activeTab === "VALIDATION") {
        if (
          entry.reviewStatus !== "PENDING_REVIEW" &&
          entry.reviewStatus !== "REVISION_REQUIRED"
        ) {
          return false;
        }
      } else if (activeTab === "CATALOG") {
        if (
          entry.reviewStatus !== "PUBLISHED" &&
          entry.reviewStatus !== "APPROVED_PRIVATE"
        ) {
          return false;
        }
      }

      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const matches =
          entry.title.toLowerCase().includes(q) ||
          (entry.defendedTitle ?? "").toLowerCase().includes(q) ||
          (entry.author ?? "").toLowerCase().includes(q) ||
          (entry.adviser ?? "").toLowerCase().includes(q) ||
          (entry.instrumentTitle ?? "").toLowerCase().includes(q) ||
          entry.keywords.some((k) => k.toLowerCase().includes(q));
        if (!matches) return false;
      }
      if (statusFilter !== "ALL" && entry.reviewStatus !== statusFilter) {
        return false;
      }
      if (programFilter !== "ALL" && entry.program !== programFilter) {
        return false;
      }
      return true;
    });
  }, [entries, activeTab, searchQuery, statusFilter, programFilter]);

  const filteredAwaiting = useMemo(() => {
    return awaitingData.filter((student) => {
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const matches =
          student.studentName.toLowerCase().includes(q) ||
          (student.studentNumber ?? "").toLowerCase().includes(q) ||
          (student.defendedTitle ?? "").toLowerCase().includes(q) ||
          (student.adviser ?? "").toLowerCase().includes(q) ||
          (student.program ?? "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (programFilter !== "ALL" && student.program !== programFilter) {
        return false;
      }
      return true;
    });
  }, [awaitingData, searchQuery, programFilter]);

  const distinctPrograms = useMemo(
    () =>
      Array.from(
        new Set([
          ...entries
            .map((e) => e.program)
            .filter((p): p is string => Boolean(p)),
          ...awaitingData
            .map((s) => s.program)
            .filter((p): p is string => Boolean(p)),
        ]),
      ).sort(),
    [entries, awaitingData],
  );

  const selectedEntry =
    filteredEntries.find((e) => e.id === selectedEntryId) ??
    entries.find((e) => e.id === selectedEntryId) ??
    null;

  const formatDate = (value: string | null) =>
    value
      ? new Date(value).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : null;

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-gray-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#e02b20]" />
        Loading Research Repository queue…
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
        <AlertCircle className="mx-auto mb-2 h-6 w-6 text-red-600" />
        Unable to load repository entries. Please refresh and try again.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Research Repository Management"
        description="Validate post-defense student submissions, track Final Defense passers awaiting archival, and manage published manuscripts & research instruments."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() => setCreateModalOpen(true)}
            className="border-gray-300 bg-white text-[#333333] hover:bg-gray-50"
          >
            <Plus className="mr-2 h-4 w-4 text-[#e02b20]" />
            Catalog Historical Thesis
          </Button>
        }
      />

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab("VALIDATION");
            setStatusFilter("ALL");
          }}
          className="text-left"
        >
          <Card className="transition-colors hover:border-blue-300">
            <CardContent className="p-4">
              <p className="text-xs font-medium text-gray-500">
                Pending Validation
              </p>
              <p className="mt-1 text-2xl font-bold text-blue-700">
                {stats.pendingReview}
              </p>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("AWAITING");
            setStatusFilter("ALL");
          }}
          className="text-left"
        >
          <Card className="transition-colors hover:border-amber-300">
            <CardContent className="p-4">
              <p className="text-xs font-medium text-gray-500">
                Awaiting Student Submission
              </p>
              <p className="mt-1 text-2xl font-bold text-amber-700">
                {stats.awaitingCount}
              </p>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("CATALOG");
            setStatusFilter("ALL");
          }}
          className="text-left"
        >
          <Card className="transition-colors hover:border-emerald-300">
            <CardContent className="p-4">
              <p className="text-xs font-medium text-gray-500">
                Published Works
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {stats.published}
              </p>
            </CardContent>
          </Card>
        </button>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-gray-500">
              Research Instruments
            </p>
            <p className="mt-1 text-2xl font-bold text-purple-700">
              {stats.instruments}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 3-Tab Pipeline Switcher */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab("VALIDATION");
            setStatusFilter("ALL");
          }}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors",
            activeTab === "VALIDATION"
              ? "bg-[#e02b20] text-white shadow-xs"
              : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50",
          )}
        >
          <ShieldCheck className="h-4 w-4" />
          For Validation
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
              activeTab === "VALIDATION"
                ? "bg-white/20 text-white"
                : "bg-blue-100 text-blue-800",
            )}
          >
            {stats.forValidationCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("AWAITING");
            setStatusFilter("ALL");
          }}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors",
            activeTab === "AWAITING"
              ? "bg-[#e02b20] text-white shadow-xs"
              : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50",
          )}
        >
          <GraduationCap className="h-4 w-4" />
          Awaiting Student Submission
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
              activeTab === "AWAITING"
                ? "bg-white/20 text-white"
                : "bg-amber-100 text-amber-800",
            )}
          >
            {stats.awaitingCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("CATALOG");
            setStatusFilter("ALL");
          }}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors",
            activeTab === "CATALOG"
              ? "bg-[#e02b20] text-white shadow-xs"
              : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50",
          )}
        >
          <Library className="h-4 w-4" />
          Published &amp; Archived Catalog
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
              activeTab === "CATALOG"
                ? "bg-white/20 text-white"
                : "bg-emerald-100 text-emerald-800",
            )}
          >
            {stats.catalogCount}
          </span>
        </button>
      </div>

      {/* Filters & Search */}
      <Card>
        <CardContent className="py-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === "AWAITING"
                    ? "Search student name, student number, defended title, adviser, or program..."
                    : "Search title, student/author, adviser, keyword, or instrument..."
                }
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Filter className="h-4 w-4 text-gray-400" />
              {activeTab !== "AWAITING" && (
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value as RepositoryReviewStatus | "ALL",
                    )
                  }
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-[#333333] outline-none"
                >
                  <option value="ALL">
                    {activeTab === "VALIDATION"
                      ? "All Queue Statuses"
                      : "All Catalog Statuses"}
                  </option>
                  {activeTab === "VALIDATION" ? (
                    <>
                      <option value="PENDING_REVIEW">Pending Review</option>
                      <option value="REVISION_REQUIRED">Revision Required</option>
                    </>
                  ) : (
                    <>
                      <option value="PUBLISHED">Published</option>
                      <option value="APPROVED_PRIVATE">Verified (Private)</option>
                    </>
                  )}
                </select>
              )}

              <select
                value={programFilter}
                onChange={(e) => setProgramFilter(e.target.value)}
                className="max-w-[220px] rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-[#333333] outline-none"
              >
                <option value="ALL">All Programs</option>
                {distinctPrograms.map((prog) => (
                  <option key={prog} value={prog}>
                    {prog}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* TAB 2: Passed Final Defense — Awaiting Student Submission */}
      {activeTab === "AWAITING" ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-[#333333]">
              <GraduationCap className="h-5 w-5 text-amber-600" />
              Final Defense Passers Awaiting Repository Submission (
              {filteredAwaiting.length})
            </CardTitle>
            <p className="text-xs text-gray-500">
              These students have formally passed their Final Defense with a
              finalized Final Rapporteur Report, but have not yet submitted their
              final approved manuscript and research instrument to the Repository.
            </p>
          </CardHeader>
          <CardContent>
            {awaitingLoading ? (
              <div className="flex items-center justify-center py-10 text-sm text-gray-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#e02b20]" />
                Loading eligible Final Defense passers…
              </div>
            ) : filteredAwaiting.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 p-10 text-center text-sm text-gray-500">
                <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-500" />
                <p className="font-semibold text-[#333333]">
                  All eligible Final Defense passers have submitted
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  No pending post-defense archival submissions match your filter.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredAwaiting.map((student) => {
                  const isSending = remindingThesisId === student.thesisId;
                  return (
                    <div
                      key={student.thesisId}
                      className="flex flex-col justify-between gap-4 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#333333]">
                            {student.studentName}
                          </span>
                          {student.studentNumber && (
                            <Badge variant="outline" className="text-[11px]">
                              {student.studentNumber}
                            </Badge>
                          )}
                          <Badge className="bg-emerald-100 text-[10px] text-emerald-800 hover:bg-emerald-100">
                            Final Defense Passed{" "}
                            {student.finalDefensePassedAt
                              ? `(${formatDate(student.finalDefensePassedAt)})`
                              : ""}
                          </Badge>
                        </div>

                        <p className="text-xs font-medium text-[#333333]">
                          {student.defendedTitle || (
                            <span className="italic text-gray-400">
                              Title not recorded
                            </span>
                          )}
                        </p>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-500">
                          {student.program && (
                            <span>
                              Program:{" "}
                              <strong className="font-medium text-gray-700">
                                {student.program}
                              </strong>
                              {formatDegreeLevel(student.degreeLevel)
                                ? ` (${formatDegreeLevel(student.degreeLevel)})`
                                : ""}
                            </span>
                          )}
                          {student.adviser && (
                            <span>
                              Adviser:{" "}
                              <strong className="font-medium text-gray-700">
                                {student.adviser}
                              </strong>
                            </span>
                          )}
                          {student.hasFinalManuscriptOnFile && (
                            <span className="text-blue-700">
                              • Final Defense PDF on file
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isSending}
                          onClick={() =>
                            remindMutation.mutate(student.thesisId)
                          }
                          className="border-amber-300 bg-amber-50 text-xs text-amber-900 hover:bg-amber-100"
                        >
                          {isSending ? (
                            <>
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                              Sending…
                            </>
                          ) : (
                            <>
                              <Bell className="mr-1.5 h-3.5 w-3.5" />
                              Notify Student
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
      /* Split Queue & Inspection Workspace (For Validation & Catalog Tabs) */
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Queue */}
        <div className="space-y-3 lg:col-span-1">
          <h3 className="text-xs font-bold tracking-wider text-gray-500 uppercase">
            Repository Queue ({filteredEntries.length})
          </h3>
          <div className="max-h-[calc(100vh-280px)] space-y-2.5 overflow-y-auto pr-1">
            {filteredEntries.map((entry) => {
              const isSelected = selectedEntryId === entry.id;
              const statusMeta = REVIEW_STATUS_META[entry.reviewStatus];
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedEntryId(entry.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-all ${
                    isSelected
                      ? "border-[#e02b20] bg-[#FEF2F2]/60 shadow-xs ring-1 ring-[#e02b20]/20"
                      : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/50"
                  }`}
                >
                  <div className="space-y-2">
                    <p className="line-clamp-2 text-sm font-bold text-[#333333]">
                      {entry.title}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-gray-600">
                      <User className="h-3 w-3 shrink-0 text-gray-400" />
                      <span className="truncate">
                        {entry.author ?? "Unknown Author"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-gray-500">
                      <BookOpen className="h-3 w-3 shrink-0 text-gray-400" />
                      <span className="truncate">
                        {entry.program ?? "Unspecified Program"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2">
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-semibold ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </Badge>
                      <div className="flex items-center gap-1 text-[10px] text-gray-500">
                        {entry.titleRevised && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800">
                            Title Revised
                          </span>
                        )}
                        {entry.hasManuscript && (
                          <span className="rounded bg-gray-100 px-1.5 py-0.5 font-medium">
                            PDF
                          </span>
                        )}
                        {entry.hasInstrument && (
                          <span className="rounded bg-purple-100 px-1.5 py-0.5 font-medium text-purple-700">
                            Instrument
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
            {filteredEntries.length === 0 && (
              <div className="rounded-xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
                {activeTab === "VALIDATION"
                  ? "No student submissions awaiting validation right now."
                  : "No archived or published works match your filters."}
              </div>
            )}
          </div>
        </div>

        {/* Right Detail & Validation Workspace */}
        {selectedEntry ? (
          <div className="space-y-5 lg:col-span-2">
            {/* Validation & Publication Header Card */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className={
                          REVIEW_STATUS_META[selectedEntry.reviewStatus].badgeClass
                        }
                      >
                        {REVIEW_STATUS_META[selectedEntry.reviewStatus].label}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] text-gray-600">
                        {selectedEntry.source === "ADMIN_CATALOG"
                          ? "Admin Direct Catalog"
                          : "Student Post-Defense Submission"}
                      </Badge>
                    </div>
                    <CardTitle className="mt-2 text-lg font-bold text-[#333333]">
                      {selectedEntry.title}
                    </CardTitle>
                  </div>
                </div>

                {/* Admin Validation Action Bar */}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenEditModal(selectedEntry)}
                    className="h-8 text-xs"
                  >
                    <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                    Edit Metadata / Files
                  </Button>

                  {selectedEntry.reviewStatus === "PENDING_REVIEW" && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                        onClick={() =>
                          approveMutation.mutate({
                            id: selectedEntry.id,
                            publish: true,
                          })
                        }
                        disabled={approveMutation.isPending}
                      >
                        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                        Validate &amp; Publish
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 border-slate-300 text-xs text-slate-700 hover:bg-slate-50"
                        onClick={() =>
                          approveMutation.mutate({
                            id: selectedEntry.id,
                            publish: false,
                          })
                        }
                        disabled={approveMutation.isPending}
                      >
                        <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                        Verify (Keep Private)
                      </Button>
                    </>
                  )}

                  {selectedEntry.reviewStatus !== "PENDING_REVIEW" &&
                    !selectedEntry.publication.isPublished && (
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                        onClick={() => publishMutation.mutate(selectedEntry.id)}
                        disabled={publishMutation.isPending}
                      >
                        <Globe className="mr-1.5 h-3.5 w-3.5" />
                        Publish to Repository
                      </Button>
                    )}

                  {selectedEntry.publication.isPublished && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 border-amber-300 text-xs text-amber-800 hover:bg-amber-50"
                      onClick={() => unpublishMutation.mutate(selectedEntry.id)}
                      disabled={unpublishMutation.isPending}
                    >
                      <GlobeLock className="mr-1.5 h-3.5 w-3.5" />
                      Unpublish
                    </Button>
                  )}

                  {selectedEntry.source === "STUDENT_SUBMISSION" &&
                    !selectedEntry.publication.isPublished && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 border-amber-300 text-xs text-amber-800 hover:bg-amber-50"
                        onClick={() => {
                          setRevisionRemarks(selectedEntry.reviewRemarks ?? "");
                          setRevisionModalOpen(true);
                        }}
                      >
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        Return for Revision
                      </Button>
                    )}
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {selectedEntry.titleRevised && selectedEntry.defendedTitle && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50/90 p-3.5 text-xs text-amber-950">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div className="space-y-1.5">
                      <p className="font-bold text-amber-950">
                        Title Revised Post-Defense — Verify Against Signed
                        Approval Sheet
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="rounded-md border border-amber-200 bg-white/80 p-2">
                          <p className="text-[10px] font-semibold text-gray-500 uppercase">
                            Defended Title (Final Defense)
                          </p>
                          <p className="mt-0.5 font-medium text-gray-700">
                            {selectedEntry.defendedTitle}
                          </p>
                        </div>
                        <div className="rounded-md border border-amber-200 bg-white p-2">
                          <p className="text-[10px] font-semibold text-amber-700 uppercase">
                            Submitted Final Title
                          </p>
                          <p className="mt-0.5 font-semibold text-[#333333]">
                            {selectedEntry.title}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {selectedEntry.reviewStatus === "REVISION_REQUIRED" &&
                  selectedEntry.reviewRemarks && (
                    <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <div>
                        <p className="font-semibold">
                          Returned for Student Revision:
                        </p>
                        <p className="mt-0.5 whitespace-pre-wrap">
                          {selectedEntry.reviewRemarks}
                        </p>
                      </div>
                    </div>
                  )}

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 gap-2 rounded-lg bg-gray-50 p-3.5 text-xs text-gray-600 sm:grid-cols-2">
                  <div className="flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-gray-400" />
                    <span className="font-semibold text-[#333333]">
                      {selectedEntry.author ?? "Unknown"}
                    </span>
                    {selectedEntry.studentNumber && (
                      <span className="text-gray-400">
                        ({selectedEntry.studentNumber})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-gray-400" />
                    <span>
                      Adviser:{" "}
                      <strong className="font-medium text-[#333333]">
                        {selectedEntry.adviser ?? "—"}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-gray-400" />
                    <span>
                      {selectedEntry.program ?? "Unspecified Program"}
                      {formatDegreeLevel(selectedEntry.degreeLevel)
                        ? ` (${formatDegreeLevel(selectedEntry.degreeLevel)})`
                        : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-gray-400" />
                    <span>
                      Year: {selectedEntry.year ?? "—"} · Archived{" "}
                      {formatDate(selectedEntry.archiveRegisteredAt)}
                    </span>
                  </div>
                </div>

                {/* Abstract */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold text-gray-500 uppercase">
                      Official Abstract
                    </Label>
                    <span className="text-xs text-gray-400">
                      {countWords(selectedEntry.abstract ?? "")} words
                    </span>
                  </div>
                  <div className="max-h-44 overflow-y-auto rounded-lg border border-gray-200 bg-white p-3 text-sm leading-relaxed text-[#333333] whitespace-pre-wrap">
                    {selectedEntry.abstract || (
                      <span className="italic text-gray-400">
                        No abstract provided.
                      </span>
                    )}
                  </div>
                </div>

                {/* Keywords */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-gray-500 uppercase">
                    Keywords
                  </Label>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedEntry.keywords.length > 0 ? (
                      selectedEntry.keywords.map((kw, idx) => (
                        <Badge key={idx} variant="outline" className="text-xs">
                          {kw}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs italic text-gray-400">
                        No keywords indexed.
                      </span>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Manual & Objective 4 Archival Files Verification */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold text-[#333333]">
                  Submitted Files Verification
                </CardTitle>
                <p className="text-xs text-gray-500">
                  Inspect the approved final manuscript PDF and optional research
                  instrument before validating or publishing.
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* 1. Approved Final Manuscript */}
                <div className="flex flex-col justify-between gap-3 rounded-lg border border-gray-200 bg-white p-3.5 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-red-50 p-2 text-[#e02b20]">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-[#333333]">
                          Approved Final Manuscript (PDF)
                        </p>
                        <Badge
                          className={
                            selectedEntry.archivalFiles?.manuscript.available
                              ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100 text-[10px]"
                              : "bg-red-100 text-red-700 hover:bg-red-100 text-[10px]"
                          }
                        >
                          {selectedEntry.archivalFiles?.manuscript.available
                            ? "Available"
                            : "Missing"}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-500">
                        {selectedEntry.archivalFiles?.manuscript.filename ??
                          "No manuscript uploaded yet."}
                        {selectedEntry.archivalFiles?.manuscript.sizeBytes
                          ? ` · ${formatFileSize(selectedEntry.archivalFiles.manuscript.sizeBytes)}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  {selectedEntry.archivalFiles?.manuscript.url && (
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() =>
                          handleOpenViewer(
                            selectedEntry.archivalFiles!.manuscript.url!,
                            `Final Manuscript — ${selectedEntry.title}`,
                          )
                        }
                      >
                        <Eye className="mr-1.5 h-3.5 w-3.5" />
                        Preview PDF
                      </Button>
                      <a
                        href={selectedEntry.archivalFiles.manuscript.url}
                        download
                        className={cn(
                          buttonVariants({ variant: "secondary", size: "sm" }),
                          "inline-flex h-8 items-center text-xs",
                        )}
                      >
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        Download
                      </a>
                    </div>
                  )}
                </div>

                {/* 2. Research Instrument (Optional · Objective 4) */}
                <div
                  className={cn(
                    "flex flex-col justify-between gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center",
                    selectedEntry.archivalFiles?.instrument.available
                      ? "border-purple-200 bg-purple-50/30"
                      : "border-gray-200 bg-gray-50/50",
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={cn(
                        "rounded-lg p-2",
                        selectedEntry.archivalFiles?.instrument.available
                          ? "bg-purple-100 text-purple-700"
                          : "bg-gray-100 text-gray-500",
                      )}
                    >
                      <ClipboardList className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-[#333333]">
                          Research Instrument
                        </p>
                        <Badge
                          variant="outline"
                          className="text-[10px] font-normal text-gray-500"
                        >
                          Optional
                        </Badge>
                        {selectedEntry.archivalFiles?.instrument.available &&
                          selectedEntry.instrumentType &&
                          selectedEntry.instrumentType !== "NOT_APPLICABLE" && (
                            <Badge
                              variant="outline"
                              className="border-purple-200 bg-white text-[10px] text-purple-700"
                            >
                              {formatInstrumentType(selectedEntry.instrumentType)}
                            </Badge>
                          )}
                      </div>
                      <p className="text-xs text-gray-600">
                        {selectedEntry.archivalFiles?.instrument.available ? (
                          <>
                            {selectedEntry.instrumentTitle
                              ? `${selectedEntry.instrumentTitle} — `
                              : ""}
                            {selectedEntry.archivalFiles.instrument.filename ??
                              "Research Instrument"}
                            {selectedEntry.archivalFiles.instrument.sizeBytes
                              ? ` · ${formatFileSize(selectedEntry.archivalFiles.instrument.sizeBytes)}`
                              : ""}
                          </>
                        ) : (
                          "No separate instrument attached (included in manuscript appendix or not applicable)."
                        )}
                      </p>
                    </div>
                  </div>
                  {selectedEntry.archivalFiles?.instrument.url && (
                    <div className="flex shrink-0 items-center gap-2">
                      {selectedEntry.archivalFiles.instrument.mimeType ===
                        "application/pdf" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 bg-white text-xs"
                          onClick={() =>
                            handleOpenViewer(
                              selectedEntry.archivalFiles!.instrument.url!,
                              `Research Instrument — ${selectedEntry.instrumentTitle ?? selectedEntry.title}`,
                            )
                          }
                        >
                          <Eye className="mr-1.5 h-3.5 w-3.5" />
                          Preview
                        </Button>
                      )}
                      <a
                        href={selectedEntry.archivalFiles.instrument.url}
                        download
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "inline-flex h-8 items-center border-purple-300 bg-white text-xs text-purple-900 hover:bg-purple-100",
                        )}
                      >
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        Download
                      </a>
                    </div>
                  )}
                </div>

                {/* Legacy supplemental files shown ONLY if an older record actually has them */}
                {selectedEntry.archivalFiles?.certification.available && (
                  <div className="flex flex-col justify-between gap-3 rounded-lg border border-gray-200 bg-white p-3.5 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3">
                      <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
                        <FileCheck className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[#333333]">
                            Supplemental Clearance / Certification
                          </p>
                          <Badge
                            variant="outline"
                            className="text-[10px] text-gray-500"
                          >
                            Internal Only
                          </Badge>
                        </div>
                        <p className="text-xs text-gray-500">
                          {selectedEntry.archivalFiles.certification.filename ??
                            "Certification.pdf"}
                        </p>
                      </div>
                    </div>
                    {selectedEntry.archivalFiles.certification.url && (
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() =>
                            handleOpenViewer(
                              selectedEntry.archivalFiles!.certification.url!,
                              `Clearances — ${selectedEntry.title}`,
                            )
                          }
                        >
                          <Eye className="mr-1.5 h-3.5 w-3.5" />
                          Preview
                        </Button>
                        <a
                          href={selectedEntry.archivalFiles.certification.url}
                          download
                          className={cn(
                            buttonVariants({ variant: "outline", size: "sm" }),
                            "inline-flex h-8 items-center text-xs",
                          )}
                        >
                          <Download className="mr-1.5 h-3.5 w-3.5" />
                          Download
                        </a>
                      </div>
                    )}
                  </div>
                )}

                {selectedEntry.archivalFiles?.respondentData.available && (
                  <div className="flex flex-col justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3.5 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3">
                      <div className="rounded-lg bg-amber-100 p-2 text-amber-800">
                        <FileSpreadsheet className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-amber-950">
                            Supplemental Respondent Dataset
                          </p>
                          <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 text-[10px]">
                            <Lock className="mr-1 h-3 w-3" /> Restricted
                          </Badge>
                        </div>
                        <p className="text-xs text-amber-800">
                          {selectedEntry.archivalFiles.respondentData.filename ??
                            "Respondent Dataset"}
                        </p>
                      </div>
                    </div>
                    {selectedEntry.archivalFiles.respondentData.url && (
                      <a
                        href={selectedEntry.archivalFiles.respondentData.url}
                        download
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "inline-flex h-8 shrink-0 items-center border-amber-300 bg-white text-xs text-amber-900 hover:bg-amber-100",
                        )}
                      >
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        Download Dataset
                      </a>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="lg:col-span-2">
            <Card>
              <CardContent className="py-16 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100">
                  <Library className="h-8 w-8 text-gray-400" />
                </div>
                <h3 className="text-lg font-bold text-[#333333]">
                  Select a Repository Record
                </h3>
                <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">
                  Choose any entry on the left to inspect its approved
                  manuscript and research instrument, then validate or publish
                  it to the catalog.
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
      )}

      {/* Return for Revision Modal */}
      <Dialog open={revisionModalOpen} onOpenChange={setRevisionModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-[#333333]">
              <RotateCcw className="h-4 w-4 text-amber-600" />
              Return Submission for Student Revision
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-500">
              The student will be notified in-app and allowed to update metadata or replace files before resubmitting for validation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="revision-remarks" className="text-xs font-semibold">
              Revision Remarks <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="revision-remarks"
              rows={4}
              value={revisionRemarks}
              onChange={(e) => setRevisionRemarks(e.target.value)}
              placeholder="Specify what needs correction (e.g., missing signed approval sheet on page ii, please upload clean PDF of questionnaire)..."
            />
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRevisionModalOpen(false)}
              disabled={revisionMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={
                !selectedEntry ||
                !revisionRemarks.trim() ||
                revisionMutation.isPending
              }
              onClick={() =>
                selectedEntry &&
                revisionMutation.mutate({
                  id: selectedEntry.id,
                  remarks: revisionRemarks.trim(),
                })
              }
              className="bg-amber-600 text-white hover:bg-amber-700"
            >
              {revisionMutation.isPending
                ? "Returning…"
                : "Return to Student"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Metadata & Replace Files Modal */}
      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#333333]">
              Edit Repository Entry
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-500">
              Correct bibliographic details or attach/replace the Approved Manuscript or Research Instrument. All changes are logged to the Audit Trail.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Research Title <span className="text-red-500">*</span>
              </Label>
              <Input
                value={editingTitle}
                onChange={(e) => setEditingTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Author Name</Label>
                <Input
                  value={editingAuthor}
                  onChange={(e) => setEditingAuthor(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Thesis Adviser</Label>
                <Input
                  value={editingAdviser}
                  onChange={(e) => setEditingAdviser(e.target.value)}
                  placeholder="e.g., Dr. Juan Dela Cruz"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Program</Label>
                <select
                  value={editingProgramId}
                  onChange={(e) => setEditingProgramId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-[#333333] outline-none focus:border-[#e02b20] focus:ring-3 focus:ring-[#e02b20]/15"
                >
                  <option value="">Keep existing program</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.programName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Defense / Publication Year</Label>
                <Input
                  type="number"
                  min={1945}
                  max={2100}
                  value={editingYear}
                  onChange={(e) => setEditingYear(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Instrument Type</Label>
                <select
                  value={editingInstrumentType}
                  onChange={(e) =>
                    setEditingInstrumentType(
                      e.target.value as ResearchInstrumentType | "",
                    )
                  }
                  className="h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-[#333333] outline-none focus:border-[#e02b20] focus:ring-3 focus:ring-[#e02b20]/15"
                >
                  <option value="">Unspecified</option>
                  {INSTRUMENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Instrument Title</Label>
                <Input
                  value={editingInstrumentTitle}
                  onChange={(e) => setEditingInstrumentTitle(e.target.value)}
                  placeholder="Title of questionnaire / rubric / protocol"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Official Abstract</Label>
              <Textarea
                rows={5}
                value={editingAbstract}
                onChange={(e) => setEditingAbstract(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Keywords (comma-separated)
              </Label>
              <Input
                value={editingKeywords}
                onChange={(e) => setEditingKeywords(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Replace Manuscript PDF (Optional)
                </Label>
                <Input
                  type="file"
                  accept=".pdf"
                  onChange={(e) =>
                    setReplaceManuscript(e.target.files?.[0] ?? null)
                  }
                  className="bg-white text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Attach / Replace Instrument (Optional)
                </Label>
                <Input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  onChange={(e) =>
                    setReplaceInstrument(e.target.files?.[0] ?? null)
                  }
                  className="bg-white text-xs"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditModalOpen(false)}
              disabled={updateMetadataMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() =>
                selectedEntry && updateMetadataMutation.mutate(selectedEntry.id)
              }
              disabled={!editingTitle.trim() || updateMetadataMutation.isPending}
              className="bg-[#e02b20] text-white hover:bg-[#b71c1c]"
            >
              {updateMetadataMutation.isPending ? "Saving…" : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Admin Direct Catalog Upload Modal */}
      <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[#333333]">
              <Upload className="h-5 w-5 text-[#e02b20]" />
              Catalog Historical Thesis / Research Instrument
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-500">
              For archival cataloging of historical / pre-system approved graduate theses, dissertations, or standalone validated research instruments. Current graduating students submit directly through their Student Portal after passing Final Defense.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Research Title <span className="text-red-500">*</span>
              </Label>
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Complete title of the approved thesis or dissertation"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  Author Full Name <span className="text-red-500">*</span>
                </Label>
                <Input
                  value={newAuthor}
                  onChange={(e) => setNewAuthor(e.target.value)}
                  placeholder="e.g., Maria Clara Santos"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Thesis Adviser</Label>
                <Input
                  value={newAdviser}
                  onChange={(e) => setNewAdviser(e.target.value)}
                  placeholder="e.g., Dr. Eriberto R. Astorga, Jr."
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Academic Program</Label>
                <select
                  value={newProgramId}
                  onChange={(e) => setNewProgramId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-[#333333] outline-none focus:border-[#e02b20] focus:ring-3 focus:ring-[#e02b20]/15"
                >
                  <option value="">Select Program...</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.programName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Defense / Publication Year</Label>
                <Input
                  type="number"
                  min={1945}
                  max={2100}
                  value={newYear}
                  onChange={(e) => setNewYear(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Abstract</Label>
              <Textarea
                rows={4}
                value={newAbstract}
                onChange={(e) => setNewAbstract(e.target.value)}
                placeholder="Enter the research abstract..."
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Keywords (comma-separated)
              </Label>
              <Input
                value={newKeywords}
                onChange={(e) => setNewKeywords(e.target.value)}
                placeholder="e.g., Graduate Education, Curriculum Evaluation, Mixed Methods"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Instrument Type</Label>
                <select
                  value={newInstrumentType}
                  onChange={(e) =>
                    setNewInstrumentType(e.target.value as ResearchInstrumentType)
                  }
                  className="h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-[#333333] outline-none focus:border-[#e02b20] focus:ring-3 focus:ring-[#e02b20]/15"
                >
                  {INSTRUMENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Instrument Title</Label>
                <Input
                  disabled={newInstrumentType === "NOT_APPLICABLE"}
                  value={
                    newInstrumentType === "NOT_APPLICABLE"
                      ? ""
                      : newInstrumentTitle
                  }
                  onChange={(e) => setNewInstrumentTitle(e.target.value)}
                  placeholder="e.g., Faculty Performance Rubric"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Approved Final Manuscript (PDF)
                </Label>
                <Input
                  type="file"
                  accept=".pdf"
                  onChange={(e) =>
                    setNewManuscriptFile(e.target.files?.[0] ?? null)
                  }
                  className="bg-white text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Validated Research Instrument (PDF / DOCX)
                </Label>
                <Input
                  type="file"
                  disabled={newInstrumentType === "NOT_APPLICABLE"}
                  accept=".pdf,.doc,.docx"
                  onChange={(e) =>
                    setNewInstrumentFile(e.target.files?.[0] ?? null)
                  }
                  className="bg-white text-xs"
                />
              </div>
              <p className="text-[11px] text-gray-500 sm:col-span-2">
                Attach at least an Approved Final Manuscript PDF or a Validated Research Instrument file.
              </p>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-gray-200 bg-gray-50/70 p-3">
              <input
                type="checkbox"
                checked={newPublishImmediately}
                onChange={(e) => setNewPublishImmediately(e.target.checked)}
                className="h-4 w-4 accent-[#e02b20]"
              />
              <div>
                <span className="block text-xs font-semibold text-[#333333]">
                  Publish immediately to the Research Repository
                </span>
                <span className="block text-[11px] text-gray-500">
                  Uncheck to store as a Verified Private Archive first.
                </span>
              </div>
            </label>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateModalOpen(false)}
              disabled={createEntryMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={
                !newTitle.trim() ||
                !newAuthor.trim() ||
                (!newManuscriptFile && !newInstrumentFile) ||
                createEntryMutation.isPending
              }
              onClick={() => createEntryMutation.mutate()}
              className="bg-[#e02b20] text-white hover:bg-[#b71c1c]"
            >
              {createEntryMutation.isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Uploading…
                </>
              ) : newPublishImmediately ? (
                "Catalog & Publish"
              ) : (
                "Save to Private Archive"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DocumentViewer
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        fetchUrl={viewerUrl}
        title={viewerTitle}
      />
    </div>
  );
}
