import type { CanonicalReportDocument } from "../../../services/report-body.rules";
import type { InstitutionalLogos } from "../shared/institutional-header";
import type { PdfImageInput } from "../shared/pdf-layout";

export interface CommitteeReportSignatoryInput {
  readonly name: string;
  readonly roleLabel: string;
  readonly signature: PdfImageInput | null;
  readonly signedAtLabel: string | null;
}

/**
 * Pure render input for the EARIST Graduate School Committee Report PDF.
 *
 * Interim institutional layout: uses the shared EARIST + Graduate School
 * two-logo masthead and authoritative frozen Committee Report records without
 * inventing an unverified QSF form code/revision footer. When the official
 * GS Form No. 22 layout is provided, only the renderer implementation needs
 * to be adjusted.
 */
export interface CommitteeReportRenderInput {
  readonly logos: InstitutionalLogos;
  readonly stageLabel: string;
  readonly studentName: string;
  readonly studentNumber: string | null;
  readonly programName: string;
  readonly defenseDate: string;
  readonly defenseTime: string | null;
  readonly venue: string | null;
  readonly reportDate: string | null;
  readonly preparedByName: string | null;
  readonly formalResultLabel: string | null;
  readonly selectedTitle: string | null;
  readonly body: CanonicalReportDocument | null;
  readonly legacyText: string | null;
  readonly signatories: readonly CommitteeReportSignatoryInput[];
  readonly finalizedAtLabel: string | null;
}
