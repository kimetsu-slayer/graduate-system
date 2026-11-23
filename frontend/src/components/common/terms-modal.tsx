"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { termsAndConditionsContent } from "@/content/terms-content";
import { ShieldCheck, FileText, CheckCircle2, LogOut } from "lucide-react";

interface TermsModalProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  onAccept?: () => Promise<void> | void;
  onDecline?: () => Promise<void> | void;
  isEnforcedGate?: boolean;
  previousAcceptedVersion?: string | null;
}

export function TermsModal({
  open,
  onOpenChange,
  onAccept,
  onDecline,
  isEnforcedGate = false,
  previousAcceptedVersion = null,
}: TermsModalProps) {
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const evaluateScrollPosition = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    if (scrollTop + clientHeight >= scrollHeight - 35) {
      setHasScrolledToBottom(true);
    }
  }, []);

  // Ensure users on tall screens where the content fits without scrolling
  // are never locked out of accepting the enforced terms modal.
  useEffect(() => {
    if (!open || !isEnforcedGate) return;

    const rafId = requestAnimationFrame(() => {
      const el = scrollContainerRef.current;
      if (!el) return;
      if (el.scrollHeight <= el.clientHeight + 35) {
        setHasScrolledToBottom(true);
      } else {
        setHasScrolledToBottom(false);
      }
    });

    const el = scrollContainerRef.current;
    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        evaluateScrollPosition(el);
      });
      observer.observe(el);
    }

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [open, isEnforcedGate, evaluateScrollPosition]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    evaluateScrollPosition(e.currentTarget);
  };

  const handleAccept = async () => {
    if (!onAccept) return;
    setIsSubmitting(true);
    try {
      await onAccept();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDecline = async () => {
    if (!onDecline) return;
    setIsSigningOut(true);
    try {
      await onDecline();
    } finally {
      setIsSigningOut(false);
    }
  };

  const isUpdatedVersionNotice = Boolean(
    isEnforcedGate &&
      previousAcceptedVersion &&
      previousAcceptedVersion !== termsAndConditionsContent.version,
  );

  return (
    <Dialog
      open={open}
      onOpenChange={isEnforcedGate ? undefined : onOpenChange}
      disablePointerDismissal={isEnforcedGate}
    >
      <DialogContent
        showCloseButton={!isEnforcedGate}
        className="flex max-h-[85vh] flex-col p-6 sm:max-w-2xl"
      >
        <DialogHeader>
          <div className="flex items-center gap-2.5 text-[#8b1a1a]">
            <ShieldCheck className="h-6 w-6 shrink-0" />
            <DialogTitle className="text-lg font-bold text-[#262220]">
              EARIST Graduate School Terms &amp; Data Privacy
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-gray-500">
            Version {termsAndConditionsContent.version} &bull; Last updated{" "}
            {termsAndConditionsContent.lastUpdated}
            {isUpdatedVersionNotice &&
              ` • Updated from Version ${previousAcceptedVersion}`}
          </DialogDescription>
        </DialogHeader>

        {/* Scrollable Document Container */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="my-3 max-h-[50vh] flex-1 select-text space-y-4 overflow-y-auto rounded-lg border border-gray-200 bg-gray-50/70 p-4 pr-3 text-sm text-gray-700"
        >
          <div className="flex items-center gap-2 border-b border-gray-200 pb-2 text-xs font-medium text-gray-500">
            <FileText className="h-4 w-4 text-gray-400" />
            <span>
              Official Policy Document &bull; RA 10173 (Data Privacy Act) &amp;
              RA 8792 (E-Commerce Act)
            </span>
          </div>

          {termsAndConditionsContent.sections.map((section) => (
            <div key={section.title} className="space-y-1.5">
              <h4 className="text-xs font-semibold text-[#262220] sm:text-sm">
                {section.title}
              </h4>
              <p className="text-justify text-xs leading-relaxed text-gray-600">
                {section.body}
              </p>
            </div>
          ))}
        </div>

        <DialogFooter className="flex flex-col items-center justify-between gap-3 pt-2 sm:flex-row">
          {isEnforcedGate ? (
            <>
              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                {hasScrolledToBottom ? (
                  <span className="flex items-center gap-1 font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    You have reviewed the policy.
                  </span>
                ) : (
                  <span>Please scroll to the bottom to enable acceptance.</span>
                )}
              </div>
              <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
                {onDecline && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isSubmitting || isSigningOut}
                    onClick={handleDecline}
                    className="w-full sm:w-auto"
                  >
                    <LogOut className="mr-1.5 h-3.5 w-3.5" />
                    {isSigningOut ? "Signing out..." : "Decline & Sign Out"}
                  </Button>
                )}
                <Button
                  type="button"
                  disabled={!hasScrolledToBottom || isSubmitting || isSigningOut}
                  onClick={handleAccept}
                  className="w-full bg-[#e02b20] font-medium text-white hover:bg-[#b71c1c] sm:w-auto"
                >
                  {isSubmitting ? "Accepting..." : "I Understand & Accept"}
                </Button>
              </div>
            </>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange?.(false)}
              className="ml-auto"
            >
              Close
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
