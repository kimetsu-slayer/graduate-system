import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  renderCommitteeReport,
  sanitizeWinAnsiText,
} from "../../../../src/documents/official-defense/committee-report/committee-report.renderer";
import type { CommitteeReportRenderInput } from "../../../../src/documents/official-defense/committee-report/committee-report.types";

// Minimal valid 1x1 transparent PNG
const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const SAMPLE_PNG_BYTES = new Uint8Array(Buffer.from(SAMPLE_PNG_BASE64, "base64"));

function baseInput(
  overrides: Partial<CommitteeReportRenderInput> = {},
): CommitteeReportRenderInput {
  return {
    logos: {
      earist: { bytes: SAMPLE_PNG_BYTES, mimeType: "image/png" },
      graduateSchool: { bytes: SAMPLE_PNG_BYTES, mimeType: "image/png" },
    },
    stageLabel: "Proposal Defense",
    studentName: "Juan Dela Cruz",
    studentNumber: "2026-GS-0042",
    programName: "Master in Business Administration (MBA)",
    defenseDate: "23 November 2026",
    defenseTime: "2:00 PM",
    venue: "EARIST Graduate School Room 302",
    reportDate: "23 November 2026",
    preparedByName: "Prof. Elena Reyes",
    formalResultLabel: "Passed",
    selectedTitle: "Digital Governance Adoption in Metro Manila Public Universities",
    body: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2, textAlign: "left" },
          content: [{ type: "text", text: "Key Committee Findings", marks: [] }],
        },
        {
          type: "paragraph",
          attrs: { textAlign: "justify", fontSizePt: 12, lineSpacing: 1.5 },
          content: [
            { type: "text", text: "The candidate presented a ", marks: [] },
            { type: "text", text: "well-structured", marks: ["bold"] },
            { type: "text", text: " methodology with ", marks: [] },
            { type: "text", text: "minor revisions", marks: ["italic", "underline"] },
            { type: "text", text: " required before data gathering.", marks: [] },
          ],
        },
        {
          type: "orderedList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Clarify sampling frame and RA 10173 informed consent wording.",
                      marks: [],
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Add instrument reliability table in Chapter 3.",
                      marks: [],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    legacyText: null,
    signatories: [
      {
        name: "Dr. Maria Santos",
        roleLabel: "Chairman",
        signature: { bytes: SAMPLE_PNG_BYTES, mimeType: "image/png" },
        signedAtLabel: "23 November 2026, 3:15 PM",
      },
      {
        name: "Dr. Roberto Cruz",
        roleLabel: "Adviser",
        signature: { bytes: SAMPLE_PNG_BYTES, mimeType: "image/png" },
        signedAtLabel: "23 November 2026, 3:18 PM",
      },
      {
        name: "Prof. Elena Reyes",
        roleLabel: "Rapporteur",
        signature: null,
        signedAtLabel: "23 November 2026, 3:20 PM",
      },
    ],
    finalizedAtLabel: "23 November 2026, 3:20 PM",
    ...overrides,
  };
}

describe("Committee Report PDF renderer (interim institutional layout)", () => {
  it("renders a valid single-page PDF for a normal finalized Committee Report", async () => {
    const bytes = await renderCommitteeReport(baseInput());
    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");

    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(1);
  });

  it("paginates cleanly across multiple pages when rich-text content is long", async () => {
    const longParagraphs = Array.from({ length: 45 }, (_, i) => ({
      type: "paragraph" as const,
      attrs: { textAlign: "left" as const, fontSizePt: 12 as const, lineSpacing: 1.5 as const },
      content: [
        {
          type: "text" as const,
          text: `Recommendation ${i + 1}: Revise Chapter ${(i % 5) + 1} with expanded literature synthesis, clearer variable operationalization, and explicit statistical treatment alignment for the panel committee.`,
          marks: [],
        },
      ],
    }));

    const bytes = await renderCommitteeReport(
      baseInput({
        body: { type: "doc", content: longParagraphs },
      }),
    );

    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBeGreaterThanOrEqual(2);
  });

  it("supports legacy plain-text RAP reports when structured body is null", async () => {
    const bytes = await renderCommitteeReport(
      baseInput({
        body: null,
        legacyText:
          "Defense Type: TITLE_DEFENSE\nFormal Outcome: PASSED\n\nApproved with minor revisions on statement of the problem.",
      }),
    );

    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(1);
  });

  it("sanitizes smart quotes, currency symbols, and unsupported Unicode without failing", async () => {
    expect(sanitizeWinAnsiText("“Smart” — ₱900 • ok 🚀")).toBe('"Smart" - PHP 900 - ok ?');

    const bytes = await renderCommitteeReport(
      baseInput({
        selectedTitle: "“AI-Assisted” Governance — ₱900 Study 🚀",
        body: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Budget: ₱900 — ‘approved’… ✅", marks: [] }],
            },
          ],
        },
      }),
    );

    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBeGreaterThanOrEqual(1);
  });
});
