import { PortalAnnouncementsFeed } from "@/components/announcements/portal-announcements-feed";

export default function PanelistAnnouncements() {
  return (
    <PortalAnnouncementsFeed
      queryKey="panelist-memos"
      description="View official faculty advisories, defense notices, and circulars from the EARIST Graduate School Office."
    />
  );
}
