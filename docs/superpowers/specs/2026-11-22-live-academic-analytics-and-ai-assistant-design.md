# Design Specification: Live Academic Analytics, Institutional Reports & AI Analytics Assistant

**Feature Branch:** `feat/live-academic-analytics` (branched from `main` at `146d0c5c`)  
**Date:** 2026-11-22  
**Research Objectives Addressed:**
- **Specific Objective 3:** Develop an Academic Analytics and Reporting module that analyzes and presents data related to entrance evaluation performance, comprehensive examination results, and thesis or dissertation progress.
- **Specific Objective 5:** Integrate an Artificial Intelligence powered analytics assistant that assists administrators in interpreting and summarizing academic analytical reports.

**Supporting Authorities:**
- `docs/superpowers/GSIS_IMPLEMENTATION_CHECKLIST.md` (§8, §14, §15)
- `docs/superpowers/USER_FACING_COPY_SOURCE_OF_TRUTH.md`
- `docs/superpowers/ENGINEERING_VERIFICATION_POLICY.md`

---

## 1. Problem Statement & Cleanup Scope

The existing collaborator implementation at `frontend/src/app/(portal)/admin/analytics/page.tsx` is a non-functional mock prototype backed by 662 lines of hardcoded fake data (`frontend/src/lib/mock/analytics-data.ts`). It contains retired workflows, non-existent institutional concepts, duplicate controls, and policy violations that must be removed:

### Explicitly Removed (Out of Scope / Retired / Redundant)
1. **Hardcoded Mock Data:** Delete `frontend/src/lib/mock/analytics-data.ts` completely. All metrics, charts, and reports must be derived strictly from live MySQL records.
2. **Retired Alignment & Bridging Metrics:** Remove `"Admissions & Alignment"`, `alignmentDistribution`, `feederPrograms`, and all bridging/waiver references (retired in PR #59 / PR #60).
3. **Off-Spec STRIKE & Repository Mock Charts:** Remove all STRIKE plagiarism charts (`Monthly Similarity Trend`, `Similarity Brackets`, `High Revision Programs`, `STRIKE Clearance`) and mock Repository charts (`Publications by Department`, `Top Downloaded Manuscripts`, `Citation Downloads`). STRIKE is an external third-party manuscript verification service (Objective 8) and Repository is tracked separately under Objective 4.
4. **Bloated Mock Institutional Reports Tab:** Retire the 627-line `institutional-reports-tab.tsx` (fake `warningSentIds` local-state buttons, fake `maxCapacity` adviser slots, non-existent `department` column).
5. **Redundant Branding & Copy Violations:** Remove `"Dean's Executive Briefing & Decision Support"` and `"In accordance with Capstone Chapter 1 specifications and CHED standards..."`. Rename cleanly to **AI Analytics Assistant** with formal institutional microcopy.
6. **Obsolete Labels & Fake Benchmarks:** Replace `ECAT` with `Entrance Examination`; replace fake program codes (`MSIT`, `MS Crim`, `MAED-EM`, `DIT`) with the live 16 canonical EARIST Graduate School programs; replace hardcoded `Max 50 / Passing Score: 70` with dynamic B8 percentage scores; remove fabricated `"+14.2% vs last cycle"` KPI badges.
7. **Redundant Buttons & Inner Filters:** Remove all duplicate per-card / per-tab `Export CSV`, `Download`, `Print`, and inner program/degree filters. Consolidate into **one Global Filter Bar** and **one top-right Action Group**.
8. **No Semester Dropdown:** Do not assume unverified EARIST semester month boundaries or require Administrators to manually update semester settings every term.

### Explicitly Preserved
- **`react-chartjs-2` + `chart.js` + `frontend/src/lib/chartjs-registry.ts`** (`EARIST_CHART_COLORS`, smooth hover tooltips, and bar/doughnut/line chart animations).
- **Existing EARIST Institutional Design System** (crimson/maroon primary palette, neutral surfaces, low-icon formal typography).

---

## 2. Security, Permissions & Schema Impact

- **Database Migrations:** **ZERO Prisma schema migrations required.**
  - Recurring Academic Year cycle configuration uses the existing `SystemSetting` key-value table (`ACADEMIC_YEAR_START_MONTH`, `ACADEMIC_YEAR_START_DAY`).
  - All analytics and reports read directly from existing authoritative Prisma models (`Student`, `Program`, `EntranceExamApplication`, `EntranceExamScore`, `ExamResultDecision`, `CorUpload`, `CompExamRecord`, `ThesisRecord`, `ThesisTitle`, `DefenseSchedule`, `DefenseConclusion`, `ResidencyTracking`, `AdviserAssignment`, `AdviserRequest`, `Panelist`).
- **Route Authorization:**
  - `GET /api/admin/analytics`, `GET /api/admin/analytics/reports/:reportKey`, and `POST /api/admin/analytics/ai-assistant` require:
    - `authenticateJWT`
    - `requireRole(["ADMIN"])`
    - `requireAdminCapability("analytics.view")`
  - `GET /api/settings/academic-year-cycle` (or existing `GET /api/settings` + `PUT /api/settings/:key`) requires `authenticateJWT`, `requireRole(["ADMIN"])`, and `requireAdminCapability("settings.manage")` for writes.
- **Data Privacy & Grounding:**
  - Analytics endpoints are Admin-only and never expose passwords, tokens, raw e-signature binaries, or unpublished exam answer keys.
  - The AI Analytics Assistant (Phase 4) computes its metrics snapshot **server-side from MySQL** for the requested filters — it never trusts client-supplied numbers.

---

## 3. Phase 1 — Recurring Academic Year Cycle Setting (`System Settings -> Academic Year`)

### 3.1 Pure Domain Rules (`backend/src/services/academic-year-cycle.rules.ts`)
- Stored in `SystemSetting`:
  - `ACADEMIC_YEAR_START_MONTH`: integer `"1"`..`"12"` (nullable/empty if unconfigured)
  - `ACADEMIC_YEAR_START_DAY`: integer `"1"`..`"31"`, validated against the selected month (max `28` for February to avoid leap-year drift)
- **Development Default:** Seed/initialize an editable development default (`Month: 8`, `Day: 1` → August 1) so auto-rollover can be verified immediately during development, with clear helper text in `System Settings` allowing the Administrator to update or clear it once official EARIST dates are confirmed.
- **Auto-Rollover Calculation (`Asia/Manila` wall-clock dates):**
  - Given configured `(startMonth, startDay)` and any date `d` (in `Asia/Manila`):
    - If `(d.month, d.day) >= (startMonth, startDay)`: `startYear = d.year`.
    - Otherwise: `startYear = d.year - 1`.
    - Label: `AY ${startYear}–${startYear + 1}` (if `startMonth === 1 && startDay === 1`, label is `${startYear}`).
    - Inclusive window: `[startYear-startMonth-startDay 00:00:00+08:00, nextStartDate - 1ms]`.
  - **Fallback when Unconfigured (blank):** Falls back cleanly to Calendar Year (`YYYY`, Jan 1 – Dec 31 `Asia/Manila`).
- **Dynamic Available Periods:** Backend scans actual min/max dates across Entrance Exam, Comprehensive Exam, and Thesis records (plus current `Asia/Manila` date) to return the exact list of selectable periods (`All Time` + actual years/AYs with records) — zero hardcoded year lists.

### 3.2 Settings UI Update (`frontend/src/app/(portal)/admin/settings/page.tsx`)
- Upgrade the existing `Academic Year` tab (`settings.manage`):
  - Replace the static hardcoded `2024-2025 / 2025-2026 / 2026-2027` + `Current Semester` dropdowns with a clean **Recurring Academic Year Cycle** card (`Start Month` selector + `Start Day` input + live computed preview e.g., `Active Academic Year: AY 2026–2027 (Aug 1, 2026 – Jul 31, 2027)` + `Clear / Use Calendar Year` option).
  - Preserve existing Enrollment / Defense Period Windows cards cleanly without breaking saved keys.

---

## 4. Phase 2 — Backend Live Analytics & Reports Engine

### 4.1 Endpoints (`backend/src/routes/admin-analytics.routes.ts`, mounted at `/api/admin/analytics`)

#### Common Query Parameters
- `period`: `"ALL"` *(default)* | `"AY_YYYY"` (e.g. `"AY_2026"` for AY 2026–2027) | `"YEAR_YYYY"` | `"CUSTOM"`
- `dateFrom`: `YYYY-MM-DD` *(used when `period === "CUSTOM"`)*
- `dateTo`: `YYYY-MM-DD` *(used when `period === "CUSTOM"`)*
- `degreeLevel`: `"ALL"` *(default)* | `"MASTERS"` | `"DOCTORAL"`
- `programId`: `"ALL"` *(default)* | `<program UUID>`

#### `GET /api/admin/analytics`
Returns the complete live dashboard read model:
- **`meta`**: `{ cycleConfig, activeAcademicYearLabel, availablePeriods, programs, appliedFilters, generatedAt }`
- **`kpis`** *(4 truthful cards, no fabricated cycle-over-cycle deltas)*:
  1. `totalApplicants` — registered applicants in scope + sublabel (`X examinees · Y enrolled`)
  2. `entrancePassRate` — effective pass rate (`(passed + reconsidered) / scored`) + sublabel (`X passed of Y scored`)
  3. `compExamPassRate` — distinct student pass rate (`passed / totalExaminees`) + sublabel (`X passed of Y examinees`)
  4. `thesisProgress` — active thesis students + sublabel (`X active · Y completed`)
- **`entranceEvaluation`**:
  - `summary`: `{ totalApplicants, totalExaminees, passed, passedReconsidered, failed, pendingEvaluation, missed, promotedToEnrolled, passRate, averageScorePercent, averageMcqPercent, averageEssayPercent, highestPassingProgram }`
  - `monthlyTrend`: `Array<{ monthKey, label, applicants, examinees, enrolled }>` (grouped by month in `Asia/Manila`)
  - `passFailBreakdown`: `{ passed, passedReconsidered, failed, pendingEvaluation, missed }`
  - `programPerformance`: `Array<{ programId, programCode, programName, degreeLevel, applicants, examinees, passed, passedReconsidered, failed, pendingEvaluation, enrolled, passRate, avgMcqPercent, avgEssayPercent, avgTotalPercent }>`
  - **Authoritative Rule Reuse:**
    - Effective pass uses `hasEffectiveExamPass()` (`backend/src/services/exam-effective-result.rules.ts`) so `PASSED` and validated `PASSED_RECONSIDERED` match the official Entrance Exam system.
    - Dynamic B8 percentage scoring uses each scored application's frozen `scoringBasis` / `executionConfiguration` (`earned / possible * 100`); legacy rows without maxima are excluded from percentage denominators rather than dividing by fabricated constants.
    - Date anchoring: `EntranceExamApplication.examDate ?? createdAt` (and `Student.createdAt` for unscheduled registered applicants).
- **`comprehensiveExam`**:
  - `summary`: `{ totalExaminees, totalAttempts, passed, failedRetakeEligible, dismissedThirdAttempt, pending, passRate }`
  - `byProgram`: `Array<{ programId, programCode, programName, degreeLevel, examinees, passed, failed, dismissed, pending, passRate }>`
  - `historicalTrend`: `Array<{ monthKey, label, attempts, passed, failed }>` (anchored to `CompExamRecord.examDate ?? createdAt`)
  - `attemptBreakdown`: `Array<{ attemptNumber: 1 | 2 | 3, total, passed, failed, pending }>`
  - **Authoritative Rule:** Matches PR #62 3-attempt sequential tracking (latest attempt defines current student WCE status; 3rd failed attempt = dismissed).
- **`thesisProgress`**:
  - `stageCounts`: `{ title, proposal, final, completed }` — reuses `buildThesisPipeline()` semantics (each student's current latest non-failed `ThesisRecord` so historical attempts are never double-counted; a student with a concluded Final Defense `PASSED` or `admissionStatus === "GRADUATED"` counts under `completed`).
  - `defenseSuccessRates`: `Array<{ stage: "TITLE" | "PROPOSAL" | "FINAL", stageLabel, totalConcluded, passed, redefenseRequired, revisionOrFailed, passRate }>` (from `DefenseConclusion.outcome` joined to `DefenseSchedule.defenseType`, anchored to `DefenseConclusion.concludedAt`).
  - `operationalMetrics`:
    - `completedCount`
    - `averageCompletionDays`: average days from `ThesisRecord.createdAt` to Final Defense `DefenseConclusion.concludedAt` (`null` if 0 completed — displayed as `—`, never fabricated)
    - `delayedStudentsCount`: enrolled students with `residencyStartDate` / `ResidencyTracking` whose elapsed residency is `>= 80%` of `maxResidencyYears` (`Approaching Limit`, within last year) or `> maxResidencyYears` (`Overstaying`), using `Program.maxResidencyYears` (`4` Master's / `6` Doctoral)
    - `pendingRequirementsCount`: active thesis students who currently have a `PENDING` or `REJECTED` defense stage application, or have passed Title Defense without an active `AdviserAssignment`

#### `GET /api/admin/analytics/reports/:reportKey`
Returns live tabular report rows (`{ reportKey, title, generatedAt, appliedFilters, columns, rows, totalRows }`) for all **11 institutional reports** (all respecting the same Global Filters + optional `search` query):

| Report Key | Report Title | Authoritative Source |
| --- | --- | --- |
| `entrance-passers` | Entrance Examination Passers | `EntranceExamApplication` + `EntranceExamScore` + `ExamResultDecision` + `Student` |
| `entrance-non-passers` | Entrance Examination Non-Passers, Pending & Missed | `EntranceExamApplication` + `EntranceExamScore` + `Student` |
| `entrance-program-summary` | Entrance Evaluation Program Summary | Aggregated per `Program` |
| `comp-exam-passers` | Comprehensive Examination Passers | `CompExamRecord` (`PASSED`) + `Student` |
| `comp-exam-non-passers` | Comprehensive Examination Non-Passers & Dismissals | `CompExamRecord` (latest `FAILED` / 3rd-attempt `DISMISSED`) + `Student` |
| `comp-exam-program-summary` | Comprehensive Examination Program Summary | Aggregated per `Program` |
| `thesis-masterlist` | Thesis & Dissertation Progress Masterlist | Latest `ThesisRecord` + `ThesisTitle` + `AdviserAssignment` + latest `DefenseConclusion` |
| `thesis-completed` | Completed Theses & Dissertations | Concluded Final Defense `PASSED` / `GRADUATED` |
| `thesis-delayed` | Delayed / Residency Risk Students | `Student` + `ResidencyTracking` + `Program.maxResidencyYears` |
| `thesis-pending-requirements` | Students with Pending Thesis Requirements | Active `ThesisRecord` + `AdviserAssignment` / application blockers |
| `faculty-adviser-load` | Faculty Adviser Load Summary | Active Internal `Panelist` + active `AdviserAssignment` |

---

## 5. Phase 3 — Redesigned `/admin/analytics` UI & Cleanup

### 5.1 Files Removed
- `frontend/src/lib/mock/analytics-data.ts`
- `frontend/src/components/admin/analytics/admissions-tab.tsx`
- `frontend/src/components/admin/analytics/institutional-reports-tab.tsx`

### 5.2 Redesigned Component Architecture (`frontend/src/components/admin/analytics/`)
- **`analytics-header.tsx`**:
  - Formal `PageHeader` (`Academic Analytics & Reports`, concise institutional subtitle).
  - Single top-right Action Group (3 buttons max): `AI Analytics Assistant` toggle · `Export CSV` (exports active tab or selected report) · `Print Report`.
  - Single Global Filter Bar: `Academic Year / Period` (`All Time` default + auto-rolled AYs + `Custom Date Range` with `From`/`To` inputs) · `Degree Level` (`All / Master's / Doctoral`) · `Program` (dynamic 16 canonical programs) · `Reset Filters` (shown only when non-default filters are active).
- **`analytics-kpi-row.tsx`**:
  - 4 clean KPI cards with truthful sublabels (zero fake trend percentages).
- **`entrance-evaluation-tab.tsx`**:
  - Highlight banner for **Highest Passing Program** & **Overall Average Score (%)**.
  - `Line`/`Bar` chart: Applicants & Examinees Monthly Trend.
  - `Doughnut` chart: Pass, Reconsidered, Failed, Pending Evaluation, Missed.
  - Grouped `Bar` chart: Multiple-Choice vs. Essay Performance (%) by Program.
  - Horizontal `Bar` chart: Program-wise Applicant Distribution (16 canonical programs).
- **`comprehensive-exam-tab.tsx`**:
  - `Doughnut` chart: Pass / Failed (Retake Eligible) / Dismissed (3rd Attempt) / Pending.
  - Horizontal `Bar` chart: Pass Rate by Program.
  - `Line`/`Bar` chart: Historical WCE Trends (`examDate`) + Attempt 1 / 2 / 3 breakdown table.
- **`thesis-progress-tab.tsx`**:
  - Horizontal `Bar` chart: Students per Research Stage (`Title Defense`, `Proposal Defense`, `Final Defense`, `Completed`).
  - Grouped `Bar` chart: Defense Success Rates by Stage (`Passed`, `Re-defense Required`, `Revision / Failed`).
  - 4 clean operational cards (`Completed`, `Average Completion Time`, `Delayed Students`, `Pending Requirements`) with one-click deep links into the **Reports** tab pre-selecting the corresponding roster!
- **`reports-tab.tsx`**:
  - Clean Report Selector (`<Select>`) covering all 11 institutional reports, instant search input, live paginated/scrollable table preview, and clean empty states.
  - Header's single `Export CSV` downloads the exact active report (UTF-8 BOM CSV for Excel compatibility), and `Print Report` renders an institutional `@media print` header with EARIST title, report name, active filters, and generation timestamp.
- **`ai-analytics-assistant.tsx`**:
  - **In Phase 3 (Foundation):** Clean collapsible card titled **AI Analytics Assistant** with truthful foundation state (zero fake `MOCK_AI_ANALYTICS_BRIEFING`, zero `"Dean's Executive Briefing"`, zero `"Capstone Chapter 1"` text).
  - **In Phase 4 (Live):** Upgraded to full interactive AI synthesis & follow-up interpretation panel.

---

## 6. Phase 4 — Live AI Analytics Assistant (Objective 5)

### 6.1 Backend Endpoint (`POST /api/admin/analytics/ai-assistant`)
- **Guards:** `authenticateJWT` + `requireRole(["ADMIN"])` + `requireAdminCapability("analytics.view")` + sliding-window rate limiter (`15 req/min` per Admin user).
- **Request Body:**
  ```json
  {
    "filters": { "period": "ALL", "dateFrom": null, "dateTo": null, "degreeLevel": "ALL", "programId": "ALL" },
    "focusTab": "overview | entrance | comprehensive | thesis",
    "question": "optional follow-up question from administrator (max 500 chars)"
  }
  ```
- **Server-Side Authoritative Grounding:**
  1. Re-runs `AdminAnalyticsService.getAnalytics(filters)` server-side to build a compact, verified JSON metrics payload (zero client-supplied figures accepted).
  2. Calls existing provider-agnostic `chatbot-llm.service.ts` (`temperature: 0.0`, `CHATBOT_LLM_*` / `DEEPSEEK_*` env vars, 15s timeout) with a strict institutional analyst system prompt:
     - Cite **only** numbers present in the verified snapshot; never invent figures, percentages, or unrecorded programs.
     - Formal institutional tone (no raw DB enums, no vendor names, no `"Capstone"` or handbook citations).
     - **Summary Mode** (`question` omitted): returns structured JSON `{ executiveSummary, keyFindings[], areasForAttention[], suggestedActions[] }`.
     - **Interpretation / Q&A Mode** (`question` provided): returns a concise, plain-prose grounded answer citing exact figures from the active filtered report.
  3. **Deterministic Fallback (`mode: "local-summary"`):** If the LLM provider is unconfigured, timed out, or unavailable, returns a truthful deterministic rule-based summary computed directly from the live metrics snapshot — never crashes or returns fake data.

### 6.2 Frontend Panel (`ai-analytics-assistant.tsx`)
- **On-Demand Trigger:** `Generate AI Summary` button (never auto-fires LLM calls on every filter click, conserving API quota).
- Shows active filter scope badge + live timestamp + mode indicator (`AI Summary` vs. `Standard Summary` on fallback).
- Displays structured `Executive Summary`, `Key Findings`, `Areas Needing Attention`, and `Recommended Actions`.
- Includes an interactive **Ask about this report** input + 3 concise quick-prompt chips (e.g., *"Which program has the highest pass rate?"*, *"Identify current thesis bottlenecks"*, *"Summarize comprehensive exam outcomes"*).

---

## 7. Phased Implementation & Verification Plan

Work proceeds strictly **phase by phase** on `feat/live-academic-analytics`, with explicit verification and project-owner checkpoint before advancing:

| Phase | Scope | Verification Gate |
| --- | --- | --- |
| **Phase 1** | Recurring Academic Year Cycle pure rules (`academic-year-cycle.rules.ts`), Settings API/seed dev default, and `System Settings -> Academic Year` UI upgrade | Unit tests for AY rollover & fallback, backend `tsc`, frontend `tsc` + lint |
| **Phase 2** | `AdminAnalyticsService`, `admin-analytics.routes.ts` (`GET /api/admin/analytics`, `GET /api/admin/analytics/reports/:reportKey`), pure rules & real-DB integration tests | Vitest unit + live MySQL verification against seeded data, backend `tsc` & `dist` build |
| **Phase 3** | Delete mock files, build redesigned 4-tab `/admin/analytics` UI (`react-chartjs-2`), CSV export, print view, and clean AI Assistant foundation slot | Frontend `tsc`, ESLint, `next build`, manual browser QA with project owner |
| **Phase 4** | Live `POST /api/admin/analytics/ai-assistant` (`chatbot-llm.service.ts` + deterministic fallback), rate limiting, unit tests, and interactive AI Analytics Assistant UI | Vitest unit tests, live LLM + fallback smoke test, backend/frontend builds, manual browser QA |

All automated checks, live API/DB checks, and manual browser QA results will be reported separately per `ENGINEERING_VERIFICATION_POLICY.md`.
