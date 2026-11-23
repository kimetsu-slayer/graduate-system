import { PortalAnnouncementsFeed } from "@/components/announcements/portal-announcements-feed";

export default function StudentAnnouncements() {
  return (
    <PortalAnnouncementsFeed
      queryKey="student-memos"
      description="View official announcements, program memos, examination advisories, and downloadable circulars from the EARIST Graduate School."
    />
  );
}
