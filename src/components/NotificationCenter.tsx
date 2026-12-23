"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlarmClockOff,
  ArrowDown,
  Bell,
  CheckCheck,
  Clock,
  ExternalLink,
  Flame,
  Minus,
  RefreshCw,
  X,
} from "lucide-react";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastProvider";
import { formatInTz } from "@/lib/timezone";
import { PRIORITY_STYLES, normalizePriority } from "@/lib/constants";

interface UpcomingReminder {
  id: string;
  title: string;
  body: string;
  actionUrl: string;
  priority?: string | null;
  scheduledAt: string;
  status: string;
  kind: string;
}

interface NotifLog {
  id: string;
  title: string;
  body: string;
  actionUrl: string;
  priority?: string | null;
  deliveryChannel: string;
  deliveryStatus: string;
  isRead: boolean;
  createdAt: string;
}

function PriorityIcon({ priority }: { priority: "High" | "Medium" | "Low" }) {
  if (priority === "High") return <Flame className="w-3 h-3" />;
  if (priority === "Low") return <ArrowDown className="w-3 h-3" />;
  return <Minus className="w-3 h-3" />;
}

export function NotificationCenter() {
  const { user, refreshTrigger, triggerRefresh } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [upcoming, setUpcoming] = useState<UpcomingReminder[]>([]);
  const [logs, setLogs] = useState<NotifLog[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [sweeping, setSweeping] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUpcoming(data.upcomingReminders || []);
      setLogs(data.logs || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // ignore transient
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/notifications", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setUpcoming(data.upcomingReminders || []);
        setLogs(data.logs || []);
        setUnreadCount(data.unreadCount || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, refreshTrigger]);

  async function handleAction(
    action: "markAllRead" | "snooze" | "dismiss" | "runSweep",
    reminderId?: string,
    snoozeMinutes?: number
  ) {
    if (action === "runSweep") setSweeping(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reminderId, snoozeMinutes }),
      });
      if (res.ok) {
        if (action === "snooze") toast(`Snoozed for ${snoozeMinutes}m`, "info");
        if (action === "dismiss") toast("Reminder dismissed", "info");
        if (action === "runSweep") {
          const d = await res.json();
          toast(
            `Checked reminders: ${d.result?.processedReminders ?? 0} dispatched`,
            "success"
          );
          triggerRefresh();
        }
        await loadNotifications();
      }
    } finally {
      setSweeping(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] transition"
        aria-label="Notifications"
      >
        <Bell className="w-5 h-5 text-[var(--text-secondary)]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-semibold flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/25 md:bg-transparent"
            onClick={() => setOpen(false)}
          />
          <div className="fixed inset-x-3 top-[calc(env(safe-area-inset-top,0px)+3.75rem)] md:absolute md:inset-x-auto md:right-0 md:top-12 z-50 md:w-96 rounded-2xl surface-card shadow-xl overflow-hidden flex flex-col max-h-[80vh]">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Reminders &amp; Alerts</h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {upcoming.length} scheduled · {user?.timezone || "Asia/Kolkata"}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleAction("runSweep")}
                  disabled={sweeping}
                  title="Check due reminders now"
                  className="p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sweeping ? "animate-spin" : ""}`} />
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => handleAction("markAllRead")}
                    title="Mark all read"
                    className="p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto divide-y divide-[var(--border-subtle)]">
              {upcoming.length > 0 && (
                <div className="p-3 space-y-2">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] px-1">
                    Upcoming Queue
                  </div>
                  {upcoming.slice(0, 5).map((r) => {
                    const prio = normalizePriority(r.priority);
                    const pStyle = PRIORITY_STYLES[prio];
                    return (
                      <div
                        key={r.id}
                        className={`rounded-xl p-2.5 bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] ${pStyle.cardBorder} space-y-2`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{r.title}</p>
                            <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-0.5">
                              {r.body}
                            </p>
                          </div>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border shrink-0 inline-flex items-center gap-0.5 ${pStyle.badge}`}
                          >
                            <PriorityIcon priority={prio} />
                            {prio}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Clock className="w-3 h-3" />
                            {formatInTz(r.scheduledAt, "MMM d, h:mm a", user?.timezone)}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleAction("snooze", r.id, 30)}
                              className="px-2 py-0.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                            >
                              +30m
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAction("snooze", r.id, 180)}
                              className="px-2 py-0.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                            >
                              +3h
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAction("dismiss", r.id)}
                              title="Dismiss reminder"
                              className="p-1 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-rose-500"
                            >
                              <AlarmClockOff className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="p-3 space-y-2">
                <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] px-1">
                  Recent Delivery Log
                </div>
                {logs.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] px-1 py-4 text-center">
                    No notifications delivered yet.
                  </p>
                ) : (
                  logs.slice(0, 8).map((l) => {
                    const prio = normalizePriority(l.priority);
                    const pStyle = PRIORITY_STYLES[prio];
                    const tintBg =
                      prio === "High"
                        ? "bg-rose-500/8 border-rose-500/30"
                        : prio === "Low"
                        ? "bg-teal-500/8 border-teal-500/25"
                        : "bg-indigo-500/8 border-indigo-500/25";
                    return (
                      <Link
                        key={l.id}
                        href={l.actionUrl || "/"}
                        onClick={() => setOpen(false)}
                        className={`block rounded-xl p-2.5 border transition hover:bg-[var(--bg-elevated)] ${
                          l.isRead ? "border-transparent" : tintBg
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium truncate">
                            {l.title}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border shrink-0 inline-flex items-center gap-0.5 ${pStyle.badge}`}
                          >
                            <PriorityIcon priority={prio} />
                            {prio}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-0.5">
                          {l.body}
                        </p>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                          <span>
                            {formatInTz(l.createdAt, "h:mm a", user?.timezone)} ·{" "}
                            {l.deliveryStatus === "delivered"
                              ? "Push delivered"
                              : l.deliveryStatus}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
