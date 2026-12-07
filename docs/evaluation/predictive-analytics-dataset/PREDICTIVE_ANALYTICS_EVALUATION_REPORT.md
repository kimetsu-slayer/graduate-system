# Predictive Analytics Walk-Forward Validation Report (Demo Branch)

**Branch:** `demo/predictive-analytics` *(Demonstration Proof-of-Concept — Not Merged to `main`)*  
**Scope:** Predictive Analytics Integration Proposal — Option 2 (Macro Statistical Forecasting + Live Student Residency Delay Risk)  
**Dataset:** Client-Calibrated Tier 1 Institutional Baseline (`AY 2020–2021` through `AY 2025–2026`, 12 Semesters × 16 Official EARIST Programs = 192 rows)  

---

## 1. Client-Calibrated Operational Parameters

Because EARIST Graduate School does not currently hold an archived multi-year spreadsheet export, the Tier 1 baseline dataset (`earist-tier1-calibrated-baseline.csv`) is deterministically generated (`seed = 20261207`) using verbal operational parameters confirmed by the Graduate School Office:

- **Average Enrolled Students per Semester:** 495.8 *(target: ~500 enrollees/semester)*
- **Average Entrance Exam Applicants per Term:** 224.3 *(target: 200–250 applicants/term)*
- **Maximum WCE Takers per Term:** 186 *(target: strictly ≤ 200 pax)*
- **Average WCE Pass Rate:** 95.46% *(target: ~95% pass / ~5% failure probability)*
- **Thesis / Dissertation Policy:** Zero permanent thesis failure (students undergo re-defense; delay impact is modeled on live GS-IS records under Component C).
- **Drop-In Production Readiness:** Administrators can upload an official EARIST Tier 1 CSV anytime via `/admin/analytics` → **Predictive Analytics** → **Upload Tier 1 CSV** without code changes.

---

## 2. Walk-Forward Expanding-Window Backtest Results (Out-of-Sample)

| Metric | Selected Model | Holdout Steps | MAE | RMSE | MAPE (%) | Next Term Forecast (95% PI) |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| Total Enrolled Students | Holt's Double Exponential Smoothing | 8 | 33.11 | 41.27 | 6.27% | AY 2026-2027 · 1st Sem: **508** (427–590) |
| Entrance Exam Applicants | Holt's Double Exponential Smoothing | 8 | 18.10 | 21.27 | 8.15% | AY 2026-2027 · 1st Sem: **234** (187–282) |
| Entrance Exam Pass Rate (%) | Holt's Double Exponential Smoothing | 8 | 1.03 | 1.27 | 1.21% | AY 2026-2027 · 1st Sem: **86.7%** (84.5–89.0%) |
| Comprehensive Exam (WCE) Takers | Holt's Double Exponential Smoothing | 8 | 4.22 | 5.11 | 2.50% | AY 2026-2027 · 1st Sem: **189** (177–202) |
| Comprehensive Exam (WCE) Pass Rate (%) | Holt's Double Exponential Smoothing | 8 | 1.89 | 2.25 | 1.99% | AY 2026-2027 · 1st Sem: **97.0%** (92.0–100.0%) |
| Completed Theses & Dissertations | Holt's Double Exponential Smoothing | 8 | 6.94 | 9.52 | 6.28% | AY 2026-2027 · 1st Sem: **127** (110–143) |

---

## 3. Model Comparison Summary (Holt vs. Linear Trend vs. Naive Baseline)

| Metric | Holt's Double Exp. (MAPE / RMSE) | Linear Trend OLS (MAPE / RMSE) | Naive Persistence (MAPE / RMSE) |
| :--- | :---: | :---: | :---: |
| Total Enrolled Students | 6.27% / 41.27 | 8.38% / 45.39 | 12.26% / 63.41 |
| Entrance Exam Applicants | 8.15% / 21.27 | 9.55% / 23.89 | 14.27% / 33.25 |
| Entrance Exam Pass Rate (%) | 1.21% / 1.27 | 1.48% / 1.45 | 1.99% / 1.94 |
| Comprehensive Exam (WCE) Takers | 2.50% / 5.11 | 2.80% / 5.35 | 3.30% / 6.31 |
| Comprehensive Exam (WCE) Pass Rate (%) | 1.99% / 2.25 | 2.54% / 3.01 | 2.59% / 2.89 |
| Completed Theses & Dissertations | 6.28% / 9.52 | 8.16% / 12.28 | 10.18% / 14.47 |

---

## 4. Program Growth Outlook (Next Term — Top 8 by Projected Enrollment)

| Program Code | Degree Level | Last Term Enrolled | Forecast Enrolled | Growth | Forecast Applicants | Est. WCE Pass | Signal |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| MBA | Master's | 67 | 73 | +9.0% | 32 | 98.7% | GROWING |
| MAEd-AS | Master's | 64 | 64 | 0.0% | 30 | 97.9% | STABLE |
| MPA | Master's | 51 | 55 | +7.8% | 25 | 94.6% | GROWING |
| MAEd-SpEd | Master's | 33 | 35 | +6.1% | 16 | 97.0% | GROWING |
| MAEd-GC | Master's | 35 | 35 | 0.0% | 16 | 97.9% | STABLE |
| MAT-Math | Master's | 32 | 34 | +6.3% | 15 | 93.4% | GROWING |
| MAT-Sci | Master's | 30 | 33 | +10.0% | 14 | 98.0% | GROWING |
| Ed.D.-EM | Doctoral | 29 | 29 | 0.0% | 13 | 97.6% | STABLE |

Full CSV exports are stored in `results/model-comparison.csv`, `results/program-growth-outlook.csv`, and `results/summary.json`.
