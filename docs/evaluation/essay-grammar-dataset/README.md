# EARIST GS-IS — Essay Grammar Analysis Empirical Evaluation Dataset (Objective 1)

**Module:** Entrance Evaluation Module — Assistive Essay Grammar & Writing Analysis (`ESSAY-GRAMMAR-1`)  
**Benchmark Script:** `backend/scripts/verify-essay-grammar.mjs`  
**Dataset Manifest:** `docs/evaluation/essay-grammar-dataset/dataset.json`  
**Specification:** `docs/superpowers/specs/2026-11-23-essay-grammar-analysis-design.md`

---

## 1. Purpose & Thesis Alignment

This controlled evaluation suite provides reproducible quantitative evidence for **Specific Objective 1 (Entrance Evaluation Module — Essay Grammar Analysis)**. It measures both:

1. **Deterministic Linguistic & Grammar Baseline (`--mode=local`):** Pure rule-based detection, quantitative writing metrics, and deterministic fallback insight.
2. **Live Hybrid LLM + Deterministic Engine (`--mode=hybrid`):** Combined rule-grounded detection + contextual LLM grammar checking and qualitative essay insight (`temperature = 0.0`, verbatim span grounding, and zero-score-recommendation ethics guardrails).

---

## 2. Stratified Dataset Composition (`25 Essays`, `91 Ground-Truth Errors`)

| Condition | Label | Essays | Ground-Truth Issues | Primary Validation Goal |
| --- | --- | ---: | ---: | --- |
| `EG-01` | Clean Academic Essays (Zero-Error Control) | 4 | 0 | Specificity & False Positive Rate (including numbered 4-part response to the official EARIST prompt, abbreviations `e.g.`, `Dr.`, `Prof.`, `Ed.D.`, decimals, and phonetic articles `a university`, `an MBA`, `an hour`) |
| `EG-02` | Grammar & Morphosyntactic Errors | 4 | 19 | Subject-verb agreement, existential agreement, modal/auxiliary verb forms, perfect participles, infinitives, articles, determiners, double comparatives, and contextual confused words |
| `EG-03` | Spelling & Typographical Errors | 4 | 19 | High-frequency academic misspellings, fused words (`alot`, `infact`), and consecutive duplicate words (`the the`, `in in`) |
| `EG-04` | Punctuation & Mechanics Errors | 4 | 16 | Sentence/paragraph capitalization, lowercase pronoun `i`, missing terminal punctuation, missing space after punctuation, space before punctuation, repeated punctuation, and multiple spaces |
| `EG-05` | Mixed Multi-Error & Academic Style Essays | 4 | 20 | Realistic graduate responses combining grammar, spelling, punctuation, informal slang (`wanna`, `gonna`, `thru`), and overly long run-on sentences |
| `EG-06` | Contextual Syntax, Tense Shifting, Prepositions & Unseen Typos | 5 | 17 | Deliberately out-of-rule stress test (long-distance SVA, contextual tense shifts, wrong prepositions, comma splices, sentence fragments, and out-of-lexicon typos) empirically proving the Hybrid LLM recall gain over pure rule-based checking |
| **Total** | **All Stratified Conditions** | **25** | **91** | **End-to-End Empirical Detection, Generalization & Guardrail Verification** |

---

## 3. Evaluation Metrics Definitions

- **Precision (%):** $\frac{TP}{TP + FP} \times 100$ — Proportion of detected issues that correspond to genuine errors.
- **Recall (%):** $\frac{TP}{TP + FN} \times 100$ — Proportion of ground-truth errors successfully detected.
- **F1-Score (%):** $\frac{2 \times \text{Precision} \times \text{Recall}}{\text{Precision} + \text{Recall}}$ — Harmonic mean of Precision and Recall.
- **Category Classification Accuracy (%):** Percentage of true-positive detections assigned the exact error category (`GRAMMAR`, `SPELLING`, `PUNCTUATION`, `STYLE`).
- **Suggestion Match Accuracy (%):** Percentage of true-positive detections whose suggested correction matches the canonical ground-truth fix.
- **Clean Essay Specificity (%):** Percentage of `EG-01` clean essays correctly receiving `0` false-positive flags (`FPR = 100% - Specificity`).
- **Essay Clean/Defective Classification Accuracy (%):** Percentage of all 20 essays accurately classified as error-free vs. containing issues.

---

## 4. Technical Verification Checklist (`TC-01` to `TC-06`)

1. **`TC-01` Exact Verbatim Span Offset Grounding:** Every reported issue satisfies `responseText.slice(offset, offset + length) === originalText`.
2. **`TC-02` Zero Overlapping Inline Highlight Spans:** Sorted issue spans never overlap (`issue[i].offset >= issue[i-1].offset + issue[i-1].length`).
3. **`TC-03` Clean Academic Essay Specificity:** Zero false positives across all `EG-01` control essays.
4. **`TC-04` Assistive-Only Ethics Guardrail:** Zero numeric score, grade, or `PASS/FAIL` verdict recommendations in generated insights (aligned with EARIST AI Research Ethics Policy §15).
5. **`TC-05` Zero AI Vendor/Model Leakage:** No vendor/model names or raw Markdown syntax in user-facing prose.
6. **`TC-06` Blank Response Fail-Safe & Quantitative Metric Consistency:** Blank responses never invoke the LLM, and `issueCount` equals the sum of `categoryCounts` across every essay.

---

## 5. How to Reproduce

```bash
# 1. Compile backend TypeScript
cd backend && npm run build

# 2. Run Deterministic Baseline Evaluation (exports to results/)
node scripts/verify-essay-grammar.mjs --mode=local

# 3. Run Live Hybrid LLM + Deterministic Evaluation (exports to results-hybrid/)
node scripts/verify-essay-grammar.mjs --mode=hybrid
```

Exported thesis-ready files:
- `results/per-essay.csv` / `results-hybrid/per-essay.csv`
- `results/per-condition.csv` / `results-hybrid/per-condition.csv`
- `results/per-category.csv` / `results-hybrid/per-category.csv`
- `results/summary.json` / `results-hybrid/summary.json`

---

## 6. Recorded Benchmark Results (`2026-11-23`, 25 Stratified Essays · 91 Errors)

| Metric | Deterministic Baseline (`--mode=local`) | Live Hybrid LLM + Deterministic (`--mode=hybrid`) |
| --- | ---: | ---: |
| Essays Evaluated | 25 (`0` LLM) | 25 (`24` live LLM + `1` automatic local fallback) |
| Ground-Truth Issues | 91 | 91 |
| True Positives / FP / FN | `75 / 0 / 16` | `88 / 3 / 3` |
| **Precision** | **100.00%** | **96.70%** |
| **Recall** | **82.42%** | **96.70%** |
| **F1-Score** | **90.36%** | **96.70%** |
| `EG-06` Contextual/Unseen Recall (`17` errors) | `5.88%` (`1/17`) | **94.12%** (`16/17`, **+88.24% gain**) |
| Category Classification Accuracy (on TP) | 100.00% | 100.00% |
| Suggestion Match Accuracy (on TP) | 100.00% | 100.00% |
| Clean Essay Specificity (`EG-01`) | 100.00% (`4/4`, FPR `0.00%`) | 75.00% (`3/4`; 1 minor `STYLE` suggestion, `0` grammar/spelling errors) |
| Essay Clean/Defective Accuracy | 84.00% (`21/25`) | **96.00%** (`24/25`) |
| Average Latency | `0.60 ms` | `5,633.77 ms` |
| Technical Checklist (`TC-01`–`TC-06`) | **6 / 6 PASS** | **5 / 6 PASS** (`TC-03` reflects 1 minor `STYLE` suggestion on `EG-01-C`) |

### Per-Category Breakdown (Live Hybrid LLM `--mode=hybrid`)

| Category | Ground-Truth | TP | FP | FN | Precision | Recall | F1-Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `GRAMMAR` | 35 | 34 | 2 | 1 | 94.44% | 97.14% | 95.77% |
| `SPELLING` | 28 | 28 | 0 | 0 | 100.00% | 100.00% | 100.00% |
| `PUNCTUATION` | 24 | 22 | 0 | 2 | 100.00% | 91.67% | 95.65% |
| `STYLE` | 4 | 4 | 1 | 0 | 80.00% | 100.00% | 88.89% |
| **Overall** | **91** | **88** | **3** | **3** | **96.70%** | **96.70%** | **96.70%** |


