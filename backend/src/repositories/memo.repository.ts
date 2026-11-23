import {
  MemoAttachmentKind,
  MemoAudience,
  MemoCategory,
  Prisma,
} from "@prisma/client";
import prisma from "../config/database";

export interface MemoAttachmentCreateInput {
  kind: MemoAttachmentKind;
  storageKey?: string | null;
  storageProvider?: string | null;
  staticPublicPath?: string | null;
  originalFilename?: string | null;
  verifiedMimeType?: string | null;
  sizeBytes?: number | null;
  caption?: string | null;
  displayOrder: number;
}

/**
 * Safe projection for Memo queries — never exposes User.passwordHash or
 * unrelated internal columns.
 */
export const MEMO_SAFE_SELECT = {
  id: true,
  slug: true,
  createdById: true,
  title: true,
  content: true,
  category: true,
  targetAudience: true,
  programId: true,
  attachmentUrl: true,
  isPublic: true,
  isPinned: true,
  isArchived: true,
  publishedAt: true,
  sentAt: true,
  createdAt: true,
  updatedAt: true,
  createdBy: {
    select: {
      firstName: true,
      lastName: true,
    },
  },
  program: {
    select: {
      id: true,
      programName: true,
      programCode: true,
      majorName: true,
    },
  },
  attachments: {
    orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      memoId: true,
      kind: true,
      storageKey: true,
      storageProvider: true,
      staticPublicPath: true,
      originalFilename: true,
      verifiedMimeType: true,
      sizeBytes: true,
      caption: true,
      displayOrder: true,
      createdAt: true,
    },
  },
} satisfies Prisma.MemoSelect;

export type MemoRecordWithRelations = NonNullable<
  Awaited<ReturnType<MemoRepository["findById"]>>
>;

export class MemoRepository {
  async createMemo(data: {
    createdById: string;
    title: string;
    content: string;
    category: MemoCategory;
    targetAudience: MemoAudience;
    programId?: string | null;
    attachmentUrl?: string | null;
    isPublic: boolean;
    isPinned: boolean;
    publishedAt?: Date;
    attachments?: MemoAttachmentCreateInput[];
  }) {
    const now = new Date();
    return prisma.memo.create({
      data: {
        createdById: data.createdById,
        title: data.title,
        content: data.content,
        category: data.category,
        targetAudience: data.targetAudience,
        programId: data.programId ?? null,
        attachmentUrl: data.attachmentUrl ?? null,
        isPublic: data.isPublic,
        isPinned: data.isPinned,
        publishedAt: data.publishedAt ?? now,
        sentAt: now,
        ...(data.attachments && data.attachments.length > 0
          ? {
              attachments: {
                create: data.attachments.map((att) => ({
                  kind: att.kind,
                  storageKey: att.storageKey ?? null,
                  storageProvider: att.storageProvider ?? null,
                  staticPublicPath: att.staticPublicPath ?? null,
                  originalFilename: att.originalFilename ?? null,
                  verifiedMimeType: att.verifiedMimeType ?? null,
                  sizeBytes: att.sizeBytes ?? null,
                  caption: att.caption ?? null,
                  displayOrder: att.displayOrder,
                })),
              },
            }
          : {}),
      },
      select: MEMO_SAFE_SELECT,
    });
  }

  async updateMemo(
    id: string,
    data: {
      title?: string;
      content?: string;
      category?: MemoCategory;
      targetAudience?: MemoAudience;
      programId?: string | null;
      isPublic?: boolean;
      isPinned?: boolean;
      publishedAt?: Date;
      removeAttachmentIds?: string[];
      replaceCircular?: boolean;
      newAttachments?: MemoAttachmentCreateInput[];
      clearLegacyAttachmentUrl?: boolean;
    },
  ) {
    return prisma.$transaction(async (tx) => {
      if (data.removeAttachmentIds && data.removeAttachmentIds.length > 0) {
        await tx.memoAttachment.deleteMany({
          where: {
            memoId: id,
            id: { in: data.removeAttachmentIds },
          },
        });
      }

      if (data.replaceCircular) {
        await tx.memoAttachment.deleteMany({
          where: {
            memoId: id,
            kind: MemoAttachmentKind.PDF,
          },
        });
      }

      if (data.newAttachments && data.newAttachments.length > 0) {
        await tx.memoAttachment.createMany({
          data: data.newAttachments.map((att) => ({
            memoId: id,
            kind: att.kind,
            storageKey: att.storageKey ?? null,
            storageProvider: att.storageProvider ?? null,
            staticPublicPath: att.staticPublicPath ?? null,
            originalFilename: att.originalFilename ?? null,
            verifiedMimeType: att.verifiedMimeType ?? null,
            sizeBytes: att.sizeBytes ?? null,
            caption: att.caption ?? null,
            displayOrder: att.displayOrder,
          })),
        });
      }

      return tx.memo.update({
        where: { id },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.content !== undefined ? { content: data.content } : {}),
          ...(data.category !== undefined ? { category: data.category } : {}),
          ...(data.targetAudience !== undefined
            ? { targetAudience: data.targetAudience }
            : {}),
          ...(data.programId !== undefined ? { programId: data.programId } : {}),
          ...(data.isPublic !== undefined ? { isPublic: data.isPublic } : {}),
          ...(data.isPinned !== undefined ? { isPinned: data.isPinned } : {}),
          ...(data.publishedAt !== undefined
            ? { publishedAt: data.publishedAt }
            : {}),
          ...(data.clearLegacyAttachmentUrl ? { attachmentUrl: null } : {}),
        },
        select: MEMO_SAFE_SELECT,
      });
    });
  }

  async findById(id: string) {
    return prisma.memo.findUnique({
      where: { id },
      select: MEMO_SAFE_SELECT,
    });
  }

  async findAttachmentById(attachmentId: string) {
    return prisma.memoAttachment.findUnique({
      where: { id: attachmentId },
      include: {
        memo: {
          select: {
            id: true,
            createdById: true,
            targetAudience: true,
            programId: true,
            isPublic: true,
            isArchived: true,
          },
        },
      },
    });
  }

  async getPublicAnnouncements() {
    return prisma.memo.findMany({
      where: {
        isPublic: true,
        isArchived: false,
      },
      orderBy: [
        { isPinned: "desc" },
        { publishedAt: "desc" },
        { createdAt: "desc" },
      ],
      select: MEMO_SAFE_SELECT,
    });
  }

  async getAllMemos() {
    return prisma.memo.findMany({
      orderBy: [
        { isArchived: "asc" },
        { isPinned: "desc" },
        { publishedAt: "desc" },
        { createdAt: "desc" },
      ],
      select: MEMO_SAFE_SELECT,
    });
  }

  async getMemosForStudent(programId: string) {
    return prisma.memo.findMany({
      where: {
        isArchived: false,
        OR: [
          { targetAudience: MemoAudience.ALL },
          { targetAudience: MemoAudience.STUDENTS },
          {
            targetAudience: MemoAudience.PROGRAM,
            programId,
          },
          { isPublic: true },
        ],
      },
      orderBy: [
        { isPinned: "desc" },
        { publishedAt: "desc" },
        { createdAt: "desc" },
      ],
      select: MEMO_SAFE_SELECT,
    });
  }

  async getMemosForPanelist() {
    return prisma.memo.findMany({
      where: {
        isArchived: false,
        OR: [
          { targetAudience: MemoAudience.ALL },
          { targetAudience: MemoAudience.PANELISTS },
          { isPublic: true },
        ],
      },
      orderBy: [
        { isPinned: "desc" },
        { publishedAt: "desc" },
        { createdAt: "desc" },
      ],
      select: MEMO_SAFE_SELECT,
    });
  }

  async archiveMemo(id: string) {
    return prisma.memo.update({
      where: { id },
      data: { isArchived: true, isPinned: false },
      select: MEMO_SAFE_SELECT,
    });
  }

  async restoreMemo(id: string) {
    return prisma.memo.update({
      where: { id },
      data: { isArchived: false },
      select: MEMO_SAFE_SELECT,
    });
  }

  async setPinned(id: string, isPinned: boolean) {
    return prisma.memo.update({
      where: { id },
      data: { isPinned },
      select: MEMO_SAFE_SELECT,
    });
  }
}
