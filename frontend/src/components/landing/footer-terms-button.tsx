"use client";

import { useState } from "react";
import { TermsModal } from "@/components/common/terms-modal";

export function FooterTermsButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="cursor-pointer text-xs text-[#fff0e8] transition-colors hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        Terms &amp; Data Privacy Notice
      </button>

      <TermsModal open={open} onOpenChange={setOpen} />
    </>
  );
}
