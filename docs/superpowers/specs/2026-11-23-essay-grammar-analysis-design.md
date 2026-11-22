# Design Specification: Entrance Exam Essay Grammar Analysis, AI Writing Insight & Empirical Evaluation Suite (`ESSAY-GRAMMAR-1`)

**Feature Branch:** `feat/essay-grammar-analysis` (branched from `main` at `494639e5`)  
**Date:** 2026-11-23  
**Research Objective Addressed:**
- **Specific Objective 1 (Entrance Evaluation Module — Essay Grammar Analysis Requirement):** Enhance the Entrance Evaluation Module with assistive automated essay grammar, mechanics, and writing-quality analysis for Faculty and Administrator evaluators, backed by a stratified empirical benchmark suite for thesis validation.

**Supporting Authorities:**
- `docs/superpowers/GSIS_IMPLEMENTATION_CHECKLIST.md` (§7.2, §15.1, §15.2)
- `docs/superpowers/EXAM_CONTENT_SOURCE_OF_TRUTH.md`
- `docs/superpowers/FACULTY_ADMIN_ACCESS_SOURCE_OF_TRUTH.md`
- `docs/superpowers/USER_FACING_COPY_SOURCE_OF_TRUTH.md`
- `docs/superpowers/ENGINEERING_VERIFICATION_POLICY.md`

---

## 1. Scope & Governance Boundaries

### 1.1 Core Academic Governance Rule (EARIST AI Research Ethics Policy §15)
- **Human-Authoritative Grading Remains Unchanged:** Automated grammar analysis and AI writing insights are **strictly assistive**. They must **never** auto-fill, modify, or replace the human Faculty/Administrator evaluator's `essayScore`, nor predict or recommend a numerical score or `PASSED`/`FAILED` verdict.
- **Zero Impact on Phase B7/B8 Immutable Scoring:** Existing B7 essay evaluation (`POST /api/exam/scores/:id/grade`) and B8 exact-Decimal scoring (`ExamResultRules`) remain completely untouched.
- **Zero Prisma Schema Migrations:** Analysis is computed server-side from the exact authoritative frozen essay prompt (`ExamQuestionSet` revision) and finalized `ApplicantAnswer.essayAnswer` resolved by `requireEssayReview()`. No new database tables or columns are required.

### 1.2 Authorization & Security
- **Endpoint:** `POST /api/exam/applications/:id/essay-grammar-analysis`
- **Access Control:** Protected by `authenticateJWT` + `requireEssayEvaluationAccess` (allows active `ADMIN` and active `FACULTY` with `canEvaluateEssays === true`; rejects `APPLICANT`, `STUDENT`, and unauthorized Faculty with `403`).
- **Server-Authoritative Input:** Never accepts arbitrary client-supplied essay text; always resolves the exact finalized response and frozen essay prompt from MySQL via `requireEssayReview()`.
- **Rate Limiting:** Per-user sliding window (`20 requests / minute`) with `Cache-Control: private, no-store`.
- **Non-Leakage:** Never exposes MCQ correct answers, vendor/model identifiers (`DeepSeek`, `OpenAI`, `Gemini`, etc.), or internal enum names in user-facing prose.

---

## 2. Hybrid Architecture (Deterministic Linguistic Engine + LLM Insight)

Following the accepted hybrid pattern established in Objective 5 (AI Analytics Assistant) and Objective 6 (Hybrid RAG Chatbot):

### 2.1 Layer 1 — Pure Deterministic Linguistic & Grammar Engine (`backend/src/services/essay-grammar-analyzer.rules.ts`)
Runs synchronously (`< 15 ms`), requires zero external dependencies, and guarantees 100% reproducible baseline metrics and offline fallback:

1. **Exact Quantitative Writing Metrics (`EssayGrammarMetrics`):**
   - `wordCount`, `sentenceCount`, `paragraphCount`, `characterCount`
   - `avgWordsPerSentence` (rounded to 1 decimal place)
   - `uniqueWordCount`, `lexicalDiversity` (Type-Token Ratio `%`)
   - `readabilityScore` (Flesch Reading Ease, clamped `0–100`) & `readabilityLabel` (`Graduate / Academic`, `College Level`, `Standard`, `Basic`)
   - `mechanicsScore` (`0–100`, computed deterministically from weighted issue density per 100 words; `100` when 0 issues on valid prose)
2. **Deterministic Issue Detection (`EssayGrammarIssue[]`):**
   Every issue includes exact `offset`, `length`, `originalText`, `suggestion`, `category`, `ruleId`, `message`, `severity`, and `source: "rule"`:
   - **`GRAMMAR`:** Subject-verb agreement (plural/singular subject mismatches, existential `there is/are`), auxiliary/modal verb form errors (`did/does + past`, `modal + inflected verb`), article usage (`a`/`an` with phonetic exceptions like `university`, `hour`, `honest`, `European`), determiner-number agreement (`this/that + plural`, `these/those + singular`, `much/less + countable plural`), double comparatives (`more better`, `most highest`), and contextual confused words (`their/there`, `affect/effect`, `its/it's`, `then/than`, `alot`).
   - **`SPELLING`:** Curated academic/graduate-essay misspelling lexicon (~120+ frequent misspellings with case-preserving corrections) + consecutive duplicate word detection (`the the`, `is is`, `to to`, excluding valid forms like `had had`).
   - **`PUNCTUATION`:** Lowercase sentence/paragraph starts, missing terminal punctuation, standalone lowercase pronoun `i`, missing space after punctuation (guarded against decimals, URLs, and academic abbreviations `Ph.D.`, `Ed.D.`, `e.g.`, `i.e.`, `Dr.`, `Prof.`), space before punctuation, repeated punctuation (`,,`, `..` excluding `...`), and redundant multi-space gaps.
   - **`STYLE`:** Run-on / overly long sentences (`> 45` words) and informal slang/abbreviations (`gonna`, `wanna`, `gotta`, `kinda`, `u`, `ur`, `btw`, `lol`, `tbh`) inappropriate for graduate academic writing.
3. **Deterministic Fallback Insight (`EssayWritingInsight`):**
   - Produces objective plain-text `grammarSummary` and `coherenceAndRelevance` (computing lexical topical alignment with the frozen essay prompt) when LLM is unavailable or disabled.

### 2.2 Layer 2 — LLM Deep Grammar & Essay Insight (`backend/src/services/essay-grammar-analysis.service.ts`)
Uses the existing provider-agnostic LLM configuration (`getChatbotLlmConfig()`, `temperature: 0.0`, `20s` timeout):
- **Structured JSON Output:**
  - `grammarSummary`: 2–3 objective sentences assessing grammar accuracy, sentence structure, and academic tone.
  - `coherenceAndRelevance`: 1–2 objective sentences noting how clearly the essay addresses the frozen question prompt and organizes ideas.
  - `issues`: Contextual grammar, spelling, punctuation, or clarity issues (`category`, `originalText`, `suggestion`, `explanation`).
- **Strict Span-Grounding & Deduplication:**
  - Every LLM-reported `originalText` is verified verbatim against `responseText` to compute exact `offset` and `length`. Hallucinated snippets not found in the response are discarded.
  - Issues overlapping with Layer 1 detections are deduplicated cleanly (retaining exact offsets and clear explanations).
  - Recalculates `mechanicsScore` and category counts consistently across the merged issue list.
- **Graceful Fallback:** Any missing API key, network error, HTTP non-2xx, timeout, or invalid JSON automatically falls back to Layer 1 (`mode: "local-grammar"`), ensuring zero evaluator disruption.

---

## 3. API Response Contract

```ts
export type EssayGrammarCategory = "GRAMMAR" | "SPELLING" | "PUNCTUATION" | "STYLE";
export type EssayGrammarSeverity = "ERROR" | "WARNING" | "INFO";

export interface EssayGrammarIssue {
  id: string;
  category: EssayGrammarCategory;
  severity: EssayGrammarSeverity;
  ruleId: string;
  originalText: string;
  suggestion: string;
  explanation: string;
  offset: number;
  length: number;
  source: "rule" | "llm";
}

export interface EssayGrammarMetrics {
  wordCount: number;
  sentenceCount: number;
  paragraphCount: number;
  characterCount: number;
  avgWordsPerSentence: number;
  uniqueWordCount: number;
  lexicalDiversity: number;
  readabilityScore: number;
  readabilityLabel: string;
  mechanicsScore: number;
  issueCount: number;
  categoryCounts: Record<EssayGrammarCategory, number>;
}

export interface EssayGrammarAnalysis {
  applicationId: string;
  mode: "llm" | "local-grammar";
  analyzedAt: string;
  responseState: "SUBMITTED" | "BLANK" | "MISSING";
  metrics: EssayGrammarMetrics;
  insight: {
    grammarSummary: string;
    coherenceAndRelevance: string;
  };
  issues: EssayGrammarIssue[];
}
```

---

## 4. Frontend UI Design (`EssayGrammarAnalysisCard`)

- **Shared Evaluator Component:** `frontend/src/components/admin/exam/essay-grammar-analysis-card.tsx`
- **Mounted On:**
  1. Faculty Essay Evaluation Detail (`/faculty/essay-evaluations/[id]`)
  2. Admin Exam Record Detail (`/admin/exam/applications/[id]`)
- **Preserves `EssayEvaluationPanel` Intact:** `EssayEvaluationPanel` continues to display the exact frozen prompt, unmodified verbatim applicant response, and human-authoritative `essayScore` control so all Phase B7/B8/B10 UI contracts remain 100% preserved.
- **Visual Layout (EARIST Low-Icon Institutional Design):**
  1. **Header Strip:** Title (`Essay Grammar & Writing Analysis`), analysis-mode badge (`AI-Assisted` / `Rule-Based`), `Re-analyze` button, and subtle institutional notice (`Assistive review only — final score is determined by the evaluator.`).
  2. **Quantitative Metrics Strip:** Compact grid displaying `Words`, `Sentences`, `Avg. Length`, `Mechanics Score`, `Issues Detected`, and `Readability`.
  3. **Writing & Prompt Insight Panel:** Clean 2-part summary (`Grammar & Mechanics` + `Coherence & Prompt Relevance`).
  4. **Inline Highlighted Response Toggle + Categorized Issues List:**
     - Toggleable *"Highlight Issues in Essay"* preview underlining exact issue spans color-coded by category (`GRAMMAR`, `SPELLING`, `PUNCTUATION`, `STYLE`) with click-to-focus selection.
     - Category filter pills (`All`, `Grammar`, `Spelling`, `Punctuation`, `Style`) and clean list cards (`Original` → `Suggestion` + explanation).

---

## 5. Phased Implementation Plan

| Phase | Scope | Key Deliverables |
| --- | --- | --- |
| **Phase 1** | Spec + Deterministic Grammar, Mechanics & Linguistic Engine | `docs/superpowers/specs/2026-11-23-essay-grammar-analysis-design.md`, `backend/src/services/essay-grammar-analyzer.rules.ts`, unit tests (`essay-grammar-analyzer.rules.test.ts`). |
| **Phase 2** | Hybrid LLM Service + Authorized Backend Route & Tests | `backend/src/services/essay-grammar-analysis.service.ts`, `backend/src/interfaces/exam.interfaces.ts` types, `POST /api/exam/applications/:id/essay-grammar-analysis` in `exam.routes.ts` & `exam.controller.ts`, service + RBAC tests. |
| **Phase 3** | Frontend `EssayGrammarAnalysisCard` + Faculty & Admin Integration | `frontend/src/types/index.ts`, `frontend/src/components/admin/exam/essay-grammar-analysis-card.tsx`, integration in `/faculty/essay-evaluations/[id]` and `/admin/exam/applications/[id]`, UI contract tests & build check. |
| **Phase 4** | Stratified Empirical Evaluation Dataset & Verification Suite | `docs/evaluation/essay-grammar-dataset/` (20 stratified essays across `EG-01`–`EG-05` + `README.md`), `backend/scripts/verify-essay-grammar.mjs`, CSV/JSON empirical results (`per-essay.csv`, `per-condition.csv`, `per-category.csv`, `summary.json`), and final checklist update. |
