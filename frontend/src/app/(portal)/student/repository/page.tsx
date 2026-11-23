"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Globe,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { apiClientRequest } from "@/lib/api.client";
import { RepositoryBrowser } from "@/components/repository/repository-browser";
import type { RepositoryReviewStatus } from "@/types";

interface StudentDatabankBannerContext {
  eligible: boolean;
  archive: {
    id: string;
    officialTitle: string;
    reviewStatus: RepositoryReviewStatus;
    reviewRemarks: string | null;
    isPublic: boolean;
  } | null;
}

export default function StudentRepositoryPage() {
  const { data: databankData } = useQuery<StudentDatabankBannerContext | null>({
    queryKey: ["databank-archive-context"],
    queryFn: async () =>
      (await apiClientRequest("/databank/archive/me").catch(
        () => null,
      )) as StudentDatabankBannerContext | null,
  });

  const archive = databankData?.archive ?? null;
  const reviewStatus = archive?.reviewStatus ?? null;

  return (
    <div className="space-y-4">
      {/* 1. Returned for Revision Banner */}
      {archive && reviewStatus === "REVISION_REQUIRED" && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                Action Required: Repository Submission Returned for Revision
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                {archive.reviewRemarks ||
                  "The Graduate School Office requested revisions before approving your archival submission."}
              </p>
            </div>
          </div>
          <Link href="/student/repository/submit" className="shrink-0">
            <Button
              size="sm"
              className="bg-[#e02b20] text-xs text-white hover:bg-[#b71c1c]"
            >
              Revise &amp; Resubmit
              <ArrowRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* 2. Pending Admin Validation Banner */}
      {archive && reviewStatus === "PENDING_REVIEW" && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/80 p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 shrink-0 text-blue-600" />
            <div>
              <p className="text-sm font-semibold text-blue-950">
                Archival Submission Pending Graduate School Validation
              </p>
              <p className="text-xs text-blue-800">
                Your approved manuscript and research artifacts are queued for Administrator review before publication.
              </p>
            </div>
          </div>
          <Link href="/student/repository/submit" className="shrink-0">
            <Button
              size="sm"
              variant="outline"
              className="border-blue-300 bg-white text-xs text-blue-900 hover:bg-blue-100"
            >
              View Submission
              <ArrowRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* 3. Published / Verified Banner */}
      {archive &&
        (reviewStatus === "PUBLISHED" || reviewStatus === "APPROVED_PRIVATE") && (
          <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              {reviewStatus === "PUBLISHED" ? (
                <Globe className="h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              )}
              <div>
                <p className="text-sm font-semibold text-emerald-950">
                  {reviewStatus === "PUBLISHED"
                    ? "Published in the EARIST Research Repository"
                    : "Verified & Stored in Graduate School Databank"}
                </p>
                <p className="text-xs text-emerald-800">
                  {reviewStatus === "PUBLISHED"
                    ? "Your approved manuscript and research instrument are now live in the institutional catalog."
                    : "Your post-defense archival package has been validated by the Graduate School Office."}
                </p>
              </div>
            </div>
            <Link href="/student/repository/submit" className="shrink-0">
              <Button
                size="sm"
                variant="outline"
                className="border-emerald-300 bg-white text-xs text-emerald-900 hover:bg-emerald-100"
              >
                View My Archive
                <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        )}

      {/* 4. Eligible & Not Yet Submitted Banner */}
      {databankData?.eligible && !archive && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                Ready for Repository Submission
              </p>
              <p className="text-xs text-amber-800">
                You passed your Final Defense. Submit your final approved manuscript and research instrument for Graduate School validation.
              </p>
            </div>
          </div>
          <Link href="/student/repository/submit" className="shrink-0">
            <Button
              size="sm"
              className="bg-[#e02b20] text-xs text-white hover:bg-[#b71c1c]"
            >
              Submit Manuscript &amp; Instrument
              <ArrowRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      <RepositoryBrowser
        title="Research Repository"
        description="Browse approved graduate manuscripts and validated research instruments from EARIST."
        headerAction={
          <Link href="/student/repository/submit">
            <Button className="bg-[#e02b20] text-white hover:bg-[#b71c1c]">
              <Upload className="mr-2 h-4 w-4" />
              {archive ? "My Archive Submission" : "Submit to Repository"}
            </Button>
          </Link>
        }
      />
    </div>
  );
}
