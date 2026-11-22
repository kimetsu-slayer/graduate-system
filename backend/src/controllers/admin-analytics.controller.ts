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
      const report = await analyticsService.getReport(
        reportKey,
        filters,
        search,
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
