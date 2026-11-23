import { Router } from "express";
import { DatabankController } from "../controllers/databank.controller";
import { authenticateJWT, requireRole } from "../middlewares/auth.middleware";
import { secureUpload } from "../storage/secure-upload";

const router = Router();
const controller = new DatabankController();

const databankUpload = secureUpload("databank-archive").fields([
  { name: "manuscript", maxCount: 1 },
  { name: "certifications", maxCount: 1 },
  { name: "instruments", maxCount: 1 },
  { name: "respondentData", maxCount: 1 },
]);

// 1. DEPRECATED public read aliases -> delegate to canonical /repository service
router.get("/public", controller.searchPublic);
router.get("/public/:id", controller.getEntryById);

// 2. Legacy ADMIN archive list
router.get("/", authenticateJWT, requireRole(["ADMIN"]), controller.getAllEntries);

// 3. Protected Student archive routes (DL-9 + Objective 4)
router.get(
  "/archive/me",
  authenticateJWT,
  requireRole(["STUDENT"]),
  controller.getArchiveContext,
);
router.post(
  "/archive",
  authenticateJWT,
  requireRole(["STUDENT"]),
  databankUpload,
  controller.registerArchive,
);
router.put(
  "/archive",
  authenticateJWT,
  requireRole(["STUDENT"]),
  databankUpload,
  controller.resubmitArchive,
);

// DEPRECATED compatibility alias
router.post(
  "/",
  authenticateJWT,
  requireRole(["STUDENT"]),
  databankUpload,
  controller.createEntry,
);

export default router;
