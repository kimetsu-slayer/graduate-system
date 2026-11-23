"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import {
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Download,
  Eye,
  FileText,
  Filter,
  GraduationCap,
  Library,
  Lock,
  Quote,
  Search,
  ShieldAlert,
  User,
  UserCheck,
  X,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { CitationModal } from "@/components/repository/citation-modal";
import { apiClientRequest } from "@/lib/api.client";
import { cn } from "@/lib/utils";
import {
  formatDegreeLevel,
  formatInstrumentType,
  INSTRUMENT_TYPE_OPTIONS,
} from "@/lib/repository";
import type { RepositoryPublication, ResearchInstrumentType } from "@/types";

export interface RepositoryBrowserProps {
  title?: string;
  description?: string;
  /** Optional page action (e.g. the Student "Databank Archive" link). */
  headerAction?: ReactNode;
}

function formatPublishedDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString();
}

/**
 * DL-10 + Objective 4: Centralized Research Repository Browser.
 *
 * Exposes BOTH Approved Manuscripts AND Approved Research Instruments:
 * 1. Public guests: Search/filter catalog, view abstracts, instrument metadata,
 *    and export citations (APA 7th, MLA 9th, Chicago, BibTeX). Full-text
 *    manuscript & instrument downloads require EARIST sign-in.
 * 2. Signed-in EARIST users: Inline PDF preview & download of published
 *    Approved Manuscripts and Approved Research Instruments.
 * 3. Original Author & Admin: Access to DPA-protected Respondent Datasets.
 */
export function RepositoryBrowser({
  title = "Research Repository",
  description = "Browse approved graduate theses, dissertations, and validated research instruments from EARIST.",
  headerAction,
}: RepositoryBrowserProps) {
  const { status } = useSession();
  const isAuthenticated = status === "authenticated";

  const [activeTab, setActiveTab] = useState<"all" | "instruments">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [degreeFilter, setDegreeFilter] = useState<"all" | "MASTERS" | "DOCTORAL">("all");
  const [programFilter, setProgramFilter] = useState("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [instrumentTypeFilter, setInstrumentTypeFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "title">("newest");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Citation Modal State
  const [citationEntry, setCitationEntry] = useState<RepositoryPublication | null>(null);
  const [citationOpen, setCitationOpen] = useState(false);

  // Document Viewer State
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerUrl, setViewerUrl] = useState("");
  const [viewerTitle, setViewerTitle] = useState("");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["repository-public", searchQuery, sortBy],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (sortBy !== "newest") params.set("sort", sortBy);
      const qs = params.toString();
      return (await apiClientRequest(
        qs ? `/repository?${qs}` : "/repository",
      )) as RepositoryPublication[];
    },
  });

  const entries: RepositoryPublication[] = useMemo(() => data ?? [], [data]);

  const instrumentEntriesCount = useMemo(
    () => entries.filter((entry) => entry.hasInstrument).length,
    [entries],
  );

  const programs = useMemo(
    () =>
      Array.from(
        new Set(
          entries
            .map((entry) => entry.program)
            .filter((program): program is string => Boolean(program)),
        ),
      ).sort(),
    [entries],
  );

  const years = useMemo(() => {
    const values = new Set<number>();
    for (const entry of entries) {
      if (entry.year) {
        values.add(entry.year);
      } else if (entry.publishedAt) {
        const date = new Date(entry.publishedAt);
        if (!Number.isNaN(date.getTime())) values.add(date.getFullYear());
      }
    }
    return Array.from(values).sort((a, b) => b - a);
  }, [entries]);

  const filteredEntries = useMemo(() => {
    return entries.filter((entry) => {
      if (activeTab === "instruments" && !entry.hasInstrument) return false;
      if (degreeFilter !== "all" && entry.degreeLevel !== degreeFilter) return false;
      if (programFilter !== "all" && entry.program !== programFilter) return false;
      if (yearFilter !== "all") {
        const entryYear =
          entry.year ??
          (entry.publishedAt ? new Date(entry.publishedAt).getFullYear() : null);
        if (entryYear !== Number.parseInt(yearFilter, 10)) return false;
      }
      if (
        instrumentTypeFilter !== "all" &&
        entry.instrumentType !== (instrumentTypeFilter as ResearchInstrumentType)
      ) {
        return false;
      }
      return true;
    });
  }, [
    entries,
    activeTab,
    degreeFilter,
    programFilter,
    yearFilter,
    instrumentTypeFilter,
  ]);

  const hasActiveFilters =
    searchQuery !== "" ||
    degreeFilter !== "all" ||
    programFilter !== "all" ||
    yearFilter !== "all" ||
    instrumentTypeFilter !== "all" ||
    sortBy !== "newest";

  const handleClearFilters = () => {
    setSearchQuery("");
    setDegreeFilter("all");
    setProgramFilter("all");
    setYearFilter("all");
    setInstrumentTypeFilter("all");
    setSortBy("newest");
  };

  const handleOpenCitation = (
    entry: RepositoryPublication,
    e?: React.MouseEvent,
  ) => {
    if (e) e.stopPropagation();
    setCitationEntry(entry);
    setCitationOpen(true);
  };

  const handleOpenViewer = (
    url: string,
    docTitle: string,
    e?: React.MouseEvent,
  ) => {
    if (e) e.stopPropagation();
    setViewerUrl(url);
    setViewerTitle(docTitle);
    setViewerOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* Header section */}
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#333333]">
            {title}
          </h2>
          <p className="mt-0.5 text-sm text-gray-500">{description}</p>
        </div>
        {headerAction}
      </div>

      {/* Mode Tabs: Approved Manuscripts vs Research Instruments */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("all")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === "all"
              ? "bg-[#e02b20] text-white shadow-xs"
              : "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Approved Manuscripts &amp; Works
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] ${
              activeTab === "all"
                ? "bg-white/20 text-white"
                : "bg-gray-100 text-gray-600"
            }`}
          >
            {entries.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("instruments")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === "instruments"
              ? "bg-[#e02b20] text-white shadow-xs"
              : "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          Research Instruments Bank
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] ${
              activeTab === "instruments"
                ? "bg-white/20 text-white"
                : "bg-gray-100 text-gray-600"
            }`}
          >
            {instrumentEntriesCount}
          </span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <Card>
        <CardContent className="space-y-3 py-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search by title, abstract, author, adviser, keyword, or instrument title..."
              className="w-full rounded-lg border border-gray-200 bg-white py-2 pr-9 pl-10 text-sm text-[#333333] focus:border-[#e02b20] focus:ring-2 focus:ring-[#e02b20]/20 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery("")}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="h-4 w-4 text-gray-400" />

            <select
              value={degreeFilter}
              onChange={(e) =>
                setDegreeFilter(
                  e.target.value as "all" | "MASTERS" | "DOCTORAL",
                )
              }
              className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs text-[#333333] focus:border-[#e02b20] focus:outline-none"
            >
              <option value="all">All Degrees</option>
              <option value="MASTERS">Master&apos;s</option>
              <option value="DOCTORAL">Doctoral</option>
            </select>

            <select
              value={programFilter}
              onChange={(event) => setProgramFilter(event.target.value)}
              className="max-w-[230px] rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs text-[#333333] focus:border-[#e02b20] focus:outline-none"
            >
              <option value="all">All Programs</option>
              {programs.map((program) => (
                <option key={program} value={program}>
                  {program}
                </option>
              ))}
            </select>

            <select
              value={yearFilter}
              onChange={(event) => setYearFilter(event.target.value)}
              className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs text-[#333333] focus:border-[#e02b20] focus:outline-none"
            >
              <option value="all">All Years</option>
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>

            <select
              value={instrumentTypeFilter}
              onChange={(e) => setInstrumentTypeFilter(e.target.value)}
              className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs text-[#333333] focus:border-[#e02b20] focus:outline-none"
            >
              <option value="all">All Instrument Types</option>
              {INSTRUMENT_TYPE_OPTIONS.filter(
                (o) => o.value !== "NOT_APPLICABLE",
              ).map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "newest" | "oldest" | "title")
              }
              className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs text-[#333333] focus:border-[#e02b20] focus:outline-none"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="title">Sort: Title (A–Z)</option>
            </select>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClearFilters}
                className="h-7 text-xs text-[#e02b20] hover:bg-red-50"
              >
                Reset Filters
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Results Count Banner */}
      {!isLoading && !isError && entries.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-gray-500">
          <span>
            Showing{" "}
            <strong className="text-[#333333]">{filteredEntries.length}</strong>{" "}
            {activeTab === "instruments"
              ? "published research instrument records"
              : `of ${entries.length} published research works`}
          </span>
          {!isAuthenticated && (
            <span className="flex items-center gap-1 text-amber-700">
              <Lock className="h-3 w-3" />
              EARIST sign-in required for full-text manuscripts &amp; instrument
              downloads
            </span>
          )}
        </div>
      )}

      {isLoading && (
        <p className="py-12 text-center text-sm text-gray-500">
          Loading published research catalog…
        </p>
      )}

      {isError && (
        <Card>
          <CardContent className="py-8 text-center text-sm text-red-600">
            Unable to load the Research Repository. Please try again later.
          </CardContent>
        </Card>
      )}

      {!isLoading && !isError && filteredEntries.length === 0 && (
        <Card>
          <CardContent className="py-12">
            <div className="flex flex-col items-center text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100">
                <Library className="h-8 w-8 text-gray-400" />
              </div>
              <h3 className="mb-1.5 text-lg font-bold text-[#333333]">
                {entries.length === 0
                  ? "No Published Research Yet"
                  : activeTab === "instruments"
                    ? "No Matching Research Instruments"
                    : "No Matching Results Found"}
              </h3>
              <p className="max-w-md text-sm text-gray-500">
                {entries.length === 0
                  ? "Approved graduate theses, dissertations, and research instruments will appear here once published by the Graduate School."
                  : "Try adjusting your search keywords, tab, or filter selections."}
              </p>
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleClearFilters}
                  className="mt-4 text-xs"
                >
                  Clear All Filters
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {!isLoading && !isError && filteredEntries.length > 0 && (
        <div className="space-y-3">
          {filteredEntries.map((entry) => {
            const isExpanded = expandedId === entry.id;
            const publishedDate = formatPublishedDate(entry.publishedAt);
            const degreeLabel = formatDegreeLevel(entry.degreeLevel);
            const canDownloadManuscript = Boolean(
              entry.canDownloadManuscript && entry.downloadUrl,
            );
            const canDownloadInstrument = Boolean(
              entry.canDownloadInstrument && entry.instrumentDownloadUrl,
            );
            const isInstrumentPdf =
              entry.instrumentMimeType === "application/pdf" ||
              entry.instrumentFilename?.toLowerCase().endsWith(".pdf");

            return (
              <Card
                key={entry.id}
                className={`transition-all ${
                  isExpanded
                    ? "border-[#e02b20]/40 shadow-sm ring-1 ring-[#e02b20]/15"
                    : "hover:border-gray-300"
                }`}
              >
                <CardContent className="p-0">
                  <div
                    onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                    className="flex w-full cursor-pointer items-start gap-4 p-4 text-left transition-colors hover:bg-gray-50/70"
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                        activeTab === "instruments"
                          ? "bg-purple-50 text-purple-700"
                          : "bg-red-50 text-[#e02b20]"
                      }`}
                    >
                      {activeTab === "instruments" ? (
                        <ClipboardList className="h-5 w-5" />
                      ) : (
                        <FileText className="h-5 w-5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {degreeLabel && (
                          <Badge
                            variant="outline"
                            className="border-red-200 bg-red-50/70 text-[10px] font-semibold text-[#b71c1c]"
                          >
                            <GraduationCap className="mr-1 h-3 w-3" />
                            {degreeLabel}
                          </Badge>
                        )}
                        {entry.hasManuscript && (
                          <Badge
                            variant="outline"
                            className="border-emerald-200 bg-emerald-50 text-[10px] font-medium text-emerald-700"
                          >
                            Manuscript PDF
                          </Badge>
                        )}
                        {entry.hasInstrument && (
                          <Badge
                            variant="outline"
                            className="border-purple-200 bg-purple-50 text-[10px] font-medium text-purple-700"
                          >
                            {formatInstrumentType(entry.instrumentType)}
                          </Badge>
                        )}
                      </div>

                      <p className="text-sm font-bold leading-snug text-[#333333] hover:text-[#e02b20]">
                        {activeTab === "instruments" && entry.instrumentTitle
                          ? entry.instrumentTitle
                          : entry.title}
                      </p>

                      {activeTab === "instruments" && entry.instrumentTitle && (
                        <p className="text-xs text-gray-500">
                          From study:{" "}
                          <span className="font-medium text-gray-700">
                            {entry.title}
                          </span>
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gray-600">
                        {entry.author && (
                          <span className="inline-flex items-center gap-1">
                            <User className="h-3 w-3 text-gray-400" />
                            <strong className="font-medium text-gray-800">
                              {entry.author}
                            </strong>
                          </span>
                        )}
                        {entry.adviser && (
                          <span className="inline-flex items-center gap-1">
                            <UserCheck className="h-3 w-3 text-gray-400" />
                            Adviser: {entry.adviser}
                          </span>
                        )}
                        {entry.program && (
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="h-3 w-3 text-gray-400" />
                            {entry.program}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-gray-400" />
                          {entry.year ?? publishedDate ?? "Published"}
                        </span>
                      </div>

                      {entry.keywords.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {entry.keywords.slice(0, 4).map((keyword, index) => (
                            <Badge
                              key={`${keyword}-${index}`}
                              variant="outline"
                              className="border-gray-200 bg-gray-50 text-[11px] font-normal text-gray-600"
                            >
                              {keyword}
                            </Badge>
                          ))}
                          {entry.keywords.length > 4 && (
                            <Badge
                              variant="outline"
                              className="bg-gray-50 text-[11px] text-gray-500"
                            >
                              +{entry.keywords.length - 4} more
                            </Badge>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={(e) => handleOpenCitation(entry, e)}
                        className="h-8 px-2 text-xs text-gray-600 hover:bg-gray-100"
                        title="Cite this research"
                      >
                        <Quote className="mr-1 h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Cite</span>
                      </Button>
                      <div className="p-1 text-gray-400">
                        {isExpanded ? (
                          <ChevronUp className="h-5 w-5" />
                        ) : (
                          <ChevronDown className="h-5 w-5" />
                        )}
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="space-y-4 border-t border-gray-200 bg-gray-50/50 px-5 py-4">
                      {/* Abstract */}
                      <div>
                        <p className="mb-1 text-xs font-semibold tracking-wider text-gray-500 uppercase">
                          Official Abstract
                        </p>
                        <p className="rounded-lg border border-gray-200 bg-white p-3.5 text-sm leading-relaxed text-[#333333] whitespace-pre-wrap">
                          {entry.abstract ?? "No abstract provided."}
                        </p>
                      </div>

                      {/* Keywords */}
                      {entry.keywords.length > 0 && (
                        <div>
                          <p className="mb-1 text-xs font-semibold tracking-wider text-gray-500 uppercase">
                            Indexed Keywords
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {entry.keywords.map((keyword, index) => (
                              <Badge
                                key={`${keyword}-${index}`}
                                variant="outline"
                                className="border-gray-200 bg-white text-xs text-gray-700"
                              >
                                {keyword}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Archival Artifacts Access Cards */}
                      <div className="space-y-3 border-t border-gray-200 pt-3">
                        {/* 1. Approved Final Manuscript */}
                        {entry.hasManuscript ? (
                          canDownloadManuscript && entry.downloadUrl ? (
                            <div className="flex flex-col justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5 sm:flex-row sm:items-center">
                              <div className="flex items-start gap-2.5">
                                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                                <div>
                                  <p className="text-xs font-semibold text-emerald-950">
                                    Approved Final Manuscript (Full Text)
                                  </p>
                                  <p className="text-xs text-emerald-800">
                                    {entry.manuscriptFilename ??
                                      "Complete post-defense approved manuscript (Chapters 1–5)."}
                                  </p>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={(e) =>
                                    handleOpenViewer(
                                      entry.downloadUrl!,
                                      `Approved Manuscript — ${entry.title}`,
                                      e,
                                    )
                                  }
                                  className="h-8 border-emerald-300 bg-white text-xs text-emerald-900 hover:bg-emerald-100"
                                >
                                  <Eye className="mr-1.5 h-3.5 w-3.5" />
                                  Preview PDF
                                </Button>
                                <a
                                  href={entry.downloadUrl}
                                  download
                                  className={cn(
                                    buttonVariants({
                                      variant: "default",
                                      size: "sm",
                                    }),
                                    "inline-flex h-8 items-center bg-emerald-700 text-xs text-white hover:bg-emerald-800",
                                  )}
                                >
                                  <Download className="mr-1.5 h-3.5 w-3.5" />
                                  Download PDF
                                </a>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 sm:flex-row sm:items-center">
                              <div className="flex items-start gap-2.5">
                                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                                <div>
                                  <p className="text-xs font-semibold text-amber-950">
                                    Full-Text Manuscript Available (EARIST Sign-In Required)
                                  </p>
                                  <p className="text-xs text-amber-800">
                                    Sign in with your EARIST Graduate School account to preview and download approved manuscripts.
                                  </p>
                                </div>
                              </div>
                              <Link
                                href="/login?callbackUrl=/repository"
                                className={cn(
                                  buttonVariants({ variant: "outline", size: "sm" }),
                                  "inline-flex shrink-0 items-center border-amber-300 bg-white text-xs whitespace-nowrap text-amber-900 hover:bg-amber-100",
                                )}
                              >
                                Sign In to Access
                              </Link>
                            </div>
                          )
                        ) : null}

                        {/* 2. Approved Research Instrument */}
                        {entry.hasInstrument ? (
                          canDownloadInstrument && entry.instrumentDownloadUrl ? (
                            <div className="flex flex-col justify-between gap-3 rounded-lg border border-purple-200 bg-purple-50/50 p-3.5 sm:flex-row sm:items-center">
                              <div className="flex items-start gap-2.5">
                                <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-purple-700" />
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-xs font-semibold text-purple-950">
                                      Approved Research Instrument
                                      {entry.instrumentTitle
                                        ? `: ${entry.instrumentTitle}`
                                        : ""}
                                    </p>
                                    <Badge
                                      variant="outline"
                                      className="border-purple-200 bg-white text-[10px] text-purple-700"
                                    >
                                      {formatInstrumentType(entry.instrumentType)}
                                    </Badge>
                                  </div>
                                  <p className="text-xs text-purple-800">
                                    {entry.instrumentFilename ??
                                      "Validated questionnaire, rubric, or research protocol."}
                                  </p>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2">
                                {isInstrumentPdf && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={(e) =>
                                      handleOpenViewer(
                                        entry.instrumentDownloadUrl!,
                                        `Research Instrument — ${entry.instrumentTitle ?? entry.title}`,
                                        e,
                                      )
                                    }
                                    className="h-8 border-purple-300 bg-white text-xs text-purple-900 hover:bg-purple-100"
                                  >
                                    <Eye className="mr-1.5 h-3.5 w-3.5" />
                                    Preview
                                  </Button>
                                )}
                                <a
                                  href={entry.instrumentDownloadUrl}
                                  download
                                  className={cn(
                                    buttonVariants({
                                      variant: "default",
                                      size: "sm",
                                    }),
                                    "inline-flex h-8 items-center bg-purple-700 text-xs text-white hover:bg-purple-800",
                                  )}
                                >
                                  <Download className="mr-1.5 h-3.5 w-3.5" />
                                  Download Instrument
                                </a>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col justify-between gap-3 rounded-lg border border-purple-200 bg-purple-50/50 p-3.5 sm:flex-row sm:items-center">
                              <div className="flex items-start gap-2.5">
                                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-purple-700" />
                                <div>
                                  <p className="text-xs font-semibold text-purple-950">
                                    Validated Research Instrument Available (
                                    {formatInstrumentType(entry.instrumentType)})
                                  </p>
                                  <p className="text-xs text-purple-800">
                                    {entry.instrumentTitle
                                      ? `${entry.instrumentTitle} — `
                                      : ""}
                                    Sign in with an EARIST account to access and download research instruments.
                                  </p>
                                </div>
                              </div>
                              <Link
                                href="/login?callbackUrl=/repository"
                                className={cn(
                                  buttonVariants({ variant: "outline", size: "sm" }),
                                  "inline-flex shrink-0 items-center border-purple-300 bg-white text-xs whitespace-nowrap text-purple-900 hover:bg-purple-100",
                                )}
                              >
                                Sign In to Access
                              </Link>
                            </div>
                          )
                        ) : null}

                        {/* 3. Restricted Respondent Data (Strictly Owner / Admin Only) */}
                        {entry.canDownloadRespondentData &&
                          entry.respondentDataUrl && (
                            <div className="flex flex-col justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 sm:flex-row sm:items-center">
                              <div className="flex items-start gap-2.5">
                                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                                <div>
                                  <p className="text-xs font-semibold text-blue-950">
                                    Restricted Respondent Dataset (RA 10173 Protected)
                                  </p>
                                  <p className="text-xs text-blue-800">
                                    Visible exclusively to the original researcher and Graduate School Administrators.
                                  </p>
                                </div>
                              </div>

                              <a
                                href={entry.respondentDataUrl}
                                download
                                className={cn(
                                  buttonVariants({ variant: "outline", size: "sm" }),
                                  "inline-flex shrink-0 items-center border-blue-300 bg-white text-xs text-blue-900 hover:bg-blue-100",
                                )}
                              >
                                <Download className="mr-1.5 h-3.5 w-3.5" />
                                Download Dataset
                              </a>
                            </div>
                          )}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <CitationModal
        entry={citationEntry}
        open={citationOpen}
        onOpenChange={setCitationOpen}
      />

      <DocumentViewer
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        fetchUrl={viewerUrl}
        title={viewerTitle}
      />
    </div>
  );
}
