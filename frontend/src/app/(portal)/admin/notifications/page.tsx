import { NotificationsCenter } from "@/components/notifications/notifications-center";

export default function AdminNotifications() {
  return (
    <NotificationsCenter
      roleScope="ADMIN"
      title="Notifications"
      description="View system notifications, repository alerts, and Graduate School office updates."
    />
  );
}
