import { Router, type NextFunction, type Response } from "express";
import { AdminAnalyticsController } from "../controllers/admin-analytics.controller";
import {
  authenticateJWT,
  requireAdminCapability,
  requireRole,
  type AuthenticatedRequest,
} from "../middlewares/auth.middleware";

const router = Router();
const controller = new AdminAnalyticsController();

const AI_RATE_LIMIT_WINDOW_MS = 60_000;
const AI_RATE_LIMIT_MAX_REQUESTS = 15;
const aiRateLimitHits = new Map<string, number[]>();

function aiAnalyticsRateLimiter(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const key = req.user?.userId || req.ip || "anonymous";
  const now = Date.now();
  const windowStart = now - AI_RATE_LIMIT_WINDOW_MS;
  const recent = (aiRateLimitHits.get(key) ?? []).filter(
    (ts) => ts > windowStart,
  );
  if (recent.length >= AI_RATE_LIMIT_MAX_REQUESTS) {
    res.status(429).json({
      error:
        "Too many AI Analytics Assistant requests. Please wait a moment and try again.",
    });
    return;
  }
  recent.push(now);
  aiRateLimitHits.set(key, recent);
  next();
}

router.use(authenticateJWT);
router.use(requireRole(["ADMIN"]));
router.use(requireAdminCapability("analytics.view"));

router.get("/", controller.getAnalytics.bind(controller));
router.get(
  "/predictive",
  controller.getPredictiveAnalytics.bind(controller),
);
router.get(
  "/predictive/baseline.csv",
  controller.downloadPredictiveBaselineCsv.bind(controller),
);
router.post(
  "/predictive/import-csv",
  controller.importPredictiveBaselineCsv.bind(controller),
);
router.post(
  "/predictive/reset-baseline",
  controller.resetPredictiveBaseline.bind(controller),
);
router.get("/reports/:reportKey/pdf", controller.downloadReportPdf.bind(controller));
router.get("/reports/:reportKey", controller.getReport.bind(controller));
router.post(
  "/ai-assistant",
  aiAnalyticsRateLimiter,
  controller.interpretAnalytics.bind(controller),
);

export default router;
