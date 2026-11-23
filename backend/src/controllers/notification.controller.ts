import { Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { NotificationService } from "../services/notification.service";

export class NotificationController {
  private service = new NotificationService();

  getMyNotifications = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = req.user?.userId;
      if (!userId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const notifications = await this.service.getMyNotifications(userId);
      res.json(notifications);
    } catch (error: unknown) {
      const status = (error as { statusCode?: number })?.statusCode ?? 500;
      const message = error instanceof Error ? error.message : "Failed to load notifications.";
      res.status(status).json({ error: message });
    }
  };

  markAsRead = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = req.user?.userId;
      if (!userId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const id = req.params.id as string;
      const notification = await this.service.markAsRead(id, userId);
      res.json(notification);
    } catch (error: unknown) {
      const status = (error as { statusCode?: number })?.statusCode ?? 500;
      const message = error instanceof Error ? error.message : "Failed to update notification.";
      res.status(status).json({ error: message });
    }
  };

  markAllAsRead = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = req.user?.userId;
      if (!userId) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const result = await this.service.markAllAsRead(userId);
      res.json(result);
    } catch (error: unknown) {
      const status = (error as { statusCode?: number })?.statusCode ?? 500;
      const message = error instanceof Error ? error.message : "Failed to mark notifications as read.";
      res.status(status).json({ error: message });
    }
  };
}
