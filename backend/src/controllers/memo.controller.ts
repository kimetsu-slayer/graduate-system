import { Request, Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware";
import type { SecureMulterFile } from "../storage/secure-upload";
import { MemoService } from "../services/memo.service";

function sendMemoError(res: Response, error: unknown): void {
  const status = (error as { statusCode?: number })?.statusCode ?? 500;
  const message =
    error instanceof Error ? error.message : "Unexpected announcement error.";
  res.status(status).json({ error: message });
}

function extractMemoFiles(req: Request): {
  imageFiles: SecureMulterFile[];
  circularFile: SecureMulterFile | null;
} {
  const filesMap = req.files as
    | { [fieldname: string]: SecureMulterFile[] }
    | undefined;
  const imageFiles = filesMap?.images ?? [];
  const circularFile =
    filesMap?.circular?.[0] ?? filesMap?.attachment?.[0] ?? null;
  return { imageFiles, circularFile };
}

export class MemoController {
  constructor(private readonly service = new MemoService()) {}

  /** PUBLIC: landing page News & Announcements feed. */
  getPublicAnnouncements = async (_req: Request, res: Response) => {
    try {
      const posts = await this.service.getPublicAnnouncements();
      res.json(posts);
    } catch (error) {
      sendMemoError(res, error);
    }
  };

  /** PUBLIC: stream an approved poster image belonging to an active public announcement. */
  getPublicAttachment = async (req: Request, res: Response) => {
    try {
      const attachmentId = req.params.attachmentId as string;
      const { filePath, mimeType, originalFilename } =
        await this.service.resolvePublicAttachment(attachmentId);

      res.setHeader("Content-Type", mimeType);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${originalFilename.replace(/["\\\r\n]/g, "_")}"`,
      );
      res.sendFile(filePath, (err) => {
        if (err && !res.headersSent) {
          res.status(404).json({ error: "Image file not found." });
        }
      });
    } catch (error) {
      sendMemoError(res, error);
    }
  };

  /** ADMIN: create and broadcast a new announcement/memo. */
  createMemo = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminId = req.user?.userId;
      if (!adminId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const { imageFiles, circularFile } = extractMemoFiles(req);
      const memo = await this.service.createMemo(adminId, {
        title: req.body?.title,
        content: req.body?.content,
        category: req.body?.category,
        targetAudience: req.body?.targetAudience,
        programId: req.body?.programId,
        isPublic: req.body?.isPublic,
        isPinned: req.body?.isPinned,
        publishedAt: req.body?.publishedAt,
        imageFiles,
        circularFile,
      });
      res.status(201).json(memo);
    } catch (error) {
      sendMemoError(res, error);
    }
  };

  /** ADMIN: edit an existing announcement/memo and its attachments. */
  updateMemo = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminId = req.user?.userId;
      if (!adminId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const memoId = req.params.id as string;
      const { imageFiles, circularFile } = extractMemoFiles(req);
      const memo = await this.service.updateMemo(adminId, memoId, {
        title: req.body?.title,
        content: req.body?.content,
        category: req.body?.category,
        targetAudience: req.body?.targetAudience,
        programId: req.body?.programId,
        isPublic: req.body?.isPublic,
        isPinned: req.body?.isPinned,
        publishedAt: req.body?.publishedAt,
        removeAttachmentIds: req.body?.removeAttachmentIds,
        removeCircular: req.body?.removeCircular,
        imageFiles,
        circularFile,
      });
      res.json(memo);
    } catch (error) {
      sendMemoError(res, error);
    }
  };

  /** AUTHENTICATED: list role-scoped announcements/memos. */
  getMemos = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user;
      if (!user) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const memos = await this.service.getMemosForUser(user.userId, user.role);
      res.json(memos);
    } catch (error) {
      sendMemoError(res, error);
    }
  };

  /** ADMIN: archive an active announcement/memo. */
  archiveMemo = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminId = req.user?.userId;
      if (!adminId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const memoId = req.params.id as string;
      const archived = await this.service.archiveMemo(adminId, memoId);
      res.json(archived);
    } catch (error) {
      sendMemoError(res, error);
    }
  };

  /** ADMIN: restore an archived announcement/memo. */
  restoreMemo = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminId = req.user?.userId;
      if (!adminId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const memoId = req.params.id as string;
      const restored = await this.service.restoreMemo(adminId, memoId);
      res.json(restored);
    } catch (error) {
      sendMemoError(res, error);
    }
  };

  /** ADMIN: pin/unpin an active announcement/memo. */
  togglePin = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminId = req.user?.userId;
      if (!adminId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const memoId = req.params.id as string;
      const updated = await this.service.togglePin(adminId, memoId);
      res.json(updated);
    } catch (error) {
      sendMemoError(res, error);
    }
  };
}
