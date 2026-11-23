import { NotificationsCenter } from "@/components/notifications/notifications-center";

export default function PanelistNotifications() {
  return (
    <NotificationsCenter
      roleScope="PANELIST"
      title="Notifications"
      description="Track defense assignments, advisee requests, and official Graduate School announcements."
    />
  );
}
