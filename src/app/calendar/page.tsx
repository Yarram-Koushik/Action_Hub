"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastProvider";
import { CATEGORY_COLORS, type TaskCategory } from "@/lib/constants";
import { getTodayDateStr } from "@/lib/timezone";

interface CalendarEvent {
  id: string;
  entityId: string;
  kind: "task" | "job" | "reminder";
  title: string;
  category: TaskCategory;
  priority: string;
  status: string;
  dateStr: string;
  timeStr: string;
  isoAt: string | null;
  url?: string | null;
  description?: string | null;
  sourcePlatform?: string;
}

export default function CalendarPage() {
  const { user, refreshTrigger, triggerRefresh } = useAuth();
  const { toast } = useToast();

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [view, setView] = useState<"month" | "week" | "day">("month");
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");

  const tz = user?.timezone || "Asia/Kolkata";
  const todayStr = getTodayDateStr(tz);

  useEffect(() => {
    let active = true;
    fetch("/api/calendar", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setEvents(data.events || []);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [refreshTrigger]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const arr = map.get(ev.dateStr) || [];
      arr.push(ev);
      map.set(ev.dateStr, arr);
    }
    for (const [, arr] of map) {
      arr.sort((a, b) => a.timeStr.localeCompare(b.timeStr));
    }
    return map;
  }, [events]);

  function openEvent(ev: CalendarEvent) {
    setSelectedEvent(ev);
    setEditTitle(ev.title);
    setEditDate(ev.dateStr);
    setEditTime(ev.timeStr);
  }

  async function handleSaveEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedEvent) return;

    if (selectedEvent.kind === "task") {
      const res = await fetch(`/api/tasks/${selectedEvent.entityId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          dueDate: editDate,
          dueTime: editTime,
        }),
      });
      if (res.ok) {
        toast("Task rescheduled", "success");
        setSelectedEvent(null);
        triggerRefresh();
      }
    } else if (selectedEvent.kind === "job") {
      const res = await fetch(`/api/jobs/${selectedEvent.entityId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deadlineDate: editDate,
          deadlineTime: editTime,
        }),
      });
      if (res.ok) {
        toast("Job deadline updated", "success");
        setSelectedEvent(null);
        triggerRefresh();
      }
    }
  }

  async function handleCompleteTask(ev: CalendarEvent) {
    if (ev.kind !== "task") return;
    const res = await fetch(`/api/tasks/${ev.entityId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "complete" }),
    });
    if (res.ok) {
      toast("Task completed", "success");
      setSelectedEvent(null);
      triggerRefresh();
    }
  }

  function stepCursor(dir: -1 | 1) {
    if (view === "month") {
      setCursorDate((d) => (dir === 1 ? addMonths(d, 1) : subMonths(d, 1)));
    } else if (view === "week") {
      setCursorDate((d) => (dir === 1 ? addWeeks(d, 1) : subWeeks(d, 1)));
    } else {
      setCursorDate((d) => addDays(d, dir));
    }
  }

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursorDate), { weekStartsOn: 1 });
    const list: Date[] = [];
    let d = start;
    while (d <= end) {
      list.push(d);
      d = addDays(d, 1);
    }
    return list;
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursorDate, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [cursorDate]);

  const activeDayStr = format(cursorDate, "yyyy-MM-dd");
  const activeDayEvents = eventsByDate.get(activeDayStr) || [];

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {view === "month"
              ? format(cursorDate, "MMMM yyyy")
              : view === "week"
              ? `Week of ${format(weekDays[0], "MMM d")}`
              : format(cursorDate, "EEEE, MMMM d")}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Job deadlines, interviews, assignments, tasks, and scheduled reminders ({tz})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs">
            {(["month", "week", "day"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-lg capitalize transition ${
                  view === v
                    ? "bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepCursor(-1)}
              className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCursorDate(new Date())}
              className="px-3 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => stepCursor(1)}
              className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Category Legend */}
      <div className="flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)]">
        {Object.entries(CATEGORY_COLORS).map(([cat, style]) => (
          <span key={cat} className="inline-flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${style.dot}`} />
            {cat}
          </span>
        ))}
      </div>

      {/* Month View */}
      {view === "month" && (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-[11px] font-medium text-[var(--text-muted)] text-center">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="py-2">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthDays.map((day) => {
              const dStr = format(day, "yyyy-MM-dd");
              const dayEvents = eventsByDate.get(dStr) || [];
              const isToday = dStr === todayStr;
              const inMonth = isSameMonth(day, cursorDate);
              return (
                <div
                  key={dStr}
                  className={`min-h-[86px] md:min-h-[112px] p-1.5 md:p-2 border-b border-r border-[var(--border-subtle)] ${
                    !inMonth ? "opacity-40 bg-[var(--bg-elevated)]/20" : ""
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <button
                      type="button"
                      onClick={() => {
                        setCursorDate(day);
                        setView("day");
                      }}
                      className={`text-[11px] font-mono w-6 h-6 rounded-full flex items-center justify-center ${
                        isToday
                          ? "bg-indigo-600 text-white font-semibold"
                          : "hover:bg-[var(--bg-elevated)]"
                      }`}
                    >
                      {format(day, "d")}
                    </button>
                  </div>
                  <div className="space-y-1">
                    {dayEvents.slice(0, 3).map((ev) => {
                      const dot =
                        CATEGORY_COLORS[ev.category]?.dot || "bg-zinc-500";
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => openEvent(ev)}
                          className="w-full text-left px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] border border-transparent text-[10px] truncate flex items-center gap-1"
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} />
                          <span
                            className={`truncate ${
                              ev.status === "completed" ? "line-through opacity-60" : ""
                            }`}
                          >
                            {ev.title}
                          </span>
                        </button>
                      );
                    })}
                    {dayEvents.length > 3 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCursorDate(day);
                          setView("day");
                        }}
                        className="text-[10px] text-indigo-500 px-1"
                      >
                        +{dayEvents.length - 3} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Week View */}
      {view === "week" && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-2.5">
          {weekDays.map((day) => {
            const dStr = format(day, "yyyy-MM-dd");
            const dayEvents = eventsByDate.get(dStr) || [];
            const isToday = dStr === todayStr;
            return (
              <div
                key={dStr}
                className={`surface-card rounded-xl p-3 space-y-2 min-h-[160px] ${
                  isToday ? "border-indigo-500/60" : ""
                }`}
              >
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-1.5">
                  <span className="text-xs font-medium">{format(day, "EEE")}</span>
                  <span
                    className={`text-xs font-mono px-1.5 py-0.5 rounded ${
                      isToday ? "bg-indigo-600 text-white" : "text-[var(--text-muted)]"
                    }`}
                  >
                    {format(day, "d")}
                  </span>
                </div>
                {dayEvents.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)]">No events</p>
                ) : (
                  <div className="space-y-1.5">
                    {dayEvents.map((ev) => {
                      const dot =
                        CATEGORY_COLORS[ev.category]?.dot || "bg-zinc-500";
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => openEvent(ev)}
                          className="w-full text-left p-2 rounded-lg bg-[var(--bg-elevated)]/70 hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-0.5"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
                            <span className="text-[10px] font-mono text-[var(--text-muted)]">
                              {ev.timeStr}
                            </span>
                          </div>
                          <p className="text-xs font-medium line-clamp-2">
                            {ev.title}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Day View */}
      {view === "day" && (
        <div className="surface-card rounded-2xl p-4 space-y-3">
          {activeDayEvents.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              No deadlines, tasks, or reminders scheduled for {activeDayStr}.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {activeDayEvents.map((ev) => {
                const dot = CATEGORY_COLORS[ev.category]?.dot || "bg-zinc-500";
                return (
                  <div
                    key={ev.id}
                    onClick={() => openEvent(ev)}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--bg-elevated)]/30 px-2 rounded-lg"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="text-xs font-mono text-[var(--text-muted)] pt-0.5 w-12 shrink-0">
                        {ev.timeStr}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${dot}`} />
                          <p className="text-sm font-medium truncate">{ev.title}</p>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] mt-0.5">
                          {ev.kind.toUpperCase()} · {ev.category} · {ev.status}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-indigo-500 shrink-0">Inspect</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Event Detail & Reschedule Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl surface-card p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono uppercase text-indigo-500">
                  {selectedEvent.kind} · {selectedEvent.category}
                </span>
                <h3 className="text-base font-semibold mt-0.5">
                  {selectedEvent.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedEvent.description && (
              <p className="text-xs text-[var(--text-secondary)]">
                {selectedEvent.description}
              </p>
            )}

            {selectedEvent.kind !== "reminder" ? (
              <form onSubmit={handleSaveEvent} className="space-y-3">
                {selectedEvent.kind === "task" && (
                  <div className="space-y-1">
                    <label className="text-xs text-[var(--text-secondary)]">
                      Title
                    </label>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs text-[var(--text-secondary)]">
                      Date
                    </label>
                    <input
                      type="date"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="w-full rounded-lg px-2.5 py-2 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[var(--text-secondary)]">
                      Time ({tz})
                    </label>
                    <input
                      type="time"
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      className="w-full rounded-lg px-2.5 py-2 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2">
                  <div className="flex items-center gap-2">
                    {selectedEvent.kind === "task" &&
                      selectedEvent.status === "pending" && (
                        <button
                          type="button"
                          onClick={() => handleCompleteTask(selectedEvent)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs border border-[var(--border-subtle)] hover:text-emerald-500"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Complete
                        </button>
                      )}
                    {selectedEvent.url && (
                      <a
                        href={selectedEvent.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs border border-[var(--border-subtle)]"
                      >
                        Open Link <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-500"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  className="px-4 py-2 rounded-lg text-xs border border-[var(--border-subtle)]"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
