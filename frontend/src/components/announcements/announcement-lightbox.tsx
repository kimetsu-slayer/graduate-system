"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Download,
  Eye,
  FileText,
  Globe,
  Pin,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  formatAnnouncementDate,
  getCategoryMeta,
  MEMO_AUDIENCE_LABELS,
  type MemoItem,
} from "@/lib/announcements";

interface AnnouncementLightboxProps {
  memo: MemoItem | null;
  onClose: () => void;
  onPreviewCircular?: (url: string, title: string) => void;
}

/**
 * Rich announcement detail & multi-photo carousel lightbox shared across
 * Admin preview, Student portal, and Faculty/Panelist portal.
 */
export function AnnouncementLightbox({
  memo,
  onClose,
  onPreviewCircular,
}: AnnouncementLightboxProps) {
  const [selection, setSelection] = useState<{
    memoId: string | null;
    index: number;
  }>({ memoId: null, index: 0 });

  const memoId = memo?.id ?? null;
  const activeIndex = selection.memoId === memoId ? selection.index : 0;

  const setActiveIndex = (next: number | ((prev: number) => number)) => {
    setSelection((prev) => {
      const current = prev.memoId === memoId ? prev.index : 0;
      const resolved = typeof next === "function" ? next(current) : next;
      return { memoId, index: resolved };
    });
  };

  useEffect(() => {
    if (!memo) return;
    const currentMemoId = memo.id;
    const totalImages = memo.images.length;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (totalImages > 1) {
        if (e.key === "ArrowLeft") {
          setSelection((prev) => {
            const current = prev.memoId === currentMemoId ? prev.index : 0;
            return {
              memoId: currentMemoId,
              index: (current - 1 + totalImages) % totalImages,
            };
          });
        } else if (e.key === "ArrowRight") {
          setSelection((prev) => {
            const current = prev.memoId === currentMemoId ? prev.index : 0;
            return {
              memoId: currentMemoId,
              index: (current + 1) % totalImages,
            };
          });
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [memo, onClose]);

  if (!memo) return null;

  const category = getCategoryMeta(memo.category);
  const activeImage = memo.images[activeIndex] ?? null;
  const hasImages = memo.images.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={memo.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-gray-200 bg-[#FFF8F0]/70 px-6 py-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className={`text-[11px] font-semibold ${category.badgeClass}`}>
                {category.label}
              </Badge>
              {memo.isPinned && (
                <Badge className="bg-[#f9a825]/20 text-amber-900 border border-amber-300 text-[11px]">
                  <Pin className="mr-1 h-3 w-3" /> Pinned
                </Badge>
              )}
              {memo.isPublic && (
                <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px]">
                  <Globe className="mr-1 h-3 w-3" /> Public Landing Page
                </Badge>
              )}
              <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                <Calendar className="h-3.5 w-3.5" />
                {formatAnnouncementDate(memo.publishedAt)}
              </span>
            </div>
            <h2 className="text-lg font-bold text-[#333333] leading-snug">
              {memo.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close announcement"
            className="rounded-lg border border-gray-200 bg-white p-1.5 text-gray-500 transition-colors hover:bg-gray-100 hover:text-[#333333]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div
          className={`grid flex-1 overflow-y-auto ${
            hasImages ? "grid-cols-1 lg:grid-cols-12" : "grid-cols-1"
          }`}
        >
          {hasImages && activeImage && (
            <div className="flex flex-col border-b border-gray-100 bg-gray-50/70 p-5 lg:col-span-6 lg:border-r lg:border-b-0">
              <div className="relative flex min-h-[280px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeImage.url}
                  alt={activeImage.caption || memo.title}
                  className="max-h-[56vh] w-full object-contain"
                />

                {memo.images.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous photo"
                      onClick={() =>
                        setActiveIndex(
                          (activeIndex - 1 + memo.images.length) %
                            memo.images.length,
                        )
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/65 p-2 text-white shadow transition-colors hover:bg-black/85"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next photo"
                      onClick={() =>
                        setActiveIndex((activeIndex + 1) % memo.images.length)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/65 p-2 text-white shadow transition-colors hover:bg-black/85"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-medium text-white">
                      {activeIndex + 1} / {memo.images.length}
                    </span>
                  </>
                )}
              </div>

              {memo.images.length > 1 && (
                <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                  {memo.images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={`h-16 w-14 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                        idx === activeIndex
                          ? "border-[#e02b20] ring-2 ring-[#e02b20]/20"
                          : "border-gray-200 opacity-75 hover:opacity-100"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.url}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Copy + Circular + Meta */}
          <div
            className={`flex flex-col justify-between p-6 ${
              hasImages ? "lg:col-span-6" : ""
            }`}
          >
            <div className="space-y-4">
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#333333]">
                {memo.content}
              </div>

              {memo.circular && (
                <div className="rounded-xl border border-red-200 bg-red-50/50 p-3.5">
                  <div className="flex items-start gap-2.5">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#e02b20]" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#333333]">
                        Official PDF Circular Attached
                      </p>
                      <p className="truncate text-[11px] text-gray-600">
                        {memo.circular.originalFilename ?? "Official Circular.pdf"}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {onPreviewCircular && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              onPreviewCircular(
                                memo.circular!.url,
                                `${memo.title} — Official Circular`,
                              )
                            }
                            className="h-7 border-[#e02b20]/40 bg-white text-xs text-[#e02b20] hover:bg-red-50"
                          >
                            <Eye className="mr-1.5 h-3.5 w-3.5" />
                            Preview PDF
                          </Button>
                        )}
                        <a
                          href={memo.circular.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          download
                        >
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 bg-[#e02b20] text-xs text-white hover:bg-[#b71c1c]"
                          >
                            <Download className="mr-1.5 h-3.5 w-3.5" />
                            Download Circular
                          </Button>
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-gray-500">
              <span>
                Issued by:{" "}
                <strong className="font-medium text-gray-700">
                  {memo.createdBy
                    ? `${memo.createdBy.firstName} ${memo.createdBy.lastName}`
                    : "EARIST Graduate School"}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {memo.targetAudience === "PROGRAM" && memo.program
                  ? memo.program.programName
                  : MEMO_AUDIENCE_LABELS[memo.targetAudience] ?? memo.targetAudience}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
