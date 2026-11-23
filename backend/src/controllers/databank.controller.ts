import { Request, Response } from "express";
import { DatabankService } from "../services/databank.service";
import { DatabankArchiveService } from "../services/databank-archive.service";
import { RepositoryPublicationService } from "../services/repository-publication.service";

function sendDatabankError(res: Response, error: any): void {
  res.status(error?.statusCode || 400).json({ error: error.message });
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

/**
 * DL-10 + Objective 4: Databank is the private archival surface. Repository publication
 * is a separate service/API (`/repository`).
 */
export class DatabankController {
  private service = new DatabankService();
  private archiveService = new DatabankArchiveService();
  private publicationService = new RepositoryPublicationService();

  /** DEPRECATED alias of `POST /databank/archive`. */
  createEntry = async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user?.userId;
      if (!userId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const result = await this.archiveService.registerArchive(
        userId,
        {
          finalTitle: req.body?.finalTitle,
          abstract: req.body?.abstract,
          keywords: req.body?.keywords,
          instrumentTitle: req.body?.instrumentTitle,
          instrumentType: req.body?.instrumentType,
          useFinalDefenseManuscript: req.body?.useFinalDefenseManuscript,
        },
        extractArchiveFiles(req),
      );
      res.status(201).json(result);
    } catch (error: any) {
      sendDatabankError(res, error);
    }
  };

  /** STUDENT: private archive eligibility + research context + existing archive. */
  getArchiveContext = async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user?.userId;
      if (!userId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const result = await this.archiveService.getArchiveContext(userId);
      res.json(result);
    } catch (error: any) {
      sendDatabankError(res, error);
    }
  };

  /** STUDENT: register a private Databank archive for the completed research. */
  registerArchive = async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user?.userId;
      if (!userId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const result = await this.archiveService.registerArchive(
        userId,
        {
          finalTitle: req.body?.finalTitle,
          abstract: req.body?.abstract,
          keywords: req.body?.keywords,
          instrumentTitle: req.body?.instrumentTitle,
          instrumentType: req.body?.instrumentType,
          useFinalDefenseManuscript: req.body?.useFinalDefenseManuscript,
        },
        extractArchiveFiles(req),
      );
      res.status(201).json(result);
    } catch (error: any) {
      sendDatabankError(res, error);
    }
  };

  /** STUDENT: revise & resubmit an archive returned with REVISION_REQUIRED. */
  resubmitArchive = async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user?.userId;
      if (!userId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const result = await this.archiveService.resubmitArchive(
        userId,
        {
          finalTitle: req.body?.finalTitle,
          abstract: req.body?.abstract,
          keywords: req.body?.keywords,
          instrumentTitle: req.body?.instrumentTitle,
          instrumentType: req.body?.instrumentType,
        },
        extractArchiveFiles(req),
      );
      res.json(result);
    } catch (error: any) {
      sendDatabankError(res, error);
    }
  };

  /** ADMIN: legacy archive list (no publication mutation). */
  getAllEntries = async (req: Request, res: Response) => {
    try {
      const userRole = (req as any).user?.role;
      const result = await this.service.getAllEntries(userRole);
      res.json(result);
    } catch (error: any) {
      res.status(403).json({ error: error.message });
    }
  };

  /** DEPRECATED alias of `GET /repository`. */
  searchPublic = async (req: Request, res: Response) => {
    try {
      const query = typeof req.query.q === "string" ? req.query.q : undefined;
      const result = await this.publicationService.listPublished(query);
      res.json(result);
    } catch (error: any) {
      sendDatabankError(res, error);
    }
  };

  /** DEPRECATED alias of `GET /repository/:id`. */
  getEntryById = async (req: Request, res: Response) => {
    try {
      const id = req.params.id as string;
      const result = await this.publicationService.getPublished(id);
      res.json(result);
    } catch (error: any) {
      sendDatabankError(res, error);
    }
  };
}
