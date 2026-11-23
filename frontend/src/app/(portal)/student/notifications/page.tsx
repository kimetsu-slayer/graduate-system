import { NotificationsCenter } from "@/components/notifications/notifications-center";

export default function StudentNotifications() {
  return (
    <NotificationsCenter
      roleScope="STUDENT"
      title="Notifications"
      description="Track announcements, defense schedules, plagiarism checks, and repository updates."
    />
  );
}
