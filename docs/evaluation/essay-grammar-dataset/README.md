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

## 2. Stratified Dataset Composition (`20 Essays`, `74 Ground-Truth Errors`)

| Condition | Label | Essays | Ground-Truth Issues | Primary Validation Goal |
| --- | --- | ---: | ---: | --- |
| `EG-01` | Clean Academic Essays (Zero-Error Control) | 4 | 0 | Specificity & False Positive Rate (including abbreviations `e.g.`, `Dr.`, `Prof.`, `Ed.D.`, decimals, and phonetic articles `a university`, `an MBA`, `an hour`) |
| `EG-02` | Grammar & Morphosyntactic Errors | 4 | 19 | Subject-verb agreement, existential agreement, modal/auxiliary verb forms, perfect participles, infinitives, articles, determiners, double comparatives, and contextual confused words |
| `EG-03` | Spelling & Typographical Errors | 4 | 19 | High-frequency academic misspellings, fused words (`alot`, `infact`), and consecutive duplicate words (`the the`, `in in`) |
| `EG-04` | Punctuation & Mechanics Errors | 4 | 16 | Sentence/paragraph capitalization, lowercase pronoun `i`, missing terminal punctuation, missing space after punctuation, space before punctuation, repeated punctuation, and multiple spaces |
| `EG-05` | Mixed Multi-Error & Academic Style Essays | 4 | 20 | Realistic graduate responses combining grammar, spelling, punctuation, informal slang (`wanna`, `gonna`, `thru`), and overly long run-on sentences |
| **Total** | **All Stratified Conditions** | **20** | **74** | **End-to-End Empirical Detection & Guardrail Verification** |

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

## 6. Recorded Benchmark Results (`2026-11-23`)

| Metric | Deterministic Baseline (`--mode=local`) | Live Hybrid LLM + Deterministic (`--mode=hybrid`) |
| --- | ---: | ---: |
| Essays Evaluated | 20 (`0` LLM) | 20 (`18` live LLM + `2` automatic local fallback) |
| Ground-Truth Issues | 74 | 74 |
| True Positives / FP / FN | `74 / 0 / 0` | `73 / 2 / 1` |
| **Precision** | **100.00%** | **97.33%** |
| **Recall** | **100.00%** | **98.65%** |
| **F1-Score** | **100.00%** | **97.99%** |
| Category Classification Accuracy (on TP) | 100.00% | 95.89% |
| Suggestion Match Accuracy (on TP) | 100.00% | 100.00% |
| Clean Essay Specificity (`EG-01`) | 100.00% (`4/4`, FPR `0.00%`) | 100.00% (`4/4`, FPR `0.00%`) |
| Essay Clean/Defective Accuracy | 100.00% (`20/20`) | 100.00% (`20/20`) |
| Average Latency | `0.73 ms` | `4,991.49 ms` |
| Technical Checklist (`TC-01`–`TC-06`) | **6 / 6 PASS** | **6 / 6 PASS** |

