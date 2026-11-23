import { Request, Response } from "express";
import { ProgramType, ResearchInstrumentType } from "@prisma/client";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { RepositoryPublicationService } from "../services/repository-publication.service";
import type { RepositorySearchFilters } from "../repositories/repository-publication.repository";

/**
 * DL-10 + Objective 4: Research Repository publication & curation controller.
 */

function sendRepositoryError(res: Response, error: unknown): void {
  const status = (error as { statusCode?: number })?.statusCode ?? 500;
  const message =
    error instanceof Error ? error.message : "Unexpected repository error.";
  res.status(status).json({ error: message });
}

function extractArchiveFiles(req: Request) {
  const files = req.files as
    | { [fieldname: string]: Express.Multer.File[] }
    | undefined;
  return {
    manuscript: files?.manuscript?.[0],
    certifications: files?.certifications?.[0],
    instruments: files?.instruments?.[0],
    respondentData: files?.respondentData?.[0],
  };
}

function parseSearchFilters(query: Request["query"]): RepositorySearchFilters | undefined {
  const filters: RepositorySearchFilters = {};
  let hasAny = false;

  if (typeof query.programId === "string" && query.programId.trim()) {
    filters.programId = query.programId.trim();
    hasAny = true;
  }
  if (
    typeof query.degreeLevel === "string" &&
    (query.degreeLevel === "MASTERS" || query.degreeLevel === "DOCTORAL")
  ) {
    filters.degreeLevel = query.degreeLevel as ProgramType;
    hasAny = true;
  }
  if (typeof query.year === "string" && query.year.trim()) {
    const parsedYear = Number.parseInt(query.year.trim(), 10);
    if (Number.isInteger(parsedYear)) {
      filters.year = parsedYear;
      hasAny = true;
    }
  }
  if (
    typeof query.instrumentType === "string" &&
    Object.values(ResearchInstrumentType).includes(
      query.instrumentType as ResearchInstrumentType,
    )
  ) {
    filters.instrumentType = query.instrumentType as ResearchInstrumentType;
    hasAny = true;
  }
  if (query.hasInstrument === "true" || query.hasInstrument === "1") {
    filters.hasInstrument = true;
    hasAny = true;
  }
  if (
    query.sort === "newest" ||
    query.sort === "oldest" ||
    query.sort === "title"
  ) {
    filters.sort = query.sort;
    hasAny = true;
  }

  return hasAny ? filters : undefined;
}

export class RepositoryController {
  constructor(
    private readonly service = new RepositoryPublicationService(),
  ) {}

  /** PUBLIC / PORTAL: list published Repository entries (manuscripts + instruments). */
  listPublic = async (req: Request, res: Response) => {
    try {
      const query =
        typeof req.query?.q === "string" ? req.query.q : undefined;
      const caller = (req as AuthenticatedRequest).user;
      const filters = req.query ? parseSearchFilters(req.query) : undefined;
      const result = filters
        ? await this.service.listPublished(query, caller, filters)
        : await this.service.listPublished(query, caller);
      res.json(result);
    } catch (error) {
      sendRepositoryError(res, error);
    }
  };

  /** PUBLIC / PORTAL: one published Repository entry; private/unknown -> 404. */
  getPublic = async (req: Request, res: Response) => {
    try {
      const caller = (req as AuthenticatedRequest).user;
      const result = await this.service.getPublished(
        req.params.id as string,
        caller,
      );
      res.json(result);
    } catch (error) {
      sendRepositoryError(res, error);
    }
  };

  /** ADMIN: private archive + validation & publication queue. */
  listAdmin = async (_req: Request, res: Response) => {
    try {
      const result = await this.service.listAdminEntries();
      res.json(result);
    } catch (error) {
      sendRepositoryError(res, error);
    }
  };

  /** ADMIN: list eligible Final Defense passers who have not yet submitted to the Repository. */
  listAwaitingSubmissions = async (_req: Request, res: Response) => {
    try {
      const result = await this.service.listAwaitingSubmissions();
      res.json(result);
    } catch (error) {
      sendRepositoryError(res, error);
    }
  };

  /** ADMIN: send in-app reminder to an eligible Final Defense passer. */
  remindAwaitingSubmission = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminId = req.user?.userId;
      if (!adminId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const result = await this.service.sendSubmissionReminder(
        req.params.thesisId as string,
        adminId,
      );
      res.json(result);
    } catch (error) {
      sendRepositoryError(res, error);
    }
  };

  /** ADMIN: directly catalog an approved historical manuscript and/or research instrument. */
  createAdminEntry = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminId = req.user?.userId;
      if (!adminId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const result = await this.service.createAdminEntry(
        adminId,
        {
          title: req.body?.title,
          authorName: req.body?.authorName,
          adviserName: req.body?.adviserName,
          programId: req.body?.programId,
          academicYear: req.body?.academicYear,
          defenseYear: req.body?.defenseYear,
          abstract: req.body?.abstract,
          keywords: req.body?.keywords,
          instrumentTitle: req.body?.instrumentTitle,
          instrumentType: req.body?.instrumentType,
          publishImmediately: req.body?.publishImmediately,
        },
        extractArchiveFiles(req),
      );
      res.status(201).json(result);
    } catch (error) {
      sendRepositoryError(res, error);
    }
  };

  /** ADMIN: validate and approve a student submission (private or publish). */
  approve = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminId = req.user?.userId;
      if (!adminId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const publish = Boolean(req.body?.publish);
      const result = await this.service.approveArchive(
        req.params.id as string,
        adminId,
        publish,
      );
      res.json(result);
    } catch (error) {
      sendRepositoryError(res, error);
    }
  };

  /** ADMIN: return a student archive submission for revision with mandatory remarks. */
  requestRevision = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminId = req.user?.userId;
      if (!adminId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const result = await this.service.requestRevision(
        req.params.id as string,
        adminId,
        req.body?.remarks,
      );
      res.json(result);
    } catch (error) {
      sendRepositoryError(res, error);
    }
  };

  /** ADMIN: publish Repository metadata & approved manuscripts/instruments. */
  publish = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminId = req.user?.userId;
      if (!adminId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const result = await this.service.publishMetadata(
        req.params.id as string,
        adminId,
      );
      res.json(result);
    } catch (error) {
      sendRepositoryError(res, error);
    }
  };

  /** ADMIN: unpublish from Repository (verified private archive is preserved). */
  unpublish = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminId = req.user?.userId;
      const result = await this.service.unpublishMetadata(
        req.params.id as string,
        adminId,
      );
      res.json(result);
    } catch (error) {
      sendRepositoryError(res, error);
    }
  };

  /** ADMIN: update research metadata and optionally attach/replace files. */
  updateMetadata = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const adminId = req.user?.userId;
      if (!adminId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const result = await this.service.updateMetadata(
        req.params.id as string,
        adminId,
        {
          title: req.body?.title,
          authorName: req.body?.authorName,
          adviserName: req.body?.adviserName,
          programId: req.body?.programId,
          academicYear: req.body?.academicYear,
          defenseYear: req.body?.defenseYear,
          abstract: req.body?.abstract,
          keywords: req.body?.keywords,
          instrumentTitle: req.body?.instrumentTitle,
          instrumentType: req.body?.instrumentType,
        },
        extractArchiveFiles(req),
      );
      res.json(result);
    } catch (error) {
      sendRepositoryError(res, error);
    }
  };
}
