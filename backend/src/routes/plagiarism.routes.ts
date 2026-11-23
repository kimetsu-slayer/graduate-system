import { NextFunction, Response, Router } from "express";
import multer from "multer";
import {
  AuthenticatedRequest,
  authenticateJWT,
  requireAdminCapability,
  requireAnyAdminCapability,
  requireRole,
} from "../middlewares/auth.middleware";
import { secureUpload } from "../middlewares/upload.middleware";
import { PlagiarismController } from "../controllers/plagiarism.controller";

/**
 * Lightweight in-memory sliding-window per-user rate limiter to protect
 * StrikePlagiarism API credits and prevent accidental rapid-fire requests.
 */
function createPerUserRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) {
  const hits = new Map<string, number[]>();

  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const key = req.user?.userId || req.ip || "anonymous";
    const now = Date.now();
    const windowStart = now - options.windowMs;
    const recent = (hits.get(key) ?? []).filter((ts) => ts > windowStart);

    if (recent.length >= options.maxRequests) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((recent[0] + options.windowMs - now) / 1000),
      );
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({ error: options.message });
      return;
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

export function createPlagiarismRouter(controller = new PlagiarismController()): Router {
  const router = Router();
  const webhookFormParser = multer().none();

  const submitRateLimiter = createPerUserRateLimiter({
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 5,
    message:
      "Too many STRIKE submission requests in the past hour. Please wait before trying again.",
  });

  const syncRateLimiter = createPerUserRateLimiter({
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 30,
    message:
      "Too many STRIKE status check requests. Please wait a moment before polling again.",
  });

  // Plagiat.pl webhook callback: multipart/form-data with field `id`,
  // verified strictly via STRIKE_WEBHOOK_SECRET (constant-time compare).
  router.post("/webhook", webhookFormParser, controller.handleWebhook);

  // Admin-only diagnostic ping (0 credits consumed)
  router.get(
    "/health",
    authenticateJWT,
    requireRole(["ADMIN"]),
    requireAnyAdminCapability(["defense.applications.manage", "settings.manage"]),
    controller.getHealth,
  );

  // Admin-only STRIKE Plagiarism & AI Policy settings
  router.get(
    "/settings",
    authenticateJWT,
    requireRole(["ADMIN"]),
    requireAnyAdminCapability(["defense.applications.manage", "settings.manage"]),
    controller.getSettings,
  );

  router.put(
    "/settings",
    authenticateJWT,
    requireRole(["ADMIN"]),
    requireAnyAdminCapability(["defense.applications.manage", "settings.manage"]),
    controller.updateSettings,
  );

  // Admin-only STRIKE Monitoring Queue (/admin/thesis/strike)
  router.get(
    "/admin/queue",
    authenticateJWT,
    requireRole(["ADMIN"]),
    requireAdminCapability("defense.applications.manage"),
    controller.getAdminQueue,
  );

  // Student convenience endpoint for Step 4 (/student/thesis/strike)
  router.get(
    "/my-status",
    authenticateJWT,
    requireRole(["STUDENT"]),
    controller.getMyStatus,
  );

  // Thesis-scoped endpoints (fine-grained ownership/adviser RBAC enforced in service)
  router.get(
    "/:thesisId",
    authenticateJWT,
    requireRole(["STUDENT", "PANELIST", "FACULTY", "ADMIN"]),
    controller.getThesisStatus,
  );

  router.post(
    "/:thesisId/upload-manuscript",
    authenticateJWT,
    requireRole(["STUDENT", "ADMIN"]),
    secureUpload("final-manuscript").single("document"),
    controller.uploadFinalManuscript,
  );

  router.post(
    "/:thesisId/submit",
    authenticateJWT,
    requireRole(["STUDENT", "ADMIN"]),
    submitRateLimiter,
    controller.submitCheck,
  );

  router.post(
    "/:thesisId/sync",
    authenticateJWT,
    requireRole(["STUDENT", "PANELIST", "FACULTY", "ADMIN"]),
    syncRateLimiter,
    controller.syncCheck,
  );

  router.post(
    "/:thesisId/interactive-token",
    authenticateJWT,
    requireRole(["STUDENT", "PANELIST", "FACULTY", "ADMIN"]),
    controller.getInteractiveToken,
  );

  // Admin-only audited re-check grant (+1 allowance under strict 1:1 policy)
  router.post(
    "/:thesisId/grant-recheck",
    authenticateJWT,
    requireRole(["ADMIN"]),
    requireAdminCapability("defense.applications.manage"),
    controller.grantRecheck,
  );

  return router;
}

export default createPlagiarismRouter();
