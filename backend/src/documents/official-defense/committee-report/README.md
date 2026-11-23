# Committee Report Official PDF (Interim Institutional Layout)

Pure `pdf-lib` renderer for the EARIST Graduate School **Committee Report**
(`renderCommitteeReport`).

## Scope & Honest Form-Code Boundary

- Uses the shared EARIST + Graduate School two-logo masthead (`institutionalHeader`),
  authoritative frozen Committee Report metadata and rich-text body (`RapSigningSnapshot` /
  `CanonicalReportDocument` with legacy plain-text fallback), and embedded committee
  e-signatures from `RapReportSignature`.
- Intentionally omits any unverified QSF form code or revision footer until the official
  EARIST Graduate School **GS Form No. 22** reference layout is supplied.
- When the official GS Form No. 22 physical template is provided, only
  `committee-report.renderer.ts` needs layout alignment; authorization, data mapping,
  signature decoding, routes, and frontend download actions remain intact.
