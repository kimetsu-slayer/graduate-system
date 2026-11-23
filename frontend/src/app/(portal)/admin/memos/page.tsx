"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Archive,
  Calendar,
  Download,
  Edit3,
  Eye,
  FileText,
  Globe,
  ImagePlus,
  Images,
  Megaphone,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { AnnouncementLightbox } from "@/components/announcements/announcement-lightbox";
import { apiClientRequest } from "@/lib/api.client";
import { getClientBackendBaseUrl } from "@/lib/backend-origin.client";
import {
  formatAnnouncementDate,
  getCategoryMeta,
  MEMO_AUDIENCE_LABELS,
  MEMO_CATEGORY_OPTIONS,
  type MemoAttachmentItem,
  type MemoAudience,
  type MemoCategory,
  type MemoItem,
} from "@/lib/announcements";

const MAX_IMAGES = 6;

interface StagedImage {
  file: File;
  previewUrl: string;
}

interface ProgramOption {
  id: string;
  programName: string;
}

export default function AdminMemosPage() {
  const queryClient = useQueryClient();
  const imageInputRef = useRef<HTMLInputElement>(null);
  const circularInputRef = useRef<HTMLInputElement>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "ARCHIVED">("ACTIVE");
  const [visibilityFilter, setVisibilityFilter] = useState<"ALL" | "PUBLIC" | "PORTAL_ONLY">("ALL");
  const [categoryFilter, setCategoryFilter] = useState<MemoCategory | "ALL">("ALL");

  // Preview modals
  const [previewMemo, setPreviewMemo] = useState<MemoItem | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerUrl, setViewerUrl] = useState("");
  const [viewerTitle, setViewerTitle] = useState("");

  // Compose / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMemo, setEditingMemo] = useState<MemoItem | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<MemoCategory>("OFFICIAL_MEMO");
  const [audience, setAudience] = useState<MemoAudience>("ALL");
  const [programId, setProgramId] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [publishedAt, setPublishedAt] = useState("");
  const [existingImages, setExistingImages] = useState<MemoAttachmentItem[]>([]);
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([]);
  const [stagedImages, setStagedImages] = useState<StagedImage[]>([]);
  const [existingCircular, setExistingCircular] = useState<MemoAttachmentItem | null>(null);
  const [removeCircular, setRemoveCircular] = useState(false);
  const [stagedCircular, setStagedCircular] = useState<File | null>(null);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      for (const item of stagedImages) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [stagedImages]);

  const { data: memos = [], isLoading } = useQuery<MemoItem[]>({
    queryKey: ["admin-memos"],
    queryFn: async () => (await apiClientRequest("/memos")) as MemoItem[],
  });

  const { data: programs = [] } = useQuery<ProgramOption[]>({
    queryKey: ["programs"],
    queryFn: async () => {
      const res = await apiClientRequest("/programs");
      return (res.graduatePrograms || []) as ProgramOption[];
    },
  });

  const resetForm = () => {
    for (const item of stagedImages) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setEditingMemo(null);
    setTitle("");
    setContent("");
    setCategory("OFFICIAL_MEMO");
    setAudience("ALL");
    setProgramId("");
    setIsPublic(false);
    setIsPinned(false);
    setPublishedAt(new Date().toISOString().slice(0, 10));
    setExistingImages([]);
    setRemovedImageIds([]);
    setStagedImages([]);
    setExistingCircular(null);
    setRemoveCircular(false);
    setStagedCircular(null);
  };

  const openCreateModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (memo: MemoItem) => {
    for (const item of stagedImages) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setEditingMemo(memo);
    setTitle(memo.title);
    setContent(memo.content);
    setCategory(memo.category);
    setAudience(memo.targetAudience);
    setProgramId(memo.programId ?? "");
    setIsPublic(memo.isPublic);
    setIsPinned(memo.isPinned);
    setPublishedAt(
      memo.publishedAt ? new Date(memo.publishedAt).toISOString().slice(0, 10) : "",
    );
    setExistingImages(memo.images);
    setRemovedImageIds([]);
    setStagedImages([]);
    setExistingCircular(memo.circular);
    setRemoveCircular(false);
    setStagedCircular(null);
    setModalOpen(true);
  };

  const totalSelectedImages = existingImages.length + stagedImages.length;

  const handleSelectImages = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remainingSlots = MAX_IMAGES - totalSelectedImages;
    if (remainingSlots <= 0) {
      toast.error(`Maximum of ${MAX_IMAGES} poster images reached.`);
      return;
    }

    const acceptedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const next: StagedImage[] = [];

    for (const file of Array.from(files)) {
      if (next.length >= remainingSlots) {
        toast.info(`Only up to ${MAX_IMAGES} poster images are allowed per announcement.`);
        break;
      }
      if (!acceptedTypes.has(file.type)) {
        toast.error(`"${file.name}" skipped — only JPG, PNG, or WebP images are allowed.`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`"${file.name}" exceeds the 10 MB limit.`);
        continue;
      }
      next.push({ file, previewUrl: URL.createObjectURL(file) });
    }

    if (next.length > 0) {
      setStagedImages((prev) => [...prev, ...next]);
    }
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const session = await getSession();
      const token = session?.user?.accessToken;
      const apiUrl = getClientBackendBaseUrl();

      const formData = new FormData();
      formData.append("title", title.trim());
      formData.append("content", content.trim());
      formData.append("category", category);
      formData.append("targetAudience", audience);
      if (audience === "PROGRAM" && programId) {
        formData.append("programId", programId);
      }
      formData.append("isPublic", String(isPublic));
      formData.append("isPinned", String(isPinned));
      if (publishedAt) {
        formData.append("publishedAt", `${publishedAt}T08:00:00.000Z`);
      }

      if (editingMemo) {
        if (removedImageIds.length > 0) {
          formData.append("removeAttachmentIds", JSON.stringify(removedImageIds));
        }
        if (removeCircular) {
          formData.append("removeCircular", "true");
        }
      }

      for (const staged of stagedImages) {
        formData.append("images", staged.file);
      }
      if (stagedCircular) {
        formData.append("circular", stagedCircular);
      }

      const url = editingMemo
        ? `${apiUrl}/api/memos/${editingMemo.id}`
        : `${apiUrl}/api/memos`;

      const res = await fetch(url, {
        method: editingMemo ? "PUT" : "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to save announcement");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-memos"] });
      setModalOpen(false);
      resetForm();
      toast.success(
        editingMemo
          ? "Announcement updated successfully."
          : "Announcement published and broadcasted.",
      );
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const archiveMutation = useMutation({
    mutationFn: async (id: string) =>
      apiClientRequest(`/memos/${id}/archive`, { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-memos"] });
      toast.success("Announcement archived.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const restoreMutation = useMutation({
    mutationFn: async (id: string) =>
      apiClientRequest(`/memos/${id}/restore`, { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-memos"] });
      toast.success("Announcement restored to active feeds.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const pinMutation = useMutation({
    mutationFn: async (id: string) =>
      apiClientRequest(`/memos/${id}/pin`, { method: "PATCH" }),
    onSuccess: (updated: MemoItem) => {
      queryClient.invalidateQueries({ queryKey: ["admin-memos"] });
      toast.success(
        updated.isPinned
          ? "Announcement pinned to top."
          : "Announcement unpinned.",
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const stats = useMemo(() => {
    const active = memos.filter((m) => !m.isArchived);
    return {
      active: active.length,
      publicCount: active.filter((m) => m.isPublic).length,
      pinnedCount: active.filter((m) => m.isPinned).length,
      archived: memos.length - active.length,
    };
  }, [memos]);

  const filteredMemos = useMemo(() => {
    return memos.filter((m) => {
      if (statusFilter === "ACTIVE" && m.isArchived) return false;
      if (statusFilter === "ARCHIVED" && !m.isArchived) return false;
      if (visibilityFilter === "PUBLIC" && !m.isPublic) return false;
      if (visibilityFilter === "PORTAL_ONLY" && m.isPublic) return false;
      if (categoryFilter !== "ALL" && m.category !== categoryFilter) return false;
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        return (
          m.title.toLowerCase().includes(term) ||
          m.content.toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [memos, statusFilter, visibilityFilter, categoryFilter, searchTerm]);

  const handlePreviewCircular = (url: string, docTitle: string) => {
    setViewerUrl(url);
    setViewerTitle(docTitle);
    setViewerOpen(true);
  };

  const canSubmit =
    title.trim().length > 0 &&
    content.trim().length > 0 &&
    (audience !== "PROGRAM" || Boolean(programId)) &&
    !saveMutation.isPending;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements & Memos"
        description="Publish official notices, poster advisories, and PDF circulars across the Graduate School portal and public landing page."
        actions={
          <Button
            onClick={openCreateModal}
            className="bg-[#e02b20] text-white hover:bg-[#b71c1c]"
          >
            <Plus className="mr-2 h-4 w-4" />
            New Announcement
          </Button>
        }
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-gray-500">Active Notices</p>
            <p className="mt-1 text-2xl font-bold text-[#333333]">{stats.active}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-gray-500">On Public Landing Page</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{stats.publicCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-gray-500">Pinned to Top</p>
            <p className="mt-1 text-2xl font-bold text-amber-700">{stats.pinnedCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-gray-500">Archived</p>
            <p className="mt-1 text-2xl font-bold text-gray-500">{stats.archived}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="py-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search title or content..."
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "ARCHIVED")
                }
                className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-[#333333] outline-none"
              >
                <option value="ACTIVE">Active Only</option>
                <option value="ARCHIVED">Archived Only</option>
                <option value="ALL">All Statuses</option>
              </select>

              <select
                value={visibilityFilter}
                onChange={(e) =>
                  setVisibilityFilter(
                    e.target.value as "ALL" | "PUBLIC" | "PORTAL_ONLY",
                  )
                }
                className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-[#333333] outline-none"
              >
                <option value="ALL">All Visibility</option>
                <option value="PUBLIC">Public Landing Page</option>
                <option value="PORTAL_ONLY">Portal Only</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as MemoCategory | "ALL")
                }
                className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-[#333333] outline-none"
              >
                <option value="ALL">All Categories</option>
                {MEMO_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Announcements List */}
      {isLoading ? (
        <p className="py-12 text-center text-sm text-gray-500">
          Loading announcements…
        </p>
      ) : filteredMemos.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center py-12 text-center">
            <Megaphone className="mb-3 h-10 w-10 text-gray-300" />
            <p className="text-sm font-bold text-[#333333]">
              No announcements found
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Adjust your filters or publish a new Graduate School announcement.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredMemos.map((memo) => {
            const categoryMeta = getCategoryMeta(memo.category);
            const coverImage = memo.images[0] ?? null;

            return (
              <Card
                key={memo.id}
                className={`overflow-hidden transition-shadow hover:shadow-md ${
                  memo.isArchived
                    ? "border-gray-200 bg-gray-50/70 opacity-80"
                    : memo.isPinned
                      ? "border-amber-300 ring-1 ring-amber-200/70"
                      : "border-gray-200"
                }`}
              >
                <CardContent className="flex flex-col p-0 sm:flex-row">
                  {/* Cover Thumbnail */}
                  {coverImage && (
                    <button
                      type="button"
                      onClick={() => setPreviewMemo(memo)}
                      aria-label={`Preview ${memo.title}`}
                      className="group relative h-48 w-full shrink-0 overflow-hidden bg-gray-100 sm:h-auto sm:w-52"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverImage.url}
                        alt={coverImage.caption || memo.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      {memo.images.length > 1 && (
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-white">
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
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={`text-[11px] font-semibold ${categoryMeta.badgeClass}`}
                          >
                            {categoryMeta.label}
                          </Badge>
                          {memo.isPublic && !memo.isArchived && (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 text-[11px]">
                              <Globe className="mr-1 h-3 w-3" /> Landing Page
                            </Badge>
                          )}
                          {memo.isPinned && !memo.isArchived && (
                            <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 text-[11px]">
                              <Pin className="mr-1 h-3 w-3" /> Pinned
                            </Badge>
                          )}
                          {memo.isArchived && (
                            <Badge variant="outline" className="bg-gray-200 text-gray-700 text-[11px]">
                              Archived
                            </Badge>
                          )}
                          {memo.circular && (
                            <Badge variant="outline" className="border-red-200 bg-red-50 text-[#e02b20] text-[11px]">
                              <FileText className="mr-1 h-3 w-3" /> PDF Circular
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-gray-500">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {formatAnnouncementDate(memo.publishedAt)}
                          </span>
                        </div>
                      </div>

                      <h3
                        className={`text-lg font-bold ${
                          memo.isArchived
                            ? "text-gray-500 line-through"
                            : "text-[#333333]"
                        }`}
                      >
                        {memo.title}
                      </h3>

                      <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-600">
                        {memo.content}
                      </p>
                    </div>

                    {/* Footer & Actions */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                        <Badge variant="outline" className="bg-white text-[11px]">
                          <Users className="mr-1 h-3 w-3" />
                          {memo.targetAudience === "PROGRAM" && memo.program
                            ? memo.program.programName
                            : MEMO_AUDIENCE_LABELS[memo.targetAudience] ??
                              memo.targetAudience}
                        </Badge>
                        {memo.images.length > 0 && (
                          <span>
                            {memo.images.length}{" "}
                            {memo.images.length === 1 ? "poster" : "posters"}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setPreviewMemo(memo)}
                          className="h-7 text-xs"
                        >
                          <Eye className="mr-1 h-3.5 w-3.5" />
                          Preview
                        </Button>

                        {memo.circular && (
                          <a
                            href={memo.circular.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            download
                          >
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 border-red-200 text-xs text-[#e02b20] hover:bg-red-50"
                            >
                              <Download className="mr-1 h-3.5 w-3.5" />
                              PDF
                            </Button>
                          </a>
                        )}

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEditModal(memo)}
                          className="h-7 text-xs"
                        >
                          <Edit3 className="mr-1 h-3.5 w-3.5" />
                          Edit
                        </Button>

                        {!memo.isArchived && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => pinMutation.mutate(memo.id)}
                            disabled={pinMutation.isPending}
                            className="h-7 text-xs"
                          >
                            {memo.isPinned ? (
                              <>
                                <PinOff className="mr-1 h-3.5 w-3.5" /> Unpin
                              </>
                            ) : (
                              <>
                                <Pin className="mr-1 h-3.5 w-3.5" /> Pin
                              </>
                            )}
                          </Button>
                        )}

                        {!memo.isArchived ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Archive "${memo.title}"?\n\nThis removes it from portal feeds and the public landing page while keeping an audit trail.`,
                                )
                              ) {
                                archiveMutation.mutate(memo.id);
                              }
                            }}
                            disabled={archiveMutation.isPending}
                            className="h-7 border-red-200 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                          >
                            <Archive className="mr-1 h-3.5 w-3.5" />
                            Archive
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => restoreMutation.mutate(memo.id)}
                            disabled={restoreMutation.isPending}
                            className="h-7 border-emerald-200 text-xs text-emerald-700 hover:bg-emerald-50"
                          >
                            <RotateCcw className="mr-1 h-3.5 w-3.5" />
                            Restore
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Compose / Edit Announcement Modal */}
      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[#333333]">
              <Megaphone className="h-5 w-5 text-[#e02b20]" />
              {editingMemo ? "Edit Announcement / Memo" : "Publish New Announcement"}
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-500">
              In-app notifications are automatically sent to matching portal users upon creation. Enabling &ldquo;Public Landing Page&rdquo; displays this post with its poster gallery on the EARIST Graduate School homepage.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Title */}
            <div className="space-y-1.5">
              <Label htmlFor="memo-title" className="text-xs font-semibold">
                Title <span className="text-red-500">*</span>
              </Label>
              <Input
                id="memo-title"
                maxLength={255}
                placeholder="e.g., Congratulations, Comprehensive Examination Passers!"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            {/* Category + Date */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="memo-category" className="text-xs font-semibold">
                  Category
                </Label>
                <select
                  id="memo-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MemoCategory)}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-[#333333] outline-none focus:border-[#e02b20]"
                >
                  {MEMO_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="memo-date" className="text-xs font-semibold">
                  Display Publish Date
                </Label>
                <Input
                  id="memo-date"
                  type="date"
                  value={publishedAt}
                  onChange={(e) => setPublishedAt(e.target.value)}
                />
              </div>
            </div>

            {/* Audience Target */}
            <div className="space-y-1.5">
              <Label htmlFor="memo-audience" className="text-xs font-semibold">
                Portal Target Audience
              </Label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  id="memo-audience"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as MemoAudience)}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-[#333333] outline-none focus:border-[#e02b20]"
                >
                  <option value="ALL">Everyone (All Portal Users)</option>
                  <option value="STUDENTS">All Enrolled Students</option>
                  <option value="PANELISTS">Faculty &amp; Panelists</option>
                  <option value="PROGRAM">Specific Academic Program</option>
                </select>

                {audience === "PROGRAM" && (
                  <select
                    value={programId}
                    onChange={(e) => setProgramId(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-[#333333] outline-none focus:border-[#e02b20]"
                  >
                    <option value="">Select Program...</option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.programName}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Visibility & Pin Checkboxes */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-gray-300 accent-[#e02b20]"
                />
                <div>
                  <span className="block text-xs font-semibold text-[#333333]">
                    Display on Public Landing Page
                  </span>
                  <span className="block text-[11px] text-gray-500">
                    Appears in the homepage News &amp; Announcements section.
                  </span>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-gray-300 accent-[#e02b20]"
                />
                <div>
                  <span className="block text-xs font-semibold text-[#333333]">
                    Pin to Top
                  </span>
                  <span className="block text-[11px] text-gray-500">
                    Keeps urgent notices highlighted first in feeds.
                  </span>
                </div>
              </label>
            </div>

            {/* Content */}
            <div className="space-y-1.5">
              <Label htmlFor="memo-content" className="text-xs font-semibold">
                Announcement Body <span className="text-red-500">*</span>
              </Label>
              <Textarea
                id="memo-content"
                rows={6}
                placeholder="Write the full announcement, schedule reminders, or memo details..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="leading-relaxed"
              />
            </div>

            {/* Poster Image Gallery Upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">
                  Announcement Poster Images (Optional — up to {MAX_IMAGES})
                </Label>
                <span className="text-[11px] text-gray-500">
                  {totalSelectedImages} / {MAX_IMAGES} photos
                </span>
              </div>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleSelectImages(e.target.files);
                  e.target.value = "";
                }}
              />

              {(existingImages.length > 0 || stagedImages.length > 0) && (
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                  {existingImages.map((img) => (
                    <div
                      key={img.id}
                      className="group relative aspect-[3/4] overflow-hidden rounded-lg border border-gray-200 bg-gray-100"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.url}
                        alt={img.caption || "Announcement poster"}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label="Remove existing image"
                        onClick={() => {
                          setExistingImages((prev) =>
                            prev.filter((i) => i.id !== img.id),
                          );
                          setRemovedImageIds((prev) => [...prev, img.id]);
                        }}
                        className="absolute right-1 top-1 rounded-full bg-black/75 p-1 text-white hover:bg-red-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {stagedImages.map((img, idx) => (
                    <div
                      key={img.previewUrl}
                      className="group relative aspect-[3/4] overflow-hidden rounded-lg border-2 border-[#e02b20]/40 bg-gray-100"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.previewUrl}
                        alt={img.file.name}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label="Remove staged image"
                        onClick={() => {
                          URL.revokeObjectURL(img.previewUrl);
                          setStagedImages((prev) =>
                            prev.filter((_, i) => i !== idx),
                          );
                        }}
                        className="absolute right-1 top-1 rounded-full bg-black/75 p-1 text-white hover:bg-red-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {totalSelectedImages < MAX_IMAGES && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => imageInputRef.current?.click()}
                  className="w-full border-dashed border-gray-300 py-5 text-xs text-gray-600 hover:border-[#e02b20] hover:text-[#e02b20]"
                >
                  <ImagePlus className="mr-2 h-4 w-4" />
                  Add Poster Photos (JPG, PNG, WebP — Max 10 MB each)
                </Button>
              )}
            </div>

            {/* Official PDF Circular Upload */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold">
                Official PDF Circular (Optional — Portal Download)
              </Label>
              <input
                ref={circularInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    if (file.type !== "application/pdf") {
                      toast.error("Only PDF files are permitted for official circulars.");
                      return;
                    }
                    if (file.size > 10 * 1024 * 1024) {
                      toast.error("PDF circular must be 10 MB or smaller.");
                      return;
                    }
                    setStagedCircular(file);
                    setRemoveCircular(false);
                  }
                  e.target.value = "";
                }}
              />

              {stagedCircular ? (
                <div className="flex items-center justify-between rounded-lg border border-green-200 bg-green-50/50 p-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-green-700" />
                    <span className="truncate font-semibold text-[#333333]">
                      {stagedCircular.name}
                    </span>
                    <span className="shrink-0 text-gray-500">
                      ({(stagedCircular.size / 1024 / 1024).toFixed(2)} MB)
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setStagedCircular(null)}
                    className="h-7 px-2 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : existingCircular && !removeCircular ? (
                <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-[#e02b20]" />
                    <span className="truncate font-medium text-[#333333]">
                      {existingCircular.originalFilename ?? "Official Circular.pdf"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => circularInputRef.current?.click()}
                      className="h-7 text-xs"
                    >
                      Replace
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setRemoveCircular(true)}
                      className="h-7 px-2 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => circularInputRef.current?.click()}
                  className="w-full border-dashed border-gray-300 py-4 text-xs text-gray-600 hover:border-[#e02b20] hover:text-[#e02b20]"
                >
                  <Upload className="mr-2 h-4 w-4" />
                  Attach Official PDF Circular (Max 10 MB)
                </Button>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setModalOpen(false);
                resetForm();
              }}
              disabled={saveMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => saveMutation.mutate()}
              disabled={!canSubmit}
              className="bg-[#e02b20] text-white hover:bg-[#b71c1c]"
            >
              <Send className="mr-2 h-4 w-4" />
              {saveMutation.isPending
                ? "Saving…"
                : editingMemo
                  ? "Save Changes"
                  : "Publish Announcement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lightbox Preview */}
      <AnnouncementLightbox
        memo={previewMemo}
        onClose={() => setPreviewMemo(null)}
        onPreviewCircular={handlePreviewCircular}
      />

      {/* PDF Circular Viewer */}
      <DocumentViewer
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        fetchUrl={viewerUrl}
        title={viewerTitle}
      />
    </div>
  );
}
