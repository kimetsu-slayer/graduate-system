import { Response } from "express";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import {
  AdminAnalyticsService,
  type AnalyticsQueryFilters,
} from "../services/admin-analytics.service";
import {
  AdminAnalyticsAiService,
  type AnalyticsFocusTab,
} from "../services/admin-analytics-ai.service";
import { renderAnalyticsReportPdf } from "../services/admin-analytics-pdf.service";
import { AppError } from "../utils/AppError";

const analyticsService = new AdminAnalyticsService();
const analyticsAiService = new AdminAnalyticsAiService();

function extractFiltersFromQuery(query: Record<string, unknown>): AnalyticsQueryFilters {
  return {
    period: typeof query.period === "string" ? query.period : undefined,
    dateFrom: typeof query.dateFrom === "string" ? query.dateFrom : undefined,
    dateTo: typeof query.dateTo === "string" ? query.dateTo : undefined,
    degreeLevel:
      typeof query.degreeLevel === "string" ? query.degreeLevel : undefined,
    programId: typeof query.programId === "string" ? query.programId : undefined,
  };
}

export class AdminAnalyticsController {
  async getAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const filters = extractFiltersFromQuery(
        req.query as Record<string, unknown>,
      );
      const data = await analyticsService.getAnalytics(filters);
      res.json(data);
    } catch (error: unknown) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ error: error.message });
      } else if (error instanceof Error) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: "Failed to load academic analytics." });
      }
    }
  }

  async getReport(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const reportKey = String(req.params.reportKey ?? "");
      const filters = extractFiltersFromQuery(
        req.query as Record<string, unknown>,
      );
      const search =
        typeof req.query.search === "string" ? req.query.search : undefined;
      const thesisStatus =
        typeof req.query.thesisStatus === "string"
          ? req.query.thesisStatus
          : undefined;
      const report = await analyticsService.getReport(
        reportKey,
        filters,
        search,
        thesisStatus,
      );
      res.json(report);
    } catch (error: unknown) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ error: error.message });
      } else if (error instanceof Error) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: "Failed to generate analytics report." });
      }
    }
  }

  async downloadReportPdf(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const reportKey = String(req.params.reportKey ?? "");
      const filters = extractFiltersFromQuery(
        req.query as Record<string, unknown>,
      );
      const search =
        typeof req.query.search === "string" ? req.query.search : undefined;
      const thesisStatus =
        typeof req.query.thesisStatus === "string"
          ? req.query.thesisStatus
          : undefined;
      const report = await analyticsService.getReport(
        reportKey,
        filters,
        search,
        thesisStatus,
      );
      const pdfBytes = await renderAnalyticsReportPdf(report);
      const safePeriod = report.appliedFilters.period.replace(
        /[^A-Za-z0-9_-]/g,
        "_",
      );
      const filename = `EARIST_${report.reportKey}_${safePeriod}.pdf`;

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`,
      );
      res.send(Buffer.from(pdfBytes));
    } catch (error: unknown) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ error: error.message });
      } else if (error instanceof Error) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: "Failed to generate report PDF." });
      }
    }
  }

  async interpretAnalytics(
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> {
    try {
      const body = (req.body ?? {}) as {
        filters?: AnalyticsQueryFilters;
        focusTab?: AnalyticsFocusTab;
        question?: string;
      };
      const result = await analyticsAiService.interpret({
        filters: body.filters,
        focusTab: body.focusTab,
        question: body.question,
      });
      res.json(result);
    } catch (error: unknown) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ error: error.message });
      } else if (error instanceof Error) {
        res.status(400).json({ error: error.message });
      } else {
        res
          .status(500)
          .json({ error: "Failed to generate analytics interpretation." });
      }
    }
  }
}
