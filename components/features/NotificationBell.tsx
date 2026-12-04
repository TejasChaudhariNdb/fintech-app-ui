"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { api } from "@/lib/api";

// Matches GET /notifications in ../backend/app/routes/notifications.py
type AppNotification = {
  id: number;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  is_read: boolean;
  created_at: string | null;
};

function timeAgo(iso: string | null) {
  if (!iso) return "";
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function NotificationBell() {
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = () =>
      api
        .getNotifications()
        .then((res: { unread_count: number; items: AppNotification[] }) => {
          if (!res || !Array.isArray(res.items)) return;
          setItems(res.items);
          setUnread(res.unread_count || 0);
        })
        .catch(() => {});
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  const open = () => {
    setIsOpen(true);
    // Badge clears right away; rows keep their unread highlight until the panel closes
    if (unread > 0) {
      setUnread(0);
      api.markNotificationsRead().catch(() => {});
    }
  };

  const close = () => {
    setIsOpen(false);
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [isOpen]);

  const openItem = (n: AppNotification) => {
    close();
    if (n.link) router.push(n.link);
  };

  return (
    // Not positioned on mobile, so the panel anchors to the sticky header (full width); sm+ anchors to the bell
    <div className="sm:relative" ref={containerRef}>
      <button
        onClick={() => (isOpen ? close() : open())}
        className="relative h-9 w-9 flex items-center justify-center rounded-full text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors active:scale-95"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        title="Notifications"
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold leading-4 text-center ring-2 ring-white dark:ring-[#0b0e14]">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute inset-x-3 top-full mt-2 sm:inset-x-auto sm:right-0 sm:w-80 rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-white/95 dark:bg-[#121620]/95 shadow-xl shadow-neutral-900/10 dark:shadow-black/50 backdrop-blur-2xl z-50 ring-1 ring-black/5 dark:ring-white/5 animate-in fade-in slide-in-from-top-2 duration-150 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-100 dark:border-white/5">
            <span className="text-sm font-bold text-neutral-900 dark:text-white">Notifications</span>
            {items.length > 0 && (
              <span className="text-[11px] text-neutral-400">{items.length} recent</span>
            )}
          </div>
          {items.length === 0 ? (
            <div className="px-6 py-10 flex flex-col items-center text-center">
              <div className="h-11 w-11 rounded-full bg-neutral-100 dark:bg-white/5 flex items-center justify-center mb-3">
                <Bell size={20} className="text-neutral-400" />
              </div>
              <p className="text-sm font-semibold text-neutral-900 dark:text-white">No notifications yet</p>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                We&apos;ll let you know when there&apos;s something new.
              </p>
            </div>
          ) : (
            <ul className="max-h-[70vh] sm:max-h-[60vh] overflow-y-auto overscroll-contain divide-y divide-neutral-100 dark:divide-white/5">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => openItem(n)}
                    className={`w-full text-left px-4 py-3 flex gap-3 hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors ${
                      n.is_read ? "" : "bg-primary-500/5"
                    }`}
                  >
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.is_read ? "bg-transparent" : "bg-primary-500"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="text-sm font-semibold text-neutral-900 dark:text-white truncate flex-1">{n.title}</span>
                        <span className="shrink-0 text-[11px] text-neutral-400">{timeAgo(n.created_at)}</span>
                      </span>
                      {n.body && (
                        <span className="block text-xs text-neutral-600 dark:text-neutral-300 line-clamp-2">{n.body}</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
