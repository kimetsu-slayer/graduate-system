import {
  AdmissionStatus,
  MemoAttachmentKind,
  MemoAudience,
  MemoCategory,
  NotificationType,
  UserRole,
} from "@prisma/client";
import prisma from "../config/database";
import { AppError } from "../utils/AppError";
import { storageService } from "../storage";
import type { SecureMulterFile } from "../storage/secure-upload";
import {
  MemoRepository,
  type MemoAttachmentCreateInput,
  type MemoRecordWithRelations,
} from "../repositories/memo.repository";
import { NotificationRepository } from "../repositories/notification.repository";

const VALID_AUDIENCES = new Set<string>(Object.values(MemoAudience));
const VALID_CATEGORIES = new Set<string>(Object.values(MemoCategory));
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_IMAGES_PER_MEMO = 6;

export interface MemoAttachmentDto {
  id: string;
  kind: MemoAttachmentKind;
  url: string;
  originalFilename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  caption: string | null;
  displayOrder: number;
}

export interface MemoDto {
  id: string;
  slug: string | null;
  title: string;
  content: string;
  category: MemoCategory;
  targetAudience: MemoAudience;
  programId: string | null;
  program: {
    id: string;
    programName: string;
    programCode: string | null;
    majorName: string | null;
  } | null;
  isPublic: boolean;
  isPinned: boolean;
  isArchived: boolean;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
  createdBy: {
    firstName: string;
    lastName: string;
  } | null;
  images: MemoAttachmentDto[];
  circular: MemoAttachmentDto | null;
  hasCircular: boolean;
}

export interface PublicAnnouncementDto {
  id: string;
  slug: string | null;
  title: string;
  content: string;
  category: MemoCategory;
  isPinned: boolean;
  publishedAt: string;
  images: Array<{
    id: string;
    url: string;
    caption: string | null;
    originalFilename: string | null;
  }>;
}

export interface CreateMemoInput {
  title: unknown;
  content: unknown;
  category?: unknown;
  targetAudience?: unknown;
  programId?: unknown;
  isPublic?: unknown;
  isPinned?: unknown;
  publishedAt?: unknown;
  imageFiles?: SecureMulterFile[];
  circularFile?: SecureMulterFile | null;
}

export interface UpdateMemoInput {
  title?: unknown;
  content?: unknown;
  category?: unknown;
  targetAudience?: unknown;
  programId?: unknown;
  isPublic?: unknown;
  isPinned?: unknown;
  publishedAt?: unknown;
  removeAttachmentIds?: unknown;
  removeCircular?: unknown;
  imageFiles?: SecureMulterFile[];
  circularFile?: SecureMulterFile | null;
}

function parseBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (lower === "true" || lower === "1") return true;
    if (lower === "false" || lower === "0") return false;
  }
  return fallback;
}

function parseOptionalDate(value: unknown): Date | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const parsed = new Date(value.trim());
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError("Invalid publication date format.", 400);
  }
  return parsed;
}

function parseStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  }
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
      }
    } catch {
      return value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function buildAttachmentUrl(
  memo: { id: string; isPublic: boolean; isArchived: boolean },
  att: {
    id: string;
    kind: MemoAttachmentKind;
    staticPublicPath: string | null;
  },
): string {
  if (att.staticPublicPath) {
    return att.staticPublicPath;
  }
  if (
    att.kind === MemoAttachmentKind.IMAGE &&
    memo.isPublic &&
    !memo.isArchived
  ) {
    return `/api/announcements/attachments/${att.id}`;
  }
  return `/api/documents/memo-attachment/${att.id}/file`;
}

function toMemoDto(row: MemoRecordWithRelations): MemoDto {
  const images: MemoAttachmentDto[] = [];
  let circular: MemoAttachmentDto | null = null;

  for (const att of row.attachments) {
    const dto: MemoAttachmentDto = {
      id: att.id,
      kind: att.kind,
      url: buildAttachmentUrl(row, att),
      originalFilename: att.originalFilename ?? null,
      mimeType: att.verifiedMimeType ?? null,
      sizeBytes: att.sizeBytes ?? null,
      caption: att.caption ?? null,
      displayOrder: att.displayOrder,
    };
    if (att.kind === MemoAttachmentKind.IMAGE) {
      images.push(dto);
    } else if (att.kind === MemoAttachmentKind.PDF && !circular) {
      circular = dto;
    }
  }

  // Backward compatibility for legacy memos with `attachmentUrl` and no MemoAttachment row
  if (!circular && row.attachmentUrl) {
    circular = {
      id: `legacy-${row.id}`,
      kind: MemoAttachmentKind.PDF,
      url: `/api/documents/memo/${row.id}/file`,
      originalFilename: "Official Circular.pdf",
      mimeType: "application/pdf",
      sizeBytes: null,
      caption: null,
      displayOrder: 0,
    };
  }

  return {
    id: row.id,
    slug: row.slug ?? null,
    title: row.title,
    content: row.content,
    category: row.category,
    targetAudience: row.targetAudience,
    programId: row.programId ?? null,
    program: row.program
      ? {
          id: row.program.id,
          programName: row.program.programName,
          programCode: row.program.programCode ?? null,
          majorName: row.program.majorName ?? null,
        }
      : null,
    isPublic: row.isPublic,
    isPinned: row.isPinned,
    isArchived: row.isArchived,
    publishedAt: row.publishedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    createdBy: row.createdBy
      ? {
          firstName: row.createdBy.firstName,
          lastName: row.createdBy.lastName,
        }
      : null,
    images,
    circular,
    hasCircular: Boolean(circular),
  };
}

function toPublicAnnouncementDto(
  row: MemoRecordWithRelations,
): PublicAnnouncementDto {
  const images = row.attachments
    .filter((att) => att.kind === MemoAttachmentKind.IMAGE)
    .map((att) => ({
      id: att.id,
      url: att.staticPublicPath
        ? att.staticPublicPath
        : `/api/announcements/attachments/${att.id}`,
      caption: att.caption ?? null,
      originalFilename: att.originalFilename ?? null,
    }));

  return {
    id: row.id,
    slug: row.slug ?? null,
    title: row.title,
    content: row.content,
    category: row.category,
    isPinned: row.isPinned,
    publishedAt: row.publishedAt.toISOString(),
    images,
  };
}

function buildUploadedAttachments(
  imageFiles: SecureMulterFile[],
  circularFile: SecureMulterFile | null | undefined,
  startImageOrder: number,
): MemoAttachmentCreateInput[] {
  const attachments: MemoAttachmentCreateInput[] = [];

  for (let i = 0; i < imageFiles.length; i += 1) {
    const file = imageFiles[i];
    const mime = file.storageMeta?.verifiedMimeType ?? file.mimetype;
    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      throw new AppError(
        "Announcement images must be JPG, PNG, or WebP files.",
        400,
      );
    }
    attachments.push({
      kind: MemoAttachmentKind.IMAGE,
      storageKey: file.storageMeta?.storageKey ?? null,
      storageProvider: file.storageMeta?.storageProvider ?? "local",
      originalFilename: file.storageMeta?.originalFilename ?? file.originalname,
      verifiedMimeType: mime,
      sizeBytes: file.storageMeta?.sizeBytes ?? file.size,
      displayOrder: startImageOrder + i,
    });
  }

  if (circularFile) {
    const mime = circularFile.storageMeta?.verifiedMimeType ?? circularFile.mimetype;
    if (mime !== "application/pdf") {
      throw new AppError(
        "Official circular attachments must be valid PDF documents.",
        400,
      );
    }
    attachments.push({
      kind: MemoAttachmentKind.PDF,
      storageKey: circularFile.storageMeta?.storageKey ?? null,
      storageProvider: circularFile.storageMeta?.storageProvider ?? "local",
      originalFilename:
        circularFile.storageMeta?.originalFilename ?? circularFile.originalname,
      verifiedMimeType: mime,
      sizeBytes: circularFile.storageMeta?.sizeBytes ?? circularFile.size,
      displayOrder: 100,
    });
  }

  return attachments;
}

export class MemoService {
  constructor(
    private readonly memoRepo = new MemoRepository(),
    private readonly notifRepo = new NotificationRepository(),
  ) {}

  async getPublicAnnouncements(): Promise<PublicAnnouncementDto[]> {
    const rows = await this.memoRepo.getPublicAnnouncements();
    return rows.map(toPublicAnnouncementDto);
  }

  /**
   * Public streaming resolver for landing-page announcement poster images.
   * Strictly verifies the attachment is an IMAGE belonging to an active,
   * public announcement before resolving from managed storage.
   */
  async resolvePublicAttachment(attachmentId: string): Promise<{
    filePath: string;
    mimeType: string;
    originalFilename: string;
  }> {
    const attachment = await this.memoRepo.findAttachmentById(attachmentId);
    if (
      !attachment ||
      !attachment.memo ||
      attachment.memo.isArchived ||
      !attachment.memo.isPublic ||
      attachment.kind !== MemoAttachmentKind.IMAGE ||
      !attachment.storageKey
    ) {
      throw new AppError("Announcement image not found.", 404);
    }

    const filePath = await storageService.resolveReadPath({
      storageKey: attachment.storageKey,
    });
    const mimeType = storageService.pickMimeType(attachment, filePath);
    const originalFilename = storageService.pickOriginalFilename(
      attachment,
      filePath,
    );

    return { filePath, mimeType, originalFilename };
  }

  async createMemo(adminId: string, input: CreateMemoInput): Promise<MemoDto> {
    const title = typeof input.title === "string" ? input.title.trim() : "";
    const content = typeof input.content === "string" ? input.content.trim() : "";
    if (!title) {
      throw new AppError("Announcement title is required.", 400);
    }
    if (title.length > 255) {
      throw new AppError("Announcement title must be 255 characters or fewer.", 400);
    }
    if (!content) {
      throw new AppError("Announcement content is required.", 400);
    }

    const rawAudience =
      typeof input.targetAudience === "string"
        ? input.targetAudience.trim().toUpperCase()
        : MemoAudience.ALL;
    if (!VALID_AUDIENCES.has(rawAudience)) {
      throw new AppError("Invalid target audience.", 400);
    }
    const targetAudience = rawAudience as MemoAudience;

    const rawCategory =
      typeof input.category === "string" && input.category.trim()
        ? input.category.trim().toUpperCase()
        : MemoCategory.OFFICIAL_MEMO;
    if (!VALID_CATEGORIES.has(rawCategory)) {
      throw new AppError("Invalid announcement category.", 400);
    }
    const category = rawCategory as MemoCategory;

    let programId: string | null = null;
    if (targetAudience === MemoAudience.PROGRAM) {
      programId =
        typeof input.programId === "string" && input.programId.trim()
          ? input.programId.trim()
          : null;
      if (!programId) {
        throw new AppError(
          "Please select a target academic program for program-specific memos.",
          400,
        );
      }
      const programExists = await prisma.program.findUnique({
        where: { id: programId },
        select: { id: true },
      });
      if (!programExists) {
        throw new AppError("Selected academic program was not found.", 404);
      }
    }

    const isPublic = parseBool(input.isPublic, false);
    const isPinned = parseBool(input.isPinned, false);
    const publishedAt = parseOptionalDate(input.publishedAt);

    const imageFiles = input.imageFiles ?? [];
    if (imageFiles.length > MAX_IMAGES_PER_MEMO) {
      throw new AppError(
        `A maximum of ${MAX_IMAGES_PER_MEMO} poster images can be attached.`,
        400,
      );
    }

    const attachments = buildUploadedAttachments(
      imageFiles,
      input.circularFile,
      0,
    );

    const memo = await this.memoRepo.createMemo({
      createdById: adminId,
      title,
      content,
      category,
      targetAudience,
      programId,
      isPublic,
      isPinned,
      publishedAt,
      attachments,
    });

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: "MEMO_PUBLISHED",
        targetTable: "memos",
        targetId: memo.id,
        description: `Published announcement "${title}" (${category}) targeting ${targetAudience}${programId ? ` (Program: ${programId})` : ""}${isPublic ? " [Public Landing]" : ""}.`,
        newValue: JSON.stringify({
          id: memo.id,
          title,
          category,
          targetAudience,
          programId,
          isPublic,
          isPinned,
          imageCount: imageFiles.length,
          hasCircular: Boolean(input.circularFile),
        }),
      },
    });

    // Determine exact in-app notification recipients (never mass-email, never notify unverified applicants)
    let recipientIds: string[] = [];

    if (targetAudience === MemoAudience.ALL) {
      const users = await prisma.user.findMany({
        where: {
          isActive: true,
          role: {
            in: [
              UserRole.STUDENT,
              UserRole.FACULTY,
              UserRole.PANELIST,
              UserRole.ADMIN,
            ],
          },
          id: { not: adminId },
        },
        select: { id: true },
      });
      recipientIds = users.map((u) => u.id);
    } else if (targetAudience === MemoAudience.STUDENTS) {
      const students = await prisma.student.findMany({
        where: {
          admissionStatus: AdmissionStatus.ENROLLED,
          user: { isActive: true, role: UserRole.STUDENT },
        },
        select: { userId: true },
      });
      recipientIds = students.map((s) => s.userId);
    } else if (targetAudience === MemoAudience.PROGRAM && programId) {
      const students = await prisma.student.findMany({
        where: {
          programId,
          admissionStatus: AdmissionStatus.ENROLLED,
          user: { isActive: true, role: UserRole.STUDENT },
        },
        select: { userId: true },
      });
      recipientIds = students.map((s) => s.userId);
    } else if (targetAudience === MemoAudience.PANELISTS) {
      const panelists = await prisma.panelist.findMany({
        where: {
          isActive: true,
          user: {
            isActive: true,
            role: { in: [UserRole.FACULTY, UserRole.PANELIST] },
          },
        },
        select: { userId: true },
      });
      recipientIds = panelists.map((p) => p.userId);
    }

    if (recipientIds.length > 0) {
      const uniqueIds = Array.from(new Set(recipientIds));
      await this.notifRepo.createMany(
        uniqueIds.map((userId) => ({
          userId,
          title: "New Announcement",
          message: title,
          type: NotificationType.MEMO,
          relatedRecordType: "MEMO",
          relatedRecordId: memo.id,
        })),
      );
    }

    return toMemoDto(memo);
  }

  async updateMemo(
    adminId: string,
    memoId: string,
    input: UpdateMemoInput,
  ): Promise<MemoDto> {
    const existing = await this.memoRepo.findById(memoId);
    if (!existing) {
      throw new AppError("Announcement not found.", 404);
    }

    const title =
      input.title !== undefined
        ? String(input.title).trim()
        : undefined;
    if (title !== undefined && (!title || title.length > 255)) {
      throw new AppError(
        "Announcement title must be between 1 and 255 characters.",
        400,
      );
    }

    const content =
      input.content !== undefined
        ? String(input.content).trim()
        : undefined;
    if (content !== undefined && !content) {
      throw new AppError("Announcement content cannot be empty.", 400);
    }

    let category: MemoCategory | undefined;
    if (input.category !== undefined) {
      const raw = String(input.category).trim().toUpperCase();
      if (!VALID_CATEGORIES.has(raw)) {
        throw new AppError("Invalid announcement category.", 400);
      }
      category = raw as MemoCategory;
    }

    let targetAudience: MemoAudience | undefined;
    let programId: string | null | undefined;
    if (input.targetAudience !== undefined) {
      const raw = String(input.targetAudience).trim().toUpperCase();
      if (!VALID_AUDIENCES.has(raw)) {
        throw new AppError("Invalid target audience.", 400);
      }
      targetAudience = raw as MemoAudience;
    }

    const effectiveAudience = targetAudience ?? existing.targetAudience;
    if (effectiveAudience === MemoAudience.PROGRAM) {
      const nextProgramId =
        input.programId !== undefined
          ? typeof input.programId === "string" && input.programId.trim()
            ? input.programId.trim()
            : null
          : existing.programId;
      if (!nextProgramId) {
        throw new AppError(
          "Please select a target academic program for program-specific memos.",
          400,
        );
      }
      if (nextProgramId !== existing.programId) {
        const exists = await prisma.program.findUnique({
          where: { id: nextProgramId },
          select: { id: true },
        });
        if (!exists) {
          throw new AppError("Selected academic program was not found.", 404);
        }
      }
      programId = nextProgramId;
    } else if (targetAudience !== undefined) {
      programId = null;
    }

    const isPublic =
      input.isPublic !== undefined
        ? parseBool(input.isPublic, existing.isPublic)
        : undefined;
    const isPinned =
      input.isPinned !== undefined
        ? parseBool(input.isPinned, existing.isPinned)
        : undefined;
    const publishedAt = parseOptionalDate(input.publishedAt);

    const removeAttachmentIds = parseStringArray(input.removeAttachmentIds);
    const removeCircular = parseBool(input.removeCircular, false);
    const imageFiles = input.imageFiles ?? [];

    const existingImages = existing.attachments.filter(
      (a) =>
        a.kind === MemoAttachmentKind.IMAGE &&
        !removeAttachmentIds.includes(a.id),
    );
    if (existingImages.length + imageFiles.length > MAX_IMAGES_PER_MEMO) {
      throw new AppError(
        `A maximum of ${MAX_IMAGES_PER_MEMO} poster images can be attached.`,
        400,
      );
    }

    const maxOrder = existingImages.reduce(
      (max, img) => Math.max(max, img.displayOrder),
      -1,
    );
    const newAttachments = buildUploadedAttachments(
      imageFiles,
      input.circularFile,
      maxOrder + 1,
    );

    const replaceCircular = Boolean(input.circularFile) || removeCircular;

    const updated = await this.memoRepo.updateMemo(memoId, {
      title,
      content,
      category,
      targetAudience,
      programId,
      isPublic,
      isPinned,
      publishedAt,
      removeAttachmentIds,
      replaceCircular,
      newAttachments,
      clearLegacyAttachmentUrl: replaceCircular,
    });

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: "MEMO_UPDATED",
        targetTable: "memos",
        targetId: memoId,
        description: `Updated announcement "${updated.title}".`,
        oldValue: JSON.stringify({
          title: existing.title,
          category: existing.category,
          targetAudience: existing.targetAudience,
          isPublic: existing.isPublic,
          isPinned: existing.isPinned,
        }),
        newValue: JSON.stringify({
          title: updated.title,
          category: updated.category,
          targetAudience: updated.targetAudience,
          isPublic: updated.isPublic,
          isPinned: updated.isPinned,
        }),
      },
    });

    return toMemoDto(updated);
  }

  async archiveMemo(adminId: string, memoId: string): Promise<MemoDto> {
    const existing = await this.memoRepo.findById(memoId);
    if (!existing) {
      throw new AppError("Announcement not found.", 404);
    }
    if (existing.isArchived) {
      throw new AppError("Announcement is already archived.", 409);
    }

    const archived = await this.memoRepo.archiveMemo(memoId);

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: "MEMO_ARCHIVED",
        targetTable: "memos",
        targetId: memoId,
        description: `Archived announcement "${existing.title}".`,
        oldValue: JSON.stringify({ isArchived: false }),
        newValue: JSON.stringify({ isArchived: true }),
      },
    });

    return toMemoDto(archived);
  }

  async restoreMemo(adminId: string, memoId: string): Promise<MemoDto> {
    const existing = await this.memoRepo.findById(memoId);
    if (!existing) {
      throw new AppError("Announcement not found.", 404);
    }
    if (!existing.isArchived) {
      throw new AppError("Announcement is already active.", 409);
    }

    const restored = await this.memoRepo.restoreMemo(memoId);

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: "MEMO_RESTORED",
        targetTable: "memos",
        targetId: memoId,
        description: `Restored archived announcement "${existing.title}".`,
        oldValue: JSON.stringify({ isArchived: true }),
        newValue: JSON.stringify({ isArchived: false }),
      },
    });

    return toMemoDto(restored);
  }

  async togglePin(adminId: string, memoId: string): Promise<MemoDto> {
    const existing = await this.memoRepo.findById(memoId);
    if (!existing) {
      throw new AppError("Announcement not found.", 404);
    }
    if (existing.isArchived) {
      throw new AppError("Archived announcements cannot be pinned.", 400);
    }

    const nextPinned = !existing.isPinned;
    const updated = await this.memoRepo.setPinned(memoId, nextPinned);

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: "MEMO_UPDATED",
        targetTable: "memos",
        targetId: memoId,
        description: `${nextPinned ? "Pinned" : "Unpinned"} announcement "${existing.title}".`,
        oldValue: JSON.stringify({ isPinned: existing.isPinned }),
        newValue: JSON.stringify({ isPinned: nextPinned }),
      },
    });

    return toMemoDto(updated);
  }

  async getAllMemos(): Promise<MemoDto[]> {
    const rows = await this.memoRepo.getAllMemos();
    return rows.map(toMemoDto);
  }

  async getMemosForUser(userId: string, role: string): Promise<MemoDto[]> {
    if (role === UserRole.ADMIN) {
      return this.getAllMemos();
    }

    if (role === UserRole.STUDENT) {
      const student = await prisma.student.findUnique({
        where: { userId },
        select: { programId: true },
      });
      if (!student) return [];
      const rows = await this.memoRepo.getMemosForStudent(student.programId);
      return rows.map(toMemoDto);
    }

    if (role === UserRole.FACULTY || role === UserRole.PANELIST) {
      const rows = await this.memoRepo.getMemosForPanelist();
      return rows.map(toMemoDto);
    }

    if (role === UserRole.APPLICANT) {
      const rows = await this.memoRepo.getPublicAnnouncements();
      return rows.map(toMemoDto);
    }

    // Fail closed for unrecognized roles
    return [];
  }
}
