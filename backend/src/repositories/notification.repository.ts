import { NotificationType } from "@prisma/client";
import prisma from "../config/database";

export class NotificationRepository {
  async create(data: {
    userId: string;
    title: string;
    message: string;
    type: NotificationType;
    relatedRecordType?: string;
    relatedRecordId?: string;
  }) {
    return await prisma.notification.create({ data });
  }

  async createMany(
    data: {
      userId: string;
      title: string;
      message: string;
      type: NotificationType;
      relatedRecordType?: string;
      relatedRecordId?: string;
    }[],
  ) {
    return await prisma.notification.createMany({ data });
  }

  async getByUserId(userId: string) {
    return await prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  }

  async markAsReadForUser(id: string, userId: string) {
    const result = await prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });
    if (result.count === 0) return null;
    return prisma.notification.findFirst({
      where: { id, userId },
    });
  }

  async markAllAsReadForUser(userId: string): Promise<number> {
    const result = await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return result.count;
  }
}
