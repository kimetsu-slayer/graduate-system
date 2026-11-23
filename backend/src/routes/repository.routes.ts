import { Router, type RequestHandler } from "express";
import { RepositoryController } from "../controllers/repository.controller";
import {
  authenticateJWT,
  optionalAuthenticateJWT,
  requireAdminCapability,
} from "../middlewares/auth.middleware";
import { secureUpload } from "../storage/secure-upload";

const optionalMultipart = (uploadHandler: RequestHandler): RequestHandler => {
  return (req, res, next) => {
    if (req.is("multipart/form-data")) {
      uploadHandler(req, res, next);
      return;
    }
    next();
  };
};

/**
 * DL-10 + Objective 4: canonical Research Repository API.
 *
 *   PUBLIC / PORTAL (optional auth: metadata public, downloads require sign-in)
 *     GET /repository
 *     GET /repository/:id
 *
 *   ADMIN (validation, curation, direct cataloging, publication decision)
 *     GET  /repository/admin/entries
 *     POST /repository/admin/entries
 *     PUT  /repository/admin/entries/:id/approve
 *     PUT  /repository/admin/entries/:id/request-revision
 *     PUT  /repository/admin/entries/:id/publish
 *     PUT  /repository/admin/entries/:id/unpublish
 *     PUT  /repository/admin/entries/:id/metadata
 *
 * Admin routes are registered before `/:id` so the literal `admin` segment can
 * never be interpreted as a publication id.
 */

const router = Router();
const controller = new RepositoryController();

const repositoryUpload = secureUpload("databank-archive").fields([
  { name: "manuscript", maxCount: 1 },
  { name: "certifications", maxCount: 1 },
  { name: "instruments", maxCount: 1 },
  { name: "respondentData", maxCount: 1 },
]);

// Admin routes first (protected by JWT + repository.manage capability, which enforces ADMIN role)
router.get(
  "/admin/entries",
  authenticateJWT,
  requireAdminCapability("repository.manage"),
  controller.listAdmin,
);
router.get(
  "/admin/awaiting-submissions",
  authenticateJWT,
  requireAdminCapability("repository.manage"),
  controller.listAwaitingSubmissions,
);
router.post(
  "/admin/awaiting-submissions/:thesisId/remind",
  authenticateJWT,
  requireAdminCapability("repository.manage"),
  controller.remindAwaitingSubmission,
);
router.post(
  "/admin/entries",
  authenticateJWT,
  requireAdminCapability("repository.manage"),
  repositoryUpload,
  controller.createAdminEntry,
);
router.put(
  "/admin/entries/:id/approve",
  authenticateJWT,
  requireAdminCapability("repository.manage"),
  controller.approve,
);
router.put(
  "/admin/entries/:id/request-revision",
  authenticateJWT,
  requireAdminCapability("repository.manage"),
  controller.requestRevision,
);
router.put(
  "/admin/entries/:id/publish",
  authenticateJWT,
  requireAdminCapability("repository.manage"),
  controller.publish,
);
router.put(
  "/admin/entries/:id/unpublish",
  authenticateJWT,
  requireAdminCapability("repository.manage"),
  controller.unpublish,
);
router.put(
  "/admin/entries/:id/metadata",
  authenticateJWT,
  requireAdminCapability("repository.manage"),
  optionalMultipart(repositoryUpload),
  controller.updateMetadata,
);

// Public publication routes with optional JWT authentication.
router.get("/", optionalAuthenticateJWT, controller.listPublic);
router.get("/:id", optionalAuthenticateJWT, controller.getPublic);

export default router;
