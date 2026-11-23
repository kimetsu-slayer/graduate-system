# Design Specification & Phased Implementation Plan: STRIKE Plagiarism & AI-Generated Content API Integration

**Feature Branch:** `feat/strike-plagiarism-v2` (branched from `main` at `e7da5d73`)  
**Date:** 2026-11-23  
**Upstream API Authority:** Official `Plagiat.pl - API v3.0.39` (`https://lmsapi.plagiat.pl`)  
**Research Objective Addressed:**
- **Specific Objective 8:** Integrate the STRIKE Application Programming Interface (`StrikePlagiarism.com` / `Plagiat.pl`) for plagiarism and Artificial Intelligence (AI) generated content detection of submitted research manuscripts.

**Supporting Authorities:**
- `docs/superpowers/GSIS_IMPLEMENTATION_CHECKLIST.md` (§14, §15.1 Obj. 8, §15.2 P4)
- `docs/superpowers/USER_FACING_COPY_SOURCE_OF_TRUTH.md`
- `docs/superpowers/ui-ux/SYSTEM_UI_UX_PLAYBOOK.md`
- `docs/superpowers/ENGINEERING_VERIFICATION_POLICY.md`
- `backend/src/services/strike-policy.ts` (centralized Final Defense STRIKE gate)
- `backend/src/services/student-thesis-journey.rules.ts` (5-step Student Thesis Journey)
- `backend/src/storage/` (`DL-0..DL-12` Managed Private Storage)

---

## 1. Official Plagiat.pl / StrikePlagiarism API v3.0.39 Contract

Grounded directly in the official Plagiat.pl API v3.0.39 documentation (`https://lmsapi.plagiat.pl`):

| Operation | Official Endpoint | Request & Exact Response Contract |
| :--- | :--- | :--- |
| **Upload Document** | `POST /api/v2/documents/add` (`multipart/form-data`) | Sends `APIKEY`, `action="check"`, `title`, `author`, `coordinator`, `faculty="Graduate School"`, `unitName` (program), `userId`, `documentKind` (`"1"` = Doctoral thesis, `"2"` = Master's thesis), **`aiDetection="true"`**, optional `callback` URL, and binary `file` (`application/octet-stream`). Returns `{ status: "new", message, id: "<GUID>" }`. |
| **Get Metadata & Scores** | `GET /api/v2/documents?APIKEY=<key>&id=<id>` | Returns JSON with `report-ready` (boolean), `status`, `factor1`, `factor2`, `internetSourcesFactor`, `localSourcesFactor`, `refbooksSourcesFactor`, `quotationsFactor`, **`aiDetectionFactor`**, **`aiContentIndicator`**, `foreign-alphabet-alert`, `whiteCharacterCount`, `microspaceCount`, `md5sum`, `indexed`. *(AI fields appear when AI Content Detection is enabled on the institutional license and analysis completes.)* |
| **Download Similarity PDF Report** | `GET /api/v2/documents/report?APIKEY=<key>&id=<id>&pdf=true&short=false` | Returns official binary **PDF** (`%PDF-`). HTML reports are deprecated by Plagiat.pl (`v2.9.0+`); if an older endpoint returns HTML, fall back safely to attachment-only download (never raw inline HTML). |
| **Download AI Content PDF Report** | `GET /api/v2/documents/report?APIKEY=<key>&id=<id>&pdf=true&ai=true` | Best-effort retrieval of the dedicated **AI Content Detection PDF Report** (`v2.9.0+`, requires `pdf=true` and AI module enabled on license). |
| **Interactive Report Token (View-Only)** | `POST /report/api/token` (`application/json`) | Sends `{ documentId, apiKey, viewOnly: true, userId, userName }` server-side; returns a 24-hour JWT so authorized users can open `https://lmsapi.plagiat.pl/report/?auth=<jwt>` **without exposing the API key or rendering external HTML on our origin**. |
| **Webhook Callback** | `POST /api/thesis/plagiarism/webhook?token=<secret>` | Plagiat.pl sends `multipart/form-data` with field `id`; our endpoint validates `token` via `timingSafeEqual` against `STRIKE_WEBHOOK_SECRET`, resolves the thesis strictly via DB lookup of `externalDocumentId`, triggers sync, and responds `{ status: "new", message: "Notification received" }`. |
| **Admin Diagnostic Ping** | `GET /api/v2/documents?APIKEY=<key>` | `200` or `400` (missing/unknown ID) = active valid API key; `403` = invalid/expired API key. Restricted strictly to `ADMIN`. |

---

## 2. Security & Workflow Defects Fixed from Legacy PR (`ce4618a2`)

1. **IDOR / Broken Access Control Fixed:** Every thesis endpoint enforces strict ownership/relationship (`STUDENT` = own thesis only; `ADVISER`/`FACULTY` = active advisees only; `ADMIN` = all). Clients **cannot** supply an arbitrary `externalDocumentId` to sync — the backend reads `PlagiarismResult.externalDocumentId` strictly from MySQL.
2. **Unauthenticated Spoofable Webhook Fixed:** Webhook fails closed (`401`/`503`) unless `STRIKE_WEBHOOK_SECRET` is configured and verified via constant-time comparison, and parses Plagiat.pl's actual `multipart/form-data` (`id`) format.
3. **Stored XSS Eliminated:** Requests official **PDF reports** (`pdf=true`) stored in Managed Private Storage (`DL-0..DL-12`), removes inline `.html` serving from `StorageService`, and serves any legacy/fallback HTML strictly with `Content-Disposition: attachment` + `Content-Security-Policy: sandbox` + `X-Content-Type-Options: nosniff`. Interactive inspection uses Plagiat.pl's official hosted viewer via short-lived `viewOnly: true` JWT (`/report/api/token`).
4. **Path Traversal & Bypassed Managed Storage Eliminated:** Reports are stored exclusively via `storageService.putObject(...)` (`category: "plagiarism-reports"`), with strict `externalDocumentId` validation and zero weakening of `LocalStorageProvider`.
5. **Chicken-and-Egg Manuscript Bug Fixed:** Step 4 (`/student/thesis/strike`) allows direct upload of the **Chapters 1–5 Final Manuscript** (`ThesisDocument` `docType = FINAL_MANUSCRIPT`) and binds `PlagiarismResult` to the exact `thesisDocumentId` + `documentChecksumSha256`. STRIKE never silently falls back to `TITLE_PROPOSAL` or `PROPOSAL_CHAPTERS`. Once eligible, Step 5 (`/student/thesis/final`) automatically reuses the same STRIKE-cleared `FINAL_MANUSCRIPT`.
6. **Persistent Async Tracking:** `PlagiarismResult` persists `status` (`SUBMITTED`, `PROCESSING`, `COMPLETED`, `FAILED`) and `externalDocumentId` in MySQL so page reloads or logouts never lose in-flight jobs.
7. **Strict 1-to-1 Student Policy + Audited Admin Re-Check Grant (Credit Protection):**
   - Each thesis starts with a default **`strikeAllowedChecks = 1`** (1-to-1 student check allowance).
   - Once a student consumes their 1 completed check (whether Passed `< 20%` or Above Threshold `>= 20%`), **student self-submission is locked** (`409 Conflict`).
   - Technical/network failures (`status = FAILED` with no completed report) do **not** consume the 1-to-1 allowance.
   - If a manuscript exceeds the similarity threshold (`>= 20%`) or requires revision re-checking after institutional review, **only an Administrator** can execute `POST /api/thesis/plagiarism/:thesisId/grant-recheck` (mandatory reason + `AuditLog` event `PLAGIARISM_RECHECK_GRANTED`), incrementing `strikeAllowedChecks` by `+1` and requiring a **new revised manuscript file** (different `documentChecksumSha256`) before re-submission.
8. **AI-Generated Content Detection Integrated:** Submits `aiDetection="true"`, persists `aiDetectionFactor` and `aiContentIndicator` from Plagiat.pl metadata, downloads the optional AI PDF Report (`pdf=true&ai=true`), and surfaces AI indicators alongside the full report to guide **Adviser & Admin human judgment** (consistent with EARIST Manual §15 AI Research Ethics Policy and Plagiat.pl guidance).

---

## 3. Additive Database Schema (`backend/prisma/schema.prisma`)

Additive migration `20261123080000_strike_plagiarism_tracking`:
- Add `strikeAllowedChecks Int @default(1) @map("strike_allowed_checks")` on `ThesisRecord`.
- Add enum `PlagiarismCheckStatus { SUBMITTED, PROCESSING, COMPLETED, FAILED }`.
- Extend `PlagiarismResult` with nullable/defaulted columns:
  - `thesisDocumentId String?` (FK → `ThesisDocument`, `onDelete: SetNull`)
  - `documentChecksumSha256 String? @db.VarChar(64)`
  - `externalDocumentId String? @db.VarChar(128)`
  - `status PlagiarismCheckStatus @default(COMPLETED)`
  - `reportStorageKey String? @db.VarChar(512)`
  - `reportMimeType String? @db.VarChar(100)`
  - `aiReportFilePath String? @db.VarChar(512)`
  - `aiReportStorageKey String? @db.VarChar(512)`
  - `factor1 Decimal? @db.Decimal(6, 4)`
  - `factor2 Decimal? @db.Decimal(6, 4)`
  - `aiDetectionFactor Decimal? @db.Decimal(6, 4)`
  - `aiContentIndicator Decimal? @db.Decimal(6, 4)`
  - `similarityThreshold Decimal @default(20.00) @db.Decimal(5, 2)`
  - `submittedById String?` (FK → `User`, `onDelete: SetNull`)
  - `completedAt DateTime?`
  - `failureReason String? @db.VarChar(500)`

### System Settings (`SystemSetting` Table)
- `strike_before_final_required`: `"true"` | `"false"` (DB override → `process.env.STRIKE_BEFORE_FINAL_REQUIRED` → `false`)
- `strike_similarity_threshold`: numeric string, default `"20"` (range `1`–`50`)
- `strike_ai_advisory_threshold`: numeric string, default `"20"` (range `1`–`100`, advisory highlight only)

---

## 4. API Routes & Access Control (`/api/thesis/plagiarism`)

| Method & Path | Authorized Roles | Behavior |
| :--- | :--- | :--- |
| `GET /health` | `ADMIN` | Tests StrikePlagiarism connectivity & configuration without exposing secrets. |
| `GET /my-status` | `STUDENT` | Returns student's active thesis, current `FINAL_MANUSCRIPT`, remaining 1:1 check allowance, active/latest `PlagiarismResult`, exact-document match flag, and history. |
| `GET /:thesisId` | `STUDENT` (owner), active assigned `ADVISER`/`FACULTY`, `ADMIN` | Returns STRIKE status, scores (`similarityPercentage`, `factor1`, `factor2`, `aiDetectionFactor`, `aiContentIndicator`), allowance (`usedChecks`/`allowedChecks`), report availability (Similarity PDF + AI PDF + Interactive View token capability), and attempt history. |
| `POST /:thesisId/upload-manuscript` | `STUDENT` (owner) | Uploads Chapters 1–5 PDF (`FINAL_MANUSCRIPT`) via `secure-upload` + Managed Private Storage; requires Proposal Defense completed + finalized Proposal RAP. |
| `POST /:thesisId/submit` | `STUDENT` (owner) or `ADMIN` | Enforces Proposal complete, `FINAL_MANUSCRIPT` present, 1:1 check allowance (`completedCount < strikeAllowedChecks`), no in-flight check, no duplicate `documentChecksumSha256`, rate limit (`5/hr`), calls `POST /api/v2/documents/add` (`aiDetection="true"`, `documentKind="1"|"2"`), persists `SUBMITTED` row, writes `AuditLog`. |
| `POST /:thesisId/sync` | `STUDENT` (owner), active assigned `ADVISER`/`FACULTY`, `ADMIN` | Polls Plagiat.pl using server-stored `externalDocumentId`; on `report-ready`, downloads Similarity PDF (`pdf=true&short=false`) + best-effort AI PDF (`pdf=true&ai=true`) into Managed Private Storage, computes `isEligible`, marks `COMPLETED`, logs `AuditLog`, and sends `PLAGIARISM_RESULT` notification. |
| `POST /:thesisId/interactive-token` | `STUDENT` (owner), active assigned `ADVISER`/`FACULTY`, `ADMIN` | Calls `POST /report/api/token` with `viewOnly: true` and returns `{ url: "https://lmsapi.plagiat.pl/report/?auth=..." }` for safe hosted viewing. |
| `POST /:thesisId/grant-recheck` | `ADMIN` | Audited Admin-only override (`reason` required, min 5 chars) that increments `ThesisRecord.strikeAllowedChecks` by `+1` and logs `PLAGIARISM_RECHECK_GRANTED` + notifies Student. |
| `POST /webhook` | Secret token (`STRIKE_WEBHOOK_SECRET`) | Parses Plagiat.pl `multipart/form-data` `id`, validates secret token via `timingSafeEqual`, triggers sync, returns `{ status: "new", message: "Notification received" }`. |

Document streaming via existing `GET /api/documents/plagiarism-result/:id` (and `plagiarism-ai-report/:id`) updated so owning `STUDENT`, active assigned `ADVISER`/`FACULTY`, and `ADMIN` can securely download/view the PDF reports (with strict `attachment` + `sandbox` CSP for any HTML fallback).

---

## 5. Portal UI/UX Integration

1. **Student Portal (`/student/thesis/strike`):**
   - Current Final Manuscript panel with inline PDF upload/replace (locked when already cleared & passing unless Admin grants re-check).
   - Strict 1-to-1 Check Allowance badge (`1 of 1 check available` / `Allowance used — contact Graduate School Office for re-check`).
   - Persistent in-flight status banner with manual **Check Status** button + automatic polling every 15s while `SUBMITTED`/`PROCESSING`.
   - Result Summary Card: **Similarity %** (`Passed < 20%` vs `Above Threshold >= 20%`), **AI Content Indicator** (numeric score when returned by Plagiat.pl + advisory notice per Manual §15), **Similarity PDF**, **AI PDF** (when available), and **Open Interactive Report (View-Only)** buttons.
   - Seamless handoff to `/student/thesis/final` reusing the cleared `FINAL_MANUSCRIPT`.
2. **Adviser & Admin Views:**
   - Reusable `StrikeClearanceCard` component mounted on Adviser Final Review (`/faculty/adviser-reviews`) and Admin Defense/Thesis Review showing Similarity %, AI Indicator, Exact-Manuscript Match badge, PDF/Interactive Report links, **Sync Status** (if processing), and Admin-only **Grant Re-Check (+1)** modal (with mandatory reason).
   - **Admin System Settings (`/admin/settings`):** New **STRIKE Plagiarism & AI Policy** card to configure `Require STRIKE Before Final Defense`, `Max Similarity Threshold (%)`, `AI Review Advisory Threshold (%)`, and Admin-only **Test STRIKE Connection** button.

---

## 6. Phased Implementation & Verification

1. **Phase 1 — Schema, Policy & Storage Foundation:** Prisma migration (`strikeAllowedChecks`, extended `PlagiarismResult`), DB-backed `strike-policy.ts`, exact-`FINAL_MANUSCRIPT` eligibility checks in `student-thesis-journey.service.ts` and `final-adviser-review.service.ts`, and `DocumentService` Adviser+Student+Admin access + XSS-safe report streaming.
2. **Phase 2 — Plagiat.pl v3.0.39 Client, Service, Controller & Routes:** Native `fetch`/`FormData` `StrikePlagiarismClient`, hardened `PlagiarismService` (1:1 allowance, SHA-256 dedup, rate limiting, `AuditLog`, `PLAGIARISM_RESULT` notifications, Admin `grant-recheck`, interactive JWT token, secret-verified webhook), controller, and routes.
3. **Phase 3 — Student, Adviser & Admin UI:** Upgraded `/student/thesis/strike`, reusable `StrikeClearanceCard` on Adviser & Admin portals, and Admin Settings STRIKE Policy section.
4. **Phase 4 — Verification:** Comprehensive Vitest unit/security/IDOR/1:1-policy/mock-API tests, `npm run build` (backend & frontend), ESLint, and live connection/smoke verification (if local `.env` key is configured).
