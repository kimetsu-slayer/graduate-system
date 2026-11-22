# Design Specification & Phased Implementation Plan: Real OCR-Based COR Extraction & `/admin/exam/cor` UI/UX Redesign

**Feature Branch:** `feat/cor-ocr-extraction-and-ui-redesign` (branched from `main` at `469eb212`)  
**Date:** 2026-11-22  
**Research Objective Addressed:**
- **Specific Objective 7:** Integrate Optical Character Recognition (OCR) technology to automatically extract student information from uploaded Certificates of Registration (COR).

**Supporting Authorities:**
- `docs/superpowers/GSIS_IMPLEMENTATION_CHECKLIST.md` (§13, §15.1, §15.2 P2)
- `docs/superpowers/USER_FACING_COPY_SOURCE_OF_TRUTH.md`
- `docs/superpowers/ui-ux/SYSTEM_UI_UX_PLAYBOOK.md`
- `docs/superpowers/ENGINEERING_VERIFICATION_POLICY.md`

---

## 1. Problem Statement & Current System Gaps

### 1.1 Backend Extraction Gaps (Objective 7 Incomplete)
1. **Image & Scanned PDF Uploads Blocked from Extraction:**
   - Although `/applicant/cor-upload` and `CorService.uploadCor()` accept `application/pdf`, `image/jpeg`, and `image/png`, `CorExtractionService.processUpload()` immediately short-circuits any `image/jpeg` or `image/png` upload to `status: "MANUAL_REQUIRED"`, `method: "MANUAL"` with `"Native PDF extraction does not apply to this upload; manual review required."`
   - When an Applicant uploads a **Scanned PDF** (image-only PDF without a digital text layer), `NativePdfTextExtractor` returns empty text and falls through to `UnavailableOcrExtractor` (which returns `isAvailable() === false`), resulting in `status: "MANUAL_REQUIRED"`.
2. **OCR Engine Unwired:**
   - `tesseract.js` (`^7.0.0`) is already listed in `backend/package.json`, and `OcrExtractor` is defined in `backend/src/extraction/ocr.extractor.ts`, but only the `UnavailableOcrExtractor` stub exists.
   - No image preprocessing or PDF page rasterization is wired to convert scanned PDFs and photographed/screenshot COR images into clean OCR text.
3. **OCR Noise Sensitivity in `earist-cor.parser.ts`:**
   - `earist-cor-parser@2` handles native TCPDF overprint duplication (`Registration No :Registration No :`), but OCR output on scanned or photographed CORs can introduce punctuation/spacing variance (e.g., `Student No.` or `Student No ;`, `1`/`I`/`l` or `0`/`O` in predictable patterns, or line wrapping inside the `"STUDENT GENERAL INFORMATION"` table).
4. **Confidence Score Not Surfaced:**
   - `CorExtraction` and `/api/cor/pending` do not surface the OCR confidence score (`0–100%`) or clean method distinction (`NATIVE_PDF` vs `OCR`) needed for Admin transparency and Objective 7 research evaluation.

### 1.2 `/admin/exam/cor` UI/UX Redundancies & Friction
1. **Triple-Repeated Metadata & Status Badges:**
   - Applicant Name, Program, Filename, Upload Date, and `ExtractionStatusBadge` are repeated across (a) the left queue card, (b) Section A (`Review COR — Name`), and (c) Section B (`Uploaded COR`).
2. **Hidden Document Requiring Modal Popup (`View COR`):**
   - The Admin's primary task is visual verification of the COR against the extracted fields, yet the COR document is hidden behind a modal dialog (`DocumentViewer`) that covers the form inputs when opened.
3. **Redundant `Registration Number` Input Field (Owner-Confirmed Removal):**
   - On the official EARIST COR, `Registration No` (e.g., `2526212334`) is a per-semester transaction number, whereas `Student No` (e.g., `241-14212M`) is the permanent student identifier used for Student Portal login and official forms.
   - Asking the Admin to review and type `Registration Number` alongside `Student Number` in a separate `Student Record Details` card adds unnecessary friction.
   - **Owner Decision (Option A):** Remove `Registration Number` from the Admin form inputs completely. If `suggestions?.registrationNumber` is extracted in the background, pass it silently in the verification payload (or omit if absent) without cluttering the UI. Also remove the erroneous `registrationNumber: params.syncStudentNumberOnCor` overwrite in `admin-student.repository.ts`.
4. **Oversized Per-Field 2-Column Comparison Cards:**
   - `Name`, `Email`, `Program`, and `Curriculum` each render a large bordered sub-card with a left `"Current Applicant Record"` column and a right `"Confirmed COR Information"` column, forcing deep vertical scrolling before the Admin reaches `Student Number` and `Verify COR`.
   - **Owner Decision (Option A for Name):** Consolidate all confirmation fields into **one clean form card**, with `Surname *`, `First Name *`, and `Middle Name / Initial` in a compact 3-column row, and show subtle inline comparison captions (`Applicant registered as: ...`) + `StatusBadge` (`Match` / `Different`) without redundant 2-column sub-cards.
5. **Internal Engineering Strings Exposed in UI:**
   - `<details> Extraction Details` exposes raw package versions (`pdfjs-dist@6.3.289:native-1`, `earist-cor-parser@2`) to the Admin, violating `SYSTEM_UI_UX_PLAYBOOK.md` and `USER_FACING_COPY_SOURCE_OF_TRUTH.md`.

---

## 2. Target Architecture & Design Specification

### 2.1 Zero-Migration Persistence Strategy
- **No Prisma schema migration is required.**
- `CorExtraction` (`cor_extractions`) already stores:
  - `status`: `PENDING | PROCESSING | COMPLETED | MANUAL_REQUIRED | FAILED`
  - `method`: `NATIVE_PDF | OCR | MANUAL`
  - `extractorVersion`: string (e.g., `pdfjs-dist@6.3.289:native-1` for native PDF, or `tesseract.js@7:ocr-1:conf=94` / structured JSON or pages metadata for OCR confidence)
  - `parserVersion`: string (`earist-cor-parser@2`)
  - `pages`: JSON array of `ExtractedPage` (can include per-page `confidence?: number`)
  - `suggestions`: JSON (`CorExtractionSuggestions`)
  - `diagnostic`: controlled path-free string
- `CorExtractionResult` and the `/api/cor/pending` DTO will compute and expose `confidence: number | null` (derived from `pages` or `extractorVersion` for `OCR`, `100` or `null` for `NATIVE_PDF`) so both new and historical rows work seamlessly without any database table alteration.

### 2.2 Phase 1 — Real Hybrid OCR Pipeline (`backend/src/extraction/`)

#### 1. Hybrid Orchestration Order (`CorExtractionService`)
1. **`application/pdf` Uploads:**
   - **Step 1A (Primary — Native Digital PDF):** Run `NativePdfTextExtractor` (`pdfjs-dist`). If `hasUsefulNativeText(native.text)` is true (`>= 20` non-whitespace chars), parse immediately with `parseEaristCorText(native.text)` and persist `status: "COMPLETED"`, `method: "NATIVE_PDF"`.
   - **Step 1B (Automatic Fallback — Scanned / Image-Only PDF):** If `native.text` has `< 20` non-whitespace chars AND `this.ocr.isAvailable()` is true:
     - Rasterize Page 1 of the PDF at high resolution (~2.5x scale / ~180–216 DPI) using `pdfjs-dist` + `@napi-rs/canvas` (or extract embedded page image) and pass the rendered PNG buffer to `TesseractOcrExtractor`.
     - If OCR yields useful text (`hasUsefulNativeText(ocr.text)`), run `parseEaristCorText(ocr.text)` and persist `status: "COMPLETED"`, `method: "OCR"`, `confidence: ocr.confidence`, `suggestions`.
     - If OCR still yields no useful text (e.g., truly blank page), persist `status: "MANUAL_REQUIRED"`, `method: "NATIVE_PDF"` (or `"OCR"`), `diagnostic: DIAGNOSTIC.NO_USEFUL_TEXT`.
2. **`image/jpeg` and `image/png` Uploads:**
   - When `this.ocr.isAvailable()` is true:
     - Persist initial `status: "PROCESSING"`, `method: "OCR"`.
     - Run `TesseractOcrExtractor.extract({ filePath: localPath, mimeType: mime })`.
     - If `hasUsefulNativeText(ocr.text)` is true, run `parseEaristCorText(ocr.text)` and persist `status: "COMPLETED"`, `method: "OCR"`, `confidence: ocr.confidence`, `suggestions`.
     - If OCR yields no useful text, persist `status: "MANUAL_REQUIRED"`, `method: "OCR"`, `diagnostic: DIAGNOSTIC.NO_USEFUL_OCR_TEXT`.
   - When `this.ocr.isAvailable()` is false (e.g., when injected with `UnavailableOcrExtractor` in unit tests that test the disabled boundary):
     - Preserve existing fallback behavior (`status: "MANUAL_REQUIRED"`, `method: "MANUAL"`, `diagnostic: DIAGNOSTIC.NON_PDF`).

#### 2. Image Preprocessing & Region Optimization (`sharp` + `@napi-rs/canvas` + `tesseract.js`)
- **Full-Page + Header-Region Dual/Preprocessed Strategy:**
  - The official EARIST COR layout places all 8 target fields (`Registration No`, `Student No`, `Name`, `College`, `Program`, `Gender`, `Major`, `Curriculum`, `Age`, `Year Level`, `Email Address`) in the upper **45% of Page 1** (above the `CODE / SUBJECT TITLE / ASSESSED FEES` tables).
  - Using `sharp`:
    1. Auto-orient (`rotate()`), convert to grayscale (`grayscale()`), normalize contrast (`normalize()`), and upscale low-resolution images to at least `1800px` width (`resize({ width: 1800, withoutEnlargement: false })`) with mild sharpening (`sharpen()`).
    2. Run `tesseract.js` (`eng`) on the preprocessed image buffer.
    3. Record overall recognition confidence (`0–100`, rounded integer).

#### 3. OCR-Tolerant Parser Enhancements (`earist-cor.parser.ts`)
- Maintain 100% backward compatibility with all existing `earist-cor.parser.test.ts` cases and `EARIST_COR_PARSER_VERSION = "earist-cor-parser@2"`.
- Enhance regex tolerances for common OCR artifacts:
  - Allow `.` or `;` or `|` alongside `:` after labels (e.g., `Student No. :`, `Student No ;`, `Email Address;`).
  - Handle OCR space insertion/omission in `Student No` (e.g., `241 - 14212M` → `241-14212M`) and `Curriculum` (`2024 - 2025` → `2024-2025`).
  - Tolerate OCR reading `Email Address` with minor label noise while strictly validating email format.

---

### 2.3 Phase 2 — `/admin/exam/cor` UI/UX Redesign (`frontend/src/app/(portal)/admin/exam/cor/page.tsx`)

#### 1. Information Hierarchy & Workspace Layout
- **Left Column (`lg:col-span-3` of 12-col grid, or compact list):**
  - **Pending COR Reviews** queue list showing Applicant Name, Program, Upload Date, and a clean Extraction Badge (`Digital PDF`, `OCR · 94%`, `Manual review`, `Extraction failed`).
- **Right Workspace (`lg:col-span-9` of 12-col grid — Split Side-by-Side on Desktop `xl:grid-cols-12`):**
  - **Left Sub-Pane (`xl:col-span-6` — Inline Live COR Document Preview):**
    - Displays the uploaded COR PDF or JPG/PNG **inline immediately** when an applicant is selected (using an authenticated blob fetch, with zoom/open-in-modal `"Expand View"` button that opens `DocumentViewer` when full-screen inspection is desired).
    - No more blind typing or toggling a blocking modal just to read the Student Number!
  - **Right Sub-Pane (`xl:col-span-6` — Single Unified Confirmation Card):**
    - Combines the old Cards A, B, C, D, and E into **one cohesive, scannable card**:
      1. **Card Header:**
         - Title: `Confirm Student Enrollment Record`
         - Subtitle: `Applicant: {applicantName} ({selectedCorData.email})`
         - Right Badge: Clean Extraction Method & Confidence badge (e.g., `Digital PDF Extracted` or `OCR Extracted · 95% confidence` or `Manual Review Required`) — **no raw library version strings (`pdfjs-dist`, `earist-cor-parser@2`)**.
      2. **Section 1 — Student Identity & Contact:**
         - **Student Number \*** (full width or prominent top field, auto-filled from `suggestions?.studentNumber`, placeholder `e.g. 241-14212M`).
         - **Name Row (Compact 3-Column Grid — Option A):**
           - `Surname *` | `First Name *` | `Middle Name / Initial`
           - Header row includes the `StatusBadge` (`Match` / `Different` / `Not extracted`) and a single concise inline caption when different: `Applicant record: {applicantName}`.
         - **Email Address \***:
           - Header row includes `StatusBadge` (`Match` / `Different` / `Not extracted`) and inline caption if different from `selectedCorData.email`.
      3. **Section 2 — Academic Program & Curriculum:**
         - **Program \*** (`<Select>` from `graduatePrograms`, with `StatusBadge` and inline caption showing `COR extracted: {program}` / `Applicant record: {applicantProgramLabel}` when different).
         - **Curriculum Version \*** (`<Select>` from `activeCurriculumVersions`, with `CurriculumBadge` (`Matched from COR` / `Default fallback` / `Manual selection`) and concise resolution note).
      4. **Removed Redundant Fields:**
         - **No `Registration Number` input field** in the form or confirmation dialog (silently forwarded from `suggestions?.registrationNumber` if present, or empty).
         - **No raw `<details> Extraction Details` technical dump** of `extractorVersion` / `parserVersion`. (If a diagnostic message exists on `MANUAL_REQUIRED` or `FAILED`, show it as a clean assistive banner at the top of the card).
      5. **Action Footer:**
         - `Reject COR` (outline destructive) + `Verify COR & Create Student Record` (primary crimson).
- **Existing Contract Compatibility:**
  - Update `backend/tests/unit/services/cor-frontend-credentials.contract.test.ts` only if needed for the owner-approved `registrationNumber` input removal while preserving every security, Program exact-match, Curriculum resolution, and credential-continuity contract lock.

---

### 2.4 Phase 3 — Controlled OCR Accuracy Evaluation Benchmark (`backend/scripts/verify-cor-ocr.mjs`)

To satisfy **Specific Objective 7** and provide reproducible quantitative metrics for the Capstone Manuscript:
- Create `backend/scripts/verify-cor-ocr.mjs` that generates/processes a controlled benchmark suite of EARIST COR documents across **3 input modalities** using the exact EARIST COR layout (including the real structure from the provided COR PDF):
  1. **Modality A — Native Digital PDFs (`NATIVE_PDF`):** 5 representative Graduate School COR PDFs across Doctoral and Master's programs (with and without Major, Old vs New Curriculum, overprinted TCPDF text).
  2. **Modality B — Scanned / Rasterized Image-Only PDFs (`OCR` on PDF):** 5 rasterized image-only PDFs (no embedded text layer) processed through PDF rasterization + `sharp` preprocessing + `tesseract.js`.
  3. **Modality C — COR Images (`OCR` on PNG/JPEG, including simulated scan/photo conditions):** 5 PNG/JPEG COR renders (clean 200 DPI, slight rotation/contrast variation, JPEG compression).
- **Metrics Computed & Printed in Summary Table:**
  - Per-field extraction accuracy (`Student Number`, `Registration Number`, `Surname`, `First Name`, `Middle Name`, `Program`, `Major`, `Curriculum`, `Email Address`).
  - Overall Field Accuracy (%), Exact Record Match Rate (%), Average OCR Confidence Score (%), and Average Processing Latency (ms).

---

## 3. Phased Execution Plan

| Phase | Scope | Verification Gate |
| :--- | :--- | :--- |
| **Phase 1** | **Backend Real OCR Pipeline & Parser Hardening** (`sharp`, `@napi-rs/canvas`, `TesseractOcrExtractor`, scanned-PDF rasterization fallback, JPG/PNG OCR extraction, OCR-tolerant `earist-cor.parser.ts`, confidence projection, and fix `admin-student.repository.ts` `registrationNumber` bug) | Unit tests for `TesseractOcrExtractor`, `CorExtractionService` (Native PDF + Scanned PDF OCR + JPG/PNG OCR + error boundaries), `earist-cor.parser.test.ts`, and `tsc --noEmit`. |
| **Phase 2** | **Frontend `/admin/exam/cor` UI/UX Redesign** (Side-by-side inline COR preview + single compact confirmation card, 3-column Name row, removal of redundant `Registration Number` input & technical version dump, visible `Digital PDF` vs `OCR · X% confidence` badges) | Frontend `tsc --noEmit`, ESLint, `next build`, and `cor-frontend-credentials.contract.test.ts`. |
| **Phase 3** | **Controlled OCR Accuracy Evaluation & Final Verification** (`backend/scripts/verify-cor-ocr.mjs` across Digital PDF, Scanned PDF, and JPG/PNG CORs + checklist documentation update) | Full benchmark execution (`verify-cor-ocr.mjs`), full backend/frontend test suites, and `git diff --check`. |
