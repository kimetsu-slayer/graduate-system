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
import { PredictiveAnalyticsService } from "../services/predictive-analytics.service";
import { AppError } from "../utils/AppError";

const analyticsService = new AdminAnalyticsService();
const analyticsAiService = new AdminAnalyticsAiService();
const predictiveAnalyticsService = new PredictiveAnalyticsService();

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

  async getPredictiveAnalytics(
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> {
    try {
      const filters = extractFiltersFromQuery(
        req.query as Record<string, unknown>,
      );
      const horizonRaw = req.query.horizon;
      const horizon =
        typeof horizonRaw === "string" && /^\d+$/.test(horizonRaw)
          ? Number(horizonRaw)
          : undefined;
      const data = await predictiveAnalyticsService.getPredictiveAnalytics({
        degreeLevel: filters.degreeLevel,
        programId: filters.programId,
        horizon,
      });
      res.json(data);
    } catch (error: unknown) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ error: error.message });
      } else if (error instanceof Error) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: "Failed to load predictive analytics." });
      }
    }
  }

  async downloadPredictiveBaselineCsv(
    _req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> {
    try {
      const { csv, filename } =
        predictiveAnalyticsService.exportActiveBaselineCsv();
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`,
      );
      res.send(`\uFEFF${csv}`);
    } catch (error: unknown) {
      if (error instanceof Error) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: "Failed to export baseline CSV." });
      }
    }
  }

  async importPredictiveBaselineCsv(
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> {
    try {
      const body = (req.body ?? {}) as { csvText?: unknown };
      if (typeof body.csvText !== "string" || body.csvText.trim().length === 0) {
        res.status(400).json({ error: "Please provide a non-empty CSV payload." });
        return;
      }
      if (body.csvText.length > 1_000_000) {
        res
          .status(413)
          .json({ error: "CSV payload exceeds the 1 MB upload limit." });
        return;
      }

      const imported = predictiveAnalyticsService.importCustomCsv(body.csvText);
      const predictive = await predictiveAnalyticsService.getPredictiveAnalytics({});
      res.json({ imported, predictive });
    } catch (error: unknown) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ error: error.message });
      } else if (error instanceof Error) {
        res.status(400).json({ error: error.message });
      } else {
        res.status(500).json({ error: "Failed to import Tier 1 CSV dataset." });
      }
    }
  }

  async resetPredictiveBaseline(
    _req: AuthenticatedRequest,
    res: Response,
  ): Promise<void> {
    try {
      predictiveAnalyticsService.resetBaseline();
      const predictive = await predictiveAnalyticsService.getPredictiveAnalytics({});
      res.json({ reset: true, predictive });
    } catch (error: unknown) {
      if (error instanceof Error) {
        res.status(400).json({ error: error.message });
      } else {
        res
          .status(500)
          .json({ error: "Failed to reset calibrated baseline dataset." });
      }
    }
  }
}
