"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { TermsModal } from "@/components/common/terms-modal";
import { CURRENT_TERMS_VERSION } from "@/content/terms-content";
import { getClientBackendBaseUrl } from "@/lib/backend-origin.client";
import { toast } from "sonner";

const EXEMPT_AUTH_PATHS = new Set([
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/change-password",
]);

export function TermsGate({ children }: { children: React.ReactNode }) {
  const { data: session, update } = useSession();
  const pathname = usePathname();
  const [acceptedUserId, setAcceptedUserId] = useState<string | null>(null);

  const user = session?.user;
  const isExemptPath = Boolean(pathname && EXEMPT_AUTH_PATHS.has(pathname));
  const mustChangePasswordFirst = Boolean(user?.mustChangePassword);
  const alreadyAcceptedLocally = Boolean(user?.id && acceptedUserId === user.id);

  // Enforce after password change is satisfied and only when the user has not
  // accepted the current Terms & Data Privacy version.
  const isEnforcementNeeded = Boolean(
    user &&
      !isExemptPath &&
      !mustChangePasswordFirst &&
      !alreadyAcceptedLocally &&
      (user.hasAcceptedTerms === false ||
        (user.termsVersion != null && user.termsVersion !== CURRENT_TERMS_VERSION)),
  );

  const handleAcceptTerms = async () => {
    if (!user?.accessToken) {
      toast.error("Your session is unavailable. Please sign in again.");
      return;
    }

    try {
      const apiUrl = getClientBackendBaseUrl();
      const res = await fetch(`${apiUrl}/api/auth/accept-terms`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${user.accessToken}`,
        },
        body: JSON.stringify({ termsVersion: CURRENT_TERMS_VERSION }),
      });

      const responseData = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(
          responseData.error || "Failed to accept terms. Please try again.",
        );
        return;
      }

      setAcceptedUserId(user.id);
      toast.success("Thank you for accepting the Terms and Data Privacy Notice.");

      await update({
        hasAcceptedTerms: true,
        termsVersion: responseData.termsVersion ?? CURRENT_TERMS_VERSION,
      });
    } catch (err) {
      console.error("Error accepting terms:", err);
      toast.error("A network error occurred. Please try again.");
    }
  };

  const handleDecline = async () => {
    await signOut({ callbackUrl: "/login" });
  };

  return (
    <>
      {children}
      <TermsModal
        open={isEnforcementNeeded}
        isEnforcedGate={true}
        previousAcceptedVersion={user?.termsVersion ?? null}
        onAccept={handleAcceptTerms}
        onDecline={handleDecline}
      />
    </>
  );
}
