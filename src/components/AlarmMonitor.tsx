"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlarmClock, BellOff, Clock, ExternalLink, Volume2 } from "lucide-react";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastProvider";
import {
  isAlarmSoundEnabled,
  startRepeatingAlarmChime,
  stopRepeatingAlarmChime,
} from "@/lib/alarm-sound";

interface ActiveAlert {
  id: string;
  reminderId?: string | null;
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
        setAlert({
          id: p.tag || `push-${Date.now()}`,
          reminderId: p.reminderId || null,
          title: p.title || "ActionHub Alarm",
          body: p.body || "You have an active reminder.",
          actionUrl: p.url || "/",
        });
        if (isAlarmSoundEnabled()) {
          startRepeatingAlarmChime();
        }
        triggerRefresh();
      }
    };

    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, [user, triggerRefresh]);

  // Also poll unread notification logs every 25s while app is open (desktop / open PWA)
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
          setAlert({
            id: fresh.id,
            reminderId: fresh.reminderId,
            title: fresh.title,
            body: fresh.body,
            actionUrl: fresh.actionUrl || "/",
          });
          if (isAlarmSoundEnabled()) {
            startRepeatingAlarmChime();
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl surface-card border-indigo-500/50 shadow-2xl p-5 space-y-4 animate-in fade-in zoom-in-95">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 animate-pulse">
            <AlarmClock className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-indigo-500">
              <Volume2 className="w-3.5 h-3.5" />
              Active Reminder Alarm
            </div>
            <h3 className="text-base font-semibold mt-0.5">{alert.title}</h3>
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
            className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white"
          >
            <BellOff className="w-3.5 h-3.5" />
            Stop Alarm
          </button>
        </div>
      </div>
    </div>
  );
}
