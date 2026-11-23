import { Request, Response } from "express";
import prisma from "../config/database";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { AppError } from "../utils/AppError";
import {
  cleanupRequestUploads,
  commitRequestUploads,
} from "../storage/request-uploads";
import { managedUploadFromMulter } from "../storage/managed-upload";
import { PlagiarismService } from "../services/plagiarism.service";

function handlePlagiarismError(res: Response, error: unknown): void {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error("[STRIKE Controller] Unexpected error:", error);
  res.status(500).json({ error: "Internal server error processing STRIKE request." });
}

function getClientIp(req: Request): string | null {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim().length > 0) {
    return fwd.split(",")[0].trim().slice(0, 64);
  }
  return req.ip ? String(req.ip).slice(0, 64) : null;
}

export class PlagiarismController {
  private readonly service: PlagiarismService;

  constructor(service?: PlagiarismService) {
    this.service = service ?? new PlagiarismService();
  }

  getHealth = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const health = await this.service.getHealthStatus();
      res.status(200).json(health);
    } catch (error) {
      handlePlagiarismError(res, error);
    }
  };

  getSettings = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const settings = await this.service.getStrikeSettings();
      res.status(200).json(settings);
    } catch (error) {
      handlePlagiarismError(res, error);
    }
  };

  updateSettings = async (
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> => {
    try {
      const adminUserId = req.user?.userId;
      if (!adminUserId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const updated = await this.service.updateStrikeSettings(
        {
          requireStrikeBeforeFinal:
            typeof req.body?.requireStrikeBeforeFinal === "boolean"
              ? req.body.requireStrikeBeforeFinal
              : undefined,
          similarityThreshold:
            req.body?.similarityThreshold !== undefined
              ? Number(req.body.similarityThreshold)
              : undefined,
          aiAdvisoryThreshold:
            req.body?.aiAdvisoryThreshold !== undefined
              ? Number(req.body.aiAdvisoryThreshold)
              : undefined,
        },
        adminUserId,
        getClientIp(req),
      );
      res.status(200).json(updated);
    } catch (error) {
      handlePlagiarismError(res, error);
    }
  };

  getAdminQueue = async (
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> => {
    try {
      const data = await this.service.getAdminQueue({
        page: req.query.page ? Number(req.query.page) : 1,
        pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
        filter: typeof req.query.filter === "string" ? req.query.filter : "ALL",
        search: typeof req.query.search === "string" ? req.query.search : undefined,
      });
      res.status(200).json(data);
    } catch (error) {
      handlePlagiarismError(res, error);
    }
  };

  getMyStatus = async (
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> => {
    try {
      const userId = req.user?.userId;
      if (!userId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const data = await this.service.getMyStatus(userId);
      res.status(200).json(data);
    } catch (error) {
      handlePlagiarismError(res, error);
    }
  };

  getThesisStatus = async (
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> => {
    try {
      const userId = req.user?.userId;
      const role = req.user?.role;
      if (!userId || !role) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const thesisId = String(req.params.thesisId || "").trim();
      const data = await this.service.getThesisStatus(thesisId, userId, role);
      res.status(200).json(data);
    } catch (error) {
      handlePlagiarismError(res, error);
    }
  };

  uploadFinalManuscript = async (
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> => {
    try {
      const userId = req.user?.userId;
      const role = req.user?.role;
      if (!userId || !role) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const file = req.file;
      if (!file) {
        res
          .status(400)
          .json({ error: "Final Manuscript PDF file is required." });
        return;
      }
      const thesisId = String(req.params.thesisId || "").trim();
      const data = await this.service.uploadFinalManuscript({
        thesisId,
        actorUserId: userId,
        actorRole: role,
        upload: managedUploadFromMulter(file, userId),
        manuscriptTitle: req.body?.manuscriptTitle,
        ipAddress: getClientIp(req),
      });
      commitRequestUploads(req);
      res.status(200).json(data);
    } catch (error) {
      await cleanupRequestUploads(req);
      handlePlagiarismError(res, error);
    }
  };

  submitCheck = async (
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> => {
    try {
      const userId = req.user?.userId;
      const role = req.user?.role;
      if (!userId || !role) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const thesisId = String(req.params.thesisId || "").trim();
      const data = await this.service.submitCheck({
        thesisId,
        actorUserId: userId,
        actorRole: role,
        ipAddress: getClientIp(req),
      });
      res.status(201).json(data);
    } catch (error) {
      handlePlagiarismError(res, error);
    }
  };

  syncCheck = async (
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> => {
    try {
      const userId = req.user?.userId;
      const role = req.user?.role;
      if (!userId || !role) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const thesisId = String(req.params.thesisId || "").trim();
      const data = await this.service.syncThesisCheck({
        thesisId,
        actorUserId: userId,
        actorRole: role,
        ipAddress: getClientIp(req),
      });
      res.status(200).json(data);
    } catch (error) {
      handlePlagiarismError(res, error);
    }
  };

  getInteractiveToken = async (
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> => {
    try {
      const userId = req.user?.userId;
      const role = req.user?.role;
      if (!userId || !role) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const thesisId = String(req.params.thesisId || "").trim();
      const resultId =
        typeof req.body?.resultId === "string" && req.body.resultId.trim()
          ? req.body.resultId.trim()
          : undefined;

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { firstName: true, lastName: true },
      });
      const actorName = user
        ? `${user.firstName} ${user.lastName}`.trim()
        : "EARIST Graduate School User";

      const tokenResult = await this.service.getInteractiveReportUrl({
        thesisId,
        resultId,
        actorUserId: userId,
        actorRole: role,
        actorName,
      });
      res.status(200).json(tokenResult);
    } catch (error) {
      handlePlagiarismError(res, error);
    }
  };

  grantRecheck = async (
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> => {
    try {
      const adminUserId = req.user?.userId;
      const adminRole = req.user?.role;
      if (!adminUserId || !adminRole) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const thesisId = String(req.params.thesisId || "").trim();
      const reason = String(req.body?.reason || "");
      const data = await this.service.grantRecheck({
        thesisId,
        adminUserId,
        adminRole,
        reason,
        ipAddress: getClientIp(req),
      });
      res.status(200).json(data);
    } catch (error) {
      handlePlagiarismError(res, error);
    }
  };

  handleWebhook = async (req: Request, res: Response): Promise<void> => {
    try {
      const providedToken = String(
        req.query?.token || req.headers["x-strike-webhook-token"] || "",
      ).trim();
      const externalDocumentId = String(
        req.body?.id || req.query?.id || "",
      ).trim();

      const ack = await this.service.handleWebhook({
        providedToken,
        externalDocumentId,
        ipAddress: getClientIp(req),
      });
      res.status(200).json(ack);
    } catch (error) {
      handlePlagiarismError(res, error);
    }
  };
}
