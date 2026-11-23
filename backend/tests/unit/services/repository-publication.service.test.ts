import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  auditLog: { create: vi.fn() },
  notification: { create: vi.fn() },
  program: { findUnique: vi.fn() },
}));

vi.mock("../../../src/config/database", () => ({ default: prismaMock }));

import { RepositoryPublicationService } from "../../../src/services/repository-publication.service";

/**
 * DL-10: Research Repository publication service.
 *
 * The public projection must be identical no matter who reads it, and must
 * never leak paths, internal documents/certifications, signatures, checksums,
 * student number, email, or internal ids.
 */

function makeRepo() {
  return {
    searchPublished: vi.fn(),
    findPublishedById: vi.fn(),
    findAllForAdmin: vi.fn(),
    findAdminById: vi.fn(),
    getPublicationState: vi.fn(),
    publishIfPrivate: vi.fn(),
    unpublishIfPublic: vi.fn(),
    markApprovedPrivate: vi.fn(),
    markRevisionRequired: vi.fn(),
    createAdminCatalogEntry: vi.fn(),
    updateMetadata: vi.fn(),
  };
}

function publishedRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "elib-1",
    title: "Impact of AI",
    abstract: "An abstract",
    keywords: "ai, education ,, machine learning",
    publishedAt: new Date("2026-05-01T00:00:00Z"),
    thesis: {
      student: {
        user: { firstName: "Jane", lastName: "Doe" },
        program: { programName: "MS Computer Science" },
      },
    },
    ...overrides,
  };
}

function adminRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "elib-1",
    title: "Impact of AI",
    abstract: "An abstract",
    keywords: "ai, education",
    isPublic: false,
    publishedAt: null,
    createdAt: new Date("2026-04-01T00:00:00Z"),
    thesis: {
      student: {
        studentNumber: "2026-0001",
        user: { firstName: "Jane", lastName: "Doe" },
        program: { programName: "MS Computer Science" },
      },
    },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.auditLog.create.mockResolvedValue({ id: "audit-1" });
});

describe("DL-10 public projection", () => {
  it("projects only safe public fields and normalizes keywords to an array", async () => {
    const repo = makeRepo();
    repo.searchPublished.mockResolvedValue([publishedRow()]);
    const svc = new RepositoryPublicationService(repo as never);

    const [dto] = await svc.listPublished();

    expect(dto).toEqual({
      id: "elib-1",
      title: "Impact of AI",
      author: "Jane Doe",
      adviser: null,
      program: "MS Computer Science",
      degreeLevel: null,
      academicYear: null,
      year: 2026,
      abstract: "An abstract",
      keywords: ["ai", "education", "machine learning"],
      publishedAt: "2026-05-01T00:00:00.000Z",
      hasManuscript: false,
      manuscriptFilename: null,
      hasInstrument: false,
      instrumentTitle: null,
      instrumentType: null,
      instrumentFilename: null,
      instrumentMimeType: null,
      hasRespondentData: false,
      downloadUrl: null,
      instrumentDownloadUrl: null,
      respondentDataUrl: null,
      canDownloadManuscript: false,
      canDownloadInstrument: false,
      canDownloadRespondentData: false,
      artifact: { available: false, policyResolved: false },
    });
  });

  it("passes only the search query to the repository and keeps caller context out of the query", async () => {
    const repo = makeRepo();
    repo.searchPublished.mockResolvedValue([]);
    const svc = new RepositoryPublicationService(repo as never);

    await svc.listPublished("machine", {
      userId: "student-1",
      role: "STUDENT",
    });

    expect(repo.searchPublished).toHaveBeenCalledWith("machine");
    expect(repo.searchPublished.mock.calls[0]).toHaveLength(1);
    // The caller context is a separate projection input used for download gating.
    expect(svc.listPublished.length).toBe(2);
  });

  it("returns null publication date and empty keywords safely", async () => {
    const repo = makeRepo();
    repo.searchPublished.mockResolvedValue([
      publishedRow({ keywords: null, publishedAt: null, abstract: null }),
    ]);
    const svc = new RepositoryPublicationService(repo as never);

    const [dto] = await svc.listPublished();

    expect(dto.keywords).toEqual([]);
    expect(dto.publishedAt).toBeNull();
    expect(dto.abstract).toBeNull();
  });

  it("never serializes paths, respondent data, certifications, signatures, checksums, or internal ids", async () => {
    const repo = makeRepo();
    repo.searchPublished.mockResolvedValue([
      publishedRow({
        fullPaperPath: "/srv/secret/final.pdf",
        respondentDataPath: "../../respondents.xlsx",
        thesisId: "thesis-1",
        approvedById: "admin-1",
        storageKey: "k",
        checksum: "c",
        signatureData: "sig",
        thesisDocuments: [{ filePath: "/srv/secret/doc.pdf" }],
        adviserCertifications: [{ id: "cert" }],
        statisticianCertification: { id: "stat" },
        grammarianCertification: { id: "gram" },
        researchVariableForms: [{ id: "var" }],
      }),
    ]);
    const svc = new RepositoryPublicationService(repo as never);

    const [dto] = await svc.listPublished();
    const serialized = JSON.stringify(dto);

    for (const forbidden of [
      "fullPaperPath",
      "respondentDataPath",
      "filePath",
      "storageKey",
      "checksum",
      "signatureData",
      "thesisDocuments",
      "adviserCertifications",
      "statisticianCertification",
      "grammarianCertification",
      "researchVariableForms",
      "thesisId",
      "approvedById",
      "studentNumber",
      "srv/secret",
      "respondents.xlsx",
    ]) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it("getPublished returns the safe projection", async () => {
    const repo = makeRepo();
    repo.findPublishedById.mockResolvedValue(publishedRow());
    const svc = new RepositoryPublicationService(repo as never);

    const dto = await svc.getPublished("elib-1");
    expect(dto.id).toBe("elib-1");
    expect(dto.artifact).toEqual({ available: false, policyResolved: false });
  });

  it("getPublished throws a 404 for private or unknown ids", async () => {
    const repo = makeRepo();
    repo.findPublishedById.mockResolvedValue(null);
    const svc = new RepositoryPublicationService(repo as never);

    await expect(svc.getPublished("private-archive")).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe("DL-10 admin publication list", () => {
  it("exposes student number and nested publication state but no raw paths", async () => {
    const repo = makeRepo();
    repo.findAllForAdmin.mockResolvedValue([adminRow()]);
    const svc = new RepositoryPublicationService(repo as never);

    const [dto] = await svc.listAdminEntries();

    expect(dto).toEqual({
      id: "elib-1",
      source: "ADMIN_CATALOG",
      title: "Impact of AI",
      defendedTitle: null,
      titleRevised: false,
      author: "Jane Doe",
      adviser: null,
      studentNumber: "2026-0001",
      programId: null,
      program: "MS Computer Science",
      degreeLevel: null,
      academicYear: null,
      year: null,
      abstract: "An abstract",
      keywords: ["ai", "education"],
      archiveRegisteredAt: "2026-04-01T00:00:00.000Z",
      reviewStatus: "PENDING_REVIEW",
      reviewRemarks: null,
      reviewedAt: null,
      instrumentTitle: null,
      instrumentType: null,
      hasManuscript: false,
      hasInstrument: false,
      hasCertification: false,
      hasRespondentData: false,
      archivalFiles: {
        manuscript: { available: false, filename: null, mimeType: null, sizeBytes: null, url: null },
        instrument: { available: false, filename: null, mimeType: null, sizeBytes: null, url: null },
        certification: { available: false, filename: null, mimeType: null, sizeBytes: null, url: null },
        respondentData: { available: false, filename: null, mimeType: null, sizeBytes: null, url: null },
      },
      publication: { isPublished: false, publishedAt: null },
      artifact: { available: false, policyResolved: false },
    });
    const serialized = JSON.stringify(dto);
    expect(serialized).not.toContain("fullPaperPath");
    expect(serialized).not.toContain("respondentDataPath");
    expect(serialized).not.toContain("storageKey");
  });
});

describe("DL-10 publish transition", () => {
  it("404 when the archive id does not exist", async () => {
    const repo = makeRepo();
    repo.getPublicationState.mockResolvedValue(null);
    const svc = new RepositoryPublicationService(repo as never);

    await expect(svc.publishMetadata("missing", "admin-9")).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(repo.publishIfPrivate).not.toHaveBeenCalled();
  });

  it("409 when the archive is already published", async () => {
    const repo = makeRepo();
    repo.getPublicationState.mockResolvedValue({ id: "elib-1", isPublic: true });
    const svc = new RepositoryPublicationService(repo as never);

    await expect(svc.publishMetadata("elib-1", "admin-9")).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(repo.publishIfPrivate).not.toHaveBeenCalled();
  });

  it("publishes a private archive with the JWT admin actor and a server timestamp", async () => {
    const repo = makeRepo();
    repo.getPublicationState.mockResolvedValue({ id: "elib-1", isPublic: false });
    repo.publishIfPrivate.mockResolvedValue(1);
    repo.findAdminById.mockResolvedValue(
      adminRow({ isPublic: true, publishedAt: new Date("2026-10-03T00:00:00Z") }),
    );
    const svc = new RepositoryPublicationService(repo as never);
    const before = Date.now();

    const dto = await svc.publishMetadata("elib-1", "admin-9");

    const call = repo.publishIfPrivate.mock.calls[0];
    expect(call[0]).toBe("elib-1");
    expect(call[1]).toBe("admin-9");
    expect(call[2]).toBeInstanceOf(Date);
    expect(call[2].getTime()).toBeGreaterThanOrEqual(before);
    expect(dto.publication.isPublished).toBe(true);
  });

  it("maps a concurrent race (0 rows updated) to 409, never a Prisma error", async () => {
    const repo = makeRepo();
    repo.getPublicationState.mockResolvedValue({ id: "elib-1", isPublic: false });
    repo.publishIfPrivate.mockResolvedValue(0);
    const svc = new RepositoryPublicationService(repo as never);

    await expect(svc.publishMetadata("elib-1", "admin-9")).rejects.toMatchObject({
      statusCode: 409,
    });
  });
});

describe("DL-10 unpublish transition", () => {
  it("404 when the archive id does not exist", async () => {
    const repo = makeRepo();
    repo.getPublicationState.mockResolvedValue(null);
    const svc = new RepositoryPublicationService(repo as never);

    await expect(svc.unpublishMetadata("missing")).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(repo.unpublishIfPublic).not.toHaveBeenCalled();
  });

  it("409 when the archive is already private", async () => {
    const repo = makeRepo();
    repo.getPublicationState.mockResolvedValue({ id: "elib-1", isPublic: false });
    const svc = new RepositoryPublicationService(repo as never);

    await expect(svc.unpublishMetadata("elib-1")).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(repo.unpublishIfPublic).not.toHaveBeenCalled();
  });

  it("unpublishes a public archive without deleting the private archive", async () => {
    const repo = makeRepo();
    repo.getPublicationState.mockResolvedValue({ id: "elib-1", isPublic: true });
    repo.unpublishIfPublic.mockResolvedValue(1);
    repo.findAdminById.mockResolvedValue(adminRow({ isPublic: false }));
    const svc = new RepositoryPublicationService(repo as never);

    const dto = await svc.unpublishMetadata("elib-1");

    expect(repo.unpublishIfPublic).toHaveBeenCalledWith("elib-1");
    expect(dto.publication.isPublished).toBe(false);
  });

  it("maps a concurrent race (0 rows updated) to 409", async () => {
    const repo = makeRepo();
    repo.getPublicationState.mockResolvedValue({ id: "elib-1", isPublic: true });
    repo.unpublishIfPublic.mockResolvedValue(0);
    const svc = new RepositoryPublicationService(repo as never);

    await expect(svc.unpublishMetadata("elib-1")).rejects.toMatchObject({
      statusCode: 409,
    });
  });
});

describe("Objective 4 instruments access gating & Admin validation lifecycle", () => {
  it("hides manuscript & instrument download URLs from public guests, but unlocks both for signed-in users", async () => {
    const repo = makeRepo();
    repo.searchPublished.mockResolvedValue([
      publishedRow({
        manuscriptStorageKey: "databank/ms-1",
        manuscriptFilename: "Final_Thesis.pdf",
        instrumentTitle: "Teacher Readiness Survey",
        instrumentType: "SURVEY_QUESTIONNAIRE",
        instrumentStorageKey: "databank/inst-1",
        instrumentFilename: "Survey_Tool.pdf",
        respondentDataStorageKey: "databank/resp-1",
        thesis: {
          student: {
            userId: "owner-1",
            user: { firstName: "Jane", lastName: "Doe" },
            program: { programName: "MAEd", programType: "MASTERS" },
          },
        },
      }),
    ]);
    const svc = new RepositoryPublicationService(repo as never);

    // 1. Public guest
    const [guestDto] = await svc.listPublished();
    expect(guestDto.hasManuscript).toBe(true);
    expect(guestDto.hasInstrument).toBe(true);
    expect(guestDto.instrumentTitle).toBe("Teacher Readiness Survey");
    expect(guestDto.canDownloadManuscript).toBe(false);
    expect(guestDto.canDownloadInstrument).toBe(false);
    expect(guestDto.downloadUrl).toBeNull();
    expect(guestDto.instrumentDownloadUrl).toBeNull();
    expect(guestDto.respondentDataUrl).toBeNull();

    // 2. Peer signed-in Student (cannot access respondent dataset)
    const [peerDto] = await svc.listPublished(undefined, {
      userId: "other-student",
      role: "STUDENT",
    });
    expect(peerDto.canDownloadManuscript).toBe(true);
    expect(peerDto.canDownloadInstrument).toBe(true);
    expect(peerDto.downloadUrl).toBe("/api/documents/elibrary-manuscript/elib-1/file");
    expect(peerDto.instrumentDownloadUrl).toBe("/api/documents/elibrary-instrument/elib-1/file");
    expect(peerDto.canDownloadRespondentData).toBe(false);
    expect(peerDto.respondentDataUrl).toBeNull();

    // 3. Authoring Student (owner can also access own respondent dataset)
    const [ownerDto] = await svc.listPublished(undefined, {
      userId: "owner-1",
      role: "STUDENT",
    });
    expect(ownerDto.canDownloadRespondentData).toBe(true);
    expect(ownerDto.respondentDataUrl).toBe("/api/documents/elibrary-respondent-data/elib-1/file");
  });

  it("requestRevision requires remarks, sets REVISION_REQUIRED, and notifies the student author", async () => {
    const repo = makeRepo();
    repo.findAdminById.mockResolvedValue(
      adminRow({
        thesisId: "thesis-1",
        thesis: {
          id: "thesis-1",
          student: {
            userId: "student-user-1",
            studentNumber: "2026-0001",
            user: { firstName: "Jane", lastName: "Doe" },
            program: { programName: "MS Computer Science" },
          },
        },
      }),
    );
    repo.markRevisionRequired.mockResolvedValue(
      adminRow({
        thesisId: "thesis-1",
        reviewStatus: "REVISION_REQUIRED",
        reviewRemarks: "Please attach signed approval sheet.",
        thesis: {
          id: "thesis-1",
          student: {
            userId: "student-user-1",
            studentNumber: "2026-0001",
            user: { firstName: "Jane", lastName: "Doe" },
            program: { programName: "MS Computer Science" },
          },
        },
      }),
    );
    const svc = new RepositoryPublicationService(repo as never);

    await expect(
      svc.requestRevision("elib-1", "admin-1", "   "),
    ).rejects.toMatchObject({ statusCode: 400 });

    const dto = await svc.requestRevision(
      "elib-1",
      "admin-1",
      "Please attach signed approval sheet.",
    );
    expect(dto.reviewStatus).toBe("REVISION_REQUIRED");
    expect(dto.reviewRemarks).toBe("Please attach signed approval sheet.");
    expect(prismaMock.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "student-user-1",
          relatedRecordType: "ELIBRARY",
          relatedRecordId: "elib-1",
        }),
      }),
    );
  });

  it("flags titleRevised when a student submits a revised post-defense title", async () => {
    const repo = makeRepo();
    repo.findAllForAdmin.mockResolvedValue([
      adminRow({
        thesisId: "thesis-1",
        title: "Refined Post-Defense Title for Graduate Analytics",
        thesis: {
          id: "thesis-1",
          student: {
            studentNumber: "2026-0001",
            user: { firstName: "Jane", lastName: "Doe" },
            program: { programName: "MS Computer Science" },
          },
          thesisDocuments: [
            {
              id: "doc-1",
              docType: "FINAL_MANUSCRIPT",
              defenseStage: "FINAL",
              filePath: "/srv/final.pdf",
              manuscriptTitle: "Original Defended Title",
              originalFilename: "final.pdf",
              verifiedMimeType: "application/pdf",
              sizeBytes: 1024,
            },
          ],
        },
      }),
    ]);
    const svc = new RepositoryPublicationService(repo as never);

    const [dto] = await svc.listAdminEntries();
    expect(dto.defendedTitle).toBe("Original Defended Title");
    expect(dto.titleRevised).toBe(true);
  });

  it("lists awaiting Final Defense passers and sends reminders with audit log", async () => {
    const repo = {
      ...makeRepo(),
      findAwaitingSubmissionTheses: vi.fn().mockResolvedValue([
        {
          id: "thesis-awaiting",
          student: {
            userId: "user-awaiting",
            studentNumber: "241-14212M",
            user: { firstName: "Aries", lastName: "Castanas", email: "aries@earist.edu.ph" },
            program: { id: "prog-1", programName: "MSIT", programType: "MASTERS" },
            adviserAssignments: [],
          },
          assignment: null,
          defenseSchedules: [
            {
              id: "sched-1",
              conclusion: { outcome: "PASSED", concludedAt: new Date("2026-11-22T00:00:00Z") },
              rapReports: [{ status: "FINALIZED", finalizedAt: new Date("2026-11-22T00:00:00Z"), selectedTitle: null }],
            },
          ],
          thesisDocuments: [
            {
              docType: "FINAL_MANUSCRIPT",
              manuscriptTitle: "AralSync Analytics",
              storageKey: "thesis/final.pdf",
              filePath: "/srv/final.pdf",
            },
          ],
          thesisTitles: [],
        },
      ]),
      findAwaitingSubmissionByThesisId: vi.fn().mockResolvedValue({
        id: "thesis-awaiting",
        student: {
          userId: "user-awaiting",
          studentNumber: "241-14212M",
          user: { firstName: "Aries", lastName: "Castanas", email: "aries@earist.edu.ph" },
          program: { id: "prog-1", programName: "MSIT", programType: "MASTERS" },
          adviserAssignments: [],
        },
        assignment: null,
        defenseSchedules: [],
        thesisDocuments: [
          {
            docType: "FINAL_MANUSCRIPT",
            manuscriptTitle: "AralSync Analytics",
            storageKey: "thesis/final.pdf",
            filePath: "/srv/final.pdf",
          },
        ],
        thesisTitles: [],
      }),
    };
    const svc = new RepositoryPublicationService(repo as never);

    const awaiting = await svc.listAwaitingSubmissions();
    expect(awaiting).toHaveLength(1);
    expect(awaiting[0].defendedTitle).toBe("AralSync Analytics");
    expect(awaiting[0].hasFinalManuscriptOnFile).toBe(true);

    const res = await svc.sendSubmissionReminder("thesis-awaiting", "admin-1");
    expect(res).toEqual({ reminded: true, studentName: "Aries Castanas" });
    expect(prismaMock.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "user-awaiting",
          relatedRecordType: "ELIBRARY",
          relatedRecordId: "thesis-awaiting",
        }),
      }),
    );
  });
});
