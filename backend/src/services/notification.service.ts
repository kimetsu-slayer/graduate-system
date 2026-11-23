import { NotificationRepository } from "../repositories/notification.repository";
import { AppError } from "../utils/AppError";
import type { DefenseScheduleAuditSnapshot } from "./defense-audit";
import { buildDefenseCorrectionNotifications } from "./defense-schedule-notification.rules";

export class NotificationService {
  constructor(private readonly repo = new NotificationRepository()) {}

  async getMyNotifications(userId: string) {
    return await this.repo.getByUserId(userId);
  }

  async markAsRead(id: string, userId: string) {
    const updated = await this.repo.markAsReadForUser(id, userId);
    if (!updated) {
      throw new AppError("Notification not found.", 404);
    }
    return updated;
  }

  async markAllAsRead(userId: string): Promise<{ updatedCount: number }> {
    const updatedCount = await this.repo.markAllAsReadForUser(userId);
    return { updatedCount };
  }

  /** Best-effort follow-up after the authoritative correction has committed. */
  async notifyDefenseCorrection(input: {
    studentUserId: string;
    before: DefenseScheduleAuditSnapshot;
    after: DefenseScheduleAuditSnapshot;
  }): Promise<number> {
    const notices = buildDefenseCorrectionNotifications(input);
    if (notices.length === 0) return 0;
    await this.repo.createMany(notices);
    return notices.length;
  }
}
