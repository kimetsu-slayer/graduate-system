"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertCircle,
  Bell,
  Calendar,
  CheckCheck,
  CheckCircle2,
  FileCheck,
  Megaphone,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { apiClientRequest } from "@/lib/api.client";
import type { NotificationItem } from "@/types";

interface NotificationsCenterProps {
  roleScope: "ADMIN" | "STUDENT" | "PANELIST";
  title?: string;
  description?: string;
}

function getNotificationIcon(type?: string) {
  switch (type) {
    case "MEMO":
      return <Megaphone className="h-4 w-4 text-[#e02b20]" />;
    case "DEFENSE_SCHEDULE":
    case "DEFENSE_ASSIGNMENT":
      return <Calendar className="h-4 w-4 text-purple-600" />;
    case "RESIDENCY_WARNING":
      return <AlertCircle className="h-4 w-4 text-red-600" />;
    case "ADVISER_ASSIGNMENT":
      return <UserCheck className="h-4 w-4 text-blue-600" />;
    case "PLAGIARISM_RESULT":
    case "CERT_READY":
      return <ShieldCheck className="h-4 w-4 text-emerald-600" />;
    case "REQUIREMENT_STATUS":
    case "EXAM_RESULT":
      return <FileCheck className="h-4 w-4 text-amber-600" />;
    default:
      return <Bell className="h-4 w-4 text-gray-600" />;
  }
}

function getNotificationHref(
  item: NotificationItem,
  roleScope: "ADMIN" | "STUDENT" | "PANELIST",
): string | null {
  const type = item.type ?? "";
  if (type === "MEMO") {
    if (roleScope === "ADMIN") return "/admin/memos";
    if (roleScope === "PANELIST") return "/panelist/announcements";
    return "/student/announcements";
  }
  if (type === "DEFENSE_SCHEDULE" || type === "DEFENSE_ASSIGNMENT") {
    if (roleScope === "ADMIN") return "/admin/thesis/scheduling";
    if (roleScope === "PANELIST") return "/panelist/defenses";
    return "/student/thesis/schedule";
  }
  if (type === "ADVISER_ASSIGNMENT") {
    if (roleScope === "ADMIN") return "/admin/thesis/advisers";
    if (roleScope === "PANELIST") return "/panelist/advisees";
    return "/student/thesis/adviser-request";
  }
  if (type === "PLAGIARISM_RESULT") {
    if (roleScope === "ADMIN") return "/admin/thesis/strike";
    if (roleScope === "STUDENT") return "/student/thesis/strike";
  }
  if (type === "REQUIREMENT_STATUS" && item.relatedRecordType === "ELIBRARY") {
    if (roleScope === "ADMIN") return "/admin/repository";
    if (roleScope === "STUDENT") return "/student/repository/submit";
  }
  return null;
}

export function NotificationsCenter({
  roleScope,
  title = "Notifications",
  description = "Track announcements, defense schedules, review updates, and system alerts.",
}: NotificationsCenterProps) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<"ALL" | "UNREAD">("ALL");

  const { data: notifications = [], isLoading } = useQuery<NotificationItem[]>({
    queryKey: ["notifications"],
    queryFn: async () =>
      (await apiClientRequest("/notifications")) as NotificationItem[],
  });

  const markAsRead = useMutation({
    mutationFn: async (id: string) =>
      apiClientRequest(`/notifications/${id}/read`, { method: "PUT" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update notification.");
    },
  });

  const markAllAsRead = useMutation({
    mutationFn: async () =>
      apiClientRequest("/notifications/read-all", { method: "PUT" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("All notifications marked as read.");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to mark all notifications as read.");
    },
  });

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const visibleNotifications = useMemo(
    () =>
      filter === "UNREAD"
        ? notifications.filter((n) => !n.isRead)
        : notifications,
    [notifications, filter],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        actions={
          unreadCount > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => markAllAsRead.mutate()}
              disabled={markAllAsRead.isPending}
              className="gap-1.5 text-xs"
            >
              <CheckCheck className="h-4 w-4 text-[#e02b20]" />
              Mark All as Read ({unreadCount})
            </Button>
          ) : undefined
        }
      />

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter("ALL")}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            filter === "ALL"
              ? "border-[#e02b20] bg-[#e02b20] text-white"
              : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          }`}
        >
          All ({notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter("UNREAD")}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            filter === "UNREAD"
              ? "border-[#e02b20] bg-[#e02b20] text-white"
              : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          }`}
        >
          Unread ({unreadCount})
        </button>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-sm text-gray-500">
              Loading notifications…
            </div>
          ) : visibleNotifications.length === 0 ? (
            <div className="p-12 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-emerald-500 opacity-60" />
              <p className="text-sm font-bold text-[#333333]">
                {filter === "UNREAD"
                  ? "No unread notifications"
                  : "You're all caught up!"}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                New updates and announcements will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {visibleNotifications.map((n) => {
                const href = getNotificationHref(n, roleScope);
                return (
                  <div
                    key={n.id}
                    className={`flex gap-3.5 p-4 transition-colors sm:p-5 ${
                      n.isRead ? "bg-white" : "bg-[#FFF8F0]/80"
                    }`}
                  >
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100/80">
                      {getNotificationIcon(n.type)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <h4
                            className={`text-sm font-bold ${
                              n.isRead ? "text-gray-600" : "text-[#333333]"
                            }`}
                          >
                            {n.title}
                          </h4>
                          {!n.isRead && (
                            <Badge className="bg-[#e02b20] text-[10px] text-white hover:bg-[#e02b20]">
                              New
                            </Badge>
                          )}
                        </div>
                        <span className="text-[11px] text-gray-400">
                          {new Date(n.createdAt).toLocaleString()}
                        </span>
                      </div>

                      <p
                        className={`text-sm leading-relaxed ${
                          n.isRead ? "text-gray-500" : "text-[#333333]"
                        }`}
                      >
                        {n.message}
                      </p>

                      <div className="mt-2.5 flex flex-wrap items-center gap-3">
                        {href && (
                          <Link
                            href={href}
                            onClick={() => {
                              if (!n.isRead) markAsRead.mutate(n.id);
                            }}
                            className="text-xs font-semibold text-[#e02b20] hover:underline"
                          >
                            View details →
                          </Link>
                        )}
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => markAsRead.mutate(n.id)}
                            disabled={markAsRead.isPending}
                            className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-[#333333]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Mark as read
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
