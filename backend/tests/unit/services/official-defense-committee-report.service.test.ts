import { beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";

const prismaMock = vi.hoisted(() => ({
  defenseSchedule: { findUnique: vi.fn() },
}));

vi.mock("../../../src/config/database", () => ({ default: prismaMock }));

import { OfficialDefenseRecordService } from "../../../src/services/official-defense-record.service";
import { OfficialDefenseDocumentService } from "../../../src/services/official-defense-document.service";
import { AppError } from "../../../src/utils/AppError";

const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const SAMPLE_PNG_DATA_URL = `data:image/png;base64,${SAMPLE_PNG_BASE64}`;
const SAMPLE_PNG_BYTES = new Uint8Array(Buffer.from(SAMPLE_PNG_BASE64, "base64"));

function makeSchedule(overrides: Record<string, unknown> = {}) {
  return {
    id: "sched-1",
    defenseType: "PROPOSAL_DEFENSE",
    defenseDate: new Date("2026-11-23T00:00:00.000Z"),
    defenseTime: new Date("1970-01-01T14:00:00.000Z"),
    venueOrLink: "Graduate School Room 302",
    rapporteurNotes: "Legacy notes fallback",
    thesis: {
      student: {
        userId: "student-user-1",
        studentNumber: "2026-GS-0042",
        user: { id: "student-user-1", firstName: "Juan", lastName: "Dela Cruz" },
        program: {
          programName: "Master in Business Administration (MBA)",
          degreeName: "Master in Business Administration",
          majorName: null,
          programType: "MASTERS",
        },
      },
      thesisTitles: [
        { id: "title-1", titleText: "Recorded Proposal Title", isSelected: true },
      ],
    },
    panelAssignments: [
      { userId: "chair-1", role: "CHAIRMAN" },
      { userId: "adviser-1", role: "ADVISER" },
      { userId: "rap-1", role: "RAPPORTEUR" },
    ],
    conclusion: {
      outcome: "PASSED",
      selectedTitleId: "title-1",
      concludedAt: new Date("2026-11-23T08:00:00.000Z"),
    },
    rapReports: [
      {
        id: "rap-report-1",
        status: "FINALIZED",
        venue: "Graduate School Room 302",
        selectedTitle: "Approved Proposal Title",
        reportDate: new Date("2026-11-23T00:00:00.000Z"),
        frozenAt: new Date("2026-11-23T07:00:00.000Z"),
        finalizedAt: new Date("2026-11-23T07:30:00.000Z"),
        decisionsAndRecommendations: null,
        bodyDocument: null,
        frozenContent: {
          schemaVersion: 1,
          scheduleId: "sched-1",
          thesisId: "thesis-1",
          defenseType: "PROPOSAL_DEFENSE",
          student: { name: "Juan Dela Cruz", number: "2026-GS-0042" },
          program: { name: "Master in Business Administration (MBA)" },
          defense: {
            date: "2026-11-23T00:00:00.000Z",
            time: "1970-01-01T14:00:00.000Z",
            venue: "Graduate School Room 302",
          },
          committee: [
            { role: "CHAIRMAN", userId: "chair-1", name: "Dr. Maria Santos" },
            { role: "ADVISER", userId: "adviser-1", name: "Dr. Roberto Cruz" },
          ],
          preparedBy: { userId: "rap-1", name: "Prof. Elena Reyes" },
          contentVersion: 1,
          frozenAt: "2026-11-23T07:00:00.000Z",
          body: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: "The committee unanimously approved the proposal.",
                    marks: ["bold"],
                  },
                ],
              },
            ],
          },
        },
        generatedBy: { title: "Prof.", firstName: "Elena", lastName: "Reyes", suffix: null },
        frozenBy: { title: "Prof.", firstName: "Elena", lastName: "Reyes", suffix: null },
        signatures: [
          {
            userId: "rap-1",
            roleAtDefense: "RAPPORTEUR",
            required: true,
            isSigned: true,
            signatureData: "legacy-text-signature",
            signedAt: new Date("2026-11-23T07:25:00.000Z"),
            user: { id: "rap-1", title: "Prof.", firstName: "Elena", lastName: "Reyes", suffix: null },
          },
          {
            userId: "chair-1",
            roleAtDefense: "CHAIRMAN",
            required: true,
            isSigned: true,
            signatureData: SAMPLE_PNG_DATA_URL,
            signedAt: new Date("2026-11-23T07:10:00.000Z"),
            user: { id: "chair-1", title: "Dr.", firstName: "Maria", lastName: "Santos", suffix: null },
          },
          {
            userId: "adviser-1",
            roleAtDefense: "ADVISER",
            required: true,
            isSigned: true,
            signatureData: SAMPLE_PNG_DATA_URL,
            signedAt: new Date("2026-11-23T07:20:00.000Z"),
            user: { id: "adviser-1", title: "Dr.", firstName: "Roberto", lastName: "Cruz", suffix: null },
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe("Committee Report PDF authorization, finalized guard, and generation", () => {
  const records = new OfficialDefenseRecordService();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows Admin, assigned Faculty/Panelist, and owning Student to retrieve finalized source", async () => {
    prismaMock.defenseSchedule.findUnique.mockResolvedValue(makeSchedule());

    for (const actor of [
      { userId: "admin-1", role: "ADMIN" },
      { userId: "chair-1", role: "PANELIST" },
      { userId: "adviser-1", role: "FACULTY" },
      { userId: "student-user-1", role: "STUDENT" },
    ]) {
      const source = await records.getCommitteeReportDocumentSource("sched-1", actor);
      expect(source.studentName).toBe("Juan Dela Cruz");
      expect(source.defenseType).toBe("PROPOSAL_DEFENSE");
      // Canonical signatory ordering: CHAIRMAN -> ADVISER -> RAPPORTEUR
      expect(source.signatories.map((s) => s.roleAtDefense)).toEqual([
        "CHAIRMAN",
        "ADVISER",
        "RAPPORTEUR",
      ]);
    }
  });

  it("denies unassigned Faculty/Panelist and other Students with 403", async () => {
    prismaMock.defenseSchedule.findUnique.mockResolvedValue(makeSchedule());

    await expect(
      records.getCommitteeReportDocumentSource("sched-1", {
        userId: "other-panelist",
        role: "PANELIST",
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      records.getCommitteeReportDocumentSource("sched-1", {
        userId: "other-student",
        role: "STUDENT",
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("blocks PDF export with 409 when Committee Report is not yet finalized", async () => {
    for (const status of ["DRAFT", "FOR_SIGNATURE", "PARTIALLY_SIGNED"]) {
      const schedule = makeSchedule();
      schedule.rapReports[0].status = status;
      prismaMock.defenseSchedule.findUnique.mockResolvedValue(schedule);

      await expect(
        records.getCommitteeReportDocumentSource("sched-1", {
          userId: "admin-1",
          role: "ADMIN",
        }),
      ).rejects.toMatchObject({ statusCode: 409 });
    }
  });

  it("generates a real PDF with readable filename and tolerates legacy non-image signatures", async () => {
    prismaMock.defenseSchedule.findUnique.mockResolvedValue(makeSchedule());

    const service = new OfficialDefenseDocumentService({
      committeeReportRecords: records,
      loadLogos: async () => ({
        earist: { bytes: SAMPLE_PNG_BYTES, mimeType: "image/png" },
        graduateSchool: { bytes: SAMPLE_PNG_BYTES, mimeType: "image/png" },
      }),
    });

    const result = await service.generateCommitteeReportPdf("sched-1", {
      userId: "admin-1",
      role: "ADMIN",
    });

    expect(result.filename).toBe("Juan-Dela-Cruz-Proposal-Defense-Committee-Report.pdf");
    expect(Buffer.from(result.pdf.slice(0, 5)).toString("ascii")).toBe("%PDF-");
    const doc = await PDFDocument.load(result.pdf);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
  });

  it("rejects unknown roles with 403 before touching Prisma", async () => {
    try {
      await records.getCommitteeReportDocumentSource("sched-1", {
        userId: "app-1",
        role: "APPLICANT",
      });
      throw new Error("expected rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).statusCode).toBe(403);
    }
    expect(prismaMock.defenseSchedule.findUnique).not.toHaveBeenCalled();
  });
});
