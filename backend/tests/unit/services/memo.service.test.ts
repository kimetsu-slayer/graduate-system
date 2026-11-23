import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoAttachmentKind, MemoAudience, MemoCategory } from "@prisma/client";

const prismaMock = vi.hoisted(() => ({
  auditLog: { create: vi.fn() },
  program: { findUnique: vi.fn() },
  user: { findMany: vi.fn() },
  student: { findMany: vi.fn(), findUnique: vi.fn() },
  panelist: { findMany: vi.fn() },
}));

vi.mock("../../../src/config/database", () => ({ default: prismaMock }));

import { MemoService } from "../../../src/services/memo.service";
import { NotificationService } from "../../../src/services/notification.service";

function makeMemoRepo() {
  return {
    createMemo: vi.fn(),
    updateMemo: vi.fn(),
    findById: vi.fn(),
    findAttachmentById: vi.fn(),
    getPublicAnnouncements: vi.fn(),
    getAllMemos: vi.fn(),
    getMemosForStudent: vi.fn(),
    getMemosForPanelist: vi.fn(),
    archiveMemo: vi.fn(),
    restoreMemo: vi.fn(),
    setPinned: vi.fn(),
  };
}

function makeNotifRepo() {
  return {
    create: vi.fn(),
    createMany: vi.fn(),
    getByUserId: vi.fn(),
    markAsReadForUser: vi.fn(),
    markAllAsReadForUser: vi.fn(),
  };
}

function memoRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "memo-1",
    slug: null,
    createdById: "admin-1",
    title: "Enrollment Advisory",
    content: "Enrollment is open.",
    category: MemoCategory.ENROLLMENT_ADVISORY,
    targetAudience: MemoAudience.ALL,
    programId: null,
    attachmentUrl: null,
    isPublic: true,
    isPinned: false,
    isArchived: false,
    publishedAt: new Date("2026-09-03T08:00:00Z"),
    sentAt: new Date("2026-09-03T08:00:00Z"),
    createdAt: new Date("2026-09-03T08:00:00Z"),
    updatedAt: new Date("2026-09-03T08:00:00Z"),
    createdBy: {
      firstName: "GS",
      lastName: "Admin",
      passwordHash: "SHOULD_NEVER_LEAK",
    },
    program: null,
    attachments: [
      {
        id: "att-img-1",
        memoId: "memo-1",
        kind: MemoAttachmentKind.IMAGE,
        storageKey: "memos/secret-key-1",
        storageProvider: "local",
        staticPublicPath: null,
        originalFilename: "poster.jpg",
        verifiedMimeType: "image/jpeg",
        sizeBytes: 12345,
        caption: "Poster",
        displayOrder: 0,
        createdAt: new Date("2026-09-03T08:00:00Z"),
      },
      {
        id: "att-pdf-1",
        memoId: "memo-1",
        kind: MemoAttachmentKind.PDF,
        storageKey: "memos/secret-pdf-1",
        storageProvider: "local",
        staticPublicPath: null,
        originalFilename: "circular.pdf",
        verifiedMimeType: "application/pdf",
        sizeBytes: 54321,
        caption: null,
        displayOrder: 100,
        createdAt: new Date("2026-09-03T08:00:00Z"),
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.auditLog.create.mockResolvedValue({ id: "audit-1" });
});

describe("P5 MemoService sanitization & role scoping", () => {
  it("never leaks createdBy.passwordHash or storageKey in portal DTOs", async () => {
    const memoRepo = makeMemoRepo();
    memoRepo.getAllMemos.mockResolvedValue([memoRow()]);
    const service = new MemoService(memoRepo as never, makeNotifRepo() as never);

    const [dto] = await service.getMemosForUser("admin-1", "ADMIN");
    const serialized = JSON.stringify(dto);

    expect(serialized).not.toContain("passwordHash");
    expect(serialized).not.toContain("SHOULD_NEVER_LEAK");
    expect(serialized).not.toContain("secret-key-1");
    expect(serialized).not.toContain("secret-pdf-1");
    expect(dto.images[0]?.url).toBe("/api/announcements/attachments/att-img-1");
    expect(dto.circular?.url).toBe("/api/documents/memo-attachment/att-pdf-1/file");
  });

  it("public announcements omit internal circular PDFs and user metadata", async () => {
    const memoRepo = makeMemoRepo();
    memoRepo.getPublicAnnouncements.mockResolvedValue([memoRow()]);
    const service = new MemoService(memoRepo as never, makeNotifRepo() as never);

    const [pub] = await service.getPublicAnnouncements();
    const serialized = JSON.stringify(pub);

    expect(pub.images).toHaveLength(1);
    expect(pub.images[0]?.url).toBe("/api/announcements/attachments/att-img-1");
    expect(serialized).not.toContain("circular.pdf");
    expect(serialized).not.toContain("createdBy");
    expect(serialized).not.toContain("passwordHash");
  });

  it("restricts APPLICANT to public announcements only and fails closed for unknown roles", async () => {
    const memoRepo = makeMemoRepo();
    memoRepo.getPublicAnnouncements.mockResolvedValue([memoRow()]);
    const service = new MemoService(memoRepo as never, makeNotifRepo() as never);

    const applicantResult = await service.getMemosForUser("app-1", "APPLICANT");
    expect(memoRepo.getPublicAnnouncements).toHaveBeenCalledTimes(1);
    expect(memoRepo.getAllMemos).not.toHaveBeenCalled();
    expect(applicantResult).toHaveLength(1);

    const unknownResult = await service.getMemosForUser("x-1", "CUSTOM");
    expect(unknownResult).toEqual([]);
    expect(memoRepo.getAllMemos).not.toHaveBeenCalled();
  });

  it("notifies only ENROLLED active students when targeting STUDENTS", async () => {
    const memoRepo = makeMemoRepo();
    const notifRepo = makeNotifRepo();
    memoRepo.createMemo.mockResolvedValue(
      memoRow({ targetAudience: MemoAudience.STUDENTS, isPublic: false }),
    );
    prismaMock.student.findMany.mockResolvedValue([
      { userId: "stu-1" },
      { userId: "stu-2" },
    ]);

    const service = new MemoService(memoRepo as never, notifRepo as never);
    await service.createMemo("admin-1", {
      title: "Reminder",
      content: "Please upload your COR.",
      targetAudience: "STUDENTS",
    });

    expect(prismaMock.student.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          admissionStatus: "ENROLLED",
          user: { isActive: true, role: "STUDENT" },
        }),
      }),
    );
    expect(notifRepo.createMany).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ userId: "stu-1", type: "MEMO" }),
        expect.objectContaining({ userId: "stu-2", type: "MEMO" }),
      ]),
    );
  });

  it("blocks public attachment resolution when memo is archived or private or attachment is PDF", async () => {
    const memoRepo = makeMemoRepo();
    const service = new MemoService(memoRepo as never, makeNotifRepo() as never);

    memoRepo.findAttachmentById.mockResolvedValueOnce({
      id: "a1",
      kind: MemoAttachmentKind.PDF,
      storageKey: "memos/file",
      memo: { isPublic: true, isArchived: false },
    });
    await expect(service.resolvePublicAttachment("a1")).rejects.toMatchObject({
      statusCode: 404,
    });

    memoRepo.findAttachmentById.mockResolvedValueOnce({
      id: "a2",
      kind: MemoAttachmentKind.IMAGE,
      storageKey: "memos/file",
      memo: { isPublic: false, isArchived: false },
    });
    await expect(service.resolvePublicAttachment("a2")).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("supports archive and restore lifecycle with conflict guards and audit logs", async () => {
    const memoRepo = makeMemoRepo();
    const service = new MemoService(memoRepo as never, makeNotifRepo() as never);

    memoRepo.findById.mockResolvedValueOnce(memoRow({ isArchived: true }));
    await expect(service.archiveMemo("admin-1", "memo-1")).rejects.toMatchObject({
      statusCode: 409,
    });

    memoRepo.findById.mockResolvedValueOnce(memoRow({ isArchived: true }));
    memoRepo.restoreMemo.mockResolvedValueOnce(memoRow({ isArchived: false }));
    const restored = await service.restoreMemo("admin-1", "memo-1");
    expect(restored.isArchived).toBe(false);
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ actionType: "MEMO_RESTORED" }),
      }),
    );
  });
});

describe("P5 NotificationService ownership & mark-all", () => {
  it("throws 404 when marking another user's notification as read", async () => {
    const notifRepo = makeNotifRepo();
    notifRepo.markAsReadForUser.mockResolvedValue(null);
    const service = new NotificationService(notifRepo as never);

    await expect(service.markAsRead("notif-99", "user-1")).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(notifRepo.markAsReadForUser).toHaveBeenCalledWith("notif-99", "user-1");
  });

  it("marks all unread notifications as read for the caller only", async () => {
    const notifRepo = makeNotifRepo();
    notifRepo.markAllAsReadForUser.mockResolvedValue(4);
    const service = new NotificationService(notifRepo as never);

    const res = await service.markAllAsRead("user-1");
    expect(res).toEqual({ updatedCount: 4 });
    expect(notifRepo.markAllAsReadForUser).toHaveBeenCalledWith("user-1");
  });
});
