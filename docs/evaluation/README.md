# EARIST Graduate School Information System — AI Evaluation Suite (`docs/evaluation/`)

This directory contains the empirical datasets, live evaluation outputs, Excel-ready validator scoring instruments, and consolidated reporting for all **four AI/NLP components** of the EARIST Graduate School Information System.

## Directory Map

| Component | Dataset & Raw Results | Reproducible Script |
| :--- | :--- | :--- |
| **1. OCR-Based COR Data Extraction** | `docs/evaluation/cor-test-dataset/` | `node backend/scripts/verify-cor-ocr.mjs` |
| **2. AI-Assisted Essay Grammar Analysis** | `docs/evaluation/essay-grammar-dataset/` | `node backend/scripts/verify-essay-grammar.mjs --mode=hybrid` |
| **3. AI-Assisted Academic Analytics** | `docs/evaluation/analytics-test-dataset/` | `node backend/scripts/verify-analytics-ai.mjs` |
| **4. LLM-Driven RAG Chatbot** | `docs/evaluation/chatbot-test-dataset/` | `node backend/scripts/evaluate-chatbot-dataset.mjs` |
| **Unified Validator Pack & Reports** | `docs/evaluation/validator-pack/`<br>`docs/evaluation/CONSOLIDATED_AI_EVALUATION_REPORT.md`<br>`docs/EARIST_GS_Consolidated_AI_Evaluation_Report.pdf` | `node backend/scripts/generate-unified-evaluation-pack.mjs` |

## Validator Scoring Pack (`docs/evaluation/validator-pack/`)

Open these CSV files directly in **Microsoft Excel** or **Google Sheets** for external evaluation and sign-off:

1. `01_OCR_Test_Results_and_Rubric.csv` — For **Researchers & Authorized Graduate School Personnel** (16 COR documents, `OCR-01-A` through `OCR-06-A`).
2. `02_Essay_Grammar_Test_Results_and_Rubric.csv` — For **Researchers, IT Experts & English/GS Evaluators** (25 stratified essays, `EG-01-A` through `EG-06-E`).
3. `03_Analytics_Test_Results_and_Rubric.csv` — For **Researchers, IT Experts & Authorized Graduate School Personnel** (8 live MySQL + LLM test scenarios, `ANA-01` through `ANA-08`).
4. `04_Chatbot_Test_Results_and_Rubric.csv` — For **Researchers & Authorized Graduate School Personnel** (22 bilingual Q&As, `RAG-01` through `RAG-22`, including retrieved source logs for `RAG-07` and GS Verification Status flags).
5. `05_Master_3Point_Rubric_Scoring_Sheet.csv` — Master 3-point rubric checklist across all 4 components with built-in Excel `=AVERAGE(...)` formulas for automatic `Mean Score` computation once validators enter their `3 / 2 / 1` ratings.

## 3-Point Evaluation Scale
- **3** = Meets the criteria
- **2** = Partially meets the criteria
- **1** = Does not meet the criteria

> **Important:** Per the evaluation methodology, the 3-point rubric mean score evaluates qualitative output quality and is reported **alongside**—never as a substitute for—objective accuracy metrics (OCR Field Extraction Accuracy %, Essay Precision/Recall/F1, Analytics Numerical Exact-Match %, and RAG Source Retrieval Hit Rate %).
