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
  ArrowDown,
  Briefcase,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Flame,
  Minus,
  Plus,
  Repeat,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastProvider";
import {
  PRIORITY_STYLES,
  formatFrequencyLabel,
  normalizePriority,
} from "@/lib/constants";
import { getTodayDateStr } from "@/lib/timezone";

interface CalendarEvent {
  id: string;
  entityId: string;
  kind: "task" | "job" | "reminder";
  title: string;
  category: string;
  priority: string;
  status: string;
  dateStr: string;
  timeStr: string;
  isoAt: string | null;
  url?: string | null;
  description?: string | null;
  sourcePlatform?: string;
  reminderFrequencyMinutes?: number;
}

export default function CalendarPage() {
  const { user, refreshTrigger, triggerRefresh } = useAuth();
  const { toast } = useToast();

  const tz = user?.timezone || "Asia/Kolkata";
  const todayStr = getTodayDateStr(tz);

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [view, setView] = useState<"month" | "week" | "day">("month");
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);

  // Edit event modal
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");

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
      // Avoid cluttering the agenda with duplicate reminder entries when the parent task/job is already shown
      if (ev.kind === "reminder") continue;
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
          dueDate: editDate,
          dueTime: editTime,
          reminderOffsets: [{ kind: "at_time" }],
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
          remindDate: editDate,
          remindTime: editTime,
          reminderOffsets: [{ kind: "at_time" }],
        }),
      });
      if (res.ok) {
        toast("Job reminder updated", "success");
        setSelectedEvent(null);
        triggerRefresh();
      }
    }
  }

  async function handleCompleteTask(ev: CalendarEvent) {
    const res = await fetch(`/api/tasks/${ev.entityId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "complete" }),
    });
    if (res.ok) {
      toast("Task completed!", "success");
      setSelectedEvent(null);
      triggerRefresh();
    }
  }

  async function handleMarkJobApplied(ev: CalendarEvent) {
    const res = await fetch(`/api/jobs/${ev.entityId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "Applied" }),
    });
    if (res.ok) {
      toast("Marked Applied!", "success");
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
      const next = addDays(cursorDate, dir);
      setCursorDate(next);
      setSelectedDateStr(format(next, "yyyy-MM-dd"));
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

  const agendaDateStr =
    view === "day" ? format(cursorDate, "yyyy-MM-dd") : selectedDateStr;
  const selectedDayEvents = eventsByDate.get(agendaDateStr) || [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {view === "month"
              ? format(cursorDate, "MMMM yyyy")
              : view === "week"
              ? `Week of ${format(weekDays[0], "MMM d")}`
              : format(cursorDate, "EEEE, MMM d")}
          </h1>
          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)] mt-0.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-500" /> Jobs
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Tasks
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2">
          <div className="grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium">
            {(["month", "week", "day"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-xl capitalize transition ${
                  view === v
                    ? "bg-indigo-600 text-white"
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
              className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              aria-label="Previous"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCursorDate(now);
                setSelectedDateStr(todayStr);
              }}
              className="px-3 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => stepCursor(1)}
              className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              aria-label="Next"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Beautified Month Grid with Crisp Colored Dots */}
      {view === "month" && (
        <div className="surface-card rounded-3xl p-3 md:p-4">
          <div className="grid grid-cols-7 text-[11px] font-medium text-[var(--text-muted)] text-center pb-2">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <div key={i} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {monthDays.map((day) => {
              const dStr = format(day, "yyyy-MM-dd");
              const dayEvents = eventsByDate.get(dStr) || [];
              const isToday = dStr === todayStr;
              const isSelected = dStr === selectedDateStr;
              const inMonth = isSameMonth(day, cursorDate);
              const hasJobs = dayEvents.some((e) => e.kind === "job");
              const hasTasks = dayEvents.some(
                (e) => e.kind === "task" && e.status !== "completed"
              );
              const allDone =
                dayEvents.length > 0 &&
                dayEvents.every((e) => e.status === "completed" || e.status === "Applied");

              return (
                <button
                  key={dStr}
                  type="button"
                  onClick={() => setSelectedDateStr(dStr)}
                  className={`h-12 md:h-14 rounded-2xl flex flex-col items-center justify-center gap-1 transition relative ${
                    !inMonth ? "opacity-35" : ""
                  } ${
                    isSelected
                      ? "bg-indigo-600 text-white shadow-sm"
                      : isToday
                      ? "bg-indigo-500/12 text-indigo-500 font-semibold"
                      : "hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  <span className="text-sm font-mono">{format(day, "d")}</span>
                  <div className="flex items-center gap-1 h-1.5">
                    {hasJobs && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? "bg-white" : "bg-indigo-500"
                        }`}
                      />
                    )}
                    {hasTasks && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? "bg-emerald-200" : "bg-emerald-500"
                        }`}
                      />
                    )}
                    {!hasJobs && !hasTasks && allDone && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? "bg-white/60" : "bg-zinc-400"
                        }`}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Beautified Week Strip */}
      {view === "week" && (
        <div className="grid grid-cols-7 gap-1.5">
          {weekDays.map((day) => {
            const dStr = format(day, "yyyy-MM-dd");
            const count = (eventsByDate.get(dStr) || []).length;
            const isToday = dStr === todayStr;
            const isSelected = dStr === selectedDateStr;
            return (
              <button
                key={dStr}
                type="button"
                onClick={() => setSelectedDateStr(dStr)}
                className={`surface-card rounded-2xl py-3 px-1 flex flex-col items-center gap-1 transition ${
                  isSelected
                    ? "!bg-indigo-600 !border-indigo-600 text-white"
                    : isToday
                    ? "border-indigo-500/60"
                    : ""
                }`}
              >
                <span className="text-[11px] opacity-75">
                  {format(day, "EEE")}
                </span>
                <span className="text-base font-semibold font-mono">
                  {format(day, "d")}
                </span>
                <span className="text-[10px] opacity-75">
                  {count > 0 ? `${count} item${count > 1 ? "s" : ""}` : "·"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Day Agenda Card */}
      <section className="surface-card rounded-3xl p-4 md:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-5 h-5 text-indigo-500" />
            <h2 className="text-base font-semibold">
              {agendaDateStr === todayStr
                ? "Today's Schedule"
                : format(new Date(`${agendaDateStr}T12:00:00`), "EEE, MMM d")}
            </h2>
          </div>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new CustomEvent("actionhub:open-capture"))
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-500"
          >
            <Plus className="w-4 h-4" />
            Add Action
          </button>
        </div>

        {selectedDayEvents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
            Nothing scheduled for this day.
          </div>
        ) : (
          <div className="space-y-2.5">
            {selectedDayEvents.map((ev) => {
              const isJob = ev.kind === "job";
              const isDone =
                ev.status === "completed" || ev.status === "Applied";
              const freqLabel = formatFrequencyLabel(ev.reminderFrequencyMinutes);
              const prio = normalizePriority(ev.priority);
              const pStyle = PRIORITY_STYLES[prio];

              return (
                <div
                  key={ev.id}
                  onClick={() => openEvent(ev)}
                  className={`rounded-2xl p-3.5 bg-[var(--bg-elevated)]/55 border border-[var(--border-subtle)] ${pStyle.cardBorder} hover:border-[var(--border-strong)] cursor-pointer flex items-center justify-between gap-3 transition`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        isJob
                          ? "bg-indigo-500/12 text-indigo-500"
                          : "bg-emerald-500/12 text-emerald-500"
                      }`}
                    >
                      {isJob ? (
                        <Briefcase className="w-5 h-5" />
                      ) : (
                        <CheckSquare className="w-5 h-5" />
                      )}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p
                          className={`text-sm font-semibold truncate ${
                            isDone ? "line-through text-[var(--text-muted)]" : ""
                          }`}
                        >
                          {ev.title}
                        </p>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border inline-flex items-center gap-0.5 shrink-0 ${pStyle.badge}`}
                        >
                          {prio === "High" && <Flame className="w-2.5 h-2.5" />}
                          {prio === "Medium" && <Minus className="w-2.5 h-2.5" />}
                          {prio === "Low" && <ArrowDown className="w-2.5 h-2.5" />}
                          {prio}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] mt-0.5">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3" />
                          {ev.timeStr}
                        </span>
                        {freqLabel && !isDone && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-indigo-500">
                            <Repeat className="w-2.5 h-2.5" />
                            {freqLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {ev.url && (
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] shrink-0"
                      aria-label="Open link"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Clean Reschedule / Complete Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-3xl surface-card p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-medium uppercase text-indigo-500">
                  {selectedEvent.kind === "job" ? "Job Reminder" : "Task"}
                </span>
                <h3 className="text-base font-semibold mt-0.5">
                  {selectedEvent.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="p-1.5 rounded-xl text-[var(--text-muted)]"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="rounded-2xl px-3 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
                <input
                  type="time"
                  value={editTime}
                  onChange={(e) => setEditTime(e.target.value)}
                  className="rounded-2xl px-3 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                {selectedEvent.kind === "task" &&
                  selectedEvent.status === "pending" && (
                    <button
                      type="button"
                      onClick={() => handleCompleteTask(selectedEvent)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl text-xs font-semibold border border-emerald-500/30 text-emerald-500 bg-emerald-500/10"
                    >
                      <Check className="w-4 h-4" />
                      Done
                    </button>
                  )}
                {selectedEvent.kind === "job" &&
                  selectedEvent.status !== "Applied" && (
                    <button
                      type="button"
                      onClick={() => handleMarkJobApplied(selectedEvent)}
                      className="flex-1 py-2.5 rounded-2xl text-xs font-semibold border border-indigo-500/30 text-indigo-500 bg-indigo-500/10"
                    >
                      Mark Applied
                    </button>
                  )}
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-2xl text-xs font-semibold bg-indigo-600 text-white"
                >
                  Update Time
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
