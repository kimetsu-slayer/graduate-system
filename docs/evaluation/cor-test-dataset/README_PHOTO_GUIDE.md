# Objective 7 — COR OCR Test Dataset & Camera Photograph Guide

This folder contains the organized **15-COR Stratified Test Dataset + 1 Unreadable Document (16 files total)** aligned with **Material A, Material B, and Material C** of the Capstone Evaluation Instrument.

## 1. Folder Structure

- **`01-digital-pdf/` (`OCR-01`)** — 3 Native Digital PDF CORs (`NATIVE_PDF` extraction)
  - `OCR-01-A_Digital-PDF_MBA.pdf` (*Master in Business Administration*)
  - `OCR-01-B_Digital-PDF_MAEd-Admin.pdf` (*MAEd major in Administration and Supervision*)
  - `OCR-01-C_Digital-PDF_EdD-EM.pdf` (*Ed.D. major in Educational Management*)
- **`02-scanned-pdf/` (`OCR-02`)** — 3 Scanned Image-Only PDF CORs (`OCR` via PDF rasterization + Tesseract)
  - `OCR-02-A_Scanned-PDF_MAT-Electrical.pdf` (*MAT major in Electrical Technology*)
  - `OCR-02-B_Scanned-PDF_DPA.pdf` (*Doctor of Public Administration*)
  - `OCR-02-C_Scanned-PDF_MPA.pdf` (*Master in Public Administration*)
- **`03-clear-image/` (`OCR-03`)** — 3 Clear Image-based CORs (`OCR` on PNG/JPG)
  - `OCR-03-A_Clear-Image_DBA.png` (*Doctor of Business Administration*)
  - `OCR-03-B_Clear-Image_MAT-Science.jpg` (*MAT major in Science*)
  - `OCR-03-C_Clear-Image_MSM.png` (*Master of Science in Mathematics*)
- **`04-blurry-low-quality/` (`OCR-04`)** — 3 Blurry / Low-Quality CORs (`OCR` on degraded JPEGs)
  - `OCR-04-A_Blurry-COR_MAT-Math.jpg` (*MAT major in Mathematics — Mild blur*)
  - `OCR-04-B_Blurry-COR_MAIP.jpg` (*Master of Arts in Industrial Psychology — Moderate blur*)
  - `OCR-04-C_Blurry-COR_PhD-IP.jpg` (*PhD in Industrial Psychology — Heavy blur/compression*)
- **`05-incomplete-info/` (`OCR-05`)** — 3 CORs with Incomplete Information (`Available fields only`)
  - `OCR-05-A_Incomplete_No-Major-No-Email.png` (*Missing Major & Email Address*)
  - `OCR-05-B_Incomplete_No-MiddleName-No-Curriculum.png` (*Missing Middle Name, Major & Curriculum*)
  - `OCR-05-C_Incomplete_Core-Fields-Only.png` (*Only Student No, Surname, First Name, Program*)
- **`06-unreadable/` (`OCR-06` Material B)** — Unreadable / Blank document fallback test
  - `OCR-06-A_Unreadable-Document.jpg`

---

## 2. How to Replace Samples with Your Own Phone Camera Photographs

All 16 files are already generated using the exact EARIST COR template geometry and ready to use immediately. If you want to replace any image in **`03-clear-image/`** or **`04-blurry-low-quality/`** with an actual phone camera photo:

1. **For a Clear Phone Photo (`03-clear-image/`):**
   - Open `03-clear-image/OCR-03-B_Clear-Image_MAT-Science.jpg` on your screen (or print it).
   - Take a **clear, well-lit, straight photograph** of the COR using your phone.
   - Save your photo over `03-clear-image/OCR-03-B_Clear-Image_MAT-Science.jpg` (keep the same filename so it matches the reference data for *RAMOS, CHRISTIAN PAUL*).
2. **For a Blurry Phone Photo (`04-blurry-low-quality/`):**
   - Open `04-blurry-low-quality/OCR-04-A_Blurry-COR_MAT-Math.jpg` (or `OCR-04-B_Blurry-COR_MAIP.jpg`) on your screen.
   - Take a **slightly out-of-focus / slightly blurry photograph** with your phone.
   - Save your photo over `04-blurry-low-quality/OCR-04-A_Blurry-COR_MAT-Math.jpg` (or `OCR-04-B_Blurry-COR_MAIP.jpg`).
3. **Re-run the Evaluation Script:**
   ```bash
   cd backend
   node scripts/verify-cor-ocr.mjs
   ```
   *(Note: By default, `verify-cor-ocr.mjs` preserves existing files in `docs/evaluation/cor-test-dataset/` so your custom phone photos are never overwritten! To force regeneration of all synthetic files from scratch, run `node scripts/verify-cor-ocr.mjs --regenerate`.)*
