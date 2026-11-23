"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Calendar,
  Download,
  Eye,
  FileText,
  Images,
  Megaphone,
  Pin,
  Search,
  Users,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { AnnouncementLightbox } from "@/components/announcements/announcement-lightbox";
import { apiClientRequest } from "@/lib/api.client";
import {
  formatAnnouncementDate,
  getCategoryMeta,
  MEMO_AUDIENCE_LABELS,
  MEMO_CATEGORY_OPTIONS,
  type MemoCategory,
  type MemoItem,
} from "@/lib/announcements";

interface PortalAnnouncementsFeedProps {
  queryKey: string;
  description?: string;
}

export function PortalAnnouncementsFeed({
  queryKey,
  description = "View official advisories, circulars, and news from the EARIST Graduate School Office.",
}: PortalAnnouncementsFeedProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<MemoCategory | "ALL">("ALL");
  const [selectedMemo, setSelectedMemo] = useState<MemoItem | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerUrl, setViewerUrl] = useState("");
  const [viewerTitle, setViewerTitle] = useState("");

  const { data: memos = [], isLoading, isError } = useQuery<MemoItem[]>({
    queryKey: [queryKey],
    queryFn: async () => (await apiClientRequest("/memos")) as MemoItem[],
  });

  const filteredMemos = useMemo(() => {
    return memos.filter((m) => {
      if (categoryFilter !== "ALL" && m.category !== categoryFilter) {
        return false;
      }
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        return (
          m.title.toLowerCase().includes(term) ||
          m.content.toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [memos, categoryFilter, searchTerm]);

  const handlePreviewCircular = (url: string, title: string) => {
    setViewerUrl(url);
    setViewerTitle(title);
    setViewerOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements & Memos"
        description={description}
        actions={
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              type="text"
              placeholder="Search announcements..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-white pl-9"
            />
          </div>
        }
      />

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCategoryFilter("ALL")}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            categoryFilter === "ALL"
              ? "border-[#e02b20] bg-[#e02b20] text-white"
              : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          }`}
        >
          All ({memos.length})
        </button>
        {MEMO_CATEGORY_OPTIONS.map((opt) => {
          const count = memos.filter((m) => m.category === opt.value).length;
          if (count === 0) return null;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setCategoryFilter(opt.value)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                categoryFilter === opt.value
                  ? "border-[#e02b20] bg-[#e02b20] text-white"
                  : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              {opt.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Announcements List */}
      {isLoading ? (
        <p className="py-12 text-center text-sm text-gray-500">
          Loading announcements…
        </p>
      ) : isError ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-red-600">
            Unable to load announcements right now. Please try again.
          </CardContent>
        </Card>
      ) : filteredMemos.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center py-12 text-center">
            <Megaphone className="mb-3 h-10 w-10 text-gray-300" />
            <p className="text-sm font-bold text-[#333333]">
              {searchTerm || categoryFilter !== "ALL"
                ? "No matching announcements"
                : "No Announcements Yet"}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {searchTerm || categoryFilter !== "ALL"
                ? "Try clearing your search or category filter."
                : "Official memos and advisories from the Graduate School Office will appear here."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredMemos.map((memo) => {
            const category = getCategoryMeta(memo.category);
            const coverImage = memo.images[0] ?? null;

            return (
              <Card
                key={memo.id}
                className={`overflow-hidden transition-shadow hover:shadow-md ${
                  memo.isPinned
                    ? "border-amber-300 ring-1 ring-amber-200/70"
                    : "border-gray-200"
                }`}
              >
                <CardContent className="flex flex-col p-0 sm:flex-row">
                  {/* Cover Poster Thumbnail (if images attached) */}
                  {coverImage && (
                    <button
                      type="button"
                      onClick={() => setSelectedMemo(memo)}
                      aria-label={`View photos for ${memo.title}`}
                      className="group relative h-52 w-full shrink-0 overflow-hidden bg-gray-100 sm:h-auto sm:w-56"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverImage.url}
                        alt={coverImage.caption || memo.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      {memo.images.length > 1 && (
                        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white">
                          <Images className="h-3 w-3" />
                          {memo.images.length} Photos
                        </span>
                      )}
                    </button>
                  )}

                  {/* Details */}
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant="outline"
                            className={`text-[11px] font-semibold ${category.badgeClass}`}
                          >
                            {category.label}
                          </Badge>
                          {memo.isPinned && (
                            <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 text-[11px]">
                              <Pin className="mr-1 h-3 w-3" /> Pinned
                            </Badge>
                          )}
                          {memo.circular && (
                            <Badge
                              variant="outline"
                              className="border-red-200 bg-red-50 text-[#e02b20] text-[11px]"
                            >
                              <FileText className="mr-1 h-3 w-3" /> PDF Circular
                            </Badge>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatAnnouncementDate(memo.publishedAt)}
                        </span>
                      </div>

                      <h3
                        onClick={() => setSelectedMemo(memo)}
                        className="cursor-pointer text-lg font-bold text-[#333333] hover:text-[#e02b20] transition-colors"
                      >
                        {memo.title}
                      </h3>

                      <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-600">
                        {memo.content}
                      </p>
                    </div>

                    {/* Footer actions & metadata */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setSelectedMemo(memo)}
                          className="h-8 px-2.5 text-xs font-semibold text-[#e02b20] hover:bg-red-50 hover:text-[#b71c1c]"
                        >
                          Read full announcement
                          <ArrowRight className="ml-1 h-3.5 w-3.5" />
                        </Button>

                        {memo.circular && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                handlePreviewCircular(
                                  memo.circular!.url,
                                  `${memo.title} — Official Circular`,
                                )
                              }
                              className="h-8 gap-1.5 text-xs"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Preview PDF
                            </Button>
                            <a
                              href={memo.circular.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              download
                            >
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 gap-1.5 border-[#e02b20]/30 text-xs text-[#e02b20] hover:bg-red-50"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Download Circular
                              </Button>
                            </a>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-gray-500">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" />
                          {memo.targetAudience === "PROGRAM" && memo.program
                            ? memo.program.programName
                            : MEMO_AUDIENCE_LABELS[memo.targetAudience] ??
                              memo.targetAudience}
                        </span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <AnnouncementLightbox
        memo={selectedMemo}
        onClose={() => setSelectedMemo(null)}
        onPreviewCircular={handlePreviewCircular}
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
