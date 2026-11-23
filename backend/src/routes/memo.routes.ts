import { Router } from "express";
import { MemoController } from "../controllers/memo.controller";
import {
  authenticateJWT,
  requireAdminCapability,
  requireRole,
} from "../middlewares/auth.middleware";
import { secureUpload } from "../storage/secure-upload";

const router = Router();
const controller = new MemoController();

const memoMediaUpload = secureUpload("memo-media").fields([
  { name: "images", maxCount: 6 },
  { name: "circular", maxCount: 1 },
  { name: "attachment", maxCount: 1 }, // backward-compatible legacy field alias
]);

// 1. PUBLIC routes (landing page News & Announcements feed + approved public posters)
router.get("/public", controller.getPublicAnnouncements);
router.get("/public/attachments/:attachmentId", controller.getPublicAttachment);

// 2. AUTHENTICATED routes
router.use(authenticateJWT);

// All authenticated roles fetch their audience-scoped memos/announcements
router.get("/", controller.getMemos);

// Admin creates/edits/manages broadcasts (requires memos.manage capability)
router.post(
  "/",
  requireRole(["ADMIN"]),
  requireAdminCapability("memos.manage"),
  memoMediaUpload,
  controller.createMemo,
);

router.put(
  "/:id",
  requireRole(["ADMIN"]),
  requireAdminCapability("memos.manage"),
  memoMediaUpload,
  controller.updateMemo,
);

router.patch(
  "/:id/archive",
  requireRole(["ADMIN"]),
  requireAdminCapability("memos.manage"),
  controller.archiveMemo,
);

router.patch(
  "/:id/restore",
  requireRole(["ADMIN"]),
  requireAdminCapability("memos.manage"),
  controller.restoreMemo,
);

router.patch(
  "/:id/pin",
  requireRole(["ADMIN"]),
  requireAdminCapability("memos.manage"),
  controller.togglePin,
);

export default router;
