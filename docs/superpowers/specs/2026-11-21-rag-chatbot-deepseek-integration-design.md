# Multilingual RAG AI Chatbot (GS Assistant — DeepSeek Integration) Design Specification

**System:** EARIST Graduate School Information System (GS-IS)
**Branch:** `feat/rag-chatbot-deepseek` (off `main` at `31135a9f`)
**Status:** ✅ ACCEPTED (2026-11-22 — ready for GitHub PR review)
**Date:** 2026-11-21 (Accepted & finalized 2026-11-22)
**Related Checklist Sections:** Objective 6 (LLM-Driven RAG Chatbot), §3.4 / §13 / §15 (AI Chatbot Integration)

---

## 1. Purpose & Design Goals

Replace the static frontend keyword-matching widget (`frontend/src/components/chatbot/chatbot-widget.tsx`) with a **production-ready, multilingual (English / Tagalog / Taglish) RAG AI Assistant ("GS Assistant")** powered by the **DeepSeek API**, grounded on the 35-page **EARIST Graduate School Manual of Operations** and real production portal workflows:

1. **Backend-Owned Architecture (`POST /api/chat`):** Place the RAG engine, curated knowledge base, live user context resolver, rate limiter, and DeepSeek API client inside the Express backend (`backend/`). Keep `DEEPSEEK_API_KEY` strictly server-side with zero new npm dependencies (native `fetch`).
2. **Authoritative Server-Side Live Context:** Derive the signed-in user's role, profile, and live academic/portal status directly from Prisma via `optionalAuthenticateJWT` (with live `User.tokenVersion` + `isActive` validation). Never trust client-supplied identity or academic state.
3. **100% Production-Accurate Knowledge Base:** Port the proven 71-chunk hybrid RAG knowledge base from `graduate-system-evaluation`, reconciling every workflow chunk against the 35-page Manual of Operations PDF and current `main` (`PR #59`–`#67`)—retiring obsolete pre-exam waiver references and all Evaluation Edition text.
4. **All 5 Portal Roles + Exam Integrity:** Support tailored experiences for `public`, `applicant`, `student`, `faculty`, and `admin` across all 5 layouts, while strictly **hiding the chatbot on `/applicant/exam`** to protect entrance examination integrity.
5. **Graceful Degradation & Cost Protection:** Enforce per-IP/user rate limiting (`20 req/min`), a `15s` upstream timeout, and automatic deterministic local RAG fallback (`buildGroundedResponseFallback`) so the assistant never breaks if `DEEPSEEK_API_KEY` is missing, slow, or rate-limited.
6. **Zero Schema Migration:** Keep chat history ephemeral in client React state (with one-click reset). No new Prisma tables or database migrations are required for this milestone.

### Explicit Non-Goals
- No `@google/genai` or Gemini SDK installation.
- No database persistence of chat transcripts or admin chat-analytics dashboard in this phase (can be added later if needed).
- No per-reply navigation pill buttons inside chatbot bubbles (clean plain-text responses only).
- No modification to `Program` master data or dynamic DB-driven program chunk generation (curated JSON remains the authoritative source for program overview in this phase).

---

## 2. High-Level Architecture

```text
Browser (ChatbotWidget on Public, Applicant, Student, Panelist, Admin layouts; hidden on /applicant/exam)
   │  POST ${getClientBackendBaseUrl()}/api/chat
   │  Headers: Content-Type: application/json (+ Authorization: Bearer <JWT> when signed in)
   │  Body: { message, pathname, history }
   ▼
Express Backend (backend/src/routes/chat.routes.ts)
   ├─ 1. chatRateLimiter (20 req / 60s per userId or IP)
   ├─ 2. optionalAuthenticateJWT (verifies JWT + User.isActive + User.tokenVersion)
   ├─ 3. Input validation (message <= 1000 chars, history <= 6 turns, pathname <= 200 chars)
   ├─ 4. Hybrid RAG Retrieval & 6-Category Classifier (backend/src/services/chatbot-rag.service.ts)
   │     ├─ Language detector (en / tl / taglish)
   │     ├─ 3-Layer RBAC Isolation (hard role chunk filter + cross-role query/follow-up short-circuit + System Prompt Rule 8)
   │     ├─ 23-entry word-boundary pre-retrieval acronym/term normalizer (SPED, TF, compre, TOR, prof ed, cashier, etc.)
   │     ├─ 6-Category Inquiry Policy Classifier:
   │     │     IN_SCOPE_POLICY | HYBRID_PARTIAL | TIME_SENSITIVE_LIVE | OPERATIONAL_TRANSACTIONAL | OUT_OF_SCOPE_UNDERGRAD | VAGUE_CONVERSATIONAL
   │     ├─ Bilingual synonym expansion + TF-IDF Cosine + Lexical + Common-Inquiry scoring (top-6 chunks)
   │     └─ Short follow-up enrichment using previous user turn when applicable
   ├─ 5. Current-Page-Only Server-Side Live Portal Context Builder (backend/src/services/chatbot-context.service.ts)
   │     └─ Strict pathname-dispatched read-only queries reusing authoritative services (AdminDashboardService, PanelistDashboardService, CurriculumService, CorRepository, DefenseApplicationsRepository) — zero DOM scraping, zero cross-page leakage
   ├─ 6. Routing Decision:
   │     ├─ Short-circuit BEFORE DeepSeek on `isIdentityQuery` OR `isRoleRestricted` OR `isExplicitOutOfScope` OR missing `DEEPSEEK_API_KEY`
   │     │   → return deterministic `buildGroundedResponseFallback(...)` (mode: "local-rag")
   │     └─ All other messages (all 6 policy categories, greetings/vague openers, operational/live inquiries, factual queries)
   │         → POST ${DEEPSEEK_BASE_URL}/chat/completions (model: DEEPSEEK_MODEL)
   │            with <DETECTED_INQUIRY_CATEGORY>, top-6 role-filtered chunks, last 4 history turns, and current-page-only <LIVE_USER_PORTAL_STATE>
   │         → sanitize via `cleanAssistantReply(...)` (mode: "deepseek-rag")
   │         → on timeout / non-2xx / empty reply → fall back to category-aware `buildGroundedResponseFallback(...)`
   ▼
JSON Response: { reply, language, mode, isOutOfScope }
```

---

## 3. DeepSeek API Configuration & Environment Variables

### 3.1 Request Contract
- **Endpoint:** `${DEEPSEEK_BASE_URL}/chat/completions` (default: `https://api.deepseek.com/chat/completions`)
- **HTTP Client:** Native Node.js `fetch` with `AbortSignal.timeout(15_000)` (`15s` hard timeout)
- **Payload:**
  ```json
  {
    "model": "deepseek-flash",
    "temperature": 0.2,
    "max_tokens": 1200,
    "messages": [
      { "role": "system", "content": "<systemInstruction>" },
      { "role": "user", "content": "<recentHistory + currentMessage>" }
    ]
  }
  ```
- **Model Note:** Defaults to `deepseek-flash` (DeepSeek V4.1 Flash) and is overridable via `DEEPSEEK_MODEL` so switching models never requires a code change. `max_tokens: 1200` guarantees complete lists (all **16 graduate programs**: 4 Doctoral + 12 Master's programs with majors, full admission/enrollment requirements) are never truncated mid-sentence.

### 3.2 Environment Variables (`backend/.env.example`)
Document the following in `backend/.env.example` (never commit real secrets to `.env`):
```dotenv
# AI Chatbot Configuration (DeepSeek OpenAI-compatible API)
# Leave DEEPSEEK_API_KEY empty to run in deterministic local-RAG fallback mode.
DEEPSEEK_API_KEY=""
DEEPSEEK_MODEL="deepseek-flash"
DEEPSEEK_BASE_URL="https://api.deepseek.com"
```

---

## 4. Persona, Formatting & Model/Vendor Guardrails

All guardrails from the reference implementation are preserved and expanded for DeepSeek and `USER_FACING_COPY_SOURCE_OF_TRUTH.md`:

1. **Strict Plain Text Only:** No Markdown symbols (`*`, `**`, `#`, `###`, `---`, or backticks). Numbered steps use clean plain lines (`1. Title Defense - ...`).
2. **Concise Yet Complete ("sakto lang"):** 2–4 short sentences or a clean numbered list; never truncate full official lists (all 4 Doctoral + 7 Master's programs with majors, full admission/enrollment requirements, eligibility rules, or thesis steps).
3. **Human-Readable Institutional Staff Tone:** Strip all internal handbook/legal citations (`Manual Sec. X.X`, `Sec. 7.18`, `CMO No. 15`) and refer to portal pages by human-readable names (e.g., `Proposal Defense page`, `Student Dashboard`) instead of raw URL paths like `/student/thesis`.
4. **Expanded Model & Vendor Guardrail:**
   - Update `IDENTITY_QUERY_PATTERN`, `cleanAssistantReply()`, and System Prompt Rule 4 to detect and sanitize:
     - `DeepSeek`, `DeepSeek-V3`, `DeepSeek-V4`, `DeepSeek-R1`, `DeepSeek-Flash`, `DeepSeek-Chat`, `DeepSeek-Reasoner`
     - `Gemini`, `Hydrogen`, `ChatGPT`, `GPT`, `Claude`, `OpenAI`, `Anthropic`, `Google AI`
     - `large language model` / `LLM`
   - Always identify strictly as the **EARIST Graduate School Assistant**.
5. **Conversational & Pre-Question Handling:** Greetings, thank-you messages (`"Thanks for the information!"`, `"Salamat sa iyong impormasyon!"`), pauses (`"Wait lang"`), acknowledgments (`"Noted"`), and pre-question openers (`"May tanong ako sa thesis"`) go to DeepSeek (and have matching deterministic fallbacks) and receive **one short warm sentence** without out-of-scope rejections or unsolicited dashboard dumps.
6. **Live Portal State Discipline:** Only inject/surface `<LIVE_USER_PORTAL_STATE>` details in the answer when the user explicitly asks about their own status, step, title, adviser, schedule, or what to do on the current page.
7. **Multilingual Matching:** Detect and respond naturally in **English**, **Tagalog**, or **Taglish** matching the user's message.
8. **Canonical Official Contact Details:** Consistently use **`gs@earist.edu.ph`**, **`(02) 8534-8267`**, and the official **EARIST Graduate School Facebook Page** (for academic calendar, opening dates, deadlines, and class/exam suspension advisories).
9. **6-Category Inquiry Response Policy Matrix & UX Polish (Grounded on 3,386 Real EARIST GS Inquiries):**
   - `IN_SCOPE_POLICY`: Ground strictly in Manual context; confirm full degree program first on standalone-unit queries (e.g., MAEd Major in Special Education) and state confirmed Manual facts before noting missing sub-details (e.g., WCE documentary checklist).
   - `HYBRID_PARTIAL`: Answer the policy/program part completely (filtered strictly to Master's vs. Doctoral level), then clearly abstain on unavailable live dates/fees with referral to GS Office, `Financial Management Services (FMS) / Cashier`, or the official Facebook Page.
   - `TIME_SENSITIVE_LIVE`: Never answer premature `"Yes"` or `"No"` to live admission/enrollment open status or class/exam suspensions (including typhoon/bagyo class suspension queries); refer to the official **EARIST Graduate School Facebook Page** and GS Office.
   - `OPERATIONAL_TRANSACTIONAL`: Acknowledge relevance for Pinnacle errors/down, Google Classroom codes, walk-in/office hours, ID issuance, TOR/COE requests, or "to-follow" waivers instead of generic out-of-scope rejection; clarify no access to external/live office operations and escalate to GS Office or `Financial Management Services (FMS) / Cashier`.
   - `OUT_OF_SCOPE_UNDERGRAD`: Politely clarify the assistant is exclusively for EARIST Graduate School (Master's & Doctoral) and redirect freshmen/SHS/college inquiries to the EARIST Undergraduate Admissions Office / Registrar **without listing Graduate School requirements** (while still allowing graduate applicants who reference their bachelor's degree background).
   - `VAGUE_CONVERSATIONAL`: Greet warmly and offer 4 quick Graduate School topics on bare openers (`"May tanong po ako"`, `"For admission po sana"`), while keeping thanks/pauses/topic-openers to 1 short sentence.
   - **Terminology, Disclaimer & Conciseness Rules:** Always spell out `Financial Management Services (FMS) / Cashier` (`Cashier / Financial Management Services (FMS)` in Tagalog/Taglish) and `EARIST Graduate Admission Test (EGAT)` on first mention; always append a brief admission-status verification reminder whenever sharing application steps or `https://ap.earist.edu.ph/`; clearly separate initial admission applications (`https://ap.earist.edu.ph/`) from GS-IS online Entrance Examination in 3 concise steps; never repeat the same caveat/bullet across sections.

---

## 5. Knowledge Base Audit & Production Reconciliation

File: `backend/src/data/chatbot-knowledge.json` (ported from the 71-chunk reference base and cross-verified against the 35-page Manual of Operations PDF + current `main`):

| Area | Change Required for Production `main` |
|---|---|
| **Pre-Exam Bridging Waiver (`applicant-program-alignment-waiver` & references)** | **Retire obsolete `/applicant/alignment` blocker** (removed in PR #59). Keep the authentic Manual §7.3.4–§7.3.6 policy chunk (`admission-bridging-profed-nonthesis`: 9-unit Bridging Program for unrelated fields, 18 units ProfEd for non-education grads in education programs, Methodology of Research + Thesis 1 & 2 for non-thesis Master's entering Doctoral) framed accurately as an enrollment / Plan of Coursework policy endorsed by the Dean—not a pre-exam gate. Remove pre-exam waiver steps from `system-apply-pinnacle-register`, `enrollment-how-to-requirements-eligibility`, `applicant-exam-schedule-booking`, and `admin-role-overview`. |
| **Evaluation Edition Text** | Remove all references to *"Evaluation Edition"*, *"1-click entry"*, *"Scenario Switcher"*, and *"Page Guide"* from `system-login-portals-roles`, `admin-role-overview`, and `system-contact-evaluation-guides`. |
| **Registration & Password Reset** | Update `system-apply-pinnacle-register` to reflect the real 4-step registration setup (Applicant ID from EARIST Admissions Portal / Pinnacle, Personal Info, Program Selection, Password) and `system-login-portals-roles` to reflect real self-service **Forgot Password** (`/forgot-password` → `/reset-password` email link, PR #67) and role-specific sign-in identifiers (Applicant ID, Student Number, institutional email). |
| **Thesis & Defense Flows** | Align chunks with accepted production workflows: Title Defense requires 3 proposed titles, Proposal Package PDF, current COR, and defense-fee receipt with O.R. No. (`P 900.00`); GS-020 Adviser Request flows **Student e-sign → Adviser CONFORME → Dean APPROVE** (no Program Chair step in GS-IS); GS-017 Adviser Certification is system-owned (never uploaded by Student); Plan of Coursework / Curriculum Checklist is tracked under Student Curriculum (`PR #65`). |
| **Faculty / Panelist & Admin Guides** | Update faculty/panelist references to plain page names matching `/panelist/*` (Defense Workspace, My Advisees, Adviser Requests, Essay Evaluations, E-Signatures) and expand `admin-role-overview` to cover real Admin functions (COR verification, Exam Management, Thesis & Defense Scheduling, Email Manager, System Settings for Programs/Curricula/Institutional Officials, Repository archival). |
| **Programs Overview** | Keep curated `programs-all-overview` listing all **16 Graduate School Programs** in total: **4 Doctoral Programs** (`Ed.D.-EM`, `PhD-IP`, `DPA`, `DBA`) and **12 Master's Programs** (3 `MAEd` majors, `MAIE-HRM`, `MBA`, `MPA`, 4 `MAT` majors, `MAIP`, `MSM`) plus the 3 Cavite Campus offerings—100% aligned with `backend/src/config/graduate-programs.ts` and Manual §5.0. |
| **Role-Based Knowledge Isolation (RBAC)** | Enforce 3-layer least-privilege RBAC across all 5 roles: (1) hard role filtering in `retrieveKnowledgeChunks` (portal-internal chunks for `admin`, `faculty`, `student`, `applicant` are never retrievable by unauthorized roles); (2) `detectRoleRestrictedPortalQuery` short-circuiting cross-role portal/navigation queries (including short follow-ups like `"How about faculty?"`) BEFORE calling DeepSeek; (3) System Prompt Rule 8 forbidding cross-role portal leakage. Public pages strictly omit `Authorization` headers so `"Public & Admissions Guide"` never leaks signed-in portal internals. |
| **Contact Details** | Standardize every contact reference to `gs@earist.edu.ph` and `(02) 8534-8267`. |

---

## 6. Current-Page-Only Server-Side Live Portal Context (`chatbot-context.service.ts`)

When `optionalAuthenticateJWT` populates `req.user`, the backend dispatches strictly by verified role + normalized `pathname` to read ONLY the authoritative live containers visible on the user's **current page** (zero DOM scraping, zero cross-page leakage, wrapped in `try/catch` so transient errors never block policy answers). When an authenticated user asks for live counts or records from a different page, System Prompt Rule 7 directs them to the appropriate page inside their portal instead of guessing or referring them to the GS Office:

| Verified Role | Current-Page Live Context Coverage (Phases 1–4) | Non-Data Pages & Integrity Rules |
|---|---|---|
| **`public`** (unauthenticated) | `pageTitle` mapped from `pathname` | Zero DB queries; `ChatbotWidget` omits `Authorization` on public routes; zero internal portal leakage. |
| **`admin`** (`ADMIN`) — Phase 1 | `/admin/dashboard` directly reuses `AdminDashboardService.getDashboardData()` (exact 1:1 mirror of KPIs, Needs Attention, Enrollment Snapshot by degree level & Top Programs, Students by Thesis Stage, Upcoming Defenses, Workflow Monitoring); page-scoped snapshots for `/admin/exam/{applications,cor,slots,scores,questions}`, `/admin/thesis/{applications,scheduling,advisers,defense-records,rap-reports}`, `/admin/users/{students,applicants,panelists,administrators,roles}` (counting both `FACULTY` and `PANELIST`), `/admin/repository`, `/admin/memos`, `/admin/emails`. | `/admin/analytics`, `/admin/settings`, `/admin/settings/storage`, `/admin/notifications` inject **zero** live operational counts and redirect cleanly to the relevant Admin page. |
| **`faculty`** (`FACULTY` / `PANELIST`) — Phase 2 | `/panelist/dashboard` & `/faculty/dashboard` directly reuse `PanelistDashboardService.getDashboard(userId)` (KPIs, Needs Attention, Active & Upcoming Defenses, Waiting on Others, + pending essays when `canEvaluateEssays`); page-scoped snapshots for `/panelist/defenses`, `/panelist/defense-workspace/[scheduleId]`, `/panelist/defense-lobby/[scheduleId]`, `/panelist/scoring`, `/panelist/advisees`, `/panelist/adviser-requests`, `/panelist/adviser-reviews`, `/panelist/essay-evaluations`, `/panelist/signatures`, `/panelist/repository`. | `/panelist/profile`, `/panelist/announcements`, `/panelist/notifications`, `/panelist/materials` inject **zero** live defense/advisee counts and redirect cleanly. |
| **`student`** (`STUDENT`) — Phase 3 | `/student/curriculum` directly reuses `CurriculumService.getStudentChecklistByUserId(userId)` (earned/required/remaining/in-progress/verified units, completion %, WCE readiness, unofficial GWA vs. retention threshold, INC count); stage-scoped snapshots for `/student/dashboard`, `/student/thesis`, `/student/thesis/{title-defense,adviser-request,proposal-defense,strike,final-defense}`, `/student/plagiarism`, `/student/journey`, `/student/repository`. | `/student/profile`, `/student/announcements`, `/student/notifications` inject **zero** live thesis/curriculum counts; strictly scoped to `student.userId === req.user.userId`. |
| **`applicant`** (`APPLICANT`) — Phase 4 | `/applicant/dashboard`, `/applicant/schedule` (booking status + exact open upcoming `ExamSlot`s & remaining seats for applied program), `/applicant/results` (released outcome only), `/applicant/cor-upload` (eligibility + latest COR verification status). | **Never leaks raw or unreleased exam scores.** `/applicant/exam` returns **zero** live exam data server-side AND hides `ChatbotWidget` client-side; `/applicant/profile` & `/applicant/notifications` inject **zero** live status. |

---

## 7. Security, Rate Limiting & Exam Integrity

1. **Rate Limiting (`POST /api/chat`):** Lightweight in-memory sliding-window limiter (`20 requests per 60 seconds` keyed by `user:${req.user.userId}` when authenticated, or client IP when public; periodic cleanup to prevent memory growth). Returns `429 Too Many Requests` with a polite plain-text message; skipped/configurable cleanly in unit tests.
2. **Input Bounds:**
   - `message`: required non-empty string, trimmed, truncated/validated at max `1000` characters.
   - `pathname`: optional string, max `200` characters, mapped through a strict allowlist `resolvePageTitle(pathname)` (raw unrecognized paths fall back to `"EARIST Graduate School Portal"`).
   - `history`: optional array; sanitized to `{ role: "user" | "bot", content: string }`, capped to the last `4` turns (`<= 400` chars per turn) when sent to DeepSeek.
3. **Auth & Session Safety:** Uses `optionalAuthenticateJWT`, which already invokes `verifyActiveUserSession(identity)` (enforcing `isActive` and `User.tokenVersion`). Revoked or deactivated tokens degrade safely to unauthenticated `"public"` context without exposing private DB records.
4. **Entrance Exam Integrity:** `ChatbotWidget` checks `pathname.startsWith("/applicant/exam")` and returns `null` immediately—no floating trigger button, no open panel, and no keyboard shortcut while an Applicant is on the examination page.

---

## 8. Frontend Widget Design (`frontend/src/components/chatbot/chatbot-widget.tsx`)

`ChatbotWidget` is already mounted in all 5 layouts: `(public)`, `(portal)/applicant`, `(portal)/student`, `(portal)/panelist`, and `(portal)/admin`.

- **Role Resolution:** Uses `useSession()` (`session.user.role` mapped to `applicant | student | faculty | admin`) combined with `usePathname()` (so public pages use `"public"` when unauthenticated, and portal layouts match the signed-in role).
- **5 Role Modes (Header Subtitle, Welcome Message & Quick Questions):**
  - **Public:** Programs offered, how to apply, learning modalities, Graduate School Office contact details.
  - **Applicant:** Exam scheduling, Entrance Exam overview, COR upload & Student promotion, admission requirements.
  - **Student:** Max units per semester, Written Comprehensive Exam rules, 5-step Thesis Journey & 7-day rule, academic gown colors.
  - **Faculty / Panelist:** Defense Workspace guide, grading Entrance Exam essays, 1:5 adviser ratio rule, Rapporteur Report workflow.
  - **Admin:** Pending verification & scheduling workflows, COR verification, Email Manager & triggers, Curricula & Institutional Officials settings.
- **Transport:** Calls `POST ${getClientBackendBaseUrl()}/api/chat` with `Authorization: Bearer ${session.user.accessToken}` when signed in.
- **No Navigation Pill Buttons:** Renders clean plain-text bubbles (`whitespace-pre-line`), subtle amber tint for `isOutOfScope` replies, Reset Conversation button (`RotateCcw`), hydration-safe timestamps (`suppressHydrationWarning`), and a friendly error fallback message if the backend is temporarily unreachable.

---

## 9. Delivered File Inventory

### Backend (`backend/`)
- `backend/src/data/chatbot-knowledge.json` — Reconciled 71-chunk Manual + Production Portal knowledge base (16 programs total, FMS/Cashier & EGAT clarity, WCE documentary-checklist note, official FB Page channel, live Faculty/Student/Admin UI labels).
- `backend/src/services/chatbot-rag.service.ts` — Hybrid TF-IDF + lexical + common inquiry retriever, 23-entry word-boundary pre-retrieval normalizer, 6-category inquiry policy classifier, 3-layer 5-role RBAC filter & cross-role short-circuit, EN/TL/Taglish detector, DeepSeek/vendor/markdown/citation sanitizer (`cleanAssistantReply`), and category-aware deterministic fallback (`buildGroundedResponseFallback`).
- `backend/src/services/chatbot-context.service.ts` — Current-page-only server-side live portal context dispatcher across Admin, Faculty/Panelist, Student, and Applicant portals (reusing `AdminDashboardService`, `PanelistDashboardService`, `CurriculumService`, `CorRepository`, `DefenseApplicationsRepository`) + strict `resolvePageTitle` allowlist.
- `backend/src/services/deepseek-chat.service.ts` — Native `fetch` DeepSeek Chat Completions client (`deepseek-flash`, `temperature: 0.2`, `max_tokens: 1200`, `15s` timeout) + 12-rule / 6-category system prompt builder.
- `backend/src/routes/chat.routes.ts` — `POST /api/chat` with 20 req/min rate limiter, `optionalAuthenticateJWT`, short follow-up enrichment, DeepSeek call, and deterministic fallback.
- `backend/src/routes/index.ts` — Mounted `router.use('/chat', chatRoutes)`.
- `backend/.env.example` — Documented `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL`, `DEEPSEEK_BASE_URL`.
- `backend/scripts/verify-chatbot-rag.mjs` — 70-case multilingual RAG & guardrail benchmark.
- `backend/tests/chatbot-rag.test.ts`, `backend/tests/chatbot-context.test.ts`, `backend/tests/chat.routes.test.ts` — 43 Vitest automated unit & route tests.

### Frontend (`frontend/`)
- `frontend/src/components/chatbot/chatbot-widget.tsx` — Formal 5-role floating GS Assistant widget (crimson/gold institutional header with EARIST seal inside header only, minimalist circular trigger button, formal English quick inquiries, omits `Authorization` on public routes, strict hide on `/applicant/exam`).
- Public site cleanup: deleted legacy `frontend/src/app/(public)/faq/page.tsx` and 6 unused V1 landing components; converted `/about` and `/programs` into server redirects (`/#about`, `/#programs`).

---

## 10. Verification & Acceptance Evidence (Accepted 2026-11-22)

Following `docs/superpowers/ENGINEERING_VERIFICATION_POLICY.md`, automated checks, live API evaluations, and manual QA are recorded separately:

1. **Automated Checks (Passed):**
   - Backend `tsc`: **0 errors** (`backend/dist` compiled).
   - Backend Vitest (`chatbot-rag.test.ts` 18, `chatbot-context.test.ts` 12, `chat.routes.test.ts` 13): **43/43 passed**.
   - 70-case Multilingual RAG & Guardrail Benchmark (`node backend/scripts/verify-chatbot-rag.mjs`): **70/70 passed (100.0%)**.
   - Frontend `tsc --noEmit` & ESLint: **0 errors / 0 warnings**; `next build`: **70/70 pages passed**.
2. **Live DeepSeek API & Live MySQL Verification (Passed):**
   - **6/6 Priority Smoke Tests** (SPED + TF + Master's reqs, `"Are you accepting new students?"`, `"ano po requirements for compre?"`, Freshman + Form 138 undergrad redirect, `"May tanong po ako"`, Pinnacle down operational escalation) + **3/3 UX Polish checks** (`cashier` retrieval + `FMS / Cashier`, `EGAT` spelling, admission-status disclaimer, zero redundant bullets).
   - **Stratified Batch Evaluation** across 18 real inquiries (3 per category × 6 categories) from the 3,386-row EARIST GS inquiry dataset: **18/18** plain-text/no-citation, **18/18** vendor/model guardrail, **3/3** no premature `"Yes"` on time-sensitive queries, **3/3** undergrad redirect without GS requirement dumping.
   - **4-Role Live MySQL + DeepSeek Context Verification:** Verified on-page live accuracy and cross-page isolation across live `ADMIN`, `FACULTY`, `STUDENT`, and `APPLICANT` accounts.
3. **Project-Owner Acceptance:** Reviewed and accepted by project owner on 2026-11-22 for GitHub PR review on `feat/rag-chatbot-deepseek`.

