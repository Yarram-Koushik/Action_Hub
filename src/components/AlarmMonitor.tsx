"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlarmClock,
  ArrowDown,
  BellOff,
  Clock,
  ExternalLink,
  Flame,
  Minus,
  Volume2,
} from "lucide-react";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastProvider";
import {
  isAlarmSoundEnabled,
  startRepeatingAlarmChime,
  stopRepeatingAlarmChime,
} from "@/lib/alarm-sound";
import {
  PRIORITY_STYLES,
  normalizePriority,
  type SimplePriority,
} from "@/lib/constants";

interface ActiveAlert {
  id: string;
  reminderId?: string | null;
  priority: SimplePriority;
  title: string;
  body: string;
  actionUrl: string;
}

export function AlarmMonitor() {
  const { user, triggerRefresh } = useAuth();
  const { toast } = useToast();
  const [alert, setAlert] = useState<ActiveAlert | null>(null);
  const seenLogIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  // Listen for Service Worker push messages while app is open
  useEffect(() => {
    if (!user || typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "ACTIONHUB_PUSH_RECEIVED") {
        const p = event.data.payload || {};
        const prio = normalizePriority(p.priority);
        setAlert({
          id: p.tag || `push-${Date.now()}`,
          reminderId: p.reminderId || null,
          priority: prio,
          title: p.title || "ActionHub Alarm",
          body: p.body || "You have an active reminder.",
          actionUrl: p.url || "/",
        });
        if (isAlarmSoundEnabled()) {
          startRepeatingAlarmChime(prio);
        }
        triggerRefresh();
      }
    };

    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, [user, triggerRefresh]);

  // Also poll unread notification logs every 25s while app is open
  useEffect(() => {
    if (!user) return;
    let active = true;

    const checkLogs = async () => {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        const logs: Array<{
          id: string;
          reminderId?: string | null;
          priority?: string | null;
          title: string;
          body: string;
          actionUrl: string;
          isRead: boolean;
          createdAt: string;
        }> = data.logs || [];

        if (!initializedRef.current) {
          for (const l of logs) seenLogIdsRef.current.add(l.id);
          initializedRef.current = true;
          return;
        }

        const fresh = logs.find(
          (l) => !l.isRead && !seenLogIdsRef.current.has(l.id)
        );
        for (const l of logs) seenLogIdsRef.current.add(l.id);

        if (fresh) {
          const prio = normalizePriority(fresh.priority);
          setAlert({
            id: fresh.id,
            reminderId: fresh.reminderId,
            priority: prio,
            title: fresh.title,
            body: fresh.body,
            actionUrl: fresh.actionUrl || "/",
          });
          if (isAlarmSoundEnabled()) {
            startRepeatingAlarmChime(prio);
          }
          triggerRefresh();
        }
      } catch {
        // ignore transient network issues
      }
    };

    checkLogs();
    const timer = window.setInterval(checkLogs, 25_000);
    return () => {
      active = false;
      window.clearInterval(timer);
      stopRepeatingAlarmChime();
    };
  }, [user, triggerRefresh]);

  if (!alert) return null;

  const pStyle = PRIORITY_STYLES[alert.priority];

  async function handleAcknowledge() {
    stopRepeatingAlarmChime();
    setAlert(null);
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "markAllRead" }),
    }).catch(() => {});
    triggerRefresh();
  }

  async function handleSnooze(minutes: number) {
    stopRepeatingAlarmChime();
    const reminderId = alert?.reminderId;
    setAlert(null);
    if (reminderId) {
      await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "snooze",
          reminderId,
          snoozeMinutes: minutes,
        }),
      }).catch(() => {});
    }
    toast(`Alarm snoozed for ${minutes} minutes`, "info");
    triggerRefresh();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div
        className={`w-full max-w-md rounded-3xl surface-card border-2 ${pStyle.alarmBorder} shadow-2xl p-5 space-y-4 animate-in fade-in zoom-in-95`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-11 h-11 rounded-2xl ${pStyle.alarmBg} text-white flex items-center justify-center shrink-0 animate-pulse`}
          >
            {alert.priority === "High" ? (
              <Flame className="w-5 h-5" />
            ) : alert.priority === "Low" ? (
              <ArrowDown className="w-5 h-5" />
            ) : (
              <AlarmClock className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-semibold ${pStyle.alarmText}`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                {alert.priority === "High"
                  ? "High Priority Alarm"
                  : alert.priority === "Low"
                  ? "Low Priority Reminder"
                  : "Active Reminder Alarm"}
              </span>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${pStyle.badge}`}
              >
                {alert.priority === "High" && <Flame className="w-2.5 h-2.5" />}
                {alert.priority === "Medium" && <Minus className="w-2.5 h-2.5" />}
                {alert.priority === "Low" && <ArrowDown className="w-2.5 h-2.5" />}
                {alert.priority}
              </span>
            </div>
            <h3 className="text-base font-semibold mt-1">{alert.title}</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
              {alert.body}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {alert.reminderId && (
            <>
              <button
                type="button"
                onClick={() => handleSnooze(15)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
              >
                <Clock className="w-3.5 h-3.5" />
                Snooze 15m
              </button>
              <button
                type="button"
                onClick={() => handleSnooze(60)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
              >
                Snooze 1h
              </button>
            </>
          )}
          <Link
            href={alert.actionUrl || "/"}
            onClick={handleAcknowledge}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
          >
            Open
            <ExternalLink className="w-3 h-3" />
          </Link>
          <button
            type="button"
            onClick={handleAcknowledge}
            className={`ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white ${pStyle.alarmBg}`}
          >
            <BellOff className="w-3.5 h-3.5" />
            Stop Alarm
          </button>
        </div>
      </div>
    </div>
  );
}
