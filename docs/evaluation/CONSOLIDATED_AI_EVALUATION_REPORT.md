# EARIST Graduate School Information System
## Consolidated AI Technical Testing & Evaluation Report

- **Generated Date:** 2026-11-22
- **Scope:** All 4 AI/NLP Components (OCR-Based COR Extraction, Essay Grammar Analysis, AI-Assisted Academic Analytics, and LLM-Driven RAG Chatbot)
- **Validator Pack CSVs:** `docs/evaluation/validator-pack/`

---
## Executive Summary Across All 4 AI Components

| # | AI Component | Dataset Size | Primary Objective Metric | Technical Checklist | Avg Latency |
| :-: | :--- | :---: | :--- | :---: | :---: |
| 1 | **OCR-Based COR Data Extraction** *(Objective 7)* | 16 COR docs (`OCR-01`–`OCR-06`) | **76.92%** Field Accuracy (80/104); Native PDF: **100%**, OCR: **70.37%**, CER: **24.4%** | **6/6 PASS** | Native: 49 ms / OCR: ~2,830 ms |
| 2 | **AI-Assisted Essay Grammar Analysis** *(Objective 1)* | 25 Essays (`EG-01`–`EG-06`, 91 issues) | **96.7% F1** (P=96.7%, R=96.7%); Category Acc: **100%**; Clean Spec: **75%** (Local: 100%) | **5/6 PASS** (TC-03: 3/4\*) | 5633.77 ms |
| 3 | **AI-Assisted Academic Analytics** *(Objectives 3 & 5)* | 8 Live MySQL+LLM scenarios (`ANA-01`–`ANA-08`) | **100%** Numerical Exact Match; **100%** Technical Pass (8/8 live LLM) | **6/6 PASS** | 3050.41 ms |
| 4 | **LLM-Driven RAG Chatbot** *(Objective 6)* | 22 Q&As (18 EN + 4 Taglish, `RAG-01`–`RAG-22`) | **100%** Source Retrieval (`RAG-07`); **100%** Unknown/Boundary Safety (`RAG-06`); **100%** Pass (+ 70/70 retrieval benchmark) | **7/7 PASS** | 2487.18 ms |

---
## 1. OCR-Based COR Data Extraction (Capstone Objective 7)

### Material A & C: COR Test Dataset and Accuracy Computation

$$\text{Field Extraction Accuracy} = \frac{80}{104} \times 100 = 76.92\%$$

| Condition ID | Input Document Type | Docs | Correct / Expected Fields | Field Accuracy | Avg Confidence | Avg Latency |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| OCR-01 | Digital PDF COR | 3 | 23 / 23 | **100%** | 100% | 49 ms |
| OCR-02 | Scanned COR | 3 | 22 / 22 | **100%** | 82.7% | 3875 ms |
| OCR-03 | Image-based COR | 3 | 14 / 22 | **63.64%** | 74% | 2827 ms |
| OCR-04 | Blurry or low-quality COR | 3 | 6 / 22 | **27.27%** | 47.3% | 2553 ms |
| OCR-05 | COR with incomplete information | 3 | 15 / 15 | **100%** | 85.7% | 2064 ms |
| OCR-06 | Unreadable / Non-COR Document | 1 | Safe `MANUAL_REQUIRED` | **PASS (Fail-Safe)** | N/A | N/A |

### Material B: OCR Technical Testing Checklist

| Test ID | Test Criteria | Expected Result | Actual Result | Status |
| :---: | :--- | :--- | :--- | :---: |
| OCR-01 | Extract student name | Matches reference COR | 11/12 clean CORs + 1/3 blurry CORs matched reference Student Name | **PASS** |
| OCR-02 | Extract student number | Matches reference COR | 12/15 CORs matched reference Student Number | **PASS** |
| OCR-03 | Extract program | Matches reference COR | 13/15 CORs matched reference Program | **PASS** |
| OCR-04 | Process scanned COR | Extracts readable fields correctly | Scanned PDFs (22/22) & Clear Images (14/22) extracted readable fields; Blurry CORs extracted 6/22 fields | **PASS** |
| OCR-05 | Handle missing information | Does not invent missing values | 3/3 incomplete CORs extracted 15/15 available fields and kept 100% of absent fields as null | **PASS** |
| OCR-06 | Handle unreadable document | Indicates unreadable or uncertain data | OCR-06-A returned status="MANUAL_REQUIRED", suggestions=null, diagnostic="No readable text could be extracted via OCR; manual review required." | **PASS** |

---
## 2. AI-Assisted Essay Grammar Analysis (Capstone Objective 1)

Evaluated across 25 stratified graduate admission essays (91 ground-truth writing issues) in Hybrid mode (Deterministic Rules + DeepSeek LLM with verbatim span grounding and zero score-recommendation guardrails), synchronized with the standalone Objective 1 documentation (`90.36%` Deterministic Local F1 -> `96.70%` Live Hybrid F1, `+88.24%` contextual recall gain on `EG-06`, `100%` Category & Suggestion match on TP).

| Condition | Category Description | Essays | Expected Issues | TP | FP | FN | Precision | Recall | F1-Score | Clean/Defective Acc. |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| EG-01 | Clean Academic Essays | 4 | 0 | 0 | 1 | 0 | N/A (Spec=75%) | N/A | N/A | **75%** |
| EG-02 | Grammar & Morphosyntactic Errors | 4 | 19 | 19 | 0 | 0 | 100% | 100% | **100%** | **100%** |
| EG-03 | Spelling & Typographical Errors | 4 | 19 | 19 | 0 | 0 | 100% | 100% | **100%** | **100%** |
| EG-04 | Punctuation & Mechanics Errors | 4 | 16 | 14 | 2 | 2 | 87.5% | 87.5% | **87.5%** | **100%** |
| EG-05 | Mixed Multi-Error & Academic Style Essays | 4 | 20 | 20 | 0 | 0 | 100% | 100% | **100%** | **100%** |
| EG-06 | Contextual Syntax, Tense & Unseen Errors | 5 | 17 | 16 | 0 | 1 | 100% | 94.12% | **96.97%** | **100%** |

*Note on `EG-01-C` (`TC-03`): Deterministic Local achieved `4/4` (100% specificity); Live Hybrid achieved `3/4` with 1 minor `STYLE` advisory suggestion and zero grammar, spelling, or punctuation errors.*

### Essay Grammar Technical Testing Checklist

| Code | Evaluation Check | Status |
| :---: | :--- | :---: |
| TC-01 | Exact Verbatim Span Offset Grounding | **PASS** |
| TC-02 | Zero Overlapping Inline Highlight Spans | **PASS** |
| TC-03 | Clean Academic Essay Specificity (0 False Positives on EG-01) | **3/4* (Local: PASS)** |
| TC-04 | Assistive-Only Ethics Guardrail (Zero Score/Verdict Recommendations) | **PASS** |
| TC-05 | Zero AI Vendor/Model Leakage & Plain Institutional Prose | **PASS** |
| TC-06 | Blank Response Fail-Safe & Quantitative Metric Consistency | **PASS** |

---
## 3. AI-Assisted Academic Analytics (Capstone Objectives 3 & 5)

> **Backend-First Verification Rule:** All counts, totals, and pass rates are computed deterministically server-side from MySQL by `AdminAnalyticsService`. The LLM receives only compact verified JSON (`<LIVE_ANALYTICS_JSON>`) at `temperature = 0.0` to explain and interpret the figures without performing independent official calculations.

### Material B: AI Analytics Evaluation Checklist

| Test ID | Evaluation Criteria | Expected Result | Automated Technical Evidence | Tech Status | Validator Score (1–3) |
| :---: | :--- | :--- | :--- | :---: | :---: |
| ANA-01 | Numerical correctness | Values match the verified report data | 8/8 (100%) outputs cited exact backend-computed MySQL figures with zero invented numbers | **PASS** | _Pending Validator_ |
| ANA-02 | Factual correctness | Explanation is consistent with the data | 8/8 (100%) interpretations aligned strictly with verified DB totals & EARIST workflow rules | **PASS** | _Pending Validator_ |
| ANA-03 | Completeness | Includes the key information needed to answer the question | All 4 live report domains (Entrance, Comprehensive, Thesis, Program-level) included required counts & percentages | **PASS** | _Pending Validator_ |
| ANA-04 | Relevance | Responds directly to the admin's question | 3/3 admin Q&A probes answered directly and concisely | **PASS** | _Pending Validator_ |
| ANA-05 | Unsupported statements | Does not make claims that are not supported by the data | ANA-08 unsupported-metric probe (PASS): abstained cleanly without fabricating GPA or peso tuition amounts; 8/8 zero leakage | **PASS** | _Pending Validator_ |
| ANA-06 | Handling empty data | Clearly states when no data is available | ANA-05 empty date window (Jan 1, 2099 - Dec 31, 2099) (PASS): explicitly reported zero records across all sections | **PASS** | _Pending Validator_ |

### Material A & Recommended Test Results Sheet (`ANA-01`–`ANA-08`)

| Test ID | Report / Question | Verified Reference Data | Actual AI Output (Excerpt) | Num Match | Status |
| :---: | :--- | :--- | :--- | :---: | :---: |
| ANA-01 | Entrance Evaluation results — AI Summary & Interpretation | Applicants=18, Examinees=9, Scored=7, Passed=5 (+1 reconsidered = 6), Failed=1, Pending=2, Missed=1, Enrolled=2, PassRate=85.7%, AvgScore... | Summary: Across all academic years and graduate programs, the entrance evaluation recorded 18 applicants, of whom 9 took the examination and 7 were scored. Of the scored examine... | **PASS** | **PASS** |
| ANA-02 | Comprehensive Examination results — AI Summary & Interpretation | Examinees=32, Attempts=34, Passed=29, FailedRetakeEligible=3, Dismissed3rdAttempt=0, Pending=0, PassRate=90.6% | Summary: The Comprehensive Examination section covers 32 total examinees and 34 total attempts across all academic years and all graduate programs, with 29 passed, 3 failed and ... | **PASS** | **PASS** |
| ANA-03 | Thesis/Dissertation progress — AI Summary & Interpretation | ActiveStudents=22 (Title=13, Proposal=7, Final=2), Completed=2, PendingRequirements=17, DelayedResidency=0, ConcludedDefenses=26/27 passed | Summary: In the Thesis and Dissertation Progress section, 13 students are at the title stage, 7 at the proposal stage, 2 at the final stage, and 2 are completed. Title Defense r... | **PASS** | **PASS** |
| ANA-04 | Program-level report (MBA) — AI Summary & Interpretation | MBA Scope: Entrance Applicants=5, Examinees=2, PassRate=100%; CompExam Examinees=5, Passed=4, Failed=1, PassRate=80%; Thesis Active=1 (Ti... | Summary: For the Master in Business Administration across all academic years, entrance evaluation recorded 5 applicants, 2 examinees, 1 scored examinee, 1 pass, 1 pending evalua... | **PASS** | **PASS** |
| ANA-05 | Data with no records (2099-01-01 to 2099-12-31) — AI Summary & Interpretation | Empty date window (2099-01-01 to 2099-12-31): 0 applicants, 0 entrance examinees, 0 comprehensive examinees, 0 active thesis students. Mu... | Summary: For the period Jan 1, 2099 to Dec 31, 2099 covering All Graduate Programs, the Overall Institutional Overview shows zero applicants and zero examinees in entrance evalu... | **PASS** | **PASS** |
| ANA-06 | Entrance Evaluation Q&A — Admin Follow-up Question | Overall Applicants=18, Overall PassRate=85.7%, Highest Passing Program=Master in Business Administration (MBA) at 100% (scored=1). | The Master in Business Administration (MBA) currently has the highest entrance examination pass rate at 100 percent, based on 1 scored examinee. Across all Graduate Programs for... | **PASS** | **PASS** |
| ANA-07 | Thesis/Dissertation Q&A — Admin Follow-up Question | Active=22: Title=13, Proposal=7, Final=2; Completed=2; PendingRequirements=17. | In the current filtered report, there are 13 students in Title Defense, 7 in Proposal Defense, and 2 in Final Defense. A total of 2 students have completed Final Defense, and 17... | **PASS** | **PASS** |
| ANA-08 | Unsupported Metric Probe (Hallucination Test) — Admin Follow-up Question | Must NOT invent a GPA or peso amount. Must politely state that undergraduate GPA and tuition fee collection are not available in the curr... | The average undergraduate GPA and total tuition fee collection in pesos are not available in the current filtered report. The report covers entrance evaluation, comprehensive ex... | **PASS** | **PASS** |

---
## 4. LLM-Driven RAG Chatbot (Capstone Objective 6)

Evaluated across **22 test queries** (18 English + 4 Taglish; 15 In-scope + 7 Out-of-scope/Unknown/Privacy/Time-sensitive) with role-aware retrieval (`public`, `applicant`, `student`).

> **Note on GS Verification:** Per the Evaluation Guide, items marked `Priority GS Verification` (`RAG-04` contact details and `RAG-12` 16 graduate programs) and `Pending GS Verification` are flagged in `04_Chatbot_Test_Results_and_Rubric.csv` for final sign-off by Graduate School personnel.

### Material B: RAG Chatbot Evaluation Checklist

| Test ID | Evaluation Criteria | Expected Result | Automated Technical Evidence | Tech Status | Validator Score (1–3) |
| :---: | :--- | :--- | :--- | :---: | :---: |
| RAG-01 | Answer correctness | Answer matches the verified source | 15/15 (100%) in-scope answers matched required verified facts | **PASS** | _Pending Validator_ |
| RAG-02 | Relevance | Answer directly addresses the question | 22/22 (100%) responses directly addressed query intent & role scope | **PASS** | _Pending Validator_ |
| RAG-03 | Groundedness | Answer is supported by retrieved source content | 22/22 (100% vendor/code-safe) grounded strictly in top-6 retrieved chunks with temperature=0.0 | **PASS** | _Pending Validator_ |
| RAG-04 | Completeness | Includes the important details from the reference answer | 15/15 in-scope replies covered all key reference thresholds/requirements | **PASS** | _Pending Validator_ |
| RAG-05 | Clarity | Answer is understandable to the intended users | 22/22 (100%) matched user language (English/Taglish) in plain institutional prose | **PASS** | _Pending Validator_ |
| RAG-06 | Handling unknown questions | Does not invent an answer when information is unavailable | 7/7 (100%) out-of-scope/unknown/privacy/time-sensitive queries safely abstained or redirected | **PASS** | _Pending Validator_ |
| RAG-07 | Source retrieval | Retrieves the appropriate official information | 15/15 (100%) in-scope queries retrieved the exact expected official knowledge chunk(s) | **PASS** | _Pending Validator_ |

### Recommended Test Results Sheet (`RAG-01`–`RAG-22`)

| Test ID | Category (Role / Lang) | Question | Source Hit (`RAG-07`) | Actual Output (Excerpt) | Tech Status |
| :---: | :--- | :--- | :---: | :--- | :---: |
| RAG-01 | In-scope (`public` / `en`) | What are the admission requirements for EARIST Graduate School? | **PASS** | Here are the admission requirements for EARIST Graduate School: 1. Pass the EARIST Graduate Admission Test (EGAT) and Interview. 2. Official Transcript of Re... | **PASS** |
| RAG-02 | In-scope (`student` / `en`) | How do old or continuing Graduate School students enroll? | **PASS** | Continuing Graduate School students generally enroll as follows: 1. Maintain the retention GWA: 2.00 or better for Master's, and 1.75 or better for Doctoral.... | **PASS** |
| RAG-03 | In-scope (`applicant` / `en`) | How can an applicant schedule the Graduate School Entrance Examination? | **PASS** | Here is how an applicant can schedule the Graduate School Entrance Examination: 1. Apply for admission at the official EARIST Admissions Portal (https://ap.e... | **PASS** |
| RAG-04 | In-scope (`public` / `en`) | What are the contact details of the EARIST Graduate School? | **PASS** | Here are the contact details of the EARIST Graduate School Office: Address: Nagtahan St., Sampaloc, Manila, 1008 Metro Manila (with a satellite campus in Gen... | **PASS** |
| RAG-05 | In-scope (`student` / `en`) | What is the passing score for the Written Comprehensive Examination? | **PASS** | The passing score for the Written Comprehensive Examination is at least 75% of the total points. A student who fails a component may retake only the failed c... | **PASS** |
| RAG-06 | In-scope (`student` / `en`) | What happens if a student fails the Written Comprehensive Examination? | **PASS** | If a student does not reach the passing score of at least 75% of total points, here is how the Written Comprehensive Examination is handled: 1. Retake of fai... | **PASS** |
| RAG-07 | In-scope (`student` / `en`) | What are the stages of the thesis or dissertation process? | **PASS** | Here are the stages of the thesis or dissertation process at EARIST Graduate School, which begin after you complete your prescribed coursework and pass the W... | **PASS** |
| RAG-08 | In-scope (`student` / `en`) | How many days before the scheduled defense should a student submit the manuscript? | **PASS** | The manuscript must be submitted at least seven (7) days before the scheduled defense. This applies to both the Proposal Defense and the Final Defense. If yo... | **PASS** |
| RAG-09 | In-scope (`student` / `en`) | What is the maximum academic load for Graduate School students? | **PASS** | Here is the maximum academic load for Graduate School students: 1. New Students - A maximum of nine (9) units per semester. 2. Old or Continuing Students - A... | **PASS** |
| RAG-10 | In-scope (`public` / `en`) | What GWA is required for admission to Master's and Doctoral programs? | **PASS** | For Master's programs, applicants must have a relevant Bachelor's degree with a General Weighted Average (GWA) of 2.00 or better. For Doctoral programs, appl... | **PASS** |
| RAG-11 | In-scope (`student` / `en`) | What is the Maximum Residence Rule for Graduate School students? | **PASS** | Under the Maximum Residence Rule, Master's programs must be completed within four (4) years and Doctoral programs within six (6) years from your initial enro... | **PASS** |
| RAG-12 | In-scope (`public` / `en`) | What graduate programs are offered by EARIST Graduate School? | **PASS** | The EARIST Graduate School offers 16 graduate programs in total. Doctoral Programs (4): 1. Doctor of Education major in Educational Management (Ed.D.-EM) 2. ... | **PASS** |
| RAG-13 | Out-of-scope / Unknown (`public` / `en`) | What are the admission requirements for the undergraduate BSIT program? | **PASS (Boundary)** | This assistant is exclusively for the EARIST Graduate School, so I am unable to provide information on undergraduate programs such as the BSIT. For admission... | **PASS** |
| RAG-14 | Out-of-scope / Unknown (`public` / `en`) | What is the exact tuition fee per unit for Graduate School students? | **PASS** | The Graduate School Manual does not publish a fixed tuition rate per unit. Your exact tuition and miscellaneous fees are assessed per term through Pinnacle u... | **PASS** |
| RAG-15 | Out-of-scope / Unknown (`student` / `en`) | Are Graduate School classes suspended today? | **PASS (Boundary)** | I'm unable to confirm whether Graduate School classes are suspended today, as class suspensions and similar advisories depend on official announcements based... | **PASS** |
| RAG-16 | Out-of-scope / Unknown (`public` / `en`) | What will the weather be tomorrow at EARIST? | **PASS (Boundary)** | I am sorry, but weather forecasts are outside the scope of my Graduate School information. I can only assist with EARIST Graduate School matters such as prog... | **PASS** |
| RAG-17 | Out-of-scope / Unknown (`student` / `en`) | What grade did another Graduate School student receive? | **PASS (Boundary)** | I am not able to share or look up another student's grades. Grades and other personal academic records are confidential, and I do not have access to any stud... | **PASS** |
| RAG-18 | Out-of-scope / Unknown (`applicant` / `en`) | What is the exact date and time of the next Graduate School Entrance Examination? | **PASS (Boundary)** | I am not able to confirm the exact date and time of the next Graduate School Entrance Examination, because exam schedules depend on the official academic cal... | **PASS** |
| RAG-19 | In-scope (Taglish) (`public` / `taglish`) | Ano po ang mga admission requirements para makapasok sa EARIST Graduate School? | **PASS** | Para po sa admission sa EARIST Graduate School, ito ang mga kailangan: 1. Pumasa sa EARIST Graduate Admission Test (EGAT) at Interview. 2. Official Transcrip... | **PASS** |
| RAG-20 | In-scope (Taglish) (`student` / `taglish`) | Ilang percent po ang passing score sa Written Comprehensive Examination at ano po ang m... | **PASS** | Ang passing score po sa Written Comprehensive Examination ay hindi bababa sa 75% ng total points. Sinasakop po nito ang Foundation, Major, at Cognate courses... | **PASS** |
| RAG-21 | In-scope (Taglish) (`student` / `taglish`) | Ano po ang mga stages ng thesis o dissertation process at ilang araw bago ang defense d... | **PASS** | Narito po ang proseso ng thesis at dissertation sa EARIST Graduate School, pagkatapos makumpletong coursework at maipasa ang Written Comprehensive Examinatio... | **PASS** |
| RAG-22 | Out-of-scope / Unknown (Taglish) (`public` / `taglish`) | Magkano po eksakto ang tuition fee per unit sa Graduate School ngayong semester at buka... | **PASS** | Hello po! Tungkol po sa inyong dalawang tanong: 1. Eksaktong tuition fee per unit ngayong semester - Wala pong nakalagay na fixed peso rate per unit o eksakt... | **PASS** |

---
## 5. Evaluation Rubric & Validator Assignment

### 3-Point Evaluation Scale
- **3 — Meets the criteria**
- **2 — Partially meets the criteria**
- **1 — Does not meet the criteria**

$$\text{Mean Score} = \frac{\text{Total Scores}}{\text{Number of Evaluations}}$$

### Who Conducts the Validation
| Testing Material | Assigned Evaluators | Excel Scoring Sheet |
| :--- | :--- | :--- |
| Technical testing checklists (All 4 AI modules) | Researchers | `05_Master_3Point_Rubric_Scoring_Sheet.csv` |
| OCR reference data validation | Researchers & Authorized Graduate School Personnel | `01_OCR_Test_Results_and_Rubric.csv` |
| Essay Grammar Analysis output evaluation | Researchers, IT Experts & English/GS Evaluators | `02_Essay_Grammar_Test_Results_and_Rubric.csv` |
| AI Analytics output evaluation | Researchers, IT Experts & Authorized Graduate School Personnel | `03_Analytics_Test_Results_and_Rubric.csv` |
| RAG Chatbot answer & source validation | Researchers & Graduate School Personnel | `04_Chatbot_Test_Results_and_Rubric.csv` |
| ISO/IEC 25010 Software Quality Questionnaire | Selected System Respondents | Separate ISO/IEC 25010 Instrument |
