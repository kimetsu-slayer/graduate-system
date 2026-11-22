import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  renderAnalyticsReportPdf,
  sanitizePdfText,
} from "../src/services/admin-analytics-pdf.service";
import type { AnalyticsReportPayload } from "../src/services/admin-analytics.service";

function buildSampleReport(rowCount: number): AnalyticsReportPayload {
  return {
    reportKey: "entrance-passers",
    title: "Entrance Examination Passers — AY 2026–2027",
    description:
      "Applicants who passed the entrance examination (including reconsidered passes).",
    generatedAt: "2026-11-22T08:00:00.000Z",
    appliedFilters: {
      period: "AY_2026",
      periodLabel: "AY 2026–2027 (Aug 1, 2026 – Jul 31, 2027)",
      dateFrom: "2026-08-01",
      dateTo: "2027-07-31",
      degreeLevel: "ALL",
      programId: "ALL",
      programLabel: "All Graduate Programs",
    },
    columns: [
      { key: "applicantId", label: "Applicant ID" },
      { key: "fullName", label: "Full Name" },
      { key: "program", label: "Program" },
      { key: "resultStatus", label: "Result" },
    ],
    rows: Array.from({ length: rowCount }, (_, i) => ({
      applicantId: `2026-GS-${String(i + 1).padStart(4, "0")}`,
      fullName: `Sample Applicant ${i + 1}`,
      program: "Master in Business Administration (MBA)",
      resultStatus: i % 5 === 0 ? "Passed — Reconsidered" : "Passed",
    })),
    totalRows: rowCount,
  };
}

describe("admin-analytics-pdf.service", () => {
  it("sanitizes Unicode dashes and punctuation safely for WinAnsi Helvetica", () => {
    expect(sanitizePdfText("AY 2026–2027 — “Passed” • 100%")).toBe(
      'AY 2026-2027 - "Passed" * 100%',
    );
    expect(sanitizePdfText(null)).toBe("-");
  });

  it("renders a valid single-page PDF when rows are empty", async () => {
    const bytes = await renderAnalyticsReportPdf(buildSampleReport(0));
    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBe(1);
  });

  it("paginates cleanly across multiple pages for large rosters", async () => {
    const bytes = await renderAnalyticsReportPdf(buildSampleReport(45));
    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBeGreaterThan(1);
  });
});
