# GS-IS Implementation Checklist

**System:** EARIST Graduate School Information System (GS-IS)  
**Repository:** `MuelTech/graduate-system`  
**Tracking branch at creation:** `feat/official-defense-document-integration`  
**Created:** 2026-10-24  
**Purpose:** living implementation/status index for completed work, known gaps, planned features, client-policy questions, collaborator work, and future review packages.

> This checklist is a tracking index, not a replacement for detailed source-of-truth documents. If a checklist item conflicts with a dedicated workflow/specification document, the dedicated source of truth wins until the conflict is explicitly reconciled.

## Status legend

- ✅ **ACCEPTED** — implemented and accepted for the currently documented scope.
- 🟡 **PARTIAL** — some supporting code/data/UI exists, but the target feature is not complete.
- 🔍 **REVIEW REQUIRED** — implementation exists or is being developed, but must be independently audited before acceptance.
- 🚧 **ACTIVE PACKAGE** — current approved design/implementation focus; work is in progress and must not be treated as accepted until implementation, verification, and project-owner review are complete.
- ⏳ **PLANNED** — agreed direction / known requirement, not yet implemented.
- ❓ **DECISION REQUIRED** — client/project-owner policy or architecture must be settled first.
- 🐞 **KNOWN GAP / BUG** — current behavior is insufficient or incorrect.
- 🚫 **DEFERRED** — intentionally postponed.

### Current-state reconciliation rule

This checklist is a **current-state index**, not a chronological source of truth.
When a later explicit acceptance/merge checkpoint supersedes an earlier
progression checkpoint, the later checkpoint governs the current status.

- Historical progression notes may be retained for traceability, but they do
  **not** count as active pending work once clearly marked superseded.
- Current pending work is represented by the latest applicable non-✅ status:
  🟡 partial, 🔍 review required, 🚧 active, ⏳ planned, ❓ decision required,
  🐞 known gap, or 🚫 deferred.
- A package-level ✅ acceptance supersedes earlier statements such as
  “manual QA pending”, “review pending”, or “phase incomplete” for that same
  accepted scope.
- Acceptance of one subsystem does not imply whole-system production readiness.

---

## Recently completed implementation — Official Adviser Request Form (GS-020)

**Current phase:** GS020-1A renderer is accepted at `76bdd3c4f3c4525e528679009a1a93e123b81d26`, and GS020-1B Student signing / immutable finalized record / authorized View-Download integration is accepted at `0b3c9f756d66d16b9a27a680264780599bca9242` after automated verification, independent remote source review, and project-owner acceptance on 2026-10-25. The completed package was merged to `main` through PR #43 at merge commit `61c3e55aa3587b764144f91c93786598c0c38a1a`. Full end-to-end manual/browser QA was explicitly waived rather than reported as passed. The underlying Student request → Adviser CONFORME/DECLINE → Dean APPROVE/REJECT → active AdviserAssignment workflow remains authoritative.
**Accepted implementation branch:** `feat/official-adviser-request-form` (merged through PR #43).
**Starting `main` / branch HEAD:** `17d7953f40c6c26833f451cea395f3333a220be2`.
**Implementation plan:** `docs/superpowers/plans/2026-10-25-gs020-adviser-request-official-form.md`
**Goal:** reconstruct the current official GS-020 form, require an explicit Student e-signature for the exact Adviser Request before submission, freeze an immutable finalized GS-020 snapshot only after Adviser `CONFORMED` + Dean `APPROVED`, and provide authorized read-only View/Download access without storing a permanent PDF binary in the first implementation.

| Status | Package | Scope |
| --- | --- | --- |
| ✅ | GS020-1A — Official GS-020 renderer | Accepted at `76bdd3c4f3c4525e528679009a1a93e123b81d26`. Pure typed-input → PDF-bytes renderer, representative normal/long/signature/blank samples, focused renderer verification, independent remote source review, and project-owner visual acceptance completed. No live workflow/API/frontend/schema integration was included. |
| ✅ | GS020-1B — Finalized record integration | Accepted at `0b3c9f756d66d16b9a27a680264780599bca9242`. Exact-request Student e-signature, write-once signed state, atomic Dean approval + immutable official snapshot + AdviserAssignment, on-demand PDF generation, and ownership/role-scoped Adviser Request View/Download are implemented. Legacy unsigned requests are not backfilled/fabricated. Full manual/browser QA was waived by the project owner. |
| ✅ | Institutional Dean display integration | Implemented via Institutional Officials configuration (`Admin Settings -> Institutional Officials`): snapshots capture configured Dean name/signature for new GS-020 approvals, and PDF generation prints configured Dean identity/signature without mutating older snapshots. |

### GS020-1A acceptance evidence

- Implementation commit: `76bdd3c4f3c4525e528679009a1a93e123b81d26`.
- Focused renderer verification reported: **22 passed / 0 failed**; forms script typecheck, backend build, and rasterized sample generation passed.
- Independent remote source review found the implementation bounded to renderer/types/tests/sample tooling/package-local documentation only, with no Prisma/API/workflow/frontend/schema/snapshot integration.
- Project owner reviewed the generated form and accepted the visual result on 2026-10-25.
- GS020-1B subsequently proceeded only after explicit authorization and is now accepted as recorded below.

### GS020-1B acceptance evidence

- Implementation commit: `0b3c9f756d66d16b9a27a680264780599bca9242`.
- Automated verification reported: **255 focused backend checks passed**; full backend suite **2,571 passed / 5 skipped / 0 failed** across 198 files; new frontend verifier **18 passed**; combined affected frontend verifiers **118 passed**; Prisma generate/validate and backend/frontend build/type/lint checks passed.
- Migration `20261025180000_adviser_request_signed_records` was reported applied successfully to local MySQL; no legacy signatures or snapshots were backfilled.
- Independent remote review confirmed exact signed-state preservation, one finalized record per request, atomic approval/snapshot/assignment, fail-closed legacy behavior, role/ownership authorization, raw-signature privacy, and reuse of the accepted renderer.
- Project owner accepted GS020-1B on 2026-10-25 and explicitly waived further full manual/browser QA. A legacy-account spot check confirmed that older active AdviserAssignments without authoritative new signing/snapshot evidence do not receive a fabricated finalized record.
- Hosted CI was not present/verified for the implementation commit at review time.
- User-facing record wording remains **Adviser Request** with **View Adviser Request** / **Download Adviser Request**; form code/revision stays inside the official PDF.

### GS-020 accepted design boundaries

- **Finalized-only official document:** no official downloadable GS-020 before Adviser `CONFORMED` + Dean `APPROVED`.
- **Student e-signature:** after choosing an eligible Adviser and reviewing the exact request, the Student must explicitly sign the request before submission; the signature evidence and `signedAt` belong to that exact request.
- **Adviser authority:** Student selection is a request/nomination only. The requested Adviser must still explicitly CONFORME or decline. The supplied form does not establish a separate Adviser signature-image requirement, so do not invent one.
- **Dean authority:** existing Dean/Admin approval remains authoritative workflow evidence; printed Dean name/signature on newly finalized snapshots and on-demand PDFs now populate from `Admin -> System Settings -> Institutional Officials` without retroactively mutating historical snapshots.
- **Immutable snapshot, not stored PDF:** after final approval, preserve the exact GS-020 display data/signature evidence/form revision as an immutable snapshot and render the PDF reproducibly on demand. Do not rebuild an old GS-020 from mutable current/latest profile or office-holder data.
- **Visibility:** owning Student, the requested Adviser for that request, and authorized Admin may View/Download the same finalized GS-020 record. Other defense participants do not gain access merely from committee membership.
- **Student placement:** the primary Student surface remains `/student/thesis/adviser-request`; the finalized record appears there after approval rather than on a separate mandatory-upload page.
- **No upload loop:** GS-020 is system-owned output. The Student must never download it merely to upload it back.
- **Historical preservation:** later Adviser replacement/relationship changes must not rewrite or delete the old finalized GS-020.
- **Official-form fidelity:** do not add fields that are not supported by the supplied form solely because related data exists elsewhere in GS-IS.

## Recently completed implementation — Defense Schedule & Committee Correction

**Current phase:** The Pre-Defense Document Integrity initiative is accepted and merged to `main` through PR #41 at merge commit `3aa00efb6264a5f92dd09d4f9feade143682a68f`. DEF-CORR-1 is accepted and merged to `main` through PR #42 at merge commit `5a6131a7da997019b1d31e1387789bd75ec9f26e` after Checkpoints A/B/C, independent remote review, and project-owner manual UI acceptance on 2026-10-25. PREDEF-3 remains deferred.
**Accepted implementation branch:** `feat/defense-schedule-committee-correction` (merged through PR #42).
**Starting HEAD:** `3aa00efb6264a5f92dd09d4f9feade143682a68f`.
**Implementation plan:** `docs/superpowers/plans/2026-10-24-defense-schedule-committee-correction.md`  
**Goal:** allow authorized Admins to correct an already-scheduled defense's date/time/venue and manually assigned committee before the defense starts, while preserving committee policy, historical attribution, and an automatic immutable audit trail.

| Status | Package | Scope |
| --- | --- | --- |
| ✅ | PREDEF — Pre-Defense Document Integrity & Visibility | PREDEF-1A, PREDEF-1B0, PREDEF-1B/1C, PREDEF-2, and PREDEF-UI-COPY are accepted and merged through PR #41. Exact manuscript authority, GS-017 integration, scheduled submission context, Student Defense Application visibility, and the accepted PREDEF wording/flow are now part of `main`. |
| ✅ | DEF-CORR-1 — Manage Schedule & Committee | Accepted and merged through PR #42 at `5a6131a7da997019b1d31e1387789bd75ec9f26e`. Admin correction remains limited to exact `SCHEDULED` sessions; Proposal/Final Adviser stays automatic; exact attempt/manuscript identity and historical assignment attribution are preserved; AuditLog records immutable before/after state. |
| 🚫 | PREDEF-3 — Certified-manuscript correction / exact-document rebinding fallback | Deferred rare recovery case. Do not mix it into DEF-CORR-1. |
| ⏳ | Post-start committee amendment | Separate future recovery package for exceptional substitution after the session has left `SCHEDULED`; normal DEF-CORR-1 editing must lock from `IN_PROGRESS` onward. |

### DEF-CORR-1 current audit baseline

| Action | Current actor/history coverage | DEF-CORR-1 direction |
| --- | --- | --- |
| Defense Application approval/rejection | Existing `AuditLog.actorId` + canonical defense-review action | Preserve unchanged. |
| Initial defense scheduling | `DefenseSchedule.setById` remains preserved and `DEFENSE_SCHEDULE_CREATED` now records the authenticated Admin plus exact initial schedule/active-roster snapshot | Accepted DEF-CORR-1 behavior; no legacy backfill. |
| Initial committee assignment | Initial active roster is included in the same transactional `DEFENSE_SCHEDULE_CREATED` audit snapshot | Accepted DEF-CORR-1 behavior. |
| Post-scheduling schedule/committee correction | Admin-only transactional correction is implemented for exact `SCHEDULED` sessions with immutable `DEFENSE_SCHEDULE_CORRECTED` before/after audit | Accepted DEF-CORR-1 behavior. |
| Historical pre-defense annotations/comments | Assignment-bound author identity exists | Never rewrite author identity when a member is replaced; preserve referenced historical assignment rows while removing future active-session authority. |

### DEF-CORR-1 implementation checkpoints

DEF-CORR-1 stays on **one branch** and remains **one acceptance package**. The following are sequential review boundaries so the coding agent does not attempt the entire cross-cutting change in one pass.

| Status | Checkpoint | Scope / stop condition |
| --- | --- | --- |
| ✅ | A — Backend authority + assignment lifecycle | Implemented and accepted for continuation at `ed3d6c3e70231a67c045eead9b6609a8baceeac5`. Added `PanelAssignment.isActive` + additive migration `20261024230000_panel_assignment_active_lifecycle`, active-authority filtering, Admin-only `PATCH /defense/schedules/:scheduleId`, canonical committee revalidation, exact schedule/manuscript preservation, initial-schedule + correction AuditLog events, and historical-assignment preservation. Verification: 27 focused tests passed; full backend 192 files / 2,473 tests passed / 5 conditional skips / 0 failures; Prisma generate/validate, TypeScript, and backend build passed. |
| ✅ | B — Manage Schedule & Committee UI | Implemented and accepted for continuation at `c408488ddbac186b167961086512d8d143d4d01f`. Scheduled detail remains read-only by default; `Manage Schedule & Committee` is available only while the exact session is `SCHEDULED`; correction preloads the exact schedule/current active roster, reuses the accepted schedule/committee/review components, keeps Proposal/Final Adviser Automatic and out of the PATCH payload, confirms changes, refreshes the exact schedule after save, and preserves Cancel/no-op behavior. Verification: frontend typecheck passed, scoped ESLint passed, Checkpoint B verifier 11/11 passed, combined scheduling/adviser verification 18/18 passed, production build passed, and local browser/manual QA passed with the QA record restored afterward. No backend contract change or new migration was introduced. |
| ✅ | C — Notifications + consolidated integrity verification | Implemented at `0403144` and accepted after independent remote review + project-owner manual UI acceptance. Reused existing `NotificationType.DEFENSE_SCHEDULE` / `DEFENSE_ASSIGNMENT` for best-effort correction notices; fixed initial scheduling to use the actual `defense_schedule` template; verified removed-member denial and added-member authority; ran full backend/frontend verification and final browser QA. No notification-system redesign or schema change. |

DEF-CORR-1 is now ✅ **ACCEPTED on the feature branch**. Final independent remote review passed, and the project owner manually verified/accepted the UI result on 2026-10-25. The accepted pre-documentation implementation HEAD is `9615af591d47e4d004fb74926031a9192770886d`. The feature is merged to `main` through PR #42.

### Checkpoint A implementation evidence

- **Accepted-for-continuation ending HEAD:** `ed3d6c3e70231a67c045eead9b6609a8baceeac5`.
- **Production/schema commit:** `c2cc59c54201c660a1144829d31655bd2520e236`.
- **Follow-up test commit:** `ed3d6c3e70231a67c045eead9b6609a8baceeac5`.
- **Migration:** `20261024230000_panel_assignment_active_lifecycle` adds `panel_assignments.is_active BOOLEAN NOT NULL DEFAULT true` without destructive rewrite/backfill.
- **Authority behavior:** current roster/live authority filters to active assignments; replaced assignments remain preserved by exact ID for historical annotation/comment and official-record attribution; previously inactive users may be safely reactivated under the existing schedule/user uniqueness constraint.
- **Correction API:** Admin-only `PATCH /defense/schedules/:scheduleId`, allowed only while the exact session remains `SCHEDULED`, with Proposal/Final Adviser resolved server-side and Title remaining Adviser-free.
- **Audit:** `DEFENSE_SCHEDULE_CREATED` and `DEFENSE_SCHEDULE_CORRECTED`; correction before/after snapshots are written transactionally so audit failure rolls back the mutation.
- **Verification evidence:** 27 focused tests passed / 0 failed; full backend suite 192 files passed / 2,473 tests passed / 5 conditional skips / 0 failures; `prisma generate`, `prisma validate`, `tsc --noEmit`, and backend build passed.
- **Local database note:** the new `20261024230000_panel_assignment_active_lifecycle` migration was subsequently applied before Checkpoint B runtime/browser QA.
- **Not executed:** live multi-connection contention test, browser/manual QA, hosted CI.
- **Deferred to C:** correction notification/email refinement.
- **Scope confirmed:** frontend/UI work was not started in Checkpoint A.

### Checkpoint B implementation evidence

- **Accepted-for-continuation ending HEAD:** `c408488ddbac186b167961086512d8d143d4d01f`.
- **Files changed:** Scheduling page + shared review/types + Scheduled detail + new bounded correction editor + focused verifier; no backend source/schema/migration changes.
- **Interaction:** Scheduled detail remains read-only until Admin deliberately chooses **Manage Schedule & Committee**; edit mode exists only for `SCHEDULED`.
- **Payload:** exact schedule-scoped PATCH sends date/time/venue + manual Chairman/Panelist/Rapporteur/Facilitator assignments only. Proposal/Final Adviser is displayed as Automatic and excluded from the payload; Title has no Adviser seat.
- **Refresh behavior:** successful save invalidates/refetches the exact scheduled detail and affected Scheduling/Application caches, keeps the same selected schedule, and exits edit mode.
- **Conflict behavior:** backend `409` triggers authoritative refresh; if the session has left `SCHEDULED`, correction closes and the latest state is shown.
- **Verification:** frontend `tsc --noEmit` passed; scoped ESLint passed; Checkpoint B verifier **11/11** passed; combined Adviser/scheduling verification **18/18** passed; production build passed.
- **Manual/browser QA:** executed locally and passed for Proposal correction, member replacement, Automatic Adviser, persisted re-entry, Cancel discard, no-op Save guard, and non-`SCHEDULED` lock; QA record restored afterward.
- **Not executed:** hosted CI / production-runtime validation.
- **Future hardening note:** the complete-state PATCH has no optimistic concurrency/version token, so simultaneous Admin edits can still produce last-write-wins behavior. This is not part of DEF-CORR-1 Checkpoint C unless separately approved.
- **Scope confirmed:** no notification/email refinement, Audit Log UI, post-start substitution, Adviser correction, scoring/RAP/conclusion/PDF change, schema change, or migration was introduced in Checkpoint B.

### Checkpoint C implementation evidence

- **Implementation commit:** `0403144`.
- **Notification audit:** the initial scheduling path called nonexistent `defense_scheduled` with panelist-oriented tags; the seeded template is `defense_schedule` with `student_name`, `defense_date`, `defense_time`, and `venue`. The initial path now uses that template and sends to the Student.
- **In-app behavior:** correction notifications reuse existing `NotificationType.DEFENSE_SCHEDULE` and `DEFENSE_ASSIGNMENT`.
- **Effects:** schedule changes notify the Student/current active committee; added members receive one assignment notice; removed members receive one removal notice; role changes use one assignment notice; unchanged members receive no assignment notice.
- **Deduplication:** one intentional notice per affected user; schedule+roster corrections do not duplicate assignment and schedule messages.
- **Failure boundary:** notifications are best-effort after the committed transaction. Notification failure cannot roll back correction, AuditLog, or roster authority.
- **Email decision:** correction email was intentionally not expanded because no compatible assignment/removal template exists. Initial scheduling email was corrected to the real seeded student template.
- **Authority verification:** removed member returned `403` from the exact Defense Workspace; added member returned `200` with the new `PANELIST` role; historical attribution and unchanged-member dedup remain test-covered.
- **Adviser invariant:** Proposal/Final Adviser remains automatic/server-derived and excluded from client correction; Title remains Adviser-free.
- **Backend verification:** full suite 194 files / 2,483 tests passed / 5 environment-conditional skips / 0 failures; Checkpoint C focused tests 31/31 passed; Prisma generate/validate passed; migration status up to date; TypeScript/build passed.
- **Frontend verification:** TypeScript, scoped ESLint, Checkpoint B + Adviser/scheduling verifiers 18/18, and production build passed.
- **Browser/manual QA:** executed locally and passed for correction, notifications, removed-member `403`, added-member `200` as `PANELIST`, unchanged-member single notice, and non-`SCHEDULED` lock. Test fixture restored afterward.
- **Not executed:** hosted CI.
- **Remaining risk:** simultaneous Admin edits remain last-write-wins; initial-scheduling committee email is not expanded because only a student-facing seeded schedule template exists.
- **Final review:** independent remote review passed. Follow-up copy corrections removed inaccurate/redundant scheduling-success wording; final pre-documentation implementation HEAD: `9615af591d47e4d004fb74926031a9192770886d`.
- **Project-owner acceptance:** manual UI result reviewed and accepted on 2026-10-25.
- **Status:** DEF-CORR-1 is fully accepted and merged to `main` through PR #42 at `5a6131a7da997019b1d31e1387789bd75ec9f26e`.

### Accepted-package guardrail

DEF-CORR-1 is accepted for its documented scope on the feature branch. Acceptance does **not** broaden the feature: post-start substitution, Adviser correction, PREDEF-3 rebinding, scoring/conclusion changes, notification-system redesign, and optimistic-concurrency/version-token hardening remain separate future work. The accepted feature is now part of `main`; future changes must preserve the documented scope boundaries.

---

# 1. Official Defense Documents

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ | Individual Oral Examination Criteria PDF | Server-generated official evaluator form from exact finalized evaluator record. |
| ✅ | Bundled Individual Evaluations PDF | One Admin download/print packet for Chairman + Panelists, one evaluator form per page. |
| ✅ | Oral Examination Summary PDF (GS-011) | Exact persisted summary/schedule-bound source; current integration accepted. |
| ✅ | Defense Application PDF (GS-006 / GS-007 family) | Admin generation/download integrated for exact schedule. |
| ✅ | Student read-only completed Defense Application record | PREDEF-2 accepted and merged: owning Student can View/Download the completed Defense Application in the existing scheduled status surface; dedicated ownership-checked availability/PDF routes use the accepted exact application source/mapper/renderer. No upload control is introduced. Do not add redundant prose explaining that no upload/submission is required when the visible read-only actions already communicate that state. Incomplete forms withhold controls. |
| ✅ | Readable official filenames | Student + defense stage + document type; UUID remains internal. |
| ✅ | Vector check marks | Evaluator selection and Defense Application stage markers use vector checks, not text X. |
| ✅ | Defense Application filing identity | Student cellphone, Student email, and exact stage filing/resubmission timestamps are mapped. |
| ✅ | Filing timestamp history | Title / Proposal / Final have independent nullable server-owned submission timestamps; successful resubmission updates only the exact stage. |
| ✅ | Legacy filing behavior | Pre-migration records with no authoritative timestamp remain blank rather than receiving fabricated dates. |
| ✅ | Paper-only instruction cleanup | `Note: Please write legibly` removed from generated Defense Application. |
| ✅ | Defense Application Amount Paid | Populated with the official form amount (`P 900.00`) when stage O.R. No. is recorded. |
| ✅ | Defense Application O.R. No. | Student enters the Official Receipt (O.R.) No. when uploading defense-fee proof of payment (Title, Proposal, Final, and rejected resubmission); stored per stage and printed on GS-006/007. |
| ✅ | Defense Application Dean name | Consumes Admin-configured Institutional Officials name & e-signature (`dean`). |
| ✅ | Defense Application VPAA name | Consumes Admin-configured Institutional Officials name & e-signature (`vpaa`). |
| ✅ | Defense Application President name | Consumes Admin-configured Institutional Officials name & e-signature (`president`). |
| ✅ | GS-011 Dean name | Consumes Admin-configured Institutional Officials name & e-signature (`dean`). |
| ✅ | GS-011 stage-aware Adviser layout | Accepted after implementation, independent remote source review, and project-owner visual QA: explicit `stage` contract; Title omits the entire `Concurred In` / Adviser signature rule / `Thesis/Dissertation Adviser` block and moves Dean `Attested` into the freed lower-page region; Proposal/Final keep the block and require exactly one ADVISER `PanelAssignment` on the exact defense schedule. Missing/ambiguous Adviser seats fail closed; no current/live Adviser fallback. |
| ✅ | Adviser Certification PDF (GS-017) + Adviser certification guardrail | PREDEF-1A renderer, PREDEF-1B0 exact manuscript-title authority, and PREDEF-1B/1C live certification/visibility integration are accepted and merged through PR #41. GS-017 is generated from the exact issued `reviewedDocumentId`, the Adviser sees the exact title/file before Certify & Sign, and Adviser/Student/Admin receive the accepted bounded read-only record visibility. GS-017 remains system-owned and is never a Student upload requirement. |
| ✅ | Adviser Request PDF (GS-020) | Completed and merged through PR #43, with Institutional Dean integration added in `feat/institutional-officials-and-or-number`. The official EARIST-QSF-GS-020 Rev. 00 renderer, exact-request Student e-signature, immutable finalized snapshot after Adviser `CONFORMED` + Dean `APPROVED`, and on-demand read-only View/Download for Student/requested Adviser/Admin are implemented. Configured Institutional Officials (`dean` name & e-signature) populate newly finalized snapshots and PDFs without mutating older records. |
| ✅ | Course & Major authoritative formatting | **Implemented (`PROG-1`, PR #59):** `GS-006/007`, `GS-011`, `GS-017`, and `GS-020` derive structured Course and Major from `Program.degreeName` and `Program.majorName`. |
| 🟡 | GS Form No. 22 / Committee Report official PDF | **Interim institutional PDF accepted & merged via PR #76 (`70cb590b`):** `GET /api/thesis/defense/:scheduleId/records/committee-report/pdf` generates a multi-page A4 Committee Report PDF using the shared EARIST + Graduate School two-logo masthead, frozen rich-text body (`RapSigningSnapshot` / `CanonicalReportDocument` + legacy text fallback), and embedded committee e-signatures (`RapReportSignature`), wired to Download/Print buttons in Admin Defense Records, Faculty Defense Workspace, and Student Rapporteur Report panel (finalized-only, strict per-schedule RBAC, no fabricated QSF form code). **Remaining:** align renderer layout (`backend/src/documents/official-defense/committee-report/committee-report.renderer.ts`) to the exact official EARIST GS Form No. 22 physical format once supplied (tracked in §15.2 P6 & §22). |
| 🚫 | Generated official-document persistence/versioning | Current accepted forms are primarily on-demand; immutable generated-copy/version lifecycle remains separate work. |

### Form-related source-of-truth rule

Names, programs, signatures, payment metadata, and institutional approvals must come from authoritative system records/configuration. Renderers must not invent values solely to fill printed fields.

---

# 2. Institutional Officials / Official-Form Signatories

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ | Institutional office-holder configuration | Implemented under `Admin -> System Settings -> Institutional Officials` for Dean (Graduate School), VPAA, and University President, supporting both printed full name and e-signature (upload PNG/JPEG or draw pad). |
| ✅ | Effective office-holder history | **Accepted & merged via PR #66 (`7cd3fbba`):** Added `InstitutionalOfficialTerm` (`20261121020000_institutional_official_term_history`), date-anchored PDF resolution (`loadInstitutionalOfficialsAsOf`) for `GS-006/007`, `GS-011`, and WCE Certificate (while preserving immutable `GS-020` snapshots), `GET /api/settings/institutional-officials/history`, `POST /api/settings/institutional-officials/transitions`, and `Record Term Transition` + `Office-Holder History` UI under `Admin -> System Settings -> Institutional Officials`. |
| ✅ | Institutional official signature policy | Implemented per project-owner confirmation: Institutional Officials supports both printed names and uploaded/drawn e-signatures for Dean, VPAA, and President. |
| ✅ | Official-form integration | Integrated into Defense Application (`GS-006/007`), Oral Examination Summary (`GS-011`), and Adviser Request (`GS-020`). |

---

# 3. Academic Structure / Program Master Data

Current repository and institutional-reference facts:

- `Program` stores structured `degreeName`, `majorName`, `programCode`, `isActive`, `programName`, `programType`, `maxResidencyYears` (`4` yrs Master's / `6` yrs Doctoral), and a cleared nullable `department` field (implemented via `PROG-1` and merged to `main` in PR #59 at `94aa8a4a`).
- The **EARIST Graduate School Manual of Operations** (§2.0, §4.0, §5.0) confirms the Graduate School was reunified under one Dean and Associate Dean (no separate undergraduate college department layer on `Program`), and lists the authoritative **16 active Graduate School programs** (4 Doctoral on Professional Track / PQF Level 8; 12 Master's on Academic Track / PQF Level 7).
- The **EARIST Graduate School Manual of Operations** also establishes key academic policies referenced across this checklist:
  - **Entrance Admission & Bridging (§7.1.1, §7.3.4):** Applicants take the EARIST Graduate Admission Test (EGAT); unrelated-specialization enrollees complete a 9-unit Bridging Program (or 18 Prof Ed units for non-education graduates in education programs).
  - **Maximum Residence Rule (§7.11):** **4 years** for Master's programs and **6 years** for Doctoral programs from initial enrollment (replacing the legacy `5`/`7`-year seed assumptions).
  - **Leave of Absence (§7.13):** Approved LOA up to 1 academic year is **not** counted toward the Maximum Residence Rule.
  - **Change of Program (§7.14):** Requires a Graduate School Shifting Form and Dean approval; strictly prohibited once Title Proposal is completed.
  - **Written Comprehensive Examination (§7.15):** Covers Foundation, Major, and Cognate courses; 75% passing mark; failed components may be retaken once; failure on the **3rd attempt** permanently disqualifies the student.
  - **Adviser Qualification & Load (§6.0, §7.20):** Advisers are selected from the Title Defense panel, must hold a relevant doctoral degree, and are capped at **5 students per faculty per semester** (in- and off-campus).
  - **Plan of Coursework & Graduation (§7.24, §7.25):** Students establish a Plan of Coursework (Foundation, Major, Cognate, Thesis/Dissertation, and Bridging if applicable) and must complete at least **one (1) publication** (refereed journal or juried creative work for Master's; nationally/internationally indexed journal or juried creative work for Doctoral) alongside WCE, Oral Defense, and clearances.
- Official forms **`EARIST-QSF-GS-014 Rev. 01`** (*Dean's Endorsement to Enroll in the Bridging Program*) and **`EARIST-QSF-GS-023 Rev. 00`** (*Waiver to Shift in the New Curriculum*) establish that Bridging is a Dean endorsement for course enrollment (part of an enrolled student's Plan of Coursework) and Curriculum Shift Waiver applies to returning students moving to a new curriculum—**not** a pre-exam gate blocking Applicant Registration or Entrance Examination.
- The project-owner-supplied MAT-Math curriculum reference identifies **Master of Arts in Teaching Major in Mathematics (MAT-Math)** with effective date **S.Y. 2024-2025**, organized into Foundation, Major, Cognate, and Thesis groups totaling **30 units**.
- Therefore the normalized direction is **Graduate School → Program → Major/Specialization → Curriculum Version → Curriculum Courses**.

## 3.1 Completed Package — Program Master Data & Pre-Exam Bridging Waiver Removal (`PROG-WAIVER-CLEANUP`)

**Status:** ✅ **ACCEPTED / MERGED to `main` via PR #59 (`94aa8a4a`)** (implementation commits `21a935f7`, `f6c5beec`, `187fe8b1`, `2ffc7f44`).
**Implementation plan:** `docs/superpowers/plans/2026-11-18-program-master-data-and-waiver-cleanup.md`

**Scope boundary:** Explicitly excludes `/admin/analytics` (currently hardcoded mock data; tracked separately in §8 / §14).

| Phase | Package | Target Scope |
| --- | --- | --- |
| ✅ **Phase 1** | `PROG-1` — Program Master Data & Admin CRUD (`/admin/settings`) | **Accepted & merged (`21a935f7`, `187fe8b1`).** Additive `degreeName`, `majorName`, `programCode`, and `isActive` on `Program`; reconciled/seeded the **16 authoritative Graduate School programs** with Handbook §7.11 Max Residency defaults (**4 yrs Master's / 6 yrs Doctoral**) and cleared obsolete `department` college strings; wired Admin CRUD under `Admin -> System Settings -> Programs` (`SYSTEM_SETTINGS`) and removed the redundant `Records` column; exposed `program.maxResidencyYears` fallback on Admin Student Detail alongside Student Profile; derived official PDF Course/Major from structured fields. |
| ✅ **Phase 2** | `WAIVER-CLEANUP-1` — Backend Waiver & Alignment Gate Removal | **Accepted & merged (`f6c5beec`).** Removed `undergraduateProgramId` and `dateOfBirth` registration requirements, keyword `checkProgramAlignment()`, and `ApplicantBridgingWaiver` creation from Applicant registration; removed `requireEligibleAlignment()` blockers from Entrance Exam self-booking, Admin assignment, execution, and amendments; retired `/api/waivers`, `EXAMS_WAIVER` (`waivers.manage`), `bridgingWaivers` dashboard count, and `alignmentStatus` list filtering. |
| ✅ **Phase 3** | `WAIVER-CLEANUP-2` — Frontend Registration & Portal Cleanup | **Accepted & merged (`f6c5beec`).** Removed `Date of Birth` and `Prerequisite Program` from `/register` and loaded active programs from `/api/programs`; removed `/applicant/alignment`, `/admin/exam/waiver`, and all alignment/waiver cards, filters, badges, and schedule locks across Applicant, Student, and Admin portals. |

## 3.2 Completed Package — Prisma Schema Cleanup, Database Reset & Seed Alignment (`SCHEMA-SEED-CLEANUP`)

**Status:** ✅ **ACCEPTED / MERGED to `main` via PR #60 (`cd3aaaf5`)** (implementation commit `fd9b6e66`). Also includes [prisma/tsconfig.json](../../backend/prisma/tsconfig.json), `dotenv/config` initialization on [storage-readiness.ts](../../backend/src/cli/storage-readiness.ts) & [storage-backfill.ts](../../backend/src/cli/storage-backfill.ts), and private storage orphan cleanup (`0` issues, `212` active files).

| Phase | Package | Target Scope |
| --- | --- | --- |
| ✅ **Phase 1** | `SCHEMA-CLEANUP-1` — Drop Obsolete Waiver/Alignment/DOB Schema | Dropped obsolete pre-exam waiver, alignment, undergraduate, curriculum waiver, and DOB schema artifacts (`ApplicantBridgingWaiver`, `BridgingWaiverStatus`, `CurriculumWaiver`, `WaiverStatus`, `UndergraduateProgram`, `AlignmentStatus`, and `Student` columns `undergraduateProgramId`, `previousMastersProgramId`, `dateOfBirth`, `isProgramAligned`, `alignmentStatus`) via migration `20261119000000_drop_waiver_alignment_undergrad_and_dob`, and cleaned remaining backend/frontend/test references and 4 unused waiver/alignment email templates. |
| ✅ **Phase 2** | `SEED-ALIGN-1` — Seed Overhaul & Realistic Program Distribution | Overhauled [seed.ts](../../backend/prisma/seed.ts), [journey-fixtures.ts](../../backend/prisma/journey-fixtures.ts), and added [seed-pdf-helper.ts](../../backend/prisma/seed-pdf-helper.ts): removed `ugPrograms`, `"waivers.manage"`, obsolete alignment/waiver/DOB fields, 4 unused email templates, and the deprecated 17th fake `"UIUX Fixture"` program; aligned Faculty affiliations & Institutional Officials; updated Applicants to the 2-stage (`EXAM` -> `COR`) flow; distributed enrolled students (`30` across all `16` authoritative programs); added future-dated `Upcoming Defenses` & `PARTIALLY_SIGNED` RAP; generated valid synthetic `pdf-lib` PDFs (`CorUpload`, `ThesisDocument`, `PlagiarismResult`) in managed private storage. |
| ✅ **Phase 3** | `DB-RESET-1` — Clean Local Database Reset & Exam Bank Re-Import | With explicit project-owner consent, reset local MySQL `graduate_system`, applied all 58 migrations cleanly, seeded aligned data (`16` programs, `101` managed PDFs, `0` exam slot drift), and re-imported the verified `72`-question OLSAT bank (`360` options, `108` media assets, EC7 emphasis map) alongside `1` canonical Essay question (`73` total `ExamQuestion`s). |
| ✅ **Phase 4** | `VERIFY-1` — Automated & Runtime Verification | Verified `verify-journey-fixtures.ts` (`12/12` + `2 POLICY_ON` PASS), `storage-readiness` with `.env` (`ok: true`, `0` missing/checksum errors), `prisma validate`, backend `tsc --noEmit` & `vitest run`, frontend `tsc --noEmit` & Next.js build (`68/68` routes), and `git diff --check`. |

## 3.3 Completed Package — Curriculum Checklist / Plan of Coursework & COR v2 (`CURRICULUM-CHECKLIST-1`)

**Status:** ✅ **ACCEPTED / MERGED to `main` via PR #65 (`39358d97`)** (implementation commits `3a1ab6b8`, `47804725`, `ac4465fa`, `d0ccfa00`, `9ecbfe62`, `880d3888`).
**Implementation plan:** `docs/superpowers/plans/2026-11-20-curriculum-checklist-plan-of-coursework.md`

| Phase | Package | Accepted Scope |
| --- | --- | --- |
| ✅ **Phase 1A** | Schema, Official 30-Curricula Seed & Pure Rules | Added `CurriculumVersion`, `CurriculumCourseGroup`, `CurriculumCourse`, `StudentCourseProgress`, and `Student.curriculumVersionId` (`20261120010000_curriculum_checklist_plan_of_coursework`); dropped temporary `StudentGraduationMilestone` (`20261120020000_drop_student_graduation_milestones`) so final manuscript/publication remains exclusively in Repository; seeded 30 authoritative EARIST curricula (16 `New Curriculum (S.Y. 2024–2025)` + 14 `Old Curriculum`) with program-aware Master's `1.00–2.00` vs Doctoral `1.00–1.75` grading scales, per-group unit capping, and zero hard blocks on WCE or Thesis/Dissertation. |
| ✅ **Phase 1B** | Backend APIs & Authorization | Implemented Admin master CRUD (`/api/curricula/admin/*`, `settings.manage`, `409` delete guard), Program versions lookup (`/api/curricula/programs/:programId/versions`), Student self-tracking (`/api/student/curriculum*`), and Admin Student review/encoding/audited version shift (`/api/admin/students/:id/curriculum*`, `students.manage`). |
| ✅ **Phase 1C** | COR Parser v2 (`earist-cor-parser@2`) Auto-Detection | Auto-detects `Program`, `Major`, and `Curriculum` (`2024-2025` → New Curriculum vs. pre-2024 → Old Curriculum) without parsing individual subject rows; preselects Program + Curriculum Version on `/admin/exam/cor` with multi-layer fallback to default active curriculum and binds confirmed `curriculumVersionId` in `verifyAndPromote`. |
| ✅ **Phase 1D** | Low-Icon Institutional UI & Copy Cleanup | Built `/student/curriculum`, Admin Student Detail `StudentCurriculumSection`, and streamlined `Admin -> System Settings -> Curricula` (Program selector + Version switcher) with paper-faithful static Required Units / Requirements for Graduation box, clean labels (`New Curriculum (S.Y. 2024–2025)` / `Old Curriculum`), no redundant Coursework box in Comprehensive Exam, status-specific program-lock messages, and zero internal handbook citations in UI copy. |

**Phase 2 follow-on scope (explicitly deferred):** Enrolled-student Bridging (`GS-014`), formal Curriculum Shift Waiver (`GS-023`), printable/PDF Plan of Coursework export, and Continuing Student COR onboarding (`CONT-STUDENT-1`).

## 3.4 Completed Package — Multilingual RAG AI Chatbot & Current-Page Live Context (`RAG-CHATBOT-DEEPSEEK`)

**Status:** ✅ **ACCEPTED / MERGED to `main` via PR #68 (`dc96d7d8`) + 3 local chatbot hotfix commits (`735028f5`, `bffa117f`, `df79a79f`)** (spec: `docs/superpowers/specs/2026-11-21-rag-chatbot-deepseek-integration-design.md`).

| Phase | Package | Accepted Scope |
| --- | --- | --- |
| ✅ **Core RAG & Widget** | Provider-Agnostic Hybrid RAG + 5-Role `ChatbotWidget` + RBAC + Public Cleanup | Implemented backend-owned `POST /api/chat` (`20 req/min` rate limiter, `optionalAuthenticateJWT`, provider-agnostic `chatbot-llm.service.ts` at `temperature: 0.0` supporting `CHATBOT_LLM_*` / `DEEPSEEK_*` with automatic deterministic `local-rag` fallback), reconciled 71-chunk Manual & production knowledge base (**16 total graduate programs: 4 Doctoral + 12 Master's**), 3-layer 5-role RBAC isolation, vendor/Markdown/citation/jargon sanitization, formal `ChatbotWidget` with `/applicant/exam` integrity hide, and public page cleanup (deleted legacy `/faq` & 6 unused V1 components; redirected `/about` & `/programs`). |
| ✅ **6-Category Matrix & Normalizer** | Research-Backed Response Policy Matrix + 23-Entry Pre-Retrieval Normalizer | Added 6-category inquiry policy classification (`IN_SCOPE_POLICY`, `HYBRID_PARTIAL`, `TIME_SENSITIVE_LIVE`, `OPERATIONAL_TRANSACTIONAL`, `OUT_OF_SCOPE_UNDERGRAD`, `VAGUE_CONVERSATIONAL`), 23-entry word-boundary pre-retrieval normalizer (`SPED`, `TF`, `compre`, `TOR`, `prof ed`, `cashier`, etc.), Taglish typo normalization (`inoofer`/`ino-offer`/`nag-ooffer`), English modal `"may"` disambiguation in `detectQueryLanguage()`, `Financial Management Services (FMS) / Cashier` & `EARIST Graduate Admission Test (EGAT)` clarity, brief admission-status disclaimer on `https://ap.earist.edu.ph/` steps, and zero bare program acronyms in the system prompt. |
| ✅ **Phases 1–4 Live Context** | Current-Page-Only Authoritative Live Context (All 4 Authenticated Roles) | Replaced ad-hoc counts with strict pathname-dispatched server-side live context reusing `AdminDashboardService` (`/admin/dashboard` + all `/admin/*` pages, fixing `31` enrolled & `3` ready-for-scheduling drift), `PanelistDashboardService` (`/panelist/*` & `/faculty/*`), `CurriculumService` + stage-scoped Thesis context (`/student/*`), and Applicant schedule/results/COR context (`/applicant/*`, zero unreleased-score leak & `/applicant/exam` guard) — zero DOM scraping and clean cross-page in-portal redirects. |
| ✅ **Verification** | Automated + Live LLM + 4-Role MySQL Verification | Verified on `df79a79f`: backend `tsc` (0 errors, `backend/dist` built), Vitest chatbot & `COR-7` password-contract tests **47/47 passed**, 70-case RAG benchmark **70/70 (100.0%)**, frontend `tsc`/ESLint (0 errors) & `next build` (**70/70 pages**), live LLM 6-category smoke tests + 18-row stratified CSV eval (**18/18** format/vendor compliance, **3/3** no premature Yes, **3/3** undergrad redirect), and live 4-role MySQL+LLM verification. |

### Authoritative 16 Graduate School Programs (`PROG-1` Seed Target)

- **Doctoral Programs (`DOCTORAL`, Professional Track, PQF Level 8, Default Max Residency: 6 years):**
  1. Doctor of Education major in Educational Management (`Ed.D.-EM`)
  2. Doctor of Philosophy in Industrial Psychology (`PhD-IP`)
  3. Doctor of Public Administration (`DPA`)
  4. Doctor of Business Administration (`DBA`)
- **Master's Programs (`MASTERS`, Academic Track, PQF Level 7, Default Max Residency: 4 years):**
  5. Master of Arts in Education major in Administration and Supervision (`MAEd`)
  6. Master of Arts in Education major in Guidance and Counseling (`MAEd`)
  7. Master of Arts in Education major in Special Education (`MAEd`)
  8. Master of Arts in Industrial Education major in Hotel, Restaurant and Management (`MAIE`)
  9. Master in Business Administration (`MBA`)
  10. Master in Public Administration (`MPA`)
  11. Master of Arts in Teaching major in Science (`MAT`)
  12. Master of Arts in Teaching major in Mathematics (`MAT`)
  13. Master of Arts in Teaching major in Electronics Technology (`MAT`)
  14. Master of Arts in Teaching major in Electrical Technology (`MAT`)
  15. Master of Arts in Industrial Psychology (`MAIP`)
  16. Master of Science in Mathematics (`MSM`)

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ | Program data | **Implemented (`PROG-1`):** Reconciled/seeded the 16 authoritative programs with structured Degree/Major/Code fields, `isActive`, and Handbook §7.11 Max Residency defaults (`4` yrs Master's / `6` yrs Doctoral). |
| ✅ | Department layer | **Resolved by Manual of Operations (§2.0, §4.0):** Graduate School is reunified under one Dean and Associate Dean; no separate college department layer is required on `Program`. |
| ✅ | Program management | **Implemented (`PROG-1`):** `Programs` tab in `Admin -> System Settings` (`/admin/settings`) supports Admin CRUD, structured fields, Max Residency Years, and active/inactive toggling. |
| ✅ | Major / specialization management | **Implemented (`PROG-1`):** Structured `degreeName` + `majorName` + `programCode` on `Program`, feeding Applicant Registration and official PDFs (`GS-006/007`, `GS-011`, `GS-020`). |
| ✅ | Graduate School → Program → Major/Specialization structure | Confirmed academic hierarchy per Manual of Operations §5.0; Phase 1 (`PROG-1`) established the program/major master foundation. |
| ✅ | Pre-exam Bridging Waiver & Alignment removal | **Implemented (`WAIVER-CLEANUP-1 & 2`):** Client-confirmed removal from registration, entrance exam, and portals; Bridging (`GS-014`) moves to enrolled student Plan of Coursework. |
| ✅ | Curriculum master / version | **Merged (`CURRICULUM-CHECKLIST-1`, PR #65 at `39358d97`):** Added `CurriculumVersion` linked to `Program` (`New Curriculum (S.Y. 2024–2025)` for all 16 programs + `Old Curriculum` for 14 legacy checklists) with Admin CRUD via Program dropdown + Version toggle under `Admin -> System Settings -> Curricula` (`settings.manage`). |
| ✅ | Curriculum course groups | **Merged (`CURRICULUM-CHECKLIST-1`, PR #65 at `39358d97`):** `CurriculumCourseGroup` supports `FOUNDATION`, `MAJOR`, `COGNATE`, `THESIS`, `DISSERTATION`, `FOREIGN_LANGUAGE`, `BRIDGING`, and `OTHER` with per-group `requiredUnits` (handling "Choose 1 / Choose 2" pools) and `selectionNote`. Enrolled-student Bridging (`GS-014`) per-student endorsement remains deferred Phase 2. |
| ✅ | Curriculum course/unit requirements | **Merged (`CURRICULUM-CHECKLIST-1`, PR #65 at `39358d97`):** `CurriculumCourse` stores `courseCode`, `courseTitle`, `units`, `isRequired`, `prerequisiteNote`, and `displayOrder` across 30 seeded EARIST curricula (`409` delete protection when student progress exists). |
| ✅ | Student curriculum assignment | **Merged (`CURRICULUM-CHECKLIST-1`, PR #65 at `39358d97`):** `Student.curriculumVersionId` binds each student to their effective version (auto-assigned on COR promotion; Admin `Change Curriculum` audited with required reason; version assignment preserved independently of newer curricula). |
| ✅ | Curriculum Checklist / Academic Progress UI | **Merged (`CURRICULUM-CHECKLIST-1`, PR #65 at `39358d97`):** Implemented `/student/curriculum` and Admin Student Detail `StudentCurriculumSection` matching the EARIST checklist layout (`Code`, `Subject`, `Units`, `Status`, `Rating`, `Term / S.Y.`, `Action`), program-aware Master's `1.00–2.00` vs Doctoral `1.00–1.75` grading scales, GWA summary, `INC` removal note, and static Required Units / Requirements for Graduation summary box. |
| ✅ | COR ↔ curriculum version assignment | **Merged (`CURRICULUM-CHECKLIST-1`, `earist-cor-parser@2`, PR #65 at `39358d97`):** COR extraction reads `Program`, `Major`, and `Curriculum` (e.g., `2024-2025` → New Curriculum vs. pre-2024 → Old Curriculum) without parsing individual subject rows, preselects Program + Curriculum Version on `/admin/exam/cor` with multi-layer fallback to default active curriculum when unrecognized/non-PDF, and binds confirmed `curriculumVersionId` in `verifyAndPromote`. Printable Plan of Coursework PDF remains deferred Phase 2. |
| ✅ | Comprehensive Exam / Thesis non-blocking tracking policy | **Resolved by project owner:** Curriculum Checklist is an optional coursework tracking guide only — it never restricts or blocks Comprehensive Examination (`CompExamRecord`) or Thesis/Dissertation Defense progression. |
| 🚫 | Thesis / defense prerequisite automation (if ever required) | **Deferred by project-owner policy:** Curriculum Checklist is intentionally non-blocking; any future prerequisite gating would require explicit policy authorization. |
| ✅ | Graduation publication / Repository workflow | **Resolved & live on `main`:** Final manuscript / publication submission belongs exclusively to the dedicated Repository module (`/student/repository` / `/admin/repository`), not a separate form inside Curriculum Checklist; `/student/curriculum` displays only the static `Requirements for Graduation` checklist summary matching the official EARIST form. |
| ✅ | Curriculum history / version preservation | **Merged (`CURRICULUM-CHECKLIST-1`, PR #65 at `39358d97`):** `Student.curriculumVersionId` stays pinned when newer versions are created; Admin shifts record `AuditLog` (`STUDENT_CURRICULUM_VERSION_UPDATED`) without erasing prior progress. Formal `GS-023` waiver document remains deferred Phase 2. |
| ✅ | Defense form Course & Major display | **Implemented (`PROG-1`):** Derives Course/Major on `GS-006/007`, `GS-011`, `GS-017`, and `GS-020` from structured `Program.degreeName` / `majorName`. |
| ❓ | Historical academic labels | Decide whether renamed programs/majors require historical snapshots for previously generated records and completed academic careers. |

---

# 4. Faculty and Administrator Access Management

**Canonical authority:** `docs/superpowers/FACULTY_ADMIN_ACCESS_SOURCE_OF_TRUTH.md`
**Design specification:** `docs/superpowers/specs/2026-11-08-faculty-admin-access-design.md`
**Implementation plan:** `docs/superpowers/plans/2026-11-11-faculty-admin-access-implementation.md`
**Status:** ✅ **ACCEPTED / MERGED** via PR #49 (`4abbf3b8`) and refined in PR #50 (`64cca804`).

## Approved target

The conceptual system-role model remains exactly:

- Applicant
- Student
- Faculty
- Admin

The broad `PANELIST` account identity has been migrated to **FACULTY** (`UserRole.FACULTY`) with zero-breakage compatibility/history preservation for existing `PANELIST` records and tests. Defense-specific Panelist/Chairman/Rapporteur/Facilitator/Adviser roles remain assignment-driven and are not permanent Faculty permissions.

Faculty and Admin are separate account roles in the approved target. Faculty does **not** receive Admin access. If one real person legitimately performs both functions, the approved target uses separate Faculty and Admin accounts.

### Current repository facts

- `UserRole` includes `ADMIN`, `STUDENT`, `FACULTY`, `PANELIST` (retained for legacy/test fixture compatibility), `CUSTOM`, and `APPLICANT`.
- `AdminAccessLevel` (`FULL` / `RESTRICTED`) and `adminCapabilities` on `User` govern Administrator module access, while `canEvaluateEssays` on `Panelist` governs Faculty Essay Evaluation access.
- Defense assignment roles remain separately represented by `PanelRole`: `CHAIRMAN`, `PANELIST`, `ADVISER`, `RAPPORTEUR`, `FACILITATOR`.
- Faculty (`Panelist`) profile contains `isExternal`, `isAvailableAsAdviser` (Admin-controlled only), and `canEvaluateEssays`.
- External faculty are excluded from adviser candidacy.

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ | Broad PANELIST identity → FACULTY | Implemented and merged via PR #49 (`4abbf3b8`). `UserRole.FACULTY` is canonical for Faculty accounts with seamless backend/frontend compatibility for `PANELIST` and canonical `/faculty/*` routes. |
| ✅ | Faculty/Admin product architecture | Decision resolved by the canonical Faculty/Admin source of truth. Four roles remain Applicant / Student / Faculty / Admin; Faculty and Admin stay separate account roles. |
| ✅ | Faculty configured access | Implemented via `canEvaluateEssays` on Faculty profiles, `/api/exam/faculty/essay-evaluations` endpoints, and `/faculty/essay-evaluations` UI. |
| ✅ | Dynamic Faculty dashboard/navigation | Implemented and merged via PR #49. Zero-flicker sidebar and dashboard dynamically reflect `canEvaluateEssays` and `!isExternal` (`My Advisees`), plus authoritative Adviser/Defense assignments. |
| ✅ | Defense roles are contextual | Chairman / Panelist / Rapporteur / Facilitator / Adviser are not permanent Faculty permission checkboxes; authority continues to come from exact workflow assignments. |
| ✅ | Internal / External Faculty migration | Implemented and preserved. External Faculty may participate in permitted defense work but cannot be assigned as Adviser (`isAvailableAsAdviser` forced `false`). |
| ✅ | Admin-controlled Available as Adviser | Implemented and merged via PR #49. Authorized Admin controls whether an **Internal** Faculty member is currently available to receive a new Adviser assignment; Faculty self-service toggle is removed. |
| ✅ | Dedicated Faculty Management | Implemented at `/admin/users/faculty` with Internal/External classification, Essay Evaluation toggle, Available as Adviser toggle, and read-only assignment summaries. |
| ✅ | Dedicated Administrators Management | Implemented at `/admin/users/administrators` with **Full Administrator** / **Restricted Administrator** access levels, 4-card module capability editor, and Last Active Full Administrator protection. |
| ✅ | Full Administrator terminology/authority | Approved administrative authority model. Full Administrator is not a fifth role; it is an Admin account with complete approved administrative capabilities plus Administrator-access management. |
| ✅ | Restricted Administrator capabilities | Implemented with backend `requireAdminCapability` / `requireFullAdmin` guards and live `/api/auth/me` capability resolution (`b81702fd`). |
| ✅ | Custom Roles retirement | User-facing Custom Roles is retired from the Admin sidebar and replaced by Dedicated Administrators Management. |
| ✅ | Backend permission enforcement | Implemented via `requireAdminCapability`, `requireFullAdmin`, and `requireEssayEvaluator` middlewares alongside assignment-scoped defense authority. |
| ✅ | Login role migration | Implemented. Login choices are `Applicant / Student / Faculty / Administrator` with no second post-login workspace chooser. |
| ✅ | Repository audit + implementation plan | Completed in `docs/superpowers/plans/2026-11-11-faculty-admin-access-implementation.md` and merged via PR #49. |

## Important boundary: configured access vs assigned work

Configured Faculty access currently approved for this feature:

- Essay Evaluation.

Assigned work remains authoritative for:

- Adviser;
- Chairman;
- Panelist;
- Rapporteur;
- Facilitator;
- other defense-specific roles supported by the existing workflow.

Faculty Management may summarize assignments, but it must not become a second assignment authority.

---

# 5. Adviser Availability and Faculty Policy

The Faculty/Admin source of truth resolves the previously open adviser-capacity direction for this feature.

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ | Remove self-controlled adviser availability | Completed in PR #49: Faculty self-service availability mutation (`PATCH /api/panelists/me/availability`) is blocked for Faculty; profile displays read-only Admin-managed status. |
| ✅ | Admin-controlled **Available as Adviser** | Implemented in PR #49: Authorized Admin determines whether an Internal Faculty member may receive new Adviser assignments. |
| ✅ | External adviser prohibition | External Panelist / External Faculty must not become thesis/dissertation Advisers or appear as valid Adviser candidates. |
| ✅ | No adviser load cap in this feature | Do **not** add an Admin-configurable adviser load limit/capacity rule as part of Faculty/Admin access work. Current no-load-cap behavior remains until separately approved. |
| ✅ | Adviser candidate filtering | Candidate lists exclude External, inactive, or unavailable Faculty and continue to enforce existing Adviser workflow requirements server-side. |
| ✅ | Assignment-derived Adviser UI | `My Advisees` and Adviser authority come from actual AdviserAssignment relationships (hidden in sidebar only when `isExternal === true`). |
| ✅ | Existing Adviser workflow audit | Verified and preserved across GS-020/request/Dean-approval/AdviserAssignment in PR #49 (`UserRole.FACULTY` and `UserRole.PANELIST` supported seamlessly). |

Changing `Available as Adviser` must not erase existing/historical Adviser assignments. Availability means eligibility for a **new** assignment, not ownership of an existing Student relationship.

---

# 6. Reusable E-Signature Architecture

## Current behavior

The standalone Panelist E-Signatures page (`/faculty/signatures`) has been retired and redirects to `/faculty/defenses`, where contextual signing happens inside Defense Workspace / My Advisees. Users now have a unified **Saved Profile E-Signature Vault** (`UserSignature`, `/api/auth/me/signature`) accessible via:

- A skippable first-login onboarding prompt (`FirstLoginSignatureModal`) after authentication/password change;
- Permanent **Official E-Signature Vault** management on both `/faculty/profile` and `/student/profile`;
- Integrated one-click **"Use My Saved Signature"** and **"Save to My Profile Vault"** actions inside the shared `ESignaturePad` across document signing flows (while still requiring explicit per-document confirmation).

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ | Explicit per-document signing | Current flows record signatures only after an explicit signing/finalization action. |
| ✅ | Current draw/upload/vault signature UX | Unified `ESignaturePad` supports Draw, PNG/JPEG Upload, and one-click Saved Signature application with explicit confirmation (legacy typed-name fallback removed). |
| ✅ | Saved signature profile | Faculty and Students can create and manage a reusable signature asset (`user_signatures` table, `/api/auth/me/signature`) with skippable first-login setup and Profile page management. |
| ✅ | Draw saved signature | Supported source for reusable signature profile. |
| ✅ | Upload saved signature | Supported source (PNG/JPEG, validated magic bytes and size limit, normalized to PNG). |
| ✅ | Replace/update saved signature | Controlled profile operation on `/faculty/profile` and `/student/profile`, audited via `AuditLog`. |
| ✅ | Signature version/snapshot | `UserSignature.version` increments on every update; signed documents continue to store immutable per-document image snapshots so updating a profile signature never alters previously signed records. |
| ✅ | Explicit Apply/Sign confirmation | Applying a saved signature only populates the signature pad; reusable signatures never silently auto-sign any document. |
| ✅ | Signer + signedAt + exact document binding | Signed document records (`OralExamScore`, `RapReportSignature`, `AdviserCertification`, `AdviserRequestSignedState`) store actor, timestamp, and immutable snapshot evidence. |
| ✅ | Migrate applicable workflows | `CommitteeReportSignatureDialog`, `EvaluationFinalizationDialog`, `AdviserReviewActionPanel`, and `StudentAdviserRequestPage` all inherit `ESignaturePad` vault reuse and PNG/JPEG upload; `/faculty/signatures` redirects to `/faculty/defenses`. |
| ✅ | Dean/VPAA/President digital signature use | Configured centrally by Admin under `System Settings -> Institutional Officials` (separate from personal `UserSignature` vaults) and printed onto GS-006/007, GS-011, and GS-020. |

---

# 7. Applicant / Entrance Examination

**Content authority:** `docs/superpowers/EXAM_CONTENT_SOURCE_OF_TRUTH.md`  
**Phase A implementation plan:** `docs/superpowers/plans/2026-10-29-exam-content-integration.md`

Current repository facts:

- `ExamQuestion`, `ExamOption.isCorrect`, essay answers, exam applications/slots, program exam totals, passing score, and essay-grading-related records already exist.
- Current question/Admin/Applicant rendering is primarily text-oriented and does not yet represent the verified mixed-content assessment package completely.
- The project owner completed and manually checked a structured extraction package. Canonical future import inputs are the verified `manifest.json + assets/`.
- The project owner confirmed client authorization to commit the actual verified package to the private repository for development synchronization. Treat that package as controlled import source data, not as `frontend/public` runtime assets.
- Supporting extraction CSV/notes files are review/provenance artifacts, not required production importer inputs once the manifest is finalized.
- Existing schema/backend pieces do **not** prove the full Admin authoring/scheduling/exam lifecycle is complete.

## 7.1 Phase A — Mixed-Content Exam Integration

**Current status: ✅ ACCEPTED / CLOSED — 2026-10-31.**

This section is retained as the accepted implementation record for the
mixed-content examination workstream.

**Historical implementation branch:** `feat/exam-content-integration`

EXAM-CONTENT-1 through EXAM-CONTENT-7 are accepted. Earlier package sequencing
and stop/review boundaries below are historical evidence, not active pending
work.

| Status | Package / Item | Current / target state |
| --- | --- | --- |
| ✅ | Extraction pipeline / verified input package | Source-image extraction and exact visual cropping were validated; project-owner review confirmed the output. Treat the package as integration input, not runtime integration proof. |
| ✅ | Mixed-content exam question data model | Phase A accepted the mixed-content architecture, structured stimuli, private media, verified importer, Admin authoring/preview, Applicant renderer, corrected 72-question bank and semantic source-typography fidelity. Later Phase B exact-attempt binding/immutability completes the accepted core exam-content lifecycle. |
| ✅ | EXAM-CONTENT-1 — Mixed-content question architecture | **ACCEPTED 2026-10-29.** Implemented at `3506707552e66c03d8e59bb9afdf394077995b9f`; independent source/manifest/migration review PASS; development DB migration `20261029000000_exam_mixed_content` applied successfully; all 7 legacy questions defaulted to `NONE`; selected-option referential check found 0 broken references. |
| ✅ | EXAM-CONTENT-2 — Private exam media | **ACCEPTED 2026-10-29.** Implemented at `c080222877380b2124c40ef49e6fbf04aa0fe2c9`; independent storage/authorization/retrieval/migration review PASS; development DB migration `20261029010000_exam_private_media` applied successfully; project-owner XAMPP post-migration integrity checks passed with no broken media references reported. |
| ✅ | EXAM-CONTENT-3 — Verified manifest importer | **ACCEPTED 2026-10-29.** Implemented at `80816ad130dfdfa61fadb7e97fc4aa5d309d51f3`; independent importer/package/media/idempotency/migration review PASS; real package reconciled at 72 VERIFIED questions and 108 image assets; development DB migration `20261029020000_exam_import_identity` applied successfully; post-migration pre-import checks remained at the expected zero state. |
| ✅ | EXAM-CONTENT-4 — Admin Question Bank mixed-content support | **ACCEPTED 2026-10-29.** Implemented at `23180a40b3b236fe66432bd33fea9ab14fecb1b9`; independent Admin renderer/editor/private-media review PASS; focused 184-test evidence and backend/frontend builds PASS; project-owner browser/visual QA approved the rendered Admin Question Bank. |
| ✅ | EXAM-CONTENT-5 — Applicant Exam mixed-content renderer/UI | **ACCEPTED 2026-10-29.** Implementation `ae54992cb87acad6e420c8788f14910c1035adf9`; independent review PASS; owner browser QA PASS for legacy text, structured MATRIX, image stimulus, image options, persisted `F/G/H/J/K` labels, and away/back selection retention. Full-browser reload persistence remains a documented Phase B issue. |
| ✅ | EXAM-CONTENT-6 — Verified bank import + content QA | **ACCEPTED, including corrected-bank closure 2026-10-31.** Original EC6 acceptance remains historically valid; the later Q24 physical-source truncation was corrected through the accepted replacement path: one-off reconciler removed, development OLSAT bank safely reset after dependency checks, corrected canonical package clean-imported through the normal importer, 72 questions / 360 options / 108 media verified, 72/72 answer mappings matched, zero broken refs, and repeat import returned `ALREADY_IMPORTED`. Pagination/color acceptance remained closed throughout. |
| ✅ | EXAM-CONTENT-7 — Semantic source-typography fidelity | **ACCEPTED 2026-10-31.** EC7A–D remain independently reviewed PASS. EC7E at `052ddcf1ce96c625da8a2618f131c98c017d1051` plus evidence delivery `f8b0ffa7618249763bf41ca4f43041c77310307f` completed Items consolidation, generic unnumbered LOGICAL_PREMISES rendering, canonical Q40 source order, corrected manifest/package/emphasis binding, clean development-bank replacement, and idempotency verification. Independent remote review PASS; project owner reviewed the resulting output, confirmed the correction, and authorized Phase A closure. |

### EXAM-CONTENT-1 review checkpoint

- Branch: `feat/exam-content-integration`
- Reviewed commit: `3506707552e66c03d8e59bb9afdf394077995b9f`
- Independent implementation/source review: **PASS**
- Verified-manifest structured subtypes represented/validated: `MATRIX`, `WORD_BANK`, `NUMBER_SEQUENCE`, `ALPHANUMERIC_SEQUENCE`, `WORD_SERIES`, `GROUPED_NUMBER_ROWS`, `LETTER_SEQUENCE`, `LOGICAL_PREMISES`
- Development DB migration rehearsal: **PASS**
  - `npx prisma migrate deploy` applied `20261029000000_exam_mixed_content` successfully.
  - `npx prisma migrate status` reported: database schema is up to date.
- Post-migration integrity verification: **PASS**
  - legacy question stimulus state: `NONE = 7`;
  - broken `selected_option_id` references: `0`.
- Formal EXAM-CONTENT-1 acceptance: **ACCEPTED — 2026-10-29**
- EXAM-CONTENT-2 authorization: **COMPLETED / ACCEPTED**

### EXAM-CONTENT-2 acceptance checkpoint

- Branch: `feat/exam-content-integration`
- Reviewed implementation commit: `c080222877380b2124c40ef49e6fbf04aa0fe2c9`
- Independent implementation/source review: **PASS**
- Managed private-storage and image-policy review: **PASS**
- Admin/Applicant authorization review: **PASS**
- Retrieval-integrity/non-leakage review: **PASS**
- Development DB migration rehearsal: **PASS**
  - `npx prisma migrate deploy` applied `20261029010000_exam_private_media` successfully.
  - `npx prisma migrate status` reported: database schema is up to date.
- Project-owner XAMPP post-migration integrity checks: **PASS**
  - no imported exam media was expected yet;
  - no broken question/option media references were reported.
- Formal EXAM-CONTENT-2 acceptance: **ACCEPTED — 2026-10-29**
- EXAM-CONTENT-3 authorization: **COMPLETED / ACCEPTED**

### EXAM-CONTENT-3 acceptance checkpoint

- Branch: `feat/exam-content-integration`
- Reviewed implementation commit: `80816ad130dfdfa61fadb7e97fc4aa5d309d51f3`
- Independent implementation/source review: **PASS**
- Real committed package verification: **PASS**
  - 72 questions, all `VERIFIED`;
  - 108 referenced/committed image assets;
  - no missing or extra committed assets.
- Structured-content and answer-label mapping review: **PASS**
- Path-containment/source-integrity review: **PASS**
- Private-media/idempotency/transaction-compensation review: **PASS**
- Focused automated verification and read-only real-package preflight: **PASS**
- Development DB migration rehearsal: **PASS**
  - `npx prisma migrate deploy` applied `20261029020000_exam_import_identity` successfully.
  - `npx prisma migrate status` reported: database schema is up to date.
- Project-owner XAMPP post-migration pre-import checks: **PASS**
  - import marker count remained `0`;
  - sourced-question count remained `0`;
  - sourced-question-number count remained `0`;
  - broken import references remained `0`.
- Full 72-question development DB import: **NOT RUN / deferred to EXAM-CONTENT-6**
- Formal EXAM-CONTENT-3 acceptance: **ACCEPTED — 2026-10-29**
- EXAM-CONTENT-4 authorization: **COMPLETED / ACCEPTED**

### EXAM-CONTENT-4 acceptance checkpoint

- Branch: `feat/exam-content-integration`
- Reviewed implementation commit: `23180a40b3b236fe66432bd33fea9ab14fecb1b9`
- Independent implementation/source review: **PASS**
- Admin mixed-content DTO/type alignment: **PASS**
- Option identity/label/order/media preservation review: **PASS**
- Eight structured-stimulus preview/editor paths: **PASS**
- Authenticated private-image preview and object-URL lifecycle: **PASS**
- Admin-only secure image-upload integration: **PASS**
- Focused automated verification: **PASS** — 8 files / 184 tests.
- Backend/frontend compile/build/lint verification: **PASS**
- Project-owner browser/visual QA: **PASS**
  - updated Admin Question Bank rendered the seven existing development/demo questions;
  - owner approved the visible Admin Question Bank result.
- Full 72-question development DB import: **NOT RUN / deferred to EXAM-CONTENT-6**
- Development/demo bank cleanup boundary:
  - keep the seven existing development/demo DB questions through EXAM-CONTENT-5 for Applicant baseline/regression QA;
  - after EXAM-CONTENT-5 acceptance, remove/clean those demo questions;
  - verify demo-question count = `0` before EXAM-CONTENT-6 controlled import;
  - do not delete code-level automated-test fixtures under `backend/tests/fixtures/`.
- Formal EXAM-CONTENT-4 acceptance: **ACCEPTED — 2026-10-29**
- EXAM-CONTENT-5 authorization: **COMPLETED / ACCEPTED**

### EXAM-CONTENT-5 acceptance checkpoint

- Branch: `feat/exam-content-integration`
- Reviewed implementation commit: `ae54992cb87acad6e420c8788f14910c1035adf9`
- Independent implementation/source review: **PASS**
- Applicant mixed-content renderer integration: **PASS**
- Persisted source-label/order and option-ID selection authority: **PASS**
- Shared structured/image renderer reuse and correctness non-exposure: **PASS**
- Focused automated verification: **PASS** — 7 files / 92 tests.
- Frontend TypeScript/build/targeted lint verification: **PASS**
- Project-owner Applicant browser QA: **PASS**
  - existing development/demo text questions rendered successfully;
  - temporary structured `MATRIX` stimulus rendered successfully;
  - persisted `F / G / H / J / K` labels rendered correctly;
  - temporary image stimulus rendered successfully;
  - image answer options rendered successfully;
  - selected answers remained selected after navigating away and back within the active page session.
- Known Phase B gaps remain explicitly deferred:
  - MCQ answers are lost after a full browser reload because selections are not yet persisted/recovered;
  - complete MCQ autosave/recovery and refresh/reconnect restoration are not yet implemented;
  - the current three-hour timer remains hard-coded/duplicated rather than driven by accepted Admin configuration;
  - authoritative Admin exam-duration configuration and server-authoritative attempt/timer lifecycle remain Phase B work.
- Formal EXAM-CONTENT-5 acceptance: **ACCEPTED — 2026-10-29**
- EXAM-CONTENT-6 authorization: **AUTHORIZED NEXT**

### EXAM-CONTENT-6 owner-QA checkpoint

- Verified import/evidence commit: `5313c5934b3f3f6a2f98a316246810b284ab0e05`
- Controlled development-bank import/reconciliation: **PASS**
  - 72 authoritative OLSAT questions;
  - source identities 1–72 with no duplicates/nulls;
  - 108 imported-bank media references;
  - 72/72 verified correct-answer mappings;
  - all eight structured subtypes reconciled;
  - identical second import returned `ALREADY_IMPORTED`;
  - authoritative manifest/assets remained unchanged.
- Project-owner real-bank browser/content QA: **PARTIAL PASS WITH FOLLOW-UP FINDINGS**
  - real imported questions are visible in the Admin Question Bank;
  - `72 questions · Page 1 of 9` is correct;
  - Previous/Next functionality exists, but controls are only at the bottom after eight long cards and are not discoverable enough;
  - Admin and Applicant question/instruction body text currently use EARIST primary red; normal assessment text should use a neutral readable body color;
  - physical-source comparison confirmed semantically meaningful bold/underline in question/instruction text;
  - physical-source comparison also confirmed meaningful bold in some textual answer choices;
  - current plain-text representation does not preserve those emphasis semantics.
- Bounded EXAM-CONTENT-6 UI follow-up:
  - implementation commit: `78c76fb6bd84b17368ca94ebacd8f5a6ad778437`;
  - top and bottom pagination controls share the existing page state and preserve `PAGE_SIZE = 8`;
  - Admin, Applicant MCQ, and Applicant essay question/instruction text now use neutral body text;
  - EC7 `SemanticText` wiring remains intact;
  - independent actual-source review: **PASS**;
  - project-owner visual/browser review: **PASS / satisfied with output**;
  - no backend/schema/migration/import/media/API/Phase-B changes.
- Formal EXAM-CONTENT-6 acceptance history: **ACCEPTED — 2026-10-30 on then-known evidence**
- Post-acceptance physical-source correction: **CLOSED / ACCEPTED — 2026-10-31**
  - physical source authority: `Paul is younger than Dick and John`;
  - Q24-specific reconciliation implementation `9430c833f11c46b3de43a2eb0e9b8e6486b55233`: remains **SUPERSEDED / NOT ACCEPTED as retained architecture**;
  - replacement CORR2 path: **PASS** — one-off machinery removed, dependency gate passed, development OLSAT bank reset, normal clean import completed;
  - final verified state: 72 questions / 360 options / 108 media, 72/72 correct-answer mappings, zero broken refs, Q24 corrected, repeat import `ALREADY_IMPORTED`;
  - accepted pagination/color work remains closed.
- EXAM-CONTENT-7 implementation/review checkpoint:
  - original BOLD/UNDERLINE implementation: **PASS**;
  - EC7A ITALIC + structured textual-stimulus support: **INDEPENDENT REVIEW PASS**;
  - 12-page physical-source audit: **DONE**;
  - EC7B real owner-verified map creation + source binding + read-only preflight: **INDEPENDENT REVIEW PASS**;
  - EC7C real DB application/idempotency: **INDEPENDENT REVIEW PASS**;
  - EC7D structured-stimulus Admin authoring simplification: **INDEPENDENT REVIEW PASS**;
  - post-EC7D owner finding correctly identified Numbered List as not source-demonstrated and Q40 source order as non-faithful;
  - EC7E Items Consolidation + Q40 Source Fidelity implementation: **COMPLETE** at `052ddcf1ce96c625da8a2618f131c98c017d1051`;
  - EC7E evidence delivery: `f8b0ffa7618249763bf41ca4f43041c77310307f`;
  - EC7E Admin-visible layouts: **Grid / Table, Items**;
  - all eight legacy internal structured subtypes remain compatible: **PASS**;
  - `LOGICAL_PREMISES` renders as plain stacked lines without automatic numbering: **PASS**;
  - canonical Q40 order: `Assume that —` → three premises → `We know that —` → unchanged choices: **PASS**;
  - other 28 structured source payloads exact unchanged round-trip/renderability: **PASS**;
  - Q25/Q45 reviewed structured emphasis preserved: **PASS**;
  - corrected manifest/package/emphasis source binding: **PASS**;
  - clean development replacement restored 72 questions / 360 options / 108 bank media and 72/72 answer mappings with zero broken bank references: **PASS**;
  - repeated import: **ALREADY_IMPORTED**;
  - repeated emphasis apply: **ALREADY_APPLIED**, zero changes;
  - EC7E focused verification: **14 files / 280 tests PASS**; backend build, frontend TypeScript, scoped ESLint and formatting checks PASS;
  - independent remote source review: **PASS — no blocking issue**;
  - project owner reviewed the resulting EC7E output, confirmed it was correct, and authorized Phase A documentation closure;
  - formal EC7 acceptance: **ACCEPTED — 2026-10-31**.
- Phase A final acceptance: **ACCEPTED — 2026-10-31**
- Historical next workstream at Phase A closure: **Phase B — Exam Engine / Scheduling Audit**. Phase B was subsequently implemented and accepted for the agreed non-email core scope on 2026-11-06.

**Phase A acceptance boundary:** Phase A acceptance covers content
representation/import/rendering and verified source fidelity. At the time of
Phase A closure it did not, by itself, establish the complete examination
lifecycle. That lifecycle boundary was subsequently addressed by the accepted
Phase B core scope. Whole-system production readiness remains a separate
cross-system gate and is not implied by Phase A or Phase B acceptance.

## 7.2 Phase B — Exam Engine / Scheduling Audit

**2026-11-07 EXAM-SCHEDULE-BOOKINGS-1: ✅ ACCEPTED — INDEPENDENT REVIEW PASS; PROJECT-OWNER FUNCTIONAL/MANUAL + VISUAL QA PASS.**
Post-Phase-B Admin usability follow-up on the existing branch
`feat/exam-schedule-booking-visibility` from merged `main`
`3a456567a7469c4cdc0ac69c012fdf2e79ee6a4c`. The [bounded specification](specs/2026-11-06-exam-schedule-booking-visibility.md)
adds read-only **View bookings** visibility to Entrance Exam Schedules so Admin
can inspect current seat holders, Pinnacle Applicant ID, neutral **Booking
recorded** time from `EntranceExamApplication.createdAt`, current Exam State and
the linked Exam Record. The [implementation report](reports/2026-11-06-exam-schedule-booking-visibility.md)
records the ADMIN-only per-schedule current-occupant read projection, shared
Users/Pencil tooltip controls and focused booking Dialog. No schema migration
was added. Focused verification: **6 files / 165 tests PASS**; backend/frontend
TypeScript, scoped frontend ESLint and diff checks **PASS**. Production-build
outcome is recorded in the report. Independent remote source/diff review:
**PASS**. During project-owner browser QA, the visible
`Philippine Time (Asia/Manila)` caption was found redundant. Bounded FIX-1
removes only that caption while keeping the authoritative Manila timestamp
formatter unchanged. The original Users / **View bookings** icon design is
preserved. The focused UI contract source was updated; no new automated FIX-1
PASS is claimed from the ChatGPT GitHub connector session. Project-owner browser
recheck after FIX-1: **PASS**. Functional/manual and visual acceptance:
**PASS — 2026-11-07**. This post-Phase-B scheduling visibility package is
**ACCEPTED FOR MERGE**.

Existing Program/capacity,
booking atomicity, same-day assignment, seat release, exam execution, scoring,
reconsideration and Email Integration behavior remain protected. Released
historical applications must not be presented as current occupants. Phase B core
acceptance is not reopened.

**🚫 DEFERRED — EXAM-SCHEDULE-CREATE-ASSIGN: Create Schedule + Assign Applicant.**
Future bounded functional package for the Admin **Assign Applicant** flow when no
eligible same-day schedule exists. The intended direction is an explicit
**Create & Assign** action: Program is derived from the selected Applicant,
today may be prefilled where policy allows, and the Admin must still choose the
schedule time and capacity before creation. The created Exam Schedule remains a
shared institutional schedule that may accept additional eligible Applicants;
it must not become an Applicant-owned/private schedule. Silent automatic schedule
creation is not approved. Existing Program, capacity,
transaction/locking, blocking-record and same-day rules must remain authoritative (pre-exam alignment/waiver gates retired in PR #59).
This deferred package is separate from EXAM-SCHEDULE-BOOKINGS-1 and requires
explicit owner authorization before implementation.

**2026-11-06 B10 / PHASE B CORE EXAM ACCEPTANCE: ACCEPTED FOR MERGE — EMAIL INTEGRATION DEFERRED.**
The owner-authorized [EXAM-B10-MQA-UI presentation/content refinement](reports/2026-11-06-exam-b10-mqa-ui.md)
and bounded FIX-1 are accepted at implementation HEAD
`a1947677ca8bbdeb31cd3a02c1cef32c8ff8515b`. The package applies canonical
wording, Applicant submission hierarchy and Admin record information architecture
without backend/domain/schema/email changes. Focused UI contracts: **6 files /
136 tests PASS**; FIX-1 assignment contract: **13/13 PASS**; frontend TypeScript,
scoped ESLint, production build (68 pages for the main UI package) and diff checks
PASS. Independent remote review: **PASS**. Project-owner functional/manual
acceptance: **PASS — 2026-11-06**. Project-owner visual/UI acceptance:
**PASS — 2026-11-06**. Coding-agent browser/manual QA remains unclaimed.
The agreed B10/Phase B core Entrance Examination scope is **ACCEPTED FOR MERGE**.
Email Integration and the known result-email authorization/integration limitation
remain **DEFERRED — OUTSIDE THE ACCEPTED CORE EXAM SCOPE**; hosted CI and
whole-system production readiness are not claimed.

### Historical Phase B progression checkpoints — superseded by final B10 acceptance

> The checkpoints in this subsection record the state at the time they were
> written. Statements such as “Phase B incomplete”, “review pending”, or
> “owner QA pending” are **historical and superseded** by the 2026-11-06
> B10 / Phase B core acceptance above. They are retained only for traceability.

**2026-11-05 EXAM-B10-CORR-1 result: B10 CORE AUTOMATED GATE PASS — INDEPENDENT REVIEW PENDING — OWNER MANUAL/BROWSER QA PENDING — EMAIL INTEGRATION DEFERRED.**
The owner-authorized presentation-only apostrophe escape at
`frontend/src/components/exam-content/applicant-appointment-gate.tsx:137`
resolves the pre-existing ESLint error. Focused relevant ESLint passed with
0 errors / 5 unchanged warnings; frontend TypeScript, production build (68 pages),
affected UI contracts (2 files / 55 tests) and `git diff --check` passed.
No behavior/API/schema/data/email change. The
[bounded correction evidence](reports/2026-11-05-exam-b10-lifecycle-acceptance.md#12-exam-b10-corr-1--applicant-missed-appeal-jsx-lint-correction)
supersedes the historical incomplete lint status below. Owner manual/browser QA:
**PENDING OWNER EXECUTION**; F4/I4 remain **DEFERRED — EMAIL INTEGRATION FEATURE**.
B10 is not accepted and Phase B is incomplete.

**2026-11-05 resumed B10 checkpoint: CORE AUTOMATED GATE INCOMPLETE — EXISTING ESLINT ERROR.**
Core behavior checks passed: full backend unit suite **258 files / 3,958 passed /
5 skipped / 0 failed**; real MariaDB B3 **18**, B6 **20** with nested B5 **11** /
B4 **11** / B0A **5** / B2 **4**, B7 **26**, extended B8 **36**, B9 **51**;
standalone Phase A verifier **11/11**, frontend TypeScript and production build
PASS. Added three integrated core DB journeys and 33 core HTTP cases; removed the
diagnostic email test from the active suite after explicit owner deferral. The
email defect remains open and no runtime source changed. Relevant ESLint failed
on the existing unescaped apostrophe in `applicant-appointment-gate.tsx:137`
(one error, five unrelated unused-variable warnings). No overall automated PASS
or new core functional defect is claimed. See the
[resumed evidence matrix](reports/2026-11-05-exam-b10-lifecycle-acceptance.md#11-resumed-core-gate--2026-11-05).
Independent review and core owner manual/browser QA remain pending; Email
Integration is deferred. Phase B is incomplete.

**2026-11-05 B10 scope decision: CORE EXAM GATE RESUMPTION AUTHORIZED — EMAIL INTEGRATION DEFERRED.**
The first B10 run correctly found a real current-actor authorization gap in the result-email queue path. The project owner clarified that email integration is collaborator-owned, not yet functional/accepted, and belongs to the separate Email Integration feature rather than an Exam Phase B correction. The finding remains documented and is not treated as fixed. **Result-email queue/delivery/current-actor behavior is excluded from B10 core-exam acceptance and from any Phase B production-readiness claim.** B10 now resumes the remaining core examination lifecycle gates. The deliberately failing B10 email regression is diagnostic evidence for the future Email Integration feature, not a required core-gate PASS. Phase B remains incomplete until the resumed core automated gate, independent review and project-owner manual/browser QA pass for the agreed non-email scope.

**Phase A is accepted as of 2026-10-31. Initial Phase B source audit completed 2026-11-01 on `feat/exam-engine-scheduling-audit` from verified `main` at `9ab8aa037b9c5a9f746bd0e6aef72478a3b76564`; independent review of the audit/plan is PASS. Owner clarifications for timezone, essay composition, scoring configuration, lifecycle recovery, Applicant self-registration, and same-day Admin assignment/Start Now exceptions are recorded in the Phase B plan and [admission clarification report](reports/2026-11-02-exam-admission-owner-clarifications.md). EXAM-B0A is implemented and independently reviewed on the separately authorized `feat/exam-engine-scheduling` branch from merged audit baseline `a6dc6f57c6e8130482c814e90703765972fddaa9`. The independent remote source review is PASS, and the project owner accepted B0A for Phase B progression on 2026-11-02 while explicitly deferring manual/browser QA to a later consolidated Phase B gate. EXAM-B0A, EXAM-B0B, EXAM-B1, EXAM-B2 and EXAM-B3 are accepted for Phase B progression; Phase B as a whole remains incomplete and not production-ready.**

- Audit report: [Exam engine / scheduling findings](reports/2026-11-01-exam-engine-scheduling-phase-b-audit.md).
- Proposed bounded packages: [Phase B implementation plan](plans/2026-11-01-exam-engine-scheduling-phase-b.md). Sequence: B0A answer/state containment → B0B pending-result protection → B1 configuration → B2 selection/received content → B3 booking/time + bounded same-day Admin assignment follow-up → B4 attempt/timer → B5 drafts/recovery → B6 submit/expiry → B7 essay evaluation → B8 scoring/results → B9 amendments/appeals/reconsideration → B10 acceptance gate.
- Owner clarifications: authoritative timezone = `Asia/Manila`; physical form = one essay assessment; exact essay prompt is intentionally content-authority driven. B7 uses only the non-null positive `essayMaximumScore` frozen at B4 start. **B8 scoring policy is owner-confirmed 2026-11-05:** no fixed score constants; use the attempt's frozen `mcqPointsPerCorrectItem`, frozen essay maximum, B7 essay score and a frozen Admin-configured percentage passing threshold. Total earned points are additive MCQ points + essay score. PASS/FAIL uses the exact decimal earned/possible ratio against the configured percentage with no decision rounding; display rounding is presentation-only. New attempts require complete scoring configuration; older attempts with incomplete frozen basis fail closed rather than borrowing current settings.
- Admin UI ownership: **Exam Questions / Exam Question Bank → Exam Configuration** owns exam duration, MCQ points per correct item, essay maximum score and passing threshold. `Asia/Manila` is read-only/system-defined. Do not add a separate configuration sidebar item and do not use Exam Records as the global settings editor.
- Applicant registration/admission ownership: Applicants self-register in GS-IS using an existing EARIST Pinnacle Applicant ID. Graduate School staff do not create GS-IS Applicant accounts. Regular self-booking remains unchanged; same-day Admin schedule assignment and per-Applicant Start Now authorization are separate, bounded exceptions described in the admission clarification report.
- Finalized FAILED-result reconsideration belongs to the individual **Exam Record** under B9: preserve original score/threshold/computed FAILED, require justification/actor/timestamp, and record a separate **PASSED — RECONSIDERED** institutional decision. The 2026-11-05 B9 owner policy authorizes current active ADMIN only; Program Chair/Faculty permissions and revoke/review remain future work.
- Lifecycle/recovery baseline: refresh/reopen preserves the same attempt/deadline and acknowledged answers; reconnect resynchronizes; server restart cannot reset time; timeout does not depend on the browser; lost submit responses recover the same terminal state; stale multi-tab/device writes cannot overwrite newer/final state; pending essay grading is never FAILED.
- EXAM-B0A checkpoint: [Answer payload and submitted-state containment](reports/2026-11-02-exam-b0a-answer-containment.md). Focused verification: **14 files / 203 tests PASS**, including **5 real-database tests**, plus backend build. Independent remote source review: **PASS — no blocking issue**. Project-owner decision: **ACCEPTED FOR PHASE B PROGRESSION**. Manual/browser QA is **DEFERRED / NOT EXECUTED** and is not reported as PASS; it will be consolidated into a later Phase B lifecycle/manual gate unless an intermediate package requires immediate UI validation. No schema, UI, content-bank or policy change was included.
- EXAM-B0B checkpoint: [Pending-result and notification containment](reports/2026-11-02-exam-b0b-result-containment.md). Focused verification: **12 files / 182 tests PASS**, backend build, frontend TypeScript and scoped ESLint PASS. Independent remote source review: **PASS — no blocking issue**. Project-owner decision: **ACCEPTED FOR PHASE B PROGRESSION**. Pending/inconsistent results are unavailable to Applicants and cannot queue result email; completed consistent PASSED/FAILED behavior is preserved. Manual/browser QA is **DEFERRED / NOT EXECUTED** and is not reported as PASS; it remains part of the later consolidated Phase B lifecycle/manual gate unless an intermediate package requires immediate UI validation.
- EXAM-B1 checkpoint: [Current examination configuration foundation](reports/2026-11-02-exam-b1-configuration.md). Focused verification: **21 files / 351 tests PASS**, **11 Question Bank verifier tests PASS**, backend/frontend static checks and production build PASS. Independent remote source review: **PASS — no blocking issue**. Project-owner decision: **ACCEPTED FOR PHASE B PROGRESSION**. The Question Bank's Exam Configuration dialog saves typed nullable draft values through an ADMIN-only API, with fixed `Asia/Manila`, no fake policy defaults, and unresolved passing-threshold unit/value left unconfigured. No runtime consumer changes and no schema migration. Manual/browser QA is **DEFERRED / NOT EXECUTED** and is not reported as PASS; it remains part of the later consolidated Phase B lifecycle/manual gate unless an intermediate UI-sensitive package requires immediate validation.
- EXAM-B2 checkpoint: [Question selection and immutable content foundation](reports/2026-11-02-exam-b2-question-sets.md). Independent remote source review: **PASS — no blocking issue**. Project-owner decision: **ACCEPTED FOR PHASE B PROGRESSION**. The accepted package provides initially empty explicit membership, ADMIN-only publication, immutable content/key with source question/option/media retention, history deletion guards, same-page Question Set UI, additive migration rehearsal/application, and focused verification. **B2 creates immutable content authority; B4 will bind and activate it per attempt.** Live Applicant question/media reads intentionally remain legacy/unbound. Manual/browser QA is **DEFERRED / NOT EXECUTED** and is not reported as PASS; no composition policy, historical received set, or attempt is fabricated.
- EXAM-B3 checkpoint: [Canonical schedule time and atomic booking admission](reports/2026-11-02-exam-b3-booking-admission.md). Independent remote source review: **PASS — no blocking issue found**. Project-owner decision: **ACCEPTED FOR PHASE B PROGRESSION**. The accepted package starts at `d094b92d92a3c69367ef707c0a3673516ae00ec1` and implementation commit is `f7cd211149cd5edf0d2feee9bbd97e70707c3947`; the shared branch was 17 commits ahead of `main` and zero behind at B3 review. Strict `Asia/Manila` wall-clock conversion fixes same-day admission and Applicant display; authenticated Student/Program/alignment checks, Student → Slot row locks, READ COMMITTED rereads, conditional reservation/application rollback, counter integrity and booked-edit safeguards are enforced. Existing nine local slot counters agreed with assignments; no historical repair or migration. Focused verification: **42 unit/contract/HTTP files / 814 tests**, **10 B3 real-MariaDB checks**, **5 B0A real-DB regressions**, **4 B2 migration/integrity regressions**, and **11 Question Bank verifier checks PASS**; backend build, frontend TypeScript/scoped lint and diff check PASS. Accepted UIUX-2H layout/actions remain intact. Manual/browser QA is **DEFERRED / NOT EXECUTED** and is not reported as PASS; it remains part of the consolidated Phase B owner QA gate. Hosted CI: **NOT EXECUTED / no hosted PASS claimed**. The original B3 baseline remains accepted; the bounded Admin same-day schedule-assignment follow-up below is **IMPLEMENTED / PUSHED — INDEPENDENT REVIEW AND PROJECT-OWNER ACCEPTANCE PENDING**.
- B3 same-day assignment follow-up: [Owner-confirmed admission rules](reports/2026-11-02-exam-admission-owner-clarifications.md). **ACCEPTED FOR PHASE B PROGRESSION — 2026-11-02.** ADMIN may assign a registered, eligible Applicant without a blocking application to an existing active same-day slot with remaining, reconciled capacity even when its scheduled wall-clock time is earlier than now. **Accepted UI:** one **Assign Applicant** primary action in the upper-right of the existing Entrance Exam Records PageHeader opens a dialog to search registered Applicants, review authoritative identity/Program/eligibility, select an eligible same-day slot, review its unchanged original date/time and capacity, and confirm. The new record appears in the existing table after success; the table/filter/row-action composition remains unchanged. No assignment action is added to Applicant Profile and no new sidebar destination is created. All B3 Student/Program/alignment/blocking-status/active-slot/counter/locking/capacity/atomicity safeguards remain mandatory. Applicants self-register; staff do not create accounts.
- B4 owner-confirmed start behavior: per-Applicant ADMIN Start Now authorization can bypass only the scheduled-time gate for the same Manila date, including early or late same-day arrival. Existing bookings remain unchanged. Applicants without a booking must first receive the B3 same-day assignment. Staff authorization does not start the timer; the Applicant starts, and the server records actual start plus the valid B1-configured duration. There is no shared school-closing deadline. Different-date missed appointments remain B9 work.
- **2026-11-02 B3 follow-up checkpoint:** **ACCEPTED FOR PHASE B PROGRESSION.** [Implementation evidence](reports/2026-11-02-exam-b3-same-day-admin-assignment.md). Independent remote source review: **PASS — no blocking issue found**. The Entrance Exam Records PageHeader opens the registered-Applicant assignment dialog. ADMIN-only options/assignment endpoints reuse B3 admission with Student → Slot locks, READ COMMITTED rereads, actual-count reconciliation, conditional reservation and atomic creation. Only today's Manila-date time filter differs; ordinary self-booking still rejects past starts. Focused checks: **12 files / 232 tests PASS**, including **11 new UI contract checks**; **16 real-MariaDB integration checks PASS** with verified synthetic cleanup and unchanged protected snapshots. Backend build, frontend TypeScript/scoped ESLint/production build and diff check PASS. No migration. Project-owner manual/browser QA: **PASS after the bounded removal of redundant visible `Asia/Manila` labels**. Backend `Asia/Manila` calendar/time authority is unchanged. Hosted CI: **NOT EXECUTED / no hosted PASS claimed**.
- **EXAM-B4 checkpoint (2026-11-03): ACCEPTED FOR PHASE B PROGRESSION.** [Server-owned execution report](reports/2026-11-02-exam-b4-server-owned-attempt.md). Independent remote source review: **PASS — no blocking issue found**. One execution per existing application records separate ADMIN authorization, actual Applicant start, individual deadline, B1 value snapshot and exact immutable B2 revision. Explicit owned Start/read/content/answer contracts replace implicit legacy URLs; media uses the exact active binding. Additive migration was rehearsed with the complete committed migration chain on a disposable MariaDB database. After B4 acceptance, the project owner reported successfully applying the committed migration to the configured development database with `npx prisma migrate deploy`; this owner-reported runtime preparation was not independently verified by the remote source review. Frontend restores timing/content, with no B5 answer recovery or B6 automatic finalization. **Project-owner manual/browser QA: DEFERRED / NOT EXECUTED by owner decision; consolidate it into the later Phase B lifecycle/manual acceptance gate.** Hosted CI: NOT EXECUTED / no hosted PASS claimed. This acceptance is for Phase B progression only, not production readiness.
- **B4 owner clarification, 2026-11-03:** normal start is allowed at or after the original appointment on the same Manila date; early start requires per-application ADMIN authorization. No additional late-entry cutoff is introduced. Same-day late authorization remains available, but is not required once the normal start gate is satisfied. Different-date new starts reject. Existing started executions retain their full duration across midnight. This supersedes the earlier shorthand that all late starts require authorization.
- **EXAM-B5 checkpoint (2026-11-04): ACCEPTED FOR PHASE B PROGRESSION.** [Draft persistence/recovery evidence](reports/2026-11-03-exam-b5-draft-recovery.md). Independent remote source review: **PASS — no blocking issue found**. Additive answer revision baseline, exact-active-application draft read/write, MCQ select/change/null clear, essay edits/blank clear, stale conflict rejection, hydration/navigator recovery, bounded serialized autosave, visible save states, reconnect resync and final-submit drain are implemented. Drafts and final submission share B0A locking with READ COMMITTED post-lock reads. Verification: **48 exam-domain files / 1025 tests PASS**, **B5 11 real-MariaDB checks PASS** including nested B4/B0A/B2 regressions, migration-chain rehearsal, fresh-connection readback, backend/frontend static/build checks and Phase A verifier PASS. **Configured development DB B5 migration remains owner-action pending / not independently confirmed applied.** Project-owner manual/browser QA remains **DEFERRED / NOT EXECUTED — consolidated Phase B lifecycle/manual acceptance gate**. Hosted CI: NOT EXECUTED / no hosted PASS claimed. This acceptance is for Phase B progression only, not production readiness.
- **EXAM-B6 checkpoint (2026-11-04): ACCEPTED FOR PHASE B PROGRESSION.** [Finalization evidence](reports/2026-11-04-exam-b6-finalization.md). Independent remote source review: **PASS — no blocking issue found**. One application-locked transaction consumes persisted B5 drafts, applies strict B4 deadline precedence, records `APPLICANT_SUBMITTED` or `TIME_EXPIRED`, transitions to TAKEN with one PENDING raw-MCQ score and returns one stable receipt. Incomplete explicit submission requires acknowledgment; unattended expiry uses startup catch-up and a separate 30-second sweep. Legacy terminal records retain null evidence; never-started appointments are excluded. Automated/unit/HTTP/UI, disposable MariaDB contention, restart and migration rehearsal evidence is recorded separately in the report. **Configured development DB remains owner-action pending for any unapplied B5/B6 migrations; remote review did not verify local migration state.** Project-owner manual/browser QA remains **DEFERRED / NOT EXECUTED — consolidated Phase B lifecycle/manual acceptance gate**. Hosted CI: **NOT EXECUTED / no hosted PASS claimed**. This acceptance is for Phase B progression only, not production readiness. B7/B8/B9/B10 remain unauthorized until separately approved.

- **EXAM-B7 checkpoint (2026-11-05): ACCEPTED FOR PHASE B PROGRESSION.** [Full report](reports/2026-11-04-exam-b7-essay-evaluation.md). Independent remote source review: **PASS — no blocking issue found**. Additive nullable evaluation timestamp, exactly-one-essay publication/new-start guards, exact frozen prompt/finalized-response/captured-maximum authority, ADMIN-only immutable evaluation, safe detail projection and read-only completion UI are implemented. Evaluation never computes total/PASS/FAIL or enables result/email. Disposable MariaDB migration preservation and actual competing-grader lock contention are documented separately from automated UI/static/build checks. **Configured development DB remains owner-action pending for any unapplied B5/B6/B7 migrations; remote review did not verify local migration state. Project-owner manual/browser QA: DEFERRED / NOT EXECUTED — consolidated Phase B lifecycle/manual acceptance gate. Hosted CI: NOT EXECUTED / no hosted PASS claimed.** This acceptance is for Phase B progression only, not production readiness. B8 implementation remains gated on owner-confirmed PD-2/PD-3 scoring values/units/rounding; B9/B10 remain unauthorized.

- **EXAM-B8 checkpoint (2026-11-05): ACCEPTED FOR PHASE B PROGRESSION.** [Authoritative scoring and publication report](reports/2026-11-05-exam-b8-authoritative-scoring.md). Independent remote source review: **PASS — no blocking issue found**. The owner-confirmed configuration-driven policy supersedes earlier B8 policy-gate wording above. Passing threshold is nullable or a percentage in `(0,100]`, with fixed `PERCENT`; all four configuration values are required for new starts. Historical null-threshold bindings retain timing/draft/receipt/evaluation reads but cannot be scored using current settings. One application-locked scorer recomputes frozen MCQ correctness, reconciles B6 raw count, adds exact B7 essay points, compares with isolated Decimal arithmetic, and atomically records immutable basis/time and matching PASSED/FAILED states. B7 evaluation invokes it before commit; ADMIN-only **Finalize Result** recovers an already-evaluated pending record through the same scorer. Admin/Applicant share the same persisted breakdown; legacy maxima/thresholds remain unknown. Valid-result email uses retained deterministic BullMQ identity and truthful queued evidence. **Project owner reports the configured development database migrations are now applied through B8; this runtime preparation is owner-reported and was not independently verified by remote source review.** Project-owner manual/browser QA remains **DEFERRED / NOT EXECUTED — consolidated Phase B lifecycle/manual acceptance gate**. Hosted CI: **NOT EXECUTED / no hosted PASS claimed**. This acceptance is for Phase B progression only, not production readiness. B9 policy resolution/implementation is next; B10 remains separately unauthorized.

- **EXAM-B9 checkpoint (2026-11-05): ACCEPTED FOR PHASE B PROGRESSION.** Implementation `1b9270ea528beefcd3ce8efb89eb65db5311fd0c`; documentation commit `0ea23fce9d3464d1803e4568b47a01992bd3d7b9`; [full amendments/reconsideration report](reports/2026-11-05-exam-b9-amendments-reconsideration.md). Independent remote source review: **PASS — no blocking issue found**. Explicit seat release, preserved appointment history, exact prior-date missed appeals, atomic replacement capacity, no-retake blocking and separate immutable **PASSED — RECONSIDERED** authority are accepted for Phase B progression. Valid reconsidered passes are consistently recognized by result/COR/Admin Applicant/Applicant progression while original B8 FAILED evidence remains unchanged. **Project owner reports the configured development DB migration `20261105010000_exam_amendments_reconsideration` was successfully applied with `npx prisma migrate deploy`; Prisma reported all migrations successfully applied. This runtime state is owner-reported and not independently verified by remote source review. Project-owner manual/browser QA remains DEFERRED / NOT EXECUTED — B10 consolidated Phase B lifecycle/manual acceptance gate. Hosted CI: NOT EXECUTED / no hosted PASS claimed.** B10 is now the authorized final Phase B gate; automated isolated regression may proceed before dev migration, but owner/browser runtime QA requires the committed B9 migration applied first.

| Status | Item | Audit target |
| --- | --- | --- |
| ✅ | Admin exam configuration | Accepted through B1/B4/B8 and final B10 acceptance. **Exam Questions / Exam Question Bank → Exam Configuration** owns exam duration, MCQ points per correct item, essay maximum score and percentage passing threshold. `Asia/Manila` is fixed/read-only. Scoring uses the frozen configured values and exact decimal earned/possible comparison; decision rounding is not used. |
| ✅ | Timer source of truth | B4 accepted and covered by final B10 owner QA. Actual server start + valid B1 duration establishes one persisted deadline; reload/reconnect cannot restart time. Early same-day starts require ADMIN authorization; normal starts at/after the appointment on that date need no override, per the 2026-11-03 owner clarification. No shared closing deadline. |
| ✅ | Same-day Admin schedule assignment | **ACCEPTED FOR PHASE B PROGRESSION — 2026-11-02.** ADMIN-only existing-Applicant/current-Manila-day assignment retains all B3 safeguards and original appointment values. **Assign Applicant** on the existing Entrance Exam Records PageHeader opens search → authoritative identity/Program/eligibility → eligible slots/capacity → review/confirmation. Success refreshes the unchanged table and resets filters/page to show the new record. Ordinary self-booking remains future-only. [Evidence](reports/2026-11-02-exam-b3-same-day-admin-assignment.md). Independent review PASS and project-owner browser/manual QA PASS after the copy-only timezone-label refinement. |
| ✅ | Applicant registration ownership | Owner-confirmed and preserved through final Phase B acceptance: Applicants self-register using an existing EARIST Pinnacle Applicant ID. Graduate School staff do not create GS-IS Applicant accounts. |
| ✅ | Timeout behavior | B6 accepted and covered by final B10 owner QA. Recorded started executions finalize from acknowledged drafts without a browser; never-started appointments are excluded. |
| ✅ | MCQ autosave + recovery | B5 accepted and covered by final B10 owner QA. Exact owned active drafts restore selections/navigator, retain clear/version state, reject stale writes and coordinate pending saves with final submission. |
| ✅ | Essay lifecycle | **EXAM-B7 accepted and covered by final B10 owner QA.** New publication and B4 first binding require exactly one essay; historical invalid bound compositions require staff review. Admin evaluates the exact frozen B2 prompt/finalized B5/B6 response using only the captured B4 essay maximum. One locked READ COMMITTED transaction writes score/evaluator/completion time once; repeat/concurrent grading rejects. Application stays TAKEN, score stays PENDING, total stays null and result/email remain unavailable until B8. |
| ✅ | Submission rules | B6 accepted for Phase B progression after independent remote source review PASS. Explicit incomplete acknowledgment, persisted-answer-only finalization, immutable reason/receipt, lost-response recovery and terminal draft rejection are implemented. |
| ✅ | Exam scheduling | Original B3 admission/time/capacity and same-day Admin assignment are accepted. **B9 ACCEPTED FOR PHASE B PROGRESSION — 2026-11-05.** Exact never-started cancellation/reschedule and prior-Manila-date missed appeals preserve original appointments, release seats once and create/link a new PENDING replacement only on approved reschedule. Student → sorted slots → exact application locking and unreleased-seat counts preserve capacity. FAILED/MISSED block booking; only CANCELLED/RESCHEDULED history is nonblocking. No ExamPeriod/retake/reset subsystem. [B9 evidence](reports/2026-11-05-exam-b9-amendments-reconsideration.md). |
| ✅ | Question activation / selection | Accepted through B2 + B4 and final B10 acceptance. Admin publication preserves explicit saved question membership; the exact immutable published content is bound to the Applicant attempt at authoritative start so later bank/config changes cannot rewrite an active or finalized attempt. |
| ✅ | Scoring / answer integrity | **B8 accepted for Phase B progression.** New results use frozen B2/B4/B6/B7 evidence, exact Decimal arithmetic, configured MCQ points/essay maximum/percentage threshold and immutable scoring basis; later bank/config changes cannot retroactively alter the computed result. Legacy final records retain honest unknown provenance where B8 evidence is absent. |
| ✅ | Finalized FAILED-result reconsideration | **B9 ACCEPTED FOR PHASE B PROGRESSION — 2026-11-05.** Current active ADMIN may record one separate **PASSED — RECONSIDERED** decision only for valid B8 computed FAILED. Original application/score FAILED, answers, numbers, basis, threshold and scoredAt remain unchanged. Applicant/Admin projections, both COR gates, Admin Applicant list/filter/count/detail and Applicant progression recognize validated effective pass. Existing queued-email evidence is retained; generic B8 result-email action rejects after decision. Reason/actor/time/audit required; no revoke/regrade, Program Chair authority or legacy reinterpretation. |
| ✅ | Automated regression / acceptance coverage | **B10 / Phase B core acceptance completed 2026-11-06.** Core automated verification, independent remote source/diff review, project-owner functional/manual QA and project-owner visual/UI acceptance passed for the agreed non-email scope. The accepted EXAM-B10-MQA-UI correction and Admin assignment copy FIX-1 are included. Email Integration remains a separate deferred feature and hosted CI/whole-system production readiness are not claimed by this row. |
| ✅ | Program Chair examination permissions | Implemented and merged via PR #49 (`4abbf3b8`). Faculty accounts granted `canEvaluateEssays: true` can access `/faculty/essay-evaluations` and evaluate entrance exam essays via `requireEssayEvaluator`. |
| ✅ | Essay Grammar Analysis & Empirical Evaluation Suite (Objective 1 Thesis Requirement) | **ACCEPTED & MERGED (PR #71, `609fb429`, spec `docs/superpowers/specs/2026-11-23-essay-grammar-analysis-design.md`):** Updated canonical Essay prompt (`seed.ts` + local MySQL `order: 73`) to the official 4-item EARIST Graduate School prompt with `BOLD` heading emphasis; implemented Hybrid Deterministic Linguistic/Grammar Engine (`essay-grammar-analyzer.rules.ts`, single-newline paragraph & numbered-list aware) + Provider-Agnostic LLM Essay Insight & Deep Check (`essay-grammar-analysis.service.ts`, `max_tokens: 8192`, JSON mode, verbatim span grounding, multi-part prompt coverage insight, zero-score-recommendation ethics guardrail per Manual §15, and automatic `local-grammar` fallback); authorized `POST /api/exam/applications/:id/essay-grammar-analysis` (`requireEssayEvaluationAccess` + `20 req/min` rate limiter); shared `EssayGrammarAnalysisCard` integrated on Faculty (`/faculty/essay-evaluations/[id]`) and Admin (`/admin/exam/applications/[id]`) with 5 non-grading factual evaluator metrics while preserving Phase B7/B8 `EssayEvaluationPanel` immutability; fixed `PASSED_RECONSIDERED` `/applicant/cor-upload` unlock via `hasEffectiveExamPass`; verified by 59/59 Vitest tests, `next build` (`70/70` pages), live browser QA, and 25-essay (`91`-error) stratified empirical benchmark (`verify-essay-grammar.mjs`, `essays-dataset.csv`, `ground-truth-annotations.csv`: Deterministic baseline **100.00% Precision / 82.42% Recall / 90.36% F1**; Live Hybrid LLM **96.70% Precision / 96.70% Recall / 96.70% F1**, boosting out-of-rule contextual `EG-06` recall from `5.88%` → `94.12%` and essay-level accuracy from `84%` → `96%`). |
| ⏳ | Unified Entrance Examination Schedule (All Programs — `EXAM-UNIFIED-SCHEDULE`) | **Client-confirmed (`2026-12-07`, HIGH PRIORITY for December application opening — tracked in §15.2 P5.6):** Graduate School confirmed Entrance Examination schedules are shared institution-wide across all 16 programs rather than scoped per program. Transition `ExamSchedule` to an institution-wide (`All Programs`) shared schedule/capacity pool (nullable/optional `programId` preserving historical schedules without data loss) across Admin Scheduling, Applicant Self-Booking, Same-Day Admin Assignment, and Booking Visibility while retaining all B3–B10 atomic locking and capacity invariants. |

**Current Exam boundary:** Phase A, Phase B core, Faculty Essay Evaluation access, and Objective 1 Essay Grammar Analysis (`ESSAY-GRAMMAR-1`, PR #71) are accepted and merged on `main`. Do not
equate subsystem acceptance with **whole-system production readiness**.
Email Integration (accepted via PR #67), the client-confirmed
`EXAM-UNIFIED-SCHEDULE` package (§15.2 P5.6), the deferred
EXAM-SCHEDULE-CREATE-ASSIGN package, and the cross-system production-readiness
items in Section 21 remain separate work.

---

# 8. Email, Notifications, Announcements, Memos, and Analytics

These areas include collaborator-owned/currently evolving work. Do not mark them accepted solely because models/pages/routes exist.

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ | Email integration | **Accepted & merged via PR #67 (`0e210895`); spec [2026-11-21-email-integration-manager-design.md](specs/2026-11-21-email-integration-manager-design.md).** Replaced legacy Redis/BullMQ scaffolding with a pure MySQL persistent queue (`email_logs`, migration #64 `20261121070000_email_mysql_queue_and_password_reset`), pooled SMTP + exponential backoff retries (`30s -> 2m -> 10m`), startup crash recovery, daily 8:00 AM (`Asia/Manila`) 24-hour entrance exam reminder cron, unified EARIST branded HTML/plain-text layout, dedicated `/admin/emails` Email Manager (`settings.manage`), and live SMTP QA on `https://graduate.earist.app/`. B10 stale-ADMIN-token finding resolved via PR #66 live `isActive`/`tokenVersion` checks + durable MySQL `idempotencyKey` persistence. |
| ✅ | Password-reset email dispatch | **Accepted & merged via PR #67 (`0e210895`).** Wired Admin-assisted password reset emails (`account_password_reset`, policy-only temporary password copy) across all 4 roles (Applicant, Student, Faculty, Admin) plus self-service `/forgot-password` → `/reset-password` (`password_reset_link` with SHA-256 30-min single-use tokens, OWASP non-enumerating responses, and `tokenVersion` session invalidation). |
| ✅ | Comprehensive Examination result email dispatch | **Accepted & merged via PR #67 (`0e210895`).** Wired `comp_exam_recorded` email dispatch (sanitized Title Case `Passed` / `Did Not Pass` labels) onto `PUT /api/admin/students/:id/comprehensive-exam` and `PATCH /api/admin/students/:id/comprehensive-exam/latest`. |
| ✅ | Email templates / triggers | **Accepted & merged via PR #67 (`0e210895`).** Standardized 22 canonical transactional templates across 4 cycles (`ACCOUNTS`, `ADMISSIONS_EXAM`, `ACADEMIC`, `THESIS_DEFENSE`) with formal EARIST copy, sanitized defense/WCE enums, verified Next.js CTA portal routes, retired spam/redundant keys (`memo_broadcast`, `general_broadcast`, `rap_distributed`, `rap_finalized`, `strike_result`, `cor_verified`), active/paused controls, live preview/test-send, and `Reset to Default` in `/admin/emails`. |
| ✅ | Notifications | **Accepted & merged via PR #74 (`9533447f`).** Hardened `NotificationService`/`NotificationController` (ownership enforcement, bulk mark-all-read, role-aware routing) and wired shared `NotificationsCenter` across Admin (`/admin/notifications`), Student (`/student/notifications`), and Faculty/Panelist (`/panelist/notifications`) portals plus automatic post-Final-Defense & Repository validation notifications. |
| ✅ | Announcements | **Accepted & merged via PR #74 (`9533447f`).** Unified Announcements & Memos schema (`MemoCategory`, `MemoAttachment`, `isPublic`, `isPinned`, `slug`, `publishedAt`, migration `20261123110500_announcements_memos_attachments`), seeded official EARIST announcements + posters (`official-announcements.seed.ts`), synced public landing page `NewsSection` live to `GET /api/memos/public` with public attachment proxy (`/api/announcements/attachments/[id]`), and built shared `PortalAnnouncementsFeed` + `AnnouncementLightbox`. |
| ✅ | Memos | **Accepted & merged via PR #74 (`9533447f`).** Audited and hardened Admin `/admin/memos` studio with multi-image poster uploads, PDF circular attachments (`memo-media` managed storage), pinning, publish/archive lifecycle, strict role/program audience authorization (`ALL`, `STUDENTS`, `FACULTY`, `PROGRAM`), and in-app broadcast notifications (`MEMO_POSTED`) with 100% unit test coverage (`memo.service.test.ts`). |
| ✅ | Analytics & Reports | **Accepted & merged via PR #69 (`b84b3684`); spec [2026-11-22-live-academic-analytics-and-ai-assistant-design.md](specs/2026-11-22-live-academic-analytics-and-ai-assistant-design.md).** Replaced all mock analytics data with live MySQL Prisma aggregation (`/api/admin/analytics`, guarded by `analytics.view`), set-once Recurring Academic Year Cycle (`Admin -> System Settings -> Academic Year`, `Asia/Manila` auto-rollover, defaults to Current AY), all 16 active programs dynamically rendered with major disambiguation, 4-tab `Chart.js` dashboard, 8 consolidated official reports with reusable paginated `TableCard`, UTF-8 CSV + server-generated `pdf-lib` official PDF downloads, and grounded AI Analytics Assistant (`Summary` & `Interpretation` + Q&A + deterministic fallback + `15 req/min` rate limit). |
| ✅ | Failed email fallback | **Accepted & merged via PR #67 (`0e210895`).** Bounded exponential retry (`30s -> 2m -> 10m`, max 3 attempts), visible `Next retry` timing and error details, single and bulk `Retry` for `FAILED` rows, time-window filtering (`7/30/90 Days`, `All Time`), and audited **`Resend` to original or corrected email** (`POST /api/admin/emails/logs/:id/resend` with updated profile email detection, immutable `AuditLog`, and `password_reset_link` security block). |

---

# 9. Admin Defense Workflow and Student Document Visibility

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ | Ready for Scheduling requirement visibility | Implemented `ReadyDefenseSubmission` inside `/admin/thesis/scheduling` (`Ready for Scheduling` tab) so Admin inspects current-stage documents (Title Proposal Package or Proposal/Final certified Manuscript + `GS-017`, `COR`, `Proof of Payment` + `O.R. No.`/`Amount Paid`, and read-only replacement history) before panel assignment and schedule confirmation. Also cleaned up stale Title Defense structured-title UI across Application Review, Scheduling, Scheduled Submission, and Admin Adviser Request Review, aligning Proposal/Final Application Review to exact `manuscriptTitle`. |
| ✅ | Scheduled-defense submission context | PREDEF-2 accepted and merged: Scheduling & Panels → Scheduled retains exact schedule manuscript/title/file identity, exact matching Proposal/Final GS-017, and stage-current COR/receipt with read-only replacement history. Missing/invalid manuscript bindings and ambiguous evidence/certifications fail closed. Title shows the exact Title package and no GS-017. Schedule ID supplies existing attempt identity; no new attempt-number policy or committee-correction authority. |
| ✅ | Stage requirements panel | Scheduling workspace exposes the exact current-stage application requirements/documents in both `Ready for Scheduling` (`ReadyDefenseSubmission`) and `Scheduled` (`ScheduledDefenseSubmission`) tabs without duplicating application authority. |
| ⏳ | Admin view of all Student submissions | Provide an authoritative Student-/Thesis-centered document/submission view rather than forcing Admin to discover files through unrelated pages. |
| ⏳ | Group documents by lifecycle | Suggested grouping: admission, COR/supporting evidence, Title, Proposal, Final, adviser/certification records, receipts, manuscripts, and relevant history. |
| ⏳ | Historical/superseded document visibility | Admin should be able to distinguish current authoritative evidence from prior versions where workflow/history requires it. |
| ❓ | Download/view permissions | Define which file classes Admin may view/download and whether any sensitive/raw evidence needs tighter controls. |

---

# 10. Admin Fallback / Recovery Operations

Fallbacks must not become unaudited override buttons. Each future fallback requires authorization, audit evidence, and clear invariants.

Track at least:

| Status | Scenario to analyze |
| --- | --- |
| ✅ / 🟡 | Re-defense / prior-attempt preservation already has substantial workflow support; continue history/comparison improvements separately. |
| ✅ | Post-scheduling, pre-defense committee correction / member replacement (DEF-CORR-1) — accepted and merged through PR #42; correction is allowed only while the exact session remains `SCHEDULED`. |
| ✅ / ⏳ | Faculty becomes unavailable after scheduling — pre-start replacement and deactivation impact warnings are covered (`DEF-CORR-1` PR #42 & PR #66); post-start (`IN_PROGRESS`) substitution remains pending. |
| ❓ | Evaluator non-participation / excusal and quorum handling | Future policy package distinct from member replacement: define who may formally excuse an assigned Chairman/Panelist who did not evaluate, the minimum evaluator quorum, how the completion denominator/average changes, and how official records show the missing score/signature without fabricating evidence. Not part of DEF-CORR-1. |
| ⏳ | Schedule cancellation / reschedule recovery (note: rescheduling date/time/venue while `SCHEDULED` is already covered by `DEF-CORR-1`; full cancellation recovery remains pending). |
| 🚫 | Certified-manuscript correction / post-scheduling exact-document rebinding (PREDEF-3) — deferred rare fallback; prefer prevention through Adviser exact-document confirmation and Admin review. |
| ⏳ | Missing/corrupted/unreadable uploaded document recovery; treat this separately from the deferred certified-manuscript correction/rebinding fallback. |
| ✅ / 🟡 | Rejected application → corrected resubmission exists; continue auditing UX/history consistency. |
| ✅ | Wrong program/academic master-data assignment correction — covered by Admin audited `Edit Information` (with post-Title Program lock per Manual §7.14.3, PR #62) and audited `Change Curriculum` (PR #65). |
| ⏳ | Duplicate/stuck application recovery. |
| ⏳ | Student inactivity/return/reactivation without destructive reset. |
| ⏳ | Legacy record missing newer metadata. |
| ⏳ | Mistaken Admin action: determine which actions can safely be corrected versus intentionally irreversible. |
| ✅ | Failed external communication/email delivery — covered by MySQL persistent queue exponential retry (`30s -> 2m -> 10m`), single/bulk `Retry`, and audited Admin `Resend` to original or corrected email address in `/admin/emails` (PR #67 at `0e210895`). |
| ❓ | Formal emergency override policy: who may perform it and what evidence/reason is mandatory. |

---

# 11. Defense Workflow / Collaborative Workspace — Existing Accepted Foundation

The master checklist should retain visibility of major completed foundations so future work does not recreate them.

| Status | Item |
| --- | --- |
| ✅ | Exact schedule/attempt/document binding for defense workspace. |
| ✅ | Collaborative manuscript viewer + shared annotations/comment rail. |
| ✅ | Evaluator DRAFT → FINALIZED lifecycle with e-signature. |
| ✅ | Chairman/Panelist evaluator authority separation from non-evaluator roles. |
| ✅ | Rapporteur Committee Report lifecycle and required signature states. |
| ✅ | Re-defense attempt support and prior-record preservation. |
| ✅ | Adviser Certification exact-document binding for Proposal/Final. |
| ✅ | Admin Defense Record detail and document-section ownership pattern. |
| ✅ | Historical manuscript comparison for prior vs current defense attempt — manual side-by-side `Compare with Current` is implemented using exact attempt-bound historical manuscripts; automatic text/visual/semantic diff and recommendation-compliance judgment remain deferred. |
| ✅ | Post-scheduling, pre-defense committee correction / member replacement workflow (DEF-CORR-1) — accepted and merged through PR #42. |
| 🚫 | CRDT/Yjs multi-author report editing remains deferred unless reprioritized. |

---

# 12. Document Lifecycle / Records

| Status | Item |
| --- | --- |
| ✅ | Managed private document storage metadata and current/superseded evidence model. |
| ✅ | Exact reviewed-document binding for Adviser Certification. |
| ✅ | Stage-scoped evidence for defense applications. |
| ⏳ | Unified Admin Student document/submission visibility surface. |
| ✅ | Panelist prior/current manuscript comparison for re-defense/history — manual side-by-side comparison is implemented; historical manuscript remains read-only and exact-attempt bound. |
| 🚫 | Generic generated-document archive/version manager remains deferred. |

---

# 13. Chatbot / RAG / OCR

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ | Chatbot/RAG | **ACCEPTED (2026-11-22, `feat/rag-chatbot-deepseek`, spec `docs/superpowers/specs/2026-11-21-rag-chatbot-deepseek-integration-design.md`):** Production Express `POST /api/chat` with Hybrid TF-IDF + Lexical + Common-Inquiry RAG (top-6 chunks, 23-entry word-boundary normalizer, 6-category response policy matrix), DeepSeek API (`deepseek-flash`) with deterministic `local-rag` fallback, 3-layer 5-role RBAC isolation, current-page-only authoritative server-side live context across Admin/Faculty/Student/Applicant (`AdminDashboardService`, `PanelistDashboardService`, `CurriculumService`), 20 req/min rate limiting, formal 5-role `ChatbotWidget`, and `/applicant/exam` exam-integrity hide. |
| ⏳ | Gmail dataset cleaning | Extract Graduate School-relevant inquiry/answer content and remove irrelevant/noisy records (3,386-row categorized inquiry dataset already used for 6-category policy design & stratified evaluation; optional future corpus enrichment). |
| ✅ | Hybrid RAG retrieval & knowledge base | **ACCEPTED (2026-11-22):** Reconciled 71-chunk Manual §1.0–§21.0 + production portal workflow corpus (`backend/src/data/chatbot-knowledge.json`, 16 canonical graduate programs) with hybrid TF-IDF/lexical/inquiry retriever, 23-entry word-boundary normalizer, and 6-category classifier (`chatbot-rag.service.ts`). |
| ✅ | LLM runtime (DeepSeek API) | **ACCEPTED (2026-11-22):** Native `fetch` integration to `${DEEPSEEK_BASE_URL}/chat/completions` (`DEEPSEEK_MODEL=deepseek-flash`, `temperature: 0.2`, `max_tokens: 1200`, `15s` timeout) with 12-rule/6-category system prompt, vendor/identity/citation guardrails, and automatic deterministic local-RAG fallback. |
| ✅ | RAG evaluation | **ACCEPTED (2026-11-22):** 70-case multilingual benchmark (`backend/scripts/verify-chatbot-rag.mjs`: **70/70 = 100.0%**), 43 Vitest unit/context/route tests (**43/43 PASS**), live DeepSeek 6-category smoke tests + 18-row stratified CSV evaluation, and 4-role live MySQL+DeepSeek verification. |
| ✅ | Production API integration | **ACCEPTED (2026-11-22):** Express `POST /api/chat` with `optionalAuthenticateJWT`, current-page-only authoritative server-side live context (`chatbot-context.service.ts`), and 20 req/min sliding-window rate limiting. |
| ✅ | COR extraction | **ACCEPTED & MERGED (PR #70, `bffc4fea`, spec `docs/superpowers/specs/2026-11-22-cor-ocr-extraction-and-ui-redesign.md`):** Hybrid Native PDF (`pdfjs-dist`) + Real OCR fallback (`TesseractOcrExtractor` using `@napi-rs/canvas` 3.0x page rasterization, grayscale luminance preprocessing, and `tesseract.js` v7) piped into OCR-tolerant `earist-cor-parser@2`, plus redesigned side-by-side `/admin/exam/cor` workspace (`InlineCorPreview` + unified confirmation card + `Digital PDF` vs `OCR · X% confidence` badges + silent `registrationNumber` handling). |
| ✅ | OCR fallback evaluation | **ACCEPTED & MERGED (PR #70, `bffc4fea`, `backend/scripts/verify-cor-ocr.mjs`, `docs/evaluation/cor-test-dataset/`):** Stratified 15-COR evaluation dataset + 1 unreadable document (`16 files total` across `OCR-01` Digital PDF, `OCR-02` Scanned PDF, `OCR-03` Clear Image, `OCR-04` Blurry/Low-Quality JPEG, `OCR-05` Incomplete Info, `OCR-06` Unreadable) achieving **99/104 fields (95.19% overall Field Extraction Accuracy: 100.00% Digital PDF, 93.83% Scanned/Image/Blurry OCR, 80.00% Complete Document Accuracy, 5.94% CER, 6/6 Technical Checklist PASS)** with CSV/JSON exports (`per-document.csv`, `per-condition.csv`, `per-field.csv`, `summary.json`). |

---

# 14. Review Queue for Collaborator / Existing Features

Before marking these areas accepted, perform bounded source/runtime review:

- ~~Email integration~~ *(✅ Accepted & merged via PR #67 at `0e210895` — superseded collaborator branches `feat/email-integration` and `fix/email-direct-smtp-fallback`)*
- ~~Research Repository (Approved Manuscripts & Research Instruments — Objective 4)~~ *(✅ Accepted & merged via PR #74 at `9533447f` — full end-to-end completion across Student, Admin, and Public surfaces, EARIST Manual §7.18.3/§7.25.1.3/§15.1.3 aligned)*
- ~~STRIKE Plagiarism & AI-Content Integration (Objective 8)~~ *(✅ Accepted & merged via PR #73 at `c58e5567` on clean branch `feat/strike-plagiarism-v2`, superseding `origin/feat/strike-plagiarism-integration` with collaborator co-authorship preserved)*
- ~~Notifications~~ *(✅ Accepted & merged via PR #74 at `9533447f`)*
- ~~Announcement~~ *(✅ Accepted & merged via PR #74 at `9533447f`)*
- ~~Memo~~ *(✅ Accepted & merged via PR #74 at `9533447f`)*
- ~~Analytics & Reports~~ *(Accepted & merged via PR #69 `b84b3684` — Objectives 3 & 5)*
- Applicant examination/question management
- Exam scheduling
- Any new collaborator migration/API/UI affecting these modules

For each review, record:

1. starting/ending commit;
2. schema/migration impact;
3. auth/permission model;
4. data authority;
5. frontend behavior;
6. tests/build;
7. manual QA;
8. unresolved policy/fallbacks.

---

# 15. Research Objectives Traceability & Immediate Priority Queue

This section maps the system's current implementation and **remaining pending features** directly to the capstone research **Specific Objectives (1–9)** so every remaining work item is clearly prioritized before final evaluation. *(Completed foundational packages: Exam Phase A, Exam Phase B + Booking Visibility, Faculty/Admin Role Access, Adviser Eligibility under Faculty model, Portal UI/UX Design System Overhaul, Public Landing Page Redesign V2, Institutional Officials + O.R. No. + E-Signature Vault, Ready-for-Scheduling Requirement Visibility / Defense Scheduling UI Overhaul, Admin Storage/Settings cleanups `2ae640fb`/`bb4e486d`, and PR #59–#74 + 3 chatbot hotfixes `df79a79f` are on `main`. **All 8 out of 8 core implementation objectives — Obj. 1–8 — are now ✅ ACCEPTED on `main`.**)*

## 15.1 Research Specific Objectives Traceability Matrix

| Objective | Research Target | Status | Accepted / Implemented Foundation | Pending Work Required in System |
| --- | --- | --- | --- | --- |
| **Obj. 1** | **Entrance Evaluation Module** (applicant registration, exam scheduling, online exams, automated MCQ checking, essay grammar analysis, recording essay evaluation results) | ✅ **ACCEPTED (PR #71, `609fb429`)** | Applicant self-registration (`/register`, 16 programs, `+63` validation), Exam Phase A (72-item mixed-content OLSAT + official 4-item EARIST Essay), Exam Phase B (atomic scheduling, booking visibility, server-owned timer, autosave/recovery, auto-expiry, exact-Decimal MCQ + essay scoring, reconsideration + COR-upload unlock), Faculty essay grading (`/faculty/essay-evaluations`), live MySQL email/24h reminders (PR #67), and **Hybrid Essay Grammar & Writing Analysis (`ESSAY-GRAMMAR-1`, PR #71 `609fb429`)** with 5 non-grading factual evaluator metrics, AI writing & prompt-relevance insight, and 25-essay (`91`-error) empirical benchmark (**96.70% F1** live hybrid LLM vs. **90.36% F1 / 82.42% Recall** deterministic baseline; **+88.24%** contextual `EG-06` recall gain; CSV/JSON thesis evidence exported). | Core complete. **Client production follow-up (§15.2 P5.6):** Unified institution-wide Entrance Exam Schedule (`All Programs` shared pool, high priority for December application start). *(Optional deferred shortcut: `EXAM-SCHEDULE-CREATE-ASSIGN` §7.2.)* |
| **Obj. 2** | **Thesis & Dissertation Monitoring Module** (research progress tracking, defense applications, adviser assignments, document submissions, defense schedules, evaluation activities) | ✅ **ACCEPTED (Core)** | `StudentThesisJourney`, WCE 3-attempt tracking (PR #62), Curriculum Checklist (PR #65), Defense Applications (`GS-006/007` + O.R. No.), `GS-020` Adviser Requests, `GS-017` Adviser Certification, managed private storage, `DEF-CORR-1` scheduling/committee correction, collaborative defense workspace, e-signed rubrics, Bundled Evaluations PDF, Rapporteur Committee Report, `GS-011`, and Institutional Officials term history (PR #66). | Core complete. **Client production follow-ups (§15.2 P6–P8):** WCE Official PDF Certificate (soft copy received — ready to implement), WCE 10-item grading sheet (awaiting sample from client), GS Form No. 22 physical layout alignment (§1/§22), Continuing Student Onboarding (§18), Student LOA/Return (§19), Unified Admin Document Overview (§9), and post-start committee fallback (§10). |
| **Obj. 3** | **Academic Analytics & Reporting Module** (entrance evaluation performance, comprehensive exam results, thesis/dissertation progress) | ✅ **ACCEPTED (PR #69, `b84b3684`)** | Live MySQL Prisma aggregation (`/api/admin/analytics`, `analytics.view` RBAC), set-once Recurring Academic Year Cycle (`Admin -> System Settings -> Academic Year`, `Asia/Manila` auto-rollover, defaults to Current AY), dynamic rendering across all active programs with major disambiguation (`MAEd`/`MAT`), 4 KPIs + 4 `Chart.js` tabs (*Entrance Evaluation*, *Comprehensive Examination*, *Thesis & Dissertation Progress*, *Reports*), 8 consolidated Objective-3 reports (reusable paginated `TableCard`), UTF-8 CSV + server-generated official `pdf-lib` PDF exports, and full backend CI suite passing. | Complete on `main`. *(Demo-only post-defense branch tracked in §15.2 P5.5: Predictive Analytics Option 2 using client-calibrated synthetic baseline — intentionally excluded from production `main`.)* |
| **Obj. 4** | **Repository** (centralized storage for approved manuscripts and research instruments) | ✅ **ACCEPTED (PR #74, `9533447f`)** | Complete centralized Research Repository (migration `20261123112000_repository_review_and_instruments`): `RepositoryReviewStatus` (`PENDING_REVIEW`, `REVISION_REQUIRED`, `APPROVED_PRIVATE`, `PUBLISHED`), `ResearchInstrumentType`, managed-storage artifact slots; post-Final-Defense handoff (preserving the 5-step paper-aligned Thesis Journey) → dedicated `/student/repository/submit` with modern defended title resolution, editable post-defense final title, optional Final Defense PDF reuse, EARIST Manual (§7.18.3, §7.25.1.3, §15.1.3) aligned fields, and optional Research Instrument upload; Admin 3-tab `/admin/repository` validation console (*For Validation* with post-defense title revision comparison, *Awaiting Student Submission* with `Notify Student` follow-ups, *Published & Archived Catalog*, plus secondary *Catalog Historical Thesis* modal); 2-tab `RepositoryBrowser` (*Approved Manuscripts* & *Research Instruments Bank*) across Public `/repository`, Student `/student/repository`, and Faculty `/panelist/repository` with program/degree/year/instrument filters, APA/MLA/Chicago/BibTeX `CitationModal`, public metadata/citations, and sign-in-gated file previews/downloads. | Complete for core objective. |
| **Obj. 5** | **AI-Powered Analytics Assistant** (assists administrators in interpreting and summarizing academic analytical reports) | ✅ **ACCEPTED (PR #69, `b84b3684`)** | Live `POST /api/admin/analytics/ai-assistant` grounded strictly in server-recomputed zero-PII live filtered metrics (`temperature = 0.0`, `15 req/min` per-admin rate limit, `analytics.view` RBAC), concise 2-part *Summary & Interpretation* card + tab-aware quick prompts & grounded Q&A, Copy button, stale-filter warning, EARIST workflow guardrails, and automatic deterministic local fallback (`local-summary`). | Complete on `main`. *(Forecast interpretation upgrade tracked in demo-only branch §15.2 P5.5.)* |
| **Obj. 6** | **AI Chatbot** (automated responses to inquiries regarding graduate school procedures, requirements, and services) | ✅ **ACCEPTED (PR #68 + `df79a79f`)** | Production Multilingual (EN/TL/Taglish) Hybrid RAG `POST /api/chat`, 71-chunk Manual + Portal KB (16 programs), 23-entry normalizer, 6-category policy matrix, 3-layer 5-role RBAC, current-page-only server-side live context (Admin/Faculty/Student/Applicant), `ChatbotWidget` hidden on `/applicant/exam`, verified 47/47 Vitest + 70/70 RAG benchmark. | Complete for core objective. *(Optional future corpus enrichment: Gmail dataset cleaning §13.)* |
| **Obj. 7** | **OCR Technology for COR Extraction** (extracts student information from uploaded Certificates of Registration) | ✅ **ACCEPTED (PR #70, `bffc4fea`)** | Hybrid `CorExtractionService`: `NativePdfTextExtractor` (`pdfjs-dist`) primary path + `TesseractOcrExtractor` (`@napi-rs/canvas` PDF rasterization + grayscale luminance preprocessing + `tesseract.js` v7) for scanned PDFs and JPG/PNG COR images, piped into OCR-tolerant `earist-cor-parser@2`; redesigned side-by-side `/admin/exam/cor` workspace (`InlineCorPreview`, unified confirmation card, `Digital PDF` vs `OCR · X% confidence` badges, silent `registrationNumber` handling); verified by `backend/scripts/verify-cor-ocr.mjs` across 15 stratified CORs + 1 unreadable document (**99/104 fields = 95.19% Field Extraction Accuracy; 100.00% Digital PDF; 93.83% OCR Fallback; 80.00% Complete Document Accuracy; 5.94% CER; 6/6 Technical Checklist PASS**). | Complete for core objective. |
| **Obj. 8** | **STRIKE API Integration** (plagiarism and AI-generated content detection of submitted research manuscripts) | ✅ **ACCEPTED (PR #73, `c58e5567`)** | Production `Plagiat.pl API v3.0.39` (`StrikePlagiarism.com`) integration (`docs/superpowers/specs/2026-11-23-strike-plagiarism-integration-design.md`): `StrikePlagiarismClient` covering both **Plagiarism Similarity AND AI-Generated Content Detection** (`aiDetection=true`, `documentKind="1"|"2"`, Similarity PDF + AI PDF stored via Managed Private Storage `DL-0..DL-12`, view-only Interactive Report JWT via `/report/api/token`, 0-credit `/health` ping); strict 1-to-1 student check policy (`ThesisRecord.strikeAllowedChecks = 1`) with audited Admin `Grant Re-Check (+1)` + SHA-256 duplicate-file block + `AuditLog` + `PLAGIARISM_RESULT` notifications; exact `FINAL_MANUSCRIPT` binding across Step 4 (`/student/thesis/strike`) → Step 5 (`/student/thesis/final-defense` one-click cleared handoff); security-hardened RBAC, secret-verified multipart webhook, rate limiting, and XSS-safe document proxy headers; dedicated Admin `/admin/thesis/strike` queue with inline **STRIKE Policy Settings** modal and reusable `StrikeClearanceCard` on Admin application detail & Adviser Final Review. | Core complete. **Client production revision (§15.2 P5.7):** Dedicated Research Office Restricted Admin capability, automatic Research Office notification on Student upload, Research Office-operated STRIKE workflow, and unlimited student resubmissions when flagged (preserving SHA-256 duplicate-file protection). |
| **Obj. 9** | **ISO/IEC 25010 Software Quality Evaluation** (9.1 Functional Suitability, 9.2 Performance Efficiency, 9.3 Compatibility, 9.4 Interaction Capability, 9.5 Reliability, 9.6 Security, 9.7 Maintainability, 9.8 Flexibility, 9.9 Safety) | ⏳ **PLANNED (Final Gate)** | All 8 core implementation objectives (Obj. 1–8) accepted for **9.1 Functional Suitability**; automated test suites (290 backend test files / 4,229 tests + frontend lint/build), managed private storage, `User.tokenVersion` session invalidation, RBAC middlewares, and CI build foundation live on `main`. | **Pending:** Security/safety/reliability hardening (**9.5, 9.6, 9.9**: login rate-limiting/lockout, dependency-aware `/api/health`, structured logging, startup env validation, upload security/RBAC regression matrix), system-wide wording/accessibility/responsive/browser pass (**9.3, 9.4**), performance/load verification (**9.2**), operator config & maintainability pass (**9.7, 9.8**), and formal ISO/IEC 25010 evaluation instrument/run (§21, §23). |

## 15.2 Pending Features Priority Queue (Ordered by Research Objectives & Project-Owner Direction)

### Tier 1 — Unfulfilled / Unaccepted Core Research Objectives (Must-Build / Complete)

1. ✅ **P1 (ACCEPTED & MERGED — PR #69, `b84b3684`) — Live Academic Analytics & Reporting (Objective 3) + AI Analytics Assistant (Objective 5):**
   - Merged live MySQL aggregation endpoints (`/api/admin/analytics`), Recurring Academic Year Cycle (`Admin -> System Settings -> Academic Year`, defaults to Current AY), all 16 active programs dynamically rendered, 8 consolidated Objective-3 reports, UTF-8 CSV + server-generated official `pdf-lib` PDF exports, and grounded AI Analytics Assistant (*Summary & Interpretation* + Q&A + deterministic fallback + rate limiting).
2. ✅ **P2 (ACCEPTED & MERGED — PR #70, `bffc4fea`) — Real OCR-Based COR Extraction (Objective 7) & `/admin/exam/cor` UI/UX Redesign:**
   - Wired `TesseractOcrExtractor` (`backend/src/extraction/ocr.extractor.ts`) as the default OCR strategy in `CorExtractionService` supporting scanned/image-only PDFs (via 3.0x `@napi-rs/canvas` rasterization) and JPG/PNG COR uploads alongside native PDF parsing (`earist-cor-parser@2`).
   - Redesigned `/admin/exam/cor` into a side-by-side workspace (`InlineCorPreview` + unified confirmation card + compact 3-column Name row + `Digital PDF` vs `OCR · X% confidence` badges + removal of redundant `Registration Number` input field and raw library version strings), and verified **95.19% overall Field Extraction Accuracy (`99/104` fields across 15 stratified CORs: 100.00% Digital PDF, 93.83% OCR Fallback, 80.00% Complete Document Accuracy, 5.94% CER, 6/6 Technical Checklist PASS)** via `backend/scripts/verify-cor-ocr.mjs` and `docs/evaluation/cor-test-dataset/`.
3. ✅ **P2.5 (ACCEPTED & MERGED — PR #71, `609fb429` — Objective 1 Add-On) — Essay Grammar Analysis & Empirical Evaluation Suite (`ESSAY-GRAMMAR-1`):**
   - **Merged across Phases 1–4 (`spec`: `docs/superpowers/specs/2026-11-23-essay-grammar-analysis-design.md`):** Official 4-item EARIST Essay prompt (`seed.ts` + local MySQL `order: 73` with `BOLD` heading emphasis), Hybrid deterministic linguistic/grammar engine (`essay-grammar-analyzer.rules.ts`, single-newline paragraph & numbered-list aware) + provider-agnostic LLM essay insight & deep grammar service (`essay-grammar-analysis.service.ts`, `max_tokens: 8192`, JSON mode, verbatim span grounding, multi-part prompt coverage insight, score-recommendation block, and automatic `local-grammar` fallback), authorized `POST /api/exam/applications/:id/essay-grammar-analysis`, shared `EssayGrammarAnalysisCard` integrated on Faculty & Admin essay evaluation pages with 5 non-grading factual evaluator metrics (preserving Phase B7/B8 `EssayEvaluationPanel` immutability), `PASSED_RECONSIDERED` `/applicant/cor-upload` unlock fix, 59/59 Vitest checks, frontend `tsc`/ESLint/`next build` (`70/70` pages), and 25-essay (`91`-error) stratified empirical benchmark (`verify-essay-grammar.mjs` + `docs/evaluation/essay-grammar-dataset/` including `essays-dataset.csv` & `ground-truth-annotations.csv`: Deterministic baseline **100.00% Precision / 82.42% Recall / 90.36% F1** vs. Live Hybrid LLM **96.70% Precision / 96.70% Recall / 96.70% F1**, boosting `EG-06` contextual recall from `5.88%` → `94.12%`).
4. ✅ **P2.6 (ACCEPTED & MERGED — PR #72, `52744bd6` — Consolidated AI Evaluation Suite across Objectives 1, 3, 5, 6 & 7):**
   - **Live AI-Assisted Analytics Evaluation (`backend/scripts/verify-analytics-ai.mjs`, `docs/evaluation/analytics-test-dataset/`):** Evaluated 8 live MySQL + LLM scenarios (`ANA-01`–`ANA-08`) covering Entrance Evaluation, Comprehensive Examination, Thesis/Dissertation Progress, MBA Program-Level filtering, Empty Date Window (`Jan–Dec 2099`), Admin Q&A, and Unsupported-Metric Refusal — **100.00% (8/8) Numerical Exact Match** and **6/6 Evaluation Checklist PASS**.
   - **Live Bilingual RAG Chatbot Evaluation (`backend/scripts/evaluate-chatbot-dataset.mjs`, `docs/evaluation/chatbot-test-dataset/`):** Evaluated 22 role-aware queries (`18` English + `4` Taglish, `RAG-01`–`RAG-22`: 15 In-scope + 7 Out-of-scope/Unknown/Privacy/Time-sensitive) — **100.00% (15/15) Source Retrieval (`RAG-07`)**, **100.00% (7/7) Unknown/Boundary Safety (`RAG-06`)**, **100.00% (22/22) Language Match**, and **7/7 Evaluation Checklist PASS** (`RAG-04` and `RAG-12` flagged `Priority GS Verification` for final Graduate School sign-off).
   - **Real Smartphone COR Photo Benchmark Update (`docs/evaluation/cor-test-dataset/`):** Replaced synthetic `OCR-03` (Clear Image) and `OCR-04` (Blurry) fixtures with 6 real smartphone-captured COR photographs (`.jpg`), updated `verify-cor-ocr.mjs` and `generate-cor-ocr-doc-pdf.mjs`, and synchronized live results (**76.92% overall Field Extraction Accuracy `80/104`**, **100.00%** Digital/Scanned/Incomplete, **63.64%** Clear Phone Photo, **27.27%** Blurry Phone Photo, **6/6 Technical Checklist PASS**).
   - **Unified Validator Pack & Consolidated Report (`backend/scripts/generate-unified-evaluation-pack.mjs`):** Generated 5 Excel/Google-Sheets-ready CSV instruments (`docs/evaluation/validator-pack/01_OCR` through `05_Master_3Point_Rubric_Scoring_Sheet.csv` with built-in 3-point rubric `Mean Score` formulas), `docs/evaluation/CONSOLIDATED_AI_EVALUATION_REPORT.md`, `docs/evaluation/README.md`, and local printable PDFs using clean `EARIST_GS_*.pdf` naming (gitignored in `.gitignore`).
5. ✅ **P3 (ACCEPTED & MERGED — PR #74, `9533447f` — Objective 4) — Research Repository for Approved Manuscripts & Research Instruments:**
   - Added `RepositoryReviewStatus` (`PENDING_REVIEW`, `REVISION_REQUIRED`, `APPROVED_PRIVATE`, `PUBLISHED`), `ResearchInstrumentType`, and managed-storage artifact metadata (migration `20261123112000_repository_review_and_instruments`).
   - Connected Final Defense completion → dedicated Student submission page (`/student/repository/submit`) while keeping the 5-step Thesis Journey aligned to the capstone paper, fixing modern defended title resolution (`FINAL_MANUSCRIPT.manuscriptTitle` → Final RAP → `PROPOSAL_CHAPTERS` → legacy `selectedTitleId`), adding editable post-defense final title support + optional reuse of Final Defense manuscript PDF, aligning form fields strictly to the EARIST Manual of Operations (§7.18.3, §7.25.1.3, §15.1.3) + Objective 4 (Approved Final Manuscript PDF + Optional Research Instrument), and adding automatic post-Final-Defense notification.
   - Upgraded Admin `/admin/repository` into a 3-tab validation console (*For Validation* with **Title Revised Post-Defense** comparison alert, *Awaiting Student Submission* with `Notify Student` follow-up reminders, *Published & Archived Catalog*, and secondary *Catalog Historical Thesis* modal), and shipped the 2-tab `RepositoryBrowser` (*Approved Manuscripts* & *Research Instruments Bank*) across Public `/repository`, Student `/student/repository`, and Faculty `/panelist/repository` with citation generator and sign-in-gated file previews/downloads.
6. ✅ **P4 (ACCEPTED & MERGED — PR #73, `c58e5567` — Objective 8) — STRIKE Plagiarism & AI-Content API Integration:**
   - Built clean on `feat/strike-plagiarism-v2` (superseding `origin/feat/strike-plagiarism-integration` with collaborator co-authorship preserved) against official `Plagiat.pl API v3.0.39`: additive Prisma migration (`20261123080000_strike_plagiarism_tracking`), `StrikePlagiarismClient` (Plagiarism Similarity + AI-Generated Content Detection, Similarity PDF & AI PDF in Managed Private Storage, hosted view-only Interactive Report JWT, 0-credit `/health` ping), strict 1-to-1 student check policy + audited Admin `Grant Re-Check (+1)` + SHA-256 duplicate-file protection, exact `FINAL_MANUSCRIPT` gate binding & seamless Step 4 → Step 5 handoff, Student `/student/thesis/strike`, Admin `/admin/thesis/strike` queue with inline **STRIKE Policy Settings** modal, reusable `StrikeClearanceCard` on Admin application detail & Adviser Final Review, and full backend/frontend CI green.

### Tier 2 — Remaining Collaborator Comms Audit *(✅ Complete)*

7. ✅ **P5 (ACCEPTED & MERGED — PR #74, `9533447f` — §8, §14) — Unified Announcements, Memos, Public Landing News Sync & Notifications Center:**
   - Added `MemoCategory`, `MemoAttachment`, `isPublic`, `isPinned`, `slug`, `publishedAt` (migration `20261123110500_announcements_memos_attachments`), seeded the 3 official EARIST announcements + 6 posters (`official-announcements.seed.ts`), synced landing page `NewsSection` live to `GET /api/memos/public` via `/api/announcements/attachments/[id]`, hardened `/admin/memos` + role/program audience targeting, and wired shared `PortalAnnouncementsFeed`, `AnnouncementLightbox`, and `NotificationsCenter` across Admin, Student, and Faculty/Panelist portals.

### Tier 3 — Post-Defense Revisions, Client-Confirmed Production Changes & Operational Enhancements *(Next Remaining Work)*

8. ⏳ **P5.5 (DEMO-ONLY BRANCH — NOT MERGED TO `main` — Objective 3 & 5 Panel Chair Revision) — Predictive Analytics Integration (Option 2: Macro + Micro Predictive):**
   - **Branch & Production Boundary:** Implement on a dedicated demo branch (e.g., `demo/predictive-analytics`) strictly for Panel Chair revision presentation. **Do NOT merge to `main`** because EARIST Graduate School does not currently hold archived multi-year historical datasets and production `main` must remain 100% live real-data only.
   - **Approved Proposal Scope (Option 2 — Components A + B + C + D):**
     - **Component A (Client-Calibrated Tier 1 Historical Baseline & CSV Import Utility):** Reproducible multi-year Tier 1 aggregate dataset (`academic_year`, `term`, `program`, `entrance_applicants`, `entrance_examinees`, `entrance_passers`, `enrolled_students`, `wce_takers`, `wce_passers`, `completed_theses` across all 16 official EARIST programs) calibrated to verbal operational figures confirmed by the Graduate School Office (~500 enrollees/semester, ~200–250 average entrance applicants/term, WCE capped at ≤200 pax with ~5% failure / ~95% pass probability, zero permanent thesis failure due to re-defense policy), paired with an Admin CSV upload/import utility so official EARIST records can replace the baseline cleanly later.
     - **Component B (Statistical Time-Series Forecasting Engine):** Pure backend TypeScript forecasting (Holt's Double Exponential Smoothing & Linear Regression with Trend + 95% Prediction Intervals) with walk-forward backtesting (`MAE`, `RMSE`, `MAPE`) exportable as CSV/PDF evidence.
     - **Component C (Live Student Residency Pace & Delay Risk Projection):** Runs strictly on live GS-IS MySQL records (zero synthetic student records) to project residency delay / overstaying risk (`Low / Moderate / High Risk`) from elapsed residency vs. 4-yr/6-yr MRR, curriculum velocity, WCE attempts, and thesis/re-defense bottlenecks.
     - **Component D (Predictive Dashboard UI & AI Analytics Assistant Upgrade):** Dedicated 5th tab (`Predictive Analytics`) in `/admin/analytics` with transparent baseline-mode banner, Chart.js historical vs. dashed-forecast lines + confidence bands, Program Growth Outlook table, Model Validation metrics, and grounded `AI Analytics Assistant` forecast interpretation.
9. ⏳ **P5.6 (HIGH PRIORITY — `main` Production — Client-Confirmed for December Application Start, §7.2) — Unified Entrance Examination Schedule (`EXAM-UNIFIED-SCHEDULE`):**
   - **Client Confirmation (`2026-12-07`):** Graduate School confirmed Entrance Examination schedules are **shared across all 16 programs** (one institution-wide schedule pool) rather than per-program slots, with new applications opening in **December**.
   - **Target Scope:** Make `ExamSchedule.programId` nullable/optional (`All Programs` default/primary while preserving historical per-program schedules without data loss); update Admin Scheduling, Applicant Self-Booking, Same-Day Admin Assignment, and Booking Visibility to operate on unified schedules while keeping all Phase B3–B10 atomic capacity locking, slot reconciliation, and timezone (`Asia/Manila`) invariants intact.
10. ⏳ **P5.7 (`main` Production — Client-Confirmed STRIKE Revision — Objective 8 / §4) — Research Office Restricted Admin & Unlimited Flagged Resubmission Flow:**
    - **Client Confirmation (`2026-12-07`, Sir Evan / Research Office alignment with Sir Joven):**
      - **Research Office Access:** Provision Research Office as a **Restricted Administrator** (`AdminAccessLevel.RESTRICTED`) with a dedicated STRIKE/Plagiarism capability (restricted from unrelated Admin modules).
      - **Student Upload → Research Office Notification & Processing:** When a Student uploads a manuscript for plagiarism checking, automatically notify Research Office administrators; Research Office processes/runs the STRIKE plagiarism check.
      - **Unlimited Resubmission When Flagged:** Replace the PR #73 strict 1-check student cap (`strikeAllowedChecks = 1` + manual `Grant Re-Check (+1)` gate) with **unlimited revised resubmissions** whenever a paper is flagged/red-flagged (e.g., standard mathematical equations triggering high similarity), retaining SHA-256 duplicate-file blocking so students submit genuinely revised manuscripts.
      - *(Implementation detail to confirm before coding: Research Office manually triggers the STRIKE API call on each student upload to protect API credits vs. automated check on upload.)*
11. ⏳ **P6 (`main` Production — §1, §22) — Official EARIST PDF Templates & WCE 10-Item Grading Sheet:**
    - **WCE Official PDF Certificate (Template Received — Ready to Implement):** Soft copy of the official EARIST Comprehensive Examination Certificate template has been provided by the client; implement `CompExamCertificateService.renderCertificatePdf` (replacing `501 TEMPLATE_PENDING`) and unhide Admin & Student certificate View/Download actions (3-attempt tracking & live email dispatch already live via PR #62 & #67).
    - **WCE 10-Item Grading Sheet (⏳ Pending Sample from Client):** Client noted WCE uses a 10-item scoring structure (highest = 10, totaled at the end); awaiting the sample WCE grading sheet from the client before updating `CompExamRecord` scoring fields/UI.
    - **Committee Report Official PDF (GS Form No. 22 Layout Alignment):** Interim formal EARIST Committee Report PDF download is merged on `main` (PR #76, `70cb590b`) across Admin, Faculty, and Student portals; once the official physical GS Form No. 22 scan/format is provided, update `committee-report.renderer.ts` to match the exact paper layout and official QSF form code/revision footer.
12. ⏳ **P7 — Continuing Student Onboarding (`CONT-STUDENT-1` & `CONT-STUDENT-2`, §18) & Student LOA / Return (`ON_LEAVE` excluded from MRR per Manual §7.13, §19):**
    - Public COR-based continuing-student onboarding queue, Admin pre-GSIS thesis/adviser baseline initialization (no fabricated history/GS-020), and non-destructive student leave/stop-out & reactivation flows.
13. ⏳ **P8 — Admin Student Document/Submission Overview (§9, §12) & Remaining Fallback Matrix (§10):**
    - Unified Student-/Thesis-centered submission overview, post-start (`IN_PROGRESS`) committee substitution & evaluator quorum/excusal rules, schedule cancellation recovery, and optional Handbook rules (e.g., 5-advisee faculty cap §7.20.3 if authorized).

### Tier 4 — Final Quality Gate & ISO/IEC 25010:2023 Evaluation (Objective 9)

14. ⏳ **P9 — Production Readiness, Security, Safety, Reliability & Wording Pass (§21, §23) + ISO/IEC 25010 Evaluation (Objective 9):**
    - **Security & Safety (9.6, 9.9):** login throttling/lockout, auth audit events, startup env/secrets validation, upload scanning/quarantine policy, cross-role authorization regression matrix.
    - **Reliability (9.5):** dependency-aware `/api/health` readiness (MySQL + managed storage + email worker), structured production logging, verified DB + storage backup/restore rehearsal.
    - **Performance, Compatibility & Interaction Capability (9.2, 9.3, 9.4):** system-wide microcopy/terminology pass (§23), cross-browser/responsive/accessibility gate, realistic multi-user & large-PDF performance check.
    - **Maintainability & Flexibility (9.7, 9.8):** full automated test/build pass and operator configuration inventory (§22).
15. ⏳ **P10 — Returning Graduate / Multiple Academic Careers (§20 — Post-Stabilization / Deferred if Time-Constrained):**
    - Support a Master's graduate applying for a Doctoral program under the same `User` account without overwriting completed academic history.

### Completed Core Institutional Packages Reference (Merged on `main`, PR #59–#76 + Maintenance)

- ✅ **PR #59 (`94aa8a4a`, `PROG-WAIVER-CLEANUP`):** 16 canonical Graduate School programs (`4` yrs Master's / `6` yrs Doctoral), `Admin -> System Settings -> Programs` CRUD, official PDF structured Course/Major, and pre-exam Alignment & Bridging Waiver removal.
- ✅ **PR #60 (`cd3aaaf5`, `SCHEMA-SEED-CLEANUP`):** Dropped obsolete waiver/alignment/undergrad/DOB schema, overhauled seeds/fixtures with synthetic PDFs, reset local DB, re-imported 72-item OLSAT bank + 1 Essay, cleaned private storage orphans.
- ✅ **PR #61 (`be27cb79`, `AUTH-EXAM-UX-ALIGNMENT`):** Aligned auth/public UX to online Entrance Exam + Pinnacle Applicant ID, EARIST seal branding, `+63` mobile validation, and header-only Notification navigation.
- ✅ **PR #62 (`f77b7dd1`, `USER-MGMT-WCE-FOUNDATION`):** Admin Applicant/Student editing & guarded delete, universal `mustChangePassword` gate, Admin password reset foundation, `/applicant/profile`, and 3-attempt Written Comprehensive Examination tracking.
- ✅ **PR #65 (`39358d97`, `CURRICULUM-CHECKLIST-1`):** 30 seeded EARIST curricula, `/student/curriculum` & Admin tracking, `Admin -> System Settings -> Curricula`, and COR Parser v2 (`Program` + `Major` + `Curriculum`) auto-detection.
- ✅ **PR #66 (`7cd3fbba`, `feat/official-history-and-account-deactivation`):** `User.tokenVersion` immediate REST/Socket session invalidation, Faculty deactivation impact checks, and `InstitutionalOfficialTerm` date-anchored official PDF resolution.
- ✅ **PR #67 (`0e210895`, `feat/email-integration-manager`):** Pure MySQL persistent email queue, pooled SMTP worker with exponential backoff & crash recovery, daily 8:00 AM 24h exam reminder cron, 22 branded templates, self-service `/forgot-password` → `/reset-password`, and `/admin/emails` Email Manager.
- ✅ **PR #68 (`dc96d7d8` + hotfixes `735028f5`, `bffa117f`, `df79a79f`, `RAG-CHATBOT-DEEPSEEK`):** Production Multilingual Hybrid RAG AI Chatbot (Objective 6) with provider-agnostic LLM client, 71-chunk KB, 6-category policy matrix, 3-layer 5-role RBAC, and current-page-only server-side live context across all 4 authenticated portals.
- ✅ **PR #69 (`b84b3684`, `feat/live-academic-analytics`):** Live Academic Analytics & Reporting Module (Objective 3) + Grounded AI Analytics Assistant (Objective 5), set-once Recurring Academic Year Cycle, 16 active programs with major disambiguation, 8 official CSV/PDF reports, and deterministic AI fallback.
- ✅ **PR #70 (`bffc4fea`, `feat/cor-ocr-extraction-and-ui-redesign`):** Hybrid Native PDF + Real Tesseract OCR COR Extraction Pipeline (Objective 7), redesigned side-by-side `/admin/exam/cor` verification workspace (`InlineCorPreview`, confidence badges, silent `registrationNumber` handling), and initial 16-file stratified OCR evaluation suite (**95.19%** synthetic baseline; subsequently refreshed with real smartphone COR photos in PR #72).
- ✅ **PR #71 (`609fb429`, `feat/essay-grammar-analysis`):** Hybrid Deterministic + LLM Entrance Exam Essay Grammar Analysis & AI Writing Insight (Objective 1 — `ESSAY-GRAMMAR-1`), official 4-item EARIST essay prompt, shared non-grading `EssayGrammarAnalysisCard` on Faculty & Admin portals, `PASSED_RECONSIDERED` `/applicant/cor-upload` unlock fix, and 25-essay (`91`-error) stratified empirical benchmark with synchronized CSV/JSON exports (**96.70% F1** live hybrid LLM vs. **90.36% F1** deterministic baseline).
- ✅ **PR #72 (`52744bd6`, `docs/ai-evaluation-suite`):** Consolidated 4-Component AI Technical Testing & Evaluation Suite (`Objectives 1, 3, 5, 6 & 7`) — live Analytics benchmark (`8/8` 100% numerical exact match, `6/6 PASS`), 22-case bilingual RAG Chatbot benchmark (`15/15` source retrieval, `7/7` unknown safety, `7/7 PASS`), real smartphone COR photo OCR refresh (`76.92%` overall `80/104`, `100%` Digital/Scanned/Incomplete, `6/6 PASS`), 5 Excel-ready 3-point rubric validator CSVs (`docs/evaluation/validator-pack/`), and reproducible `EARIST_GS_` consolidated Markdown/PDF reports.
- ✅ **PR #73 (`c58e5567`, `feat/strike-plagiarism-v2`):** STRIKE Plagiarism & AI-Generated Content API Integration (Objective 8 — `Plagiat.pl API v3.0.39`), strict 1-to-1 student check policy + audited Admin `Grant Re-Check (+1)` + SHA-256 duplicate-file block, exact `FINAL_MANUSCRIPT` gate binding & seamless Step 4 → Step 5 handoff, Managed Private Storage PDF reports + hosted view-only Interactive Report JWT, Student `/student/thesis/strike`, Admin `/admin/thesis/strike` queue with inline **STRIKE Policy Settings** modal, and reusable `StrikeClearanceCard` on Admin & Adviser Final Review (full CI green; collaborator co-authorship preserved).
- ✅ **Admin Maintenance (`2ae640fb`, `bb4e486d`):** Simplified `/admin/settings/storage` (removed redundant/legacy mock counters, renamed `EXAM_MEDIA` to *Applicant Entrance Exam Media*) and cleaned up `/admin/settings` (removed unwired placeholder tabs `AI Chatbot FAQ` & `Session & Security` and unwired Defense Period Windows while retaining all 5 functional configuration tabs).
- ✅ **PR #74 (`9533447f`, `feat/announcements-and-repository`):** Completed **Announcements, Memos, Landing News Sync & Notifications Center (P5 / §8, §14)** and **Research Repository for Approved Manuscripts & Research Instruments (P3 / Objective 4)** — migrations #66–#67 (`20261123110500`, `20261123112000`), official EARIST announcements seed + live public landing news sync, shared `NotificationsCenter`, post-Final-Defense handoff to `/student/repository/submit` (keeping 5-step Thesis Journey aligned to capstone paper & form aligned to EARIST Manual §7.18.3/§7.25.1.3/§15.1.3 + Objective 4), editable post-defense final title + Admin 3-tab `/admin/repository` validation console with *Title Revised Post-Defense* comparison and *Awaiting Student Submission* tracker, 2-tab `RepositoryBrowser` with citations & sign-in-gated previews/downloads, and full CI green (290 backend test files / 4,229 tests; frontend 0 ESLint errors / 71 routes built).
- ✅ **PR #75 (`0ac3e1b2`, `feat/terms-and-data-privacy`):** Versioned **Terms & Conditions and Data Privacy System (RA 10173 / RA 8792)** — migration `20261123133000_user_terms_and_privacy_acceptance`, `POST /api/auth/accept-terms`, `TermsModal` & `TermsGate` ordered after `mustChangePassword`, Registration Step 3 consent, public Footer trigger, and Applicant Exam Academic Honor Code pledge.
- ✅ **PR #76 (`70cb590b`, `feat/committee-report-pdf`):** Interim **Official Committee Report PDF Export** (`GET /api/thesis/defense/:scheduleId/records/committee-report/pdf`) using shared two-logo EARIST masthead, frozen rich-text body, and embedded committee e-signatures across Admin Defense Records, Faculty Defense Workspace, and Student Rapporteur Report panel (exact GS Form No. 22 physical layout alignment tracked in §15.2 P6 & §22).
- ✅ **Operations & Defense Readiness Maintenance (`32ccd12f`–`af7b368b`):** Standalone Capstone Defense Demo Seeder & Playbook PDF generator (`npm run seed:defense`, `README.md`, `backend/.env.example`), Cloudflare Tunnel 502 troubleshooting & host migration runbook (`docs/operations/cloudflare-tunnel-and-host-migration.md`), and `CONTEXT.md` sync through PR #76.

---

# 16. Checklist Maintenance Rule

When a new requirement is discovered:

```text
Discuss / clarify target behavior
        ↓
Add or update this checklist
        ↓
Mark dependency / client decision / audit need
        ↓
Create a bounded implementation plan
        ↓
Implement
        ↓
Independent source review
        ↓
Manual QA where applicable
        ↓
Mark ACCEPTED
```

Do not mark a feature accepted because a page, model, or route merely exists. Acceptance should reflect the bounded feature contract, authoritative data source, authorization, tests, and project-owner QA appropriate to that feature.

---

# 17. Public Website, Login, Sign-up, and Credential UX

Current repository facts:

- the public Graduate School website (Home, Programs, About, News, Repository) has been redesigned and merged via PR #51 (`c1066b0e`) and PR #52 (`939afc0e`), and aligned via PR #61 (`be27cb79`) to direct prospective applicants to the official EARIST Admissions Portal (`https://ap.earist.edu.ph/login_applicant`) for Applicant ID issuance before using GS-IS for online Entrance Examination scheduling/taking;
- the Login page presents `Applicant`, `Student`, `Faculty`, and `Administrator` choices via a custom `<Select>` dropdown (PR #49, PR #50, refined in PR #61 with official EARIST seal branding, removal of the `"Information System"` subtitle, and conditional `Applicant`-only registration & Admissions Portal guidance);
- Applicant authenticates with Applicant ID + password;
- Student authenticates with Student Number + existing password;
- Faculty and Administrator use email + password;
- middleware forces password change (`/change-password`) for all authenticated roles (`Applicant`, `Student`, `Faculty`/`Panelist`, `Administrator`) when `mustChangePassword === true` (merged in PR #62 at `f77b7dd1`);
- Applicant registration (`/register`) is strictly for exam-account creation (`Online Entrance Examination Registration`) using an existing Applicant ID, validated `+63` Philippine mobile number (`/^(?:\+639|09)\d{9}$/` client & server), `@gmail.com` email, and custom multi-line `<Select>` program selector (PR #61); Faculty/Admin provisioning and Admin-assisted password resets across all 4 roles use temporary default password = `LAST NAME in ALL CAPS` with `mustChangePassword = true` and dispatch policy-only email notifications (PR #67); self-service `/forgot-password` → `/reset-password` is live across all 4 roles (PR #67);
- COR promotion preserves the Applicant's existing password when the account becomes a Student;
- Student and Applicant portals match Admin and Faculty portals by accessing notifications exclusively through the header `NotificationBell` (`View All Notifications` -> `/{portal}/notifications`), without redundant `Notifications` sidebar links (PR #61).

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ | Graduate School landing-page redesign & Admissions alignment | Implemented and merged via PR #51 (`c1066b0e`), PR #52 (`939afc0e`), and PR #61 (`be27cb79`). Includes V2 institutional masthead, full-viewport widescreen hero carousel, official EARIST Graduate School programs directory, news section, About page, Repository framing, Chatbot guidance, and `https://ap.earist.edu.ph/login_applicant` external Admissions links. |
| ✅ | Login-page redesign | Implemented and merged via PR #49 (`4abbf3b8`), PR #50 (`64cca804`), and PR #61 (`be27cb79`) with official EARIST seal branding, `<Select>` role selector (`Applicant / Student / Faculty / Administrator`), and Applicant-scoped exam registration + EARIST Admissions Portal links. |
| ✅ | Sign-up / Applicant exam-account registration redesign | Implemented and merged via PR #50 (`64cca804`) and refined in PR #61 (`be27cb79` / `55e8093e`): exam-focused copy (`Online Entrance Examination Registration`), EARIST seal, `+63` PH mobile input & client/server validation, constrained multi-line Program `<Select>` dropdown, and preserved `AuthService.register` / active-program rules. |
| ✅ | Panelist → Faculty terminology migration in auth UX | Implemented and merged via PR #49 (`4abbf3b8`) and PR #61 (`be27cb79`). Login labels, `/faculty/*` canonical routes, landing `PortalSection`, middleware redirects/rewrites, session typing, guards, and tests are updated. |
| ✅ | Portal header-only Notification navigation | Completed in PR #61 (`be27cb79` / `55e8093e`): removed redundant `Notifications` sidebar entries from Student (`student/layout.tsx`) and Applicant (`applicant/layout.tsx`) layouts so all portals route notifications through the header `NotificationBell` (`View All Notifications`). |
| ✅ | Future login entry model | Resolved by `FACULTY_ADMIN_ACCESS_SOURCE_OF_TRUTH.md` and implemented in PR #49: `Applicant / Student / Faculty / Administrator` are distinct login choices with no second post-login chooser. |
| ✅ | Permission-aware post-login routing | Implemented in PR #49: Faculty routes to `/faculty/dashboard` with capability-aware sidebar (`canEvaluateEssays`, `!isExternal`), and Restricted Administrators route with capability-filtered navigation and route guards. |
| ✅ | Universal credential-state forced password gate | Fixed in PR #49 for Faculty/Admin and extended to all roles (`Applicant`, `Student`, `Faculty`, `Admin`) in PR #62 (`f77b7dd1`): `middleware.ts` enforces `/change-password` when `mustChangePassword === true`. |
| ✅ | Credential-state-based forced password change | `mustChangePassword === true` redirects across all authenticated portal roles and clears back to `false` upon password change. |
| ✅ | Applicant-created password → Student promotion | Current Student promotion keeps the Applicant's existing self-created password with `mustChangePassword = false`. |
| ✅ | Temporary/generated password policy | Implemented in PR #49 for Faculty and Admin provisioning and extended to Admin-assisted Applicant/Student password resets in PR #62 (`f77b7dd1`): default password is `LAST NAME in ALL CAPS` with `mustChangePassword = true` forced on next login. |
| ✅ | Applicant / Student Admin password reset & email dispatch | Backend endpoints (`POST /api/admin/applicants/:id/reset-password`, `POST /api/admin/students/:id/reset-password`), `mustChangePassword = true` gate, and Admin UI dialogs merged via PR #62 (`f77b7dd1`); automatic `account_password_reset` email dispatch across all 4 roles plus self-service `/forgot-password` → `/reset-password` merged via PR #67 (`0e210895`). |
| ✅ | Admin Applicant & Student Information Management + Applicant Profile | Merged via PR #62 (`f77b7dd1`): low-icon redesign for `/admin/users/applicants/[id]` and `/admin/users/students/[id]`, audited `Edit Details` / `Edit Information` (with `+63` validation and program-change lock guards), `User.isActive` toggles, Guarded Applicant Delete (pre-exam/pre-COR only with automatic slot release; Student deletion prohibited), and complete `/applicant/profile` self-service contact & password page. |
| ✅ | Change-password UX redesign | Implemented and merged via PR #50 (`64cca804`) and PR #61 (`be27cb79`), aligned with `/login` and `/register` (campus backdrop, crimson top accent, and official EARIST seal). |
| ✅ | Auth regression coverage | Updated in PR #49 (`71d7fb9d`) and PR #61 (`55e8093e`) covering login, middleware, Faculty/Admin role access, `+63` PH mobile validation, and UI contract tests. |
| ✅ | Versioned Terms & Conditions and Data Privacy System (RA 10173 / RA 8792) | **Accepted & merged via PR #75 (`0ac3e1b2`, co-authored with `arisu23`):** additive migration (`20261123133000_user_terms_and_privacy_acceptance`) adding `hasAcceptedTerms`, `termsAcceptedAt`, and `termsVersion` to `User`; `POST /api/auth/accept-terms` + server-side consent/version validation on `register` and `accept-terms`; GS-IS-aligned RA 10173 / RA 8792 policy copy (STRIKE, COR OCR, Essay Grammar Analysis, RAG Chatbot, E-Signature Vault, Repository access rules, Data Subject Rights & EARIST contact); `TermsModal` (tall-screen scroll fallback + `Decline & Sign Out`), `TermsGate` (ordered after `mustChangePassword` and scoped per user ID), Registration Step 3 consent, public Footer modal trigger, and Applicant Exam Academic Honor Code pledge. |

### Credential rule to preserve

`mustChangePassword` should represent **credential state**, not a permanent user role.

Conceptually:

```text
self-created trusted password
        → mustChangePassword = false

temporary/default/admin-issued password
        → mustChangePassword = true
        → authentication succeeds
        → only Change Password is allowed
        → successful password change
        → mustChangePassword = false
        → normal authorized portal access
```

Changing an account from Applicant to Student, or from the current Panelist concept to the future Faculty concept, must not by itself trigger password replacement unless the credential state actually requires it.

Public Applicant sign-up and privileged Faculty/Admin provisioning must remain separate security boundaries.

---

# 18. Continuing Student / Pre-GSIS Onboarding and Legacy Academic Baseline

This package exists for Graduate School students who are already enrolled or already partway through thesis/dissertation when GS-IS is introduced and therefore may have no Applicant, Entrance Examination, Adviser Request, or prior-defense history inside GS-IS.

Current repository facts:

- `Student.pinnacleApplicantId` is nullable, and a Student can exist without an `EntranceExamApplication`; the data model can therefore represent a legitimate Student whose admission/exam history predates GS-IS.
- the current COR flow cannot be reused unchanged for this case because COR upload/verification is attached to an existing Student and the current promotion path requires Applicant state plus a passed Entrance Examination;
- the centralized Thesis Journey must not infer formal progression from `ThesisRecord.stage/status` alone;
- the normal GS-020 flow creates a new Adviser relationship through Student request → Adviser `CONFORMED` → Dean `APPROVED`, but a continuing Student may already have an officially assigned Adviser before entering GS-IS.

## Target principle

**Do not fabricate historical workflows merely to satisfy the current database.** Establish a controlled, auditable pre-GSIS baseline, then use the normal authoritative GS-IS workflows for all activity from the onboarding/cutover point forward.

## CONT-STUDENT-1 — Continuing Student COR-Based Direct Onboarding

| Status | Item | Current / target state |
| --- | --- | --- |
| ⏳ | Public continuing-student entry page | Provide a dedicated public/static onboarding surface for an already-enrolled Graduate School Student who was never processed as an Applicant in GS-IS. This is separate from normal Applicant registration. |
| ⏳ | Basic submission data | Collect the minimum identity/contact data needed for review, including email and the COR upload. OCR/extraction may suggest Student Number, name, program, academic year/semester, and other supported COR fields, but extracted values are never automatically authoritative. |
| ⏳ | Pending onboarding record | A public submission must create a pending/staging onboarding record, not an authoritative Student account immediately. Rejected or abusive submissions must not pollute the Student registry. Exact model naming is not yet locked. |
| ⏳ | Public-upload protection | Apply throttling/rate limiting, strict file type/content validation, bounded file size, private managed storage, and normal upload-security controls. CAPTCHA and pre-upload email verification may be added if needed; exact rate limits are implementation details, not academic policy. |
| ⏳ | Admin verification authority | Admin reviews the submitted COR and confirms/corrects Student Number, identity, email, and Program before approval. OCR is assistive only. |
| ⏳ | Duplicate prevention | Before approval, detect existing Student Number/account/email conflicts and route them to controlled recovery rather than creating duplicate Student identities. |
| ⏳ | Direct Student creation | After Admin approval, create/link the authoritative User + Student directly as the enrolled Student identity. Do not fabricate an Applicant ID, Entrance Examination application, score, or PASSED result merely because the normal new-applicant path contains those records. |
| ⏳ | Honest absent admission history | For a continuing Student whose admission/exam history predates GS-IS, display the absent history as **not recorded in GS-IS / predates GS-IS**, never as failed, pending, or not taken unless such a state is actually authoritative. |
| ⏳ | Account-access handoff | After approval, provide the Student a controlled account-access/password setup path consistent with the credential-state rules in §17. Do not use predictable default credentials. |
| ⏳ | Onboarding audit trail | Preserve submission, Admin reviewer, approval/rejection, timestamps, and relevant reason/remarks. |

### CONT-STUDENT-1 boundary

```text
Normal new Applicant
Applicant → Entrance Exam → COR verification → Student

Continuing / existing Student
Public continuing-student submission → COR → Admin verification → Student
```

Both paths converge on the same Student portal and downstream academic workflows. The continuing-student path is a migration/adoption path, not a second permanent Student portal.

## CONT-STUDENT-2 — Legacy Academic / Thesis Standing Initialization

| Status | Item | Current / target state |
| --- | --- | --- |
| ⏳ | Admin-only baseline initialization | After continuing-student approval, authorized Admin may initialize the Student's real current academic/thesis standing when that standing predates GS-IS. |
| ⏳ | Current thesis/defense stage | Support initialization at the real current stage, including Title, Proposal, or Final as applicable. A Student already at Proposal/Final must not be forced back to Title solely because earlier GS-IS records do not exist. |
| ⏳ | Prior-stage legacy completion | Earlier completed stages may be represented as **completed before GS-IS / legacy baseline**. Do not create fake `DefenseSchedule`, evaluator records, Committee Reports, signatures, or `DefenseConclusion` rows for defenses that did not occur inside GS-IS. |
| ⏳ | Thesis Journey legacy authority | Extend the centralized Thesis Journey so an Admin-verified pre-GSIS baseline can satisfy the appropriate prior-stage progression requirement without treating mutable `ThesisRecord.stage/status` alone as formal proof. |
| ⏳ | Historical artifact treatment | Past defense artifacts do not need to be digitally reconstructed merely to onboard the Student. Where legacy documents are available they may be referenced/attached as supporting history, but the system must remain explicit that the actual defense occurred before GS-IS. |
| ⏳ | Existing Adviser initialization | If the continuing Student already has an Adviser, Admin may select the existing Faculty account and establish the active AdviserAssignment as a pre-GSIS/Admin-initialized relationship. |
| ✅ / ⏳ | No fabricated GS-020 for legacy Adviser | Do not manufacture a GS-020, Student request signature, Adviser `CONFORMED` event, or Dean approval for an Adviser relationship that already existed before GS-IS. The relationship should instead show that it was assigned before GS-IS. Implementation is still pending. |
| ⏳ | No-Adviser path | If the continuing Student has no existing Adviser, use the normal GS-020 Adviser Request workflow rather than the legacy initialization shortcut. |
| ⏳ | Current/future GS-017 remains normal | A Proposal/Final Student with a legacy Adviser can still use the normal GS-017 exact-manuscript certification workflow for manuscripts reviewed after onboarding. Legacy adviser origin does not weaken current manuscript certification requirements. |
| ⏳ | Student-owned current requirements | From the initialized current stage forward, the Student uploads the normal current-stage requirements/manuscript and follows the ordinary GS-IS workflow. |
| ⏳ | Legacy shortcut scope | Pre-GSIS initialization is only for the initial migration/onboarding baseline. New Adviser designations/replacements and future defense progression after onboarding must use the normal approved workflows rather than repeatedly invoking the legacy shortcut. |
| ⏳ | Controlled correction + audit | Baseline/adviser initialization must record Admin actor, timestamp, source/provenance, and reason/remarks. Later correction must be controlled and auditable, especially once dependent GS-IS activity exists. |

### Continuing Student example

```text
Student is already at FINAL before GS-IS adoption
        ↓
COR verified / Student account approved
        ↓
Admin initializes:
  Title    = completed before GS-IS
  Proposal = completed before GS-IS
  Current  = FINAL
  Adviser  = existing pre-GSIS Faculty assignment
        ↓
No fake Title/Proposal defense history
No fake GS-020
        ↓
Student uploads current Final requirements/manuscript
        ↓
Adviser performs current GS-017 certification
        ↓
Normal Final Defense application/scheduling/evaluation/report/verdict flow
```

### Guardrail

Missing pre-GSIS workflow artifacts are **not incomplete current requirements** when Admin has initialized the legitimate continuing-student baseline. The UI/read models must distinguish **not recorded in GS-IS / completed before GS-IS** from normal in-system pending/failed states.

---
# 19. Student Inactivity, Drop/Stop-Out, and Return/Reactivation

Current repository facts:

- `AdmissionStatus` currently supports `APPLICANT`, `ENROLLED`, `GRADUATED`, and `DISMISSED`;
- there is no accepted first-class state yet for a Student who temporarily stops/drops but remains eligible to return;
- `ResidencyTracking` is currently tied one-to-one to the Student;
- thesis, adviser, COR, requirement, exam, and document history are already related to the same Student record and must not be deleted merely because the Student becomes inactive.

## Target principle

A returning Student must **resume from preserved authoritative history**. Admin reactivation must not be implemented as a destructive “reset student” action.

| Status | Item | Current / target state |
| --- | --- | --- |
| ⏳ | Temporary inactive / stopped-out lifecycle | Introduce an explicit non-destructive state or lifecycle representation for a Student who stops enrollment but may return. Exact terminology/policy must be confirmed with EARIST. |
| ❓ | ON LEAVE vs STOPPED/INACTIVE semantics | Confirm whether Graduate School distinguishes approved leave from ordinary non-enrollment/stop-out, and whether both require separate states. |
| ✅ | Preserve historical records principle | Existing thesis/defense/documents/COR/adviser/exam history must remain intact when the Student becomes inactive. |
| ⏳ | Admin Reactivate / Return Student flow | Provide a controlled review/action instead of resetting Student data. |
| ⏳ | Reactivation validation | Check current program validity, residency, curriculum, adviser status/capacity, thesis stage, pending requirements, and current enrollment/COR evidence as applicable. |
| ⏳ | Resume authoritative thesis progress | Do not automatically restart Title/Proposal/Final. Resume from the existing authoritative stage unless Graduate School policy explicitly requires revalidation/reset. |
| ⏳ | Adviser revalidation on return | If the existing Adviser is no longer eligible/active/available, use a controlled replacement workflow while preserving adviser history. |
| ❓ | Residency counting during inactivity | Confirm whether inactive/leave periods count toward maximum residency or may suspend/extend the clock. Never silently reset `residencyStartDate`. |
| ⏳ | Reactivation audit evidence | Record previous status, new status, actor, timestamp, and required reason/remarks. |
| ⏳ | Returning-student notifications | Notify relevant Student/Admin/Faculty parties when reactivation is approved or additional action is required. |
| 🔍 | Dismissed Student return policy | `DISMISSED` should not automatically be treated like ordinary stop-out. Confirm whether reinstatement/appeal is allowed and under what authority. |

### Guardrail

```text
Student stops / becomes inactive
        ↓
preserve all records
        ↓
Admin reviews return eligibility
        ↓
reactivate / resume with audit trail
```

Never:

```text
Student stops
        ↓
Reset Student
        ↓
erase thesis / adviser / files / academic history
```

---

# 20. Returning Graduate / Multiple Academic Careers

This is a known architectural requirement but may be implemented **after the core GS-IS workflows stabilize**.

Current repository facts:

- `Student.userId` is currently unique, so one User maps to one Student row;
- current Student fields such as `programId`, `studentNumber`, `admissionStatus`, `enrollmentDate`, and `residencyStartDate` represent one current academic journey;
- the current model therefore does not cleanly represent one person who has a completed Master's career and a new Doctoral application at the same time.

| Status | Item | Current / target state |
| --- | --- | --- |
| ⏳ | Same account for returning graduate | A Master's graduate applying for Doctoral should reuse the existing person/User account rather than create a duplicate identity. |
| ⏳ | Multiple admission applications | Support a new Doctoral application without overwriting the completed Master's history. |
| ⏳ | Multiple academic careers/program histories | Introduce a future AcademicCareer / StudentProgram-style layer so one Student/person can have separate Master's and Doctoral histories. Exact model naming/design is not yet locked. |
| ⏳ | Preserve completed degree history | Previous program, thesis, defenses, documents, adviser history, and graduation status remain immutable/history-visible while a new application proceeds. |
| ⏳ | Apply for Another Program workflow | Existing eligible graduates should be routed into a new application flow from their existing account. |
| ⏳ | Duplicate-account prevention | Existing email/identity should prompt sign-in and new-program application rather than creation of a second User. |
| ❓ | Student Number reuse vs new number | Confirm EARIST policy for returning graduates entering a higher degree. |
| ⏳ | Multi-context dashboard | Future UI should distinguish completed academic history from current application/enrollment context. |
| ⏳ | Auth/status decoupling | Applicant/Student state should eventually belong to an academic application/career context rather than forcing one global User role to represent all simultaneous history/current states. |
| 🕒 | Priority | Intentionally scheduled after higher-priority core features, but new work should avoid deepening the permanent assumption that one User can only ever have one academic journey. |


---

# 21. Production Readiness, Security, and Operations

These items are not all end-user features, but they are required before the system should be treated as production-ready.

## 21.1 Authentication and Account Recovery

Current repository facts:

- JWT/session lifetime is currently 24 hours;
- the `mustChangePassword` gate is enforced across all roles (`Applicant`, `Student`, `Faculty`, `Admin`) per PR #62 (`f77b7dd1`), alongside Admin-assisted temporary password resets (`LAST NAME in ALL CAPS` + `AuditLog` + `account_password_reset` email via PR #67);
- self-service `/forgot-password` → `/reset-password` (`PasswordResetToken` SHA-256 single-use 30-min tokens, per-IP/email rate limiting, OWASP non-enumerating responses, `tokenVersion` invalidation, and `PASSWORD_RESET_SELF_SERVICE` audit logging) is live via PR #67 (`0e210895`).

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ | Secure account recovery | **Accepted & merged via PR #67 (`0e210895`):** Self-service `/forgot-password` and `/reset-password` flow (`POST /api/auth/forgot-password`, `GET /api/auth/reset-password/validate`, `POST /api/auth/reset-password`) with 32-byte SHA-256 hashed single-use 30-minute tokens, rate limiting, OWASP non-enumerating responses, active-account checks, `User.tokenVersion` increment + socket disconnect, and `AuditLog`. |
| ✅ | Admin-assisted temporary password & email | Foundation merged via PR #62 (`f77b7dd1`) and wired to policy-only `account_password_reset` email dispatch across all 4 roles via PR #67 (`0e210895`) without printing raw passwords in emails. *(Optional future hardening: random generated temporary passwords if policy changes.)* |
| ✅ | Password-reset session safeguards | **Accepted & merged via PR #66 (`7cd3fbba`):** Added `User.tokenVersion` (`20261121010000_user_token_version_session_invalidation`) incremented on password change (`AuthService.changePassword`) and Admin password resets across all roles; REST `authenticateJWT` and Defense Socket.IO reject stale tokens immediately (`401 SESSION_INVALIDATED`) and disconnect active sockets. |
| ⏳ | Login abuse protection | Add server-side rate limiting/throttling and define lockout/backoff behavior for repeated failed authentication attempts without enabling trivial denial-of-service against legitimate users. |
| ⏳ | Sensitive-action reauthentication | Decide whether high-impact actions such as permission grants, account recovery, or institutional signature changes require recent authentication. |
| ⏳ | Auth audit events | Record security-relevant events such as successful/failed recovery, password changes, permission changes, account disable/enable, and high-privilege access changes. |

## 21.2 Health, Reliability, and Background Jobs

Current repository facts:

- `GET /api/health` exists and currently reports process/API availability only (dependency-aware readiness remains pending);
- pure MySQL `EmailWorker` (startup crash recovery + wake-up/5s poll sweep + exponential retry) and daily 8:00 AM `Asia/Manila` `CronWorker` are now wired in `backend/src/index.ts` (PR #67 at `0e210895`);
- graceful `SIGTERM`/`SIGINT` shutdown draining HTTP, workers, cron, and Prisma is now implemented in `backend/src/index.ts` (PR #67 at `0e210895`).

| Status | Item | Current / target state |
| --- | --- | --- |
| 🟡 | Basic health endpoint | `/api/health` exists. |
| ⏳ | Dependency-aware readiness | Add readiness checks appropriate to production dependencies: database, persistent document storage, and any required email/local-AI service. A process being alive must not imply the whole system is ready. |
| ✅ | Background worker production startup | **Accepted & merged via PR #67 (`0e210895`):** Pure MySQL `EmailWorker` and daily `8:00 AM Asia/Manila` `CronWorker` start automatically in `backend/src/index.ts`, recover stale `PROCESSING` locks after restart/crash, claim rows atomically, and deduplicate via `idempotencyKey` and `reminder24hSentAt` (no Redis required). |
| ✅ | Graceful shutdown | **Accepted & merged via PR #67 (`0e210895`):** `SIGTERM`/`SIGINT` handlers in `backend/src/index.ts` stop `EmailWorker` and `CronWorker`, drain HTTP connections cleanly, and disconnect Prisma. |
| ✅ | Job retry/dead-letter behavior | **Accepted & merged via PR #67 (`0e210895`):** Email jobs use bounded exponential backoff (`30s -> 2m -> 10m`, max 3 attempts), surface `FAILED` error details & `Next retry` timestamps in `/admin/emails`, and support single/bulk `Retry` plus audited `Resend` to original or corrected addresses. |
| ⏳ | Service restart policy | Production services (web/backend/DB/Redis/Ollama if used) must recover after machine reboot without manual developer commands. |

## 21.3 Monitoring, Logging, and Audit Operations

| Status | Item | Current / target state |
| --- | --- | --- |
| 🟡 | Domain audit infrastructure | `AuditLog` is already used in several workflows. |
| ⏳ | Structured production logging | Replace reliance on ad-hoc `console.log/error` for operational diagnosis with structured logs and severity. |
| ⏳ | Request/correlation IDs | Trace a user/API request across logs and background jobs without exposing sensitive data. |
| ⏳ | Error monitoring/alerting | Operators need actionable alerts for application crashes, repeated 5xx responses, failed jobs, unavailable dependencies, storage pressure, and similar incidents. |
| ⏳ | Metrics/dashboard | Track API health/latency/error rates, queue status, storage capacity, database health, and other operational signals. |
| ⏳ | Admin/operator audit viewer | Define a restricted audit surface for security/operational investigations; current audit records should not be exposed as a misleading generic user activity feed. |
| ❓ | Audit retention policy | Define how long security/domain audit records must be retained and who may access/export them. |

## 21.4 Backup, Restore, and Disaster Recovery

Current repository facts:

- production documentation already requires consistent database + private document-storage backups;
- the storage readiness guide explicitly says documentation is not proof that an actual restore rehearsal succeeded.

| Status | Item | Current / target state |
| --- | --- | --- |
| 🟡 | Backup/restore procedure | Operational guidance exists for database + document storage. |
| ⏳ | Automated scheduled backups | Establish production schedule, retention, encryption/access control, and off-host/off-machine copy as appropriate. |
| ⏳ | Verified restore rehearsal | Restore database + private storage into an isolated environment and prove records/files are usable. Repeat periodically. |
| ❓ | RPO / RTO | EARIST/project owner must define acceptable data-loss window and recovery-time objective. |
| ⏳ | Deployment rollback runbook | Define safe rollback behavior for application releases and forward-only database migrations. |

## 21.5 Deployment and Release Engineering

Current repository facts:

- GitHub Actions CI already runs frontend lint/build and backend build/tests on `main`;
- the CI file explicitly states it performs no deployment, live database, Prisma migration, or production-secret handling.

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ / 🟡 | CI validation foundation | Build/test CI exists; continue expanding release gates deliberately. |
| ⏳ | Staging environment | Maintain a production-like staging environment for migration, auth, email, file-storage, and multi-user acceptance before release. |
| ⏳ | Production deployment pipeline | Define build/artifact/container strategy, deployment command, service restart, migrations, and rollback. |
| ⏳ | Production migration gate | Use committed migrations with `prisma migrate deploy`; validate/rehearse migration chain before releases that change schema. |
| ⏳ | Environment/secrets validation | Fail startup for missing/unsafe required secrets and production configuration; keep secrets outside repository/source. |
| ⏳ | Release checklist/version record | Record deployed commit/version, migration state, backup prerequisite, readiness checks, and post-deploy smoke tests. |
| ⏳ | Dependency/security update policy | Establish periodic dependency vulnerability review and controlled upgrades rather than only updating during feature work. |

## 21.6 File Security, Storage, and Data Governance

Current repository facts:

- managed private storage, magic-byte validation for major managed flows, checksum/integrity metadata, direct `/uploads` blocking, and storage readiness tooling already exist;
- canonical document-lifecycle documentation still lists malware/CDR and retention/deletion policy as unresolved;
- several legacy path-based document models remain storage debt.

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ / 🟡 | Managed private storage foundation | Significant DL work is accepted; remaining legacy storage debt is already tracked. |
| ⏳ | Malware scanning / CDR decision | Decide and implement the institution-approved file scanning/quarantine strategy before production exposure to untrusted uploads. |
| ⏳ | Upload quarantine/failure handling | Unsafe/failed-scan files must never become authoritative workflow evidence. |
| ⏳ | Storage capacity alerts | Configure capacity thresholds and operational alerts before disk pressure causes failed uploads or data loss. |
| ⏳ | Integrity/orphan operations | Run and operationalize existing readiness/integrity tooling; define operator response to missing/orphan/mismatched objects. |
| ❓ | Records retention/deletion policy | Define retention periods for applications, student records, defense documents, raw research data, logs, and generated official records. |
| ✅ / 🟡 | Privacy/access policy | **Repository publication & access rules settled via PR #74 (`9533447f`):** public catalog exposes metadata/abstract/citations only; published Approved Manuscripts and Research Instruments require EARIST sign-in for preview/download; Student submissions require Admin validation before publication; legacy respondent datasets remain restricted to Admin and authoring Student. Institutional retention timelines remain tracked under P9. |
| ⏳ | Legacy storage migration plan | Prioritize remaining path-only models when they become production blockers; do not silently assume DL metadata covers every file-bearing model. |

## 21.7 Production QA and Release Acceptance

| Status | Item | Current / target state |
| --- | --- | --- |
| ⏳ | End-to-end role journeys | Execute realistic Applicant → Student → Adviser → Defense → completion scenarios using production-like data and permissions. |
| ⏳ | Multi-user defense QA | Perform real concurrent Chairman/Panelist/Rapporteur/Admin browser QA for defense collaboration/signing, not only unit/source verification. |
| ⏳ | Authorization regression matrix | Verify every major route/action against unauthorized roles and cross-student/cross-defense access attempts. |
| ⏳ | Browser/responsive/accessibility gate | Establish supported browser/device baseline and complete keyboard/accessibility/responsive checks for critical workflows. |
| ⏳ | Performance/load test | Measure realistic concurrent use, large PDFs/files, defense polling/realtime, exam submissions, and Admin lists before production sizing. |
| ⏳ | Production smoke test | After each release, verify authentication, database connectivity, representative document upload/download, email/notification path, and critical dashboard/defense flows. |

---

# 22. Additional Functional Gaps Found During Production Review

| Status | Item | Current / target state |
| --- | --- | --- |
| ✅ / 🟡 | Comprehensive Exam history/strike behavior | Merged via PR #62 (`f77b7dd1`): `CompExamRecord` logs sequential attempts (`Attempt 1..3`) instead of overwriting rows, enforces the Graduate School Manual §7.15.4 3-attempt rule with automatic `Student.admissionStatus = "DISMISSED"` on the 3rd failed attempt, unlocks Title Defense (§7.17.1) on pass, supports audited latest-attempt correction (with thesis-record downgrade guard), dispatches live in-app `EXAM_RESULT` notifications, and wires Email (`comp_exam_recorded`) + PDF certificate metadata foundations (`certificateNumber`, `CompExamCertificateService`). |
| ⏳ | Written Comprehensive Examination Official PDF Certificate Template | **Soft copy template received from client (`2026-12-07` — Ready to implement, §15.2 P6):** Implement the official EARIST Graduate School PDF renderer in `CompExamCertificateService.renderCertificatePdf` (replacing the `501 TEMPLATE_PENDING` guard) and unhide Admin and Student certificate View/Download controls (live SMTP `comp_exam_recorded` dispatch already merged via PR #67). |
| ⏳ | Written Comprehensive Examination 10-Item Grading Sheet | **Client-noted (`2026-12-07` — Pending sample grading sheet from client, §15.2 P6):** Client confirmed WCE uses a 10-item scoring structure (highest = 10, totaled at the end). Awaiting the sample WCE grading sheet from the client before updating `CompExamRecord` scoring fields/UI. |
| 🟡 | Committee Report Official PDF Format (GS Form No. 22 Layout Alignment) | Interim system-generated EARIST Committee Report PDF (`GET /api/thesis/defense/:scheduleId/records/committee-report/pdf`, `committee-report.renderer.ts`) is **accepted & merged on `main` via PR #76 (`70cb590b`)** across Admin Defense Records, Faculty Defense Workspace, and Student Rapporteur Report panel using the shared two-logo EARIST header, frozen rich-text body, and embedded committee e-signatures (intentionally omitting any unverified QSF form code). Once the official EARIST GS Form No. 22 paper layout/template is supplied, update `committee-report.renderer.ts` to match the exact institutional paper layout and official form code/revision footer. |
| ✅ | Account disable/reactivate policy | **Accepted & merged via PR #66 (`7cd3fbba`):** Added `User.tokenVersion` (`20261121010000_user_token_version_session_invalidation`) with live `isActive`/`panelist.isActive`/`tokenVersion` validation in REST `authenticateJWT` and Defense Socket.IO handshake/delivery, proactive socket disconnection, frontend `/login?reason=deactivated` redirect, and post-password-verification deactivated-account login messaging across all 4 roles (`c01a2843`); added Faculty deactivation handoff impact checks (`GET /api/admin/panelists/:id/deactivation-impact`) with hard-block on `IN_PROGRESS`/`AWAITING_CONCLUSION` defenses, confirmation dialog with `SCHEDULED` defenses / active advisees / pending requests summary, and `USER_ACCOUNT_DEACTIVATED`/`USER_ACCOUNT_REACTIVATED` audit entries. |
| ⏳ | Operator/system configuration inventory | Identify which production values must be Admin-configurable versus environment-only: adviser caps, academic master data, institutional officials, schedules/windows, email settings, and other confirmed policy values. Avoid hardcoding institutional policy. |

---

# 23. System Wording, Terminology, and Content Consistency

This is a cross-cutting UI/UX requirement. The system should not expose inconsistent, overly technical, stale, or role-confusing language even when the underlying workflow is correct.

Canonical wording guidance is governed by [USER_FACING_COPY_SOURCE_OF_TRUTH.md](USER_FACING_COPY_SOURCE_OF_TRUTH.md). The UI/UX playbook references that source for visible wording; this checklist tracks remaining system-wide application.

| Status | Item | Current / target state |
| --- | --- | --- |
| ⏳ | System terminology audit | Review visible labels, statuses, buttons, helper text, dialogs, empty states, errors, and navigation across Applicant, Student, Faculty, and Admin surfaces. |
| ✅ | Panelist → Faculty wording migration | Completed in PR #49 (`4abbf3b8`) across login, routes, sidebar, and portals while preserving defense-committee `Panelist` assignment terminology. |
| ⏳ | User-facing vs implementation language | Keep API/model/internal lifecycle terms out of ordinary UI unless they serve a real administrative/audit need. |
| ⏳ | Consistent action verbs | Use one accepted phrase for the same action across pages, dialogs, notifications, and emails. |
| ⏳ | Consistent status labels | Map raw enums/internal states to clear user-facing wording without changing domain meaning. |
| ⏳ | Role-aware wording | Copy must reflect the actor's actual responsibility and avoid describing permissions/actions that the actor does not own. Never tell an Admin to “contact the schedule administrator” when the Admin already owns schedule management. |
| ⏳ | Microcopy compression | Status/helper/empty-state copy should use the shortest truthful wording: one state, one message; do not restate inverse conditions, obvious consequences, or surrounding dialog/page context. |
| ⏳ | Blocked-state explanations | When an action is unavailable, state the authoritative blocker directly. Add the next responsible actor/action only when genuinely useful and not already obvious from nearby controls. |
| ⏳ | Irreversible-action copy | Confirmations for finalize/sign/conclude/reject/reactivate/permission-change actions must state the real consequence clearly. |
| ⏳ | Error and recovery copy | Replace generic or technical errors with concise, actionable messages while preserving safe server-side detail handling. |
| ⏳ | Email/notification wording consistency | Email subjects/bodies and in-app notifications should use the same approved terminology as the portal. |
| ⏳ | Official-document wording boundary | Generated official forms follow the official EARIST template/approved exceptions; portal wording changes must not silently rewrite official form language. |
| ⏳ | Accessibility/plain-language pass | Labels, instructions, and validation messages should remain concise, understandable, and compatible with accessible controls. |
| ⏳ | Wording regression review | Every UI/UX package should include a terminology/copy check so fixed wording does not drift back on later pages. |

## Wording authority

Use [USER_FACING_COPY_SOURCE_OF_TRUTH.md](USER_FACING_COPY_SOURCE_OF_TRUTH.md) for canonical microcopy rules, approved examples, role-aware information boundaries, and the required copy-review gate.

This checklist should track completion/status only; do not duplicate detailed examples here because duplicate wording guidance can drift.

The wording audit must preserve institutional and academic terminology. It is a consistency/refinement task, not permission to rename confirmed EARIST concepts casually.
