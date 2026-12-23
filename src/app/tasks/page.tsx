"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowDown,
  CalendarDays,
  Check,
  Clock,
  ExternalLink,
  Flame,
  Minus,
  Plus,
  Repeat,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastProvider";
import {
  FREQUENCY_OPTIONS,
  PRIORITY_STYLES,
  RECURRENCE_DROPDOWN_OPTIONS,
  RECURRENCE_OPTIONS,
  SIMPLE_PRIORITIES,
  formatFrequencyLabel,
  formatRecurrenceLabel,
  normalizePriority,
  type RecurrenceConfig,
  type SimplePriority,
  type TaskCategory,
  type TaskPriority,
} from "@/lib/constants";
import {
  formatDeadlineLabel,
  utcToZonedDateStr,
  utcToZonedTimeStr,
} from "@/lib/timezone";

type RecurrenceOption = (typeof RECURRENCE_OPTIONS)[number];

interface TaskItem {
  id: string;
  title: string;
  category: TaskCategory;
  priority: TaskPriority;
  dueDate: string | null;
  dueTime: string | null;
  dueAt: string | null;
  reminderFrequencyMinutes: number;
  recurrence: RecurrenceOption;
  recurrenceConfig?: RecurrenceConfig;
  status: "pending" | "completed";
  notes: string | null;
  url: string | null;
}

function PriorityBadge({ priority }: { priority: SimplePriority }) {
  const s = PRIORITY_STYLES[priority];
  return (
    <span
      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 shrink-0 ${s.badge}`}
    >
      {priority === "High" && <Flame className="w-3 h-3" />}
      {priority === "Medium" && <Minus className="w-3 h-3" />}
      {priority === "Low" && <ArrowDown className="w-3 h-3" />}
      {priority}
    </span>
  );
}

export default function TasksPage() {
  const { user, refreshTrigger, triggerRefresh } = useAuth();
  const { toast } = useToast();

  const [tasksList, setTasksList] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"pending" | "everyday" | "completed">("pending");
  const [search, setSearch] = useState("");

  // Edit Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<SimplePriority>("Medium");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("18:00");
  const [frequencyPreset, setFrequencyPreset] = useState<number | "custom">(0);
  const [customMinutes, setCustomMinutes] = useState("20");
  const [recurrence, setRecurrence] = useState<RecurrenceOption>("none");
  const [consecutiveDays, setConsecutiveDays] = useState("5");
  const [customDateInput, setCustomDateInput] = useState("");
  const [customDates, setCustomDates] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const tz = user?.timezone || "Asia/Kolkata";
  const todayStr = utcToZonedDateStr(new Date().toISOString(), tz);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    params.set("status", tab);
    if (tab === "pending") {
      params.set("scope", "today");
    }
    if (search.trim()) params.set("search", search.trim());

    fetch(`/api/tasks?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setTasksList(data.tasks || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [tab, search, refreshTrigger]);

  function openNewActionModal() {
    window.dispatchEvent(new CustomEvent("actionhub:open-capture"));
  }

  function openEditTaskDrawer(t: TaskItem) {
    setEditingTask(t);
    setTitle(t.title);
    setPriority(normalizePriority(t.priority));
    const resolvedDate = t.dueDate || (t.dueAt ? utcToZonedDateStr(t.dueAt, tz) : "");
    setDueDate(resolvedDate);
    setDueTime(t.dueTime || (t.dueAt ? utcToZonedTimeStr(t.dueAt, tz) : "18:00"));
    const freq = t.reminderFrequencyMinutes || 0;
    if (FREQUENCY_OPTIONS.some((f) => f.minutes === freq)) {
      setFrequencyPreset(freq);
    } else {
      setFrequencyPreset("custom");
      setCustomMinutes(String(freq));
    }
    setRecurrence(t.recurrence || "none");
    setConsecutiveDays(
      String(
        t.recurrenceConfig?.remainingDays ??
          t.recurrenceConfig?.consecutiveDays ??
          5
      )
    );
    setCustomDateInput(resolvedDate || todayStr);
    setCustomDates(
      Array.isArray(t.recurrenceConfig?.customDates)
        ? t.recurrenceConfig.customDates
        : []
    );
    setNotes(t.notes || "");
    setDrawerOpen(true);
  }

  function handleAddDrawerCustomDate() {
    if (!customDateInput) return;
    setCustomDates((prev) =>
      prev.includes(customDateInput) ? prev : [...prev, customDateInput].sort()
    );
  }

  function handleRemoveDrawerCustomDate(d: string) {
    setCustomDates((prev) => prev.filter((item) => item !== d));
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTask) return;
    setSaving(true);
    try {
      const freqMinutes =
        frequencyPreset === "custom"
          ? Math.max(1, Math.min(1440, Number.parseInt(customMinutes || "30", 10) || 30))
          : frequencyPreset;

      let effectiveDueDate = dueDate || null;
      let recurrenceConfig: RecurrenceConfig = {};

      if (recurrence === "consecutive_days") {
        const daysCount = Math.max(
          2,
          Math.min(365, Number.parseInt(consecutiveDays || "5", 10) || 5)
        );
        recurrenceConfig = { consecutiveDays: daysCount };
      } else if (recurrence === "custom_dates") {
        const mergedDates =
          customDates.length > 0
            ? [...customDates].sort()
            : dueDate
            ? [dueDate]
            : [];
        if (mergedDates.length > 0) {
          effectiveDueDate = mergedDates[0];
        }
        recurrenceConfig = { customDates: mergedDates };
      }

      const res = await fetch(`/api/tasks/${editingTask.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          priority,
          dueDate: effectiveDueDate,
          dueTime: effectiveDueDate ? dueTime || "18:00" : null,
          reminderFrequencyMinutes: freqMinutes,
          reminderOffsets: effectiveDueDate ? [{ kind: "at_time" }] : [],
          recurrence,
          recurrenceConfig,
          notes: notes.trim() || null,
        }),
      });

      if (!res.ok) {
        toast("Could not save task", "error");
        return;
      }

      toast("Task updated!", "success");
      setDrawerOpen(false);
      triggerRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleComplete(task: TaskItem) {
    const action = task.status === "pending" ? "complete" : "reopen";
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      if (action === "complete" && task.recurrence && task.recurrence !== "none") {
        toast("Done for today! Scheduled next occurrence in Everyday.", "success");
      } else {
        toast(action === "complete" ? "Completed!" : "Moved to To Do", "success");
      }
      triggerRefresh();
    }
  }

  async function handleDeleteTask(taskId: string) {
    const res = await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
    if (res.ok) {
      toast("Task deleted", "info");
      setDrawerOpen(false);
      triggerRefresh();
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tasks</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Tap circle to mark completed and stop reminders
          </p>
        </div>
        <button
          type="button"
          onClick={openNewActionModal}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition"
        >
          <Plus className="w-4 h-4" />
          Add Task
        </button>
      </div>

      {/* Simple To Do / Everyday / Done Tabs + Search */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium sm:w-72 shrink-0">
          <button
            type="button"
            onClick={() => setTab("pending")}
            className={`py-2 rounded-xl transition ${
              tab === "pending"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-[var(--text-secondary)]"
            }`}
          >
            To Do
          </button>
          <button
            type="button"
            onClick={() => setTab("everyday")}
            className={`py-2 rounded-xl transition ${
              tab === "everyday"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Everyday
          </button>
          <button
            type="button"
            onClick={() => setTab("completed")}
            className={`py-2 rounded-xl transition ${
              tab === "completed"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Done
          </button>
        </div>

        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="w-full rounded-2xl pl-10 pr-3 py-2 text-sm bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          />
        </div>
      </div>

      {/* Priority-Highlighted Task List */}
      {loading ? (
        <div className="h-44 rounded-3xl surface-card animate-pulse" />
      ) : tasksList.length === 0 ? (
        <div className="surface-card rounded-3xl p-10 text-center space-y-2">
          <p className="text-sm font-medium">
            {tab === "pending"
              ? "No tasks waiting for today"
              : tab === "everyday"
              ? "No recurring tasks scheduled yet"
              : "No completed tasks yet"}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {tab === "everyday"
              ? "Pick Daily, Alternate Days, or Custom Dates in New Action."
              : "Create a task from Today or tap Add Task above."}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {tasksList.map((task) => {
            const isOverdue =
              task.status === "pending" &&
              task.dueAt &&
              new Date(task.dueAt) < new Date();
            const isScheduledFuture =
              tab === "everyday" &&
              Boolean(task.dueDate && task.dueDate > todayStr);
            const freqLabel = formatFrequencyLabel(task.reminderFrequencyMinutes);
            const recurrenceLabel = formatRecurrenceLabel(
              task.recurrence,
              task.recurrenceConfig
            );
            const prio = normalizePriority(task.priority);
            const pStyle = PRIORITY_STYLES[prio];

            return (
              <div
                key={task.id}
                className={`surface-card rounded-3xl p-4 flex items-center justify-between gap-3 ${
                  task.status === "pending" ? pStyle.cardBorder : ""
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  {isScheduledFuture ? (
                    <div
                      className="w-7 h-7 rounded-full border-2 border-emerald-500/60 bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0"
                      title="Done for today · Scheduled for next day"
                    >
                      <Check className="w-4 h-4" />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleComplete(task)}
                      className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                        task.status === "completed"
                          ? "bg-emerald-600 border-emerald-600 text-white"
                          : prio === "High"
                          ? "border-rose-500/70 hover:bg-rose-500/10"
                          : prio === "Low"
                          ? "border-teal-500/70 hover:bg-teal-500/10"
                          : "border-indigo-500/70 hover:bg-indigo-500/10"
                      }`}
                      aria-label={
                        task.status === "pending" ? "Mark complete" : "Reopen"
                      }
                    >
                      {task.status === "completed" && <Check className="w-4 h-4" />}
                    </button>
                  )}

                  <div
                    onClick={() => openEditTaskDrawer(task)}
                    className="min-w-0 flex-1 cursor-pointer space-y-1"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p
                        className={`text-sm font-medium truncate ${
                          task.status === "completed"
                            ? "line-through text-[var(--text-muted)]"
                            : ""
                        }`}
                      >
                        {task.title}
                      </p>
                      <PriorityBadge priority={prio} />
                      {recurrenceLabel && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-500 border border-amber-500/25">
                          <CalendarDays className="w-2.5 h-2.5" />
                          {recurrenceLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {task.dueAt && (
                        <span
                          className={`inline-flex items-center gap-1 ${
                            isOverdue
                              ? "text-rose-500 font-medium"
                              : isScheduledFuture
                              ? "text-emerald-500 font-medium"
                              : "text-[var(--text-muted)]"
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          {isOverdue
                            ? "Overdue · "
                            : isScheduledFuture
                            ? "Done today · Next: "
                            : ""}
                          {formatDeadlineLabel(task.dueAt, tz)}
                        </span>
                      )}
                      {freqLabel && task.status === "pending" && (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 font-medium">
                          <Repeat className="w-2.5 h-2.5" />
                          {freqLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {task.url && (
                  <a
                    href={task.url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] shrink-0"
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

      {/* Clean Edit Drawer */}
      {drawerOpen && editingTask && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] h-full flex flex-col shadow-2xl pt-safe">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-base font-semibold">Edit Task</h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDeleteTask(editingTask.id)}
                  className="p-2 rounded-xl text-[var(--text-muted)] hover:text-rose-500"
                  aria-label="Delete task"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSaveTask}
              className="flex-1 overflow-y-auto p-5 space-y-4 pb-safe"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Task
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-2xl px-4 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full min-w-0 appearance-none rounded-2xl px-3 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Time
                  </label>
                  <input
                    type="time"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="w-full min-w-0 appearance-none rounded-2xl px-3 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
              </div>

              {/* Priority Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Priority
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {SIMPLE_PRIORITIES.map((p) => {
                    const selected = priority === p;
                    const activeStyle =
                      p === "High"
                        ? "bg-rose-600 text-white border-rose-600"
                        : p === "Medium"
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-teal-600 text-white border-teal-600";
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={`py-2.5 rounded-2xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition ${
                          selected
                            ? activeStyle
                            : "bg-[var(--bg-app)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {p === "High" && <Flame className="w-3.5 h-3.5" />}
                        {p === "Medium" && <Minus className="w-3.5 h-3.5" />}
                        {p === "Low" && <ArrowDown className="w-3.5 h-3.5" />}
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Repeat Notification Frequency
                </label>
                <select
                  aria-label="Repeat Notification Frequency"
                  value={frequencyPreset}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFrequencyPreset(v === "custom" ? "custom" : Number(v));
                  }}
                  className="w-full rounded-2xl px-3.5 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                >
                  {FREQUENCY_OPTIONS.map((opt) => (
                    <option key={opt.minutes} value={opt.minutes}>
                      {opt.label}
                    </option>
                  ))}
                  <option value="custom">Custom (minutes)...</option>
                </select>
                {frequencyPreset === "custom" && (
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    placeholder="Custom minutes"
                    className="w-full rounded-2xl px-3.5 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] mt-1"
                  />
                )}
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Repeat Days / Schedule
                </label>
                <select
                  aria-label="Repeat Days Schedule"
                  value={recurrence}
                  onChange={(e) => {
                    const next = e.target.value as RecurrenceOption;
                    setRecurrence(next);
                    if (
                      next === "custom_dates" &&
                      customDates.length === 0 &&
                      dueDate
                    ) {
                      setCustomDates([dueDate]);
                    }
                  }}
                  className="w-full rounded-2xl px-3.5 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                >
                  {RECURRENCE_DROPDOWN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                {recurrence === "consecutive_days" && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <input
                      type="number"
                      min={2}
                      max={365}
                      value={consecutiveDays}
                      onChange={(e) => setConsecutiveDays(e.target.value)}
                      className="w-28 rounded-2xl px-3.5 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                    />
                    <span className="text-xs text-[var(--text-muted)]">
                      consecutive days remaining
                    </span>
                  </div>
                )}

                {recurrence === "custom_dates" && (
                  <div className="space-y-2 pt-0.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={customDateInput}
                        onChange={(e) => setCustomDateInput(e.target.value)}
                        className="flex-1 min-w-0 appearance-none rounded-2xl px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                      />
                      <button
                        type="button"
                        onClick={handleAddDrawerCustomDate}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-2xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>
                    {customDates.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {customDates.map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => handleRemoveDrawerCustomDate(d)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-indigo-500/15 text-indigo-400 border border-indigo-500/25 hover:bg-rose-500/15 hover:text-rose-400 transition"
                          >
                            {d}
                            <X className="w-3 h-3" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-2xl px-3.5 py-2.5 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3.5 rounded-2xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
