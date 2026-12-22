"use client";

import React, { useEffect, useState } from "react";
import {
  Briefcase,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  Plus,
  Repeat,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastProvider";
import {
  CATEGORY_COLORS,
  PRIORITY_COLORS,
  RECURRENCE_OPTIONS,
  REMINDER_PRESETS,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  type RecurrenceOption,
  type ReminderConfig,
  type TaskCategory,
  type TaskPriority,
} from "@/lib/constants";
import {
  formatDeadlineLabel,
  getTodayDateStr,
  utcToZonedDateStr,
  utcToZonedTimeStr,
} from "@/lib/timezone";
import { addDays, format } from "date-fns";

interface LinkedJobSummary {
  id: string;
  companyName: string;
  jobRole: string;
  jobUrl: string;
  status: string;
}

interface TaskItem {
  id: string;
  title: string;
  description: string | null;
  category: TaskCategory;
  priority: TaskPriority;
  dueDate: string | null;
  dueTime: string | null;
  dueAt: string | null;
  reminderOffsets: ReminderConfig[];
  recurrence: RecurrenceOption;
  status: "pending" | "completed";
  completedAt: string | null;
  notes: string | null;
  url: string | null;
  linkedJobId: string | null;
  linkedJob: LinkedJobSummary | null;
  isFocus: boolean;
}

export default function TasksPage() {
  const { user, refreshTrigger, triggerRefresh } = useAuth();
  const { toast } = useToast();

  const [tasksList, setTasksList] = useState<TaskItem[]>([]);
  const [jobsOptions, setJobsOptions] = useState<LinkedJobSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<"pending" | "completed">("pending");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [deadlineFilter, setDeadlineFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Reschedule popover state
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<TaskCategory>("Personal");
  const [priority, setPriority] = useState<TaskPriority>("Medium");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("18:00");
  const [recurrence, setRecurrence] = useState<RecurrenceOption>("none");
  const [reminderOffsets, setReminderOffsets] = useState<ReminderConfig[]>([
    { kind: "at_time" },
  ]);
  const [customReminderDateTime, setCustomReminderDateTime] = useState("");
  const [notes, setNotes] = useState("");
  const [url, setUrl] = useState("");
  const [linkedJobId, setLinkedJobId] = useState("");
  const [isFocus, setIsFocus] = useState(false);
  const [saving, setSaving] = useState(false);

  const tz = user?.timezone || "Asia/Kolkata";

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    params.set("status", tab);
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (priorityFilter !== "all") params.set("priority", priorityFilter);
    if (deadlineFilter !== "all") params.set("deadline", deadlineFilter);
    if (search.trim()) params.set("search", search.trim());

    Promise.all([
      fetch(`/api/tasks?${params.toString()}`, { cache: "no-store" }),
      fetch("/api/jobs", { cache: "no-store" }),
    ])
      .then(async ([tRes, jRes]) => {
        if (!active) return;
        if (tRes.ok) {
          const tData = await tRes.json();
          setTasksList(tData.tasks || []);
        }
        if (jRes.ok) {
          const jData = await jRes.json();
          setJobsOptions(jData.jobs || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [tab, categoryFilter, priorityFilter, deadlineFilter, search, refreshTrigger]);

  function openNewTaskDrawer() {
    setEditingTask(null);
    setTitle("");
    setDescription("");
    setCategory("Personal");
    setPriority("Medium");
    setDueDate(getTodayDateStr(tz));
    setDueTime("18:00");
    setRecurrence("none");
    setReminderOffsets([{ kind: "at_time" }, { kind: "30m_before" }]);
    setCustomReminderDateTime("");
    setNotes("");
    setUrl("");
    setLinkedJobId("");
    setIsFocus(false);
    setDrawerOpen(true);
  }

  function openEditTaskDrawer(t: TaskItem) {
    setEditingTask(t);
    setTitle(t.title);
    setDescription(t.description || "");
    setCategory(t.category);
    setPriority(t.priority);
    setDueDate(t.dueDate || (t.dueAt ? utcToZonedDateStr(t.dueAt, tz) : ""));
    setDueTime(t.dueTime || (t.dueAt ? utcToZonedTimeStr(t.dueAt, tz) : "18:00"));
    setRecurrence(t.recurrence || "none");
    const offsets = Array.isArray(t.reminderOffsets) ? t.reminderOffsets : [];
    setReminderOffsets(offsets);
    const custom = offsets.find((o) => o.kind === "custom");
    setCustomReminderDateTime(
      custom?.customIso ? custom.customIso.slice(0, 16) : ""
    );
    setNotes(t.notes || "");
    setUrl(t.url || "");
    setLinkedJobId(t.linkedJobId || "");
    setIsFocus(t.isFocus);
    setDrawerOpen(true);
  }

  function togglePresetReminder(kind: Exclude<ReminderConfig["kind"], "custom">) {
    setReminderOffsets((prev) =>
      prev.some((r) => r.kind === kind)
        ? prev.filter((r) => r.kind !== kind)
        : [...prev, { kind }]
    );
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const finalOffsets = reminderOffsets.filter((r) => r.kind !== "custom");
      if (customReminderDateTime) {
        const dt = new Date(customReminderDateTime);
        if (!Number.isNaN(dt.getTime())) {
          finalOffsets.push({ kind: "custom", customIso: dt.toISOString() });
        }
      }

      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        category,
        priority,
        dueDate: dueDate || null,
        dueTime: dueDate ? dueTime || "18:00" : null,
        recurrence,
        reminderOffsets: finalOffsets,
        notes: notes.trim() || null,
        url: url.trim() || null,
        linkedJobId: linkedJobId || null,
        isFocus,
      };

      const res = await fetch(
        editingTask ? `/api/tasks/${editingTask.id}` : "/api/tasks",
        {
          method: editingTask ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast(data.error || "Failed to save task", "error");
        return;
      }

      toast(
        editingTask ? "Task updated & reminders synced" : "Task created with reminders",
        "success"
      );
      setDrawerOpen(false);
      triggerRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleTaskAction(
    id: string,
    action: "complete" | "reopen" | "duplicate"
  ) {
    const res = await fetch(`/api/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      const data = await res.json();
      if (action === "complete") {
        toast(
          data.nextRecurringTask
            ? "Completed! Next recurring task scheduled."
            : "Task marked completed",
          "success"
        );
      } else if (action === "reopen") {
        toast("Task moved back to Pending", "info");
      } else {
        toast("Task duplicated", "success");
      }
      triggerRefresh();
    }
  }

  async function handleToggleFocus(task: TaskItem) {
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFocus: !task.isFocus }),
    });
    if (res.ok) {
      toast(
        !task.isFocus ? "Pinned to Today's Focus" : "Removed from Today's Focus",
        "info"
      );
      triggerRefresh();
    }
  }

  async function handleQuickReschedule(taskId: string, daysOffset: number, time: string) {
    const targetDate = format(addDays(new Date(), daysOffset), "yyyy-MM-dd");
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reschedule",
        dueDate: targetDate,
        dueTime: time,
      }),
    });
    if (res.ok) {
      toast(`Rescheduled to ${targetDate} at ${time} IST`, "success");
      setRescheduleId(null);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Smart To-Do List</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Categorized tasks with multi-offset push reminders, recurrence, and overdue rescheduling.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewTaskDrawer}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white transition"
        >
          <Plus className="w-4 h-4" />
          New Task
        </button>
      </div>

      {/* Pending / Completed Tabs & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium w-full sm:w-64">
          <button
            type="button"
            onClick={() => setTab("pending")}
            className={`py-1.5 rounded-lg transition ${
              tab === "pending"
                ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Pending
          </button>
          <button
            type="button"
            onClick={() => setTab("completed")}
            className={`py-1.5 rounded-lg transition ${
              tab === "completed"
                ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Completed
          </button>
        </div>

        <div className="grid grid-cols-2 sm:flex flex-wrap gap-2">
          <div className="relative col-span-2 sm:w-52">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="w-full rounded-xl pl-8 pr-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl px-2.5 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            <option value="all">All Categories</option>
            {TASK_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-xl px-2.5 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            <option value="all">All Priorities</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          {tab === "pending" && (
            <select
              value={deadlineFilter}
              onChange={(e) => setDeadlineFilter(e.target.value)}
              className="col-span-2 sm:col-span-1 rounded-xl px-2.5 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
            >
              <option value="all">All Deadlines</option>
              <option value="today">Due Today</option>
              <option value="overdue">Overdue</option>
              <option value="upcoming">Upcoming</option>
            </select>
          )}
        </div>
      </div>

      {/* Task List */}
      {loading ? (
        <div className="h-48 rounded-2xl surface-card animate-pulse" />
      ) : tasksList.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-medium">
            {tab === "pending" ? "No pending tasks here" : "No completed tasks yet"}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Use Quick Capture (⌘K) or New Task to add one with reminders.
          </p>
        </div>
      ) : (
        <div className="surface-card rounded-2xl divide-y divide-[var(--border-subtle)]">
          {tasksList.map((task) => {
            const isOverdue =
              task.status === "pending" &&
              task.dueAt &&
              new Date(task.dueAt) < new Date();
            const catStyle = CATEGORY_COLORS[task.category];

            return (
              <div
                key={task.id}
                className="p-3.5 md:px-4 hover:bg-[var(--bg-elevated)]/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() =>
                      handleTaskAction(
                        task.id,
                        task.status === "pending" ? "complete" : "reopen"
                      )
                    }
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                      task.status === "completed"
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "border-[var(--border-strong)] hover:border-indigo-500"
                    }`}
                    aria-label={
                      task.status === "pending" ? "Complete task" : "Reopen task"
                    }
                  >
                    {task.status === "completed" && <Check className="w-3.5 h-3.5" />}
                  </button>

                  <div
                    className="min-w-0 flex-1 cursor-pointer space-y-1"
                    onClick={() => openEditTaskDrawer(task)}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-medium ${
                          task.status === "completed"
                            ? "line-through text-[var(--text-muted)]"
                            : ""
                        }`}
                      >
                        {task.title}
                      </span>
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${
                          PRIORITY_COLORS[task.priority]
                        }`}
                      >
                        {task.priority}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border ${
                          catStyle?.badge || ""
                        }`}
                      >
                        {task.category}
                      </span>
                      {task.recurrence !== "none" && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)] font-mono">
                          <Repeat className="w-2.5 h-2.5" />
                          {task.recurrence}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--text-muted)]">
                      {task.dueAt && (
                        <span
                          className={`font-mono ${
                            isOverdue ? "text-rose-500 font-medium" : ""
                          }`}
                        >
                          {isOverdue ? "Overdue · " : "Due · "}
                          {formatDeadlineLabel(task.dueAt, tz)}
                        </span>
                      )}
                      {task.linkedJob && (
                        <span className="inline-flex items-center gap-1 text-indigo-500">
                          <Briefcase className="w-3 h-3" />
                          {task.linkedJob.companyName}
                        </span>
                      )}
                      {Array.isArray(task.reminderOffsets) &&
                        task.reminderOffsets.length > 0 && (
                          <span>
                            · {task.reminderOffsets.length} reminder
                            {task.reminderOffsets.length > 1 ? "s" : ""}
                          </span>
                        )}
                    </div>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex items-center gap-1 self-end sm:self-center shrink-0 relative">
                  {task.url && (
                    <a
                      href={task.url}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                      title="Open attached URL"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {task.status === "pending" && (
                    <button
                      type="button"
                      onClick={() => handleToggleFocus(task)}
                      title="Pin to Today's Focus"
                      className={`p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] ${
                        task.isFocus ? "text-amber-500" : "text-[var(--text-muted)]"
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {task.status === "pending" && (
                    <button
                      type="button"
                      onClick={() =>
                        setRescheduleId((prev) => (prev === task.id ? null : task.id))
                      }
                      title="Reschedule"
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-indigo-500 hover:bg-[var(--bg-elevated)]"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleTaskAction(task.id, "duplicate")}
                    title="Duplicate task"
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task.id)}
                    title="Delete task"
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-[var(--bg-elevated)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  {rescheduleId === task.id && (
                    <div className="absolute right-0 top-9 z-30 w-44 rounded-xl surface-card shadow-xl p-1.5 text-xs space-y-1">
                      <button
                        type="button"
                        onClick={() => handleQuickReschedule(task.id, 0, "20:00")}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-elevated)]"
                      >
                        Tonight (8:00 PM)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickReschedule(task.id, 1, "09:00")}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-elevated)]"
                      >
                        Tomorrow (9:00 AM)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickReschedule(task.id, 7, "09:00")}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-elevated)]"
                      >
                        Next Week
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleId(null);
                          openEditTaskDrawer(task);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-indigo-500 hover:bg-[var(--bg-elevated)]"
                      >
                        Custom date & time...
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task Create / Edit Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] h-full flex flex-col shadow-2xl pt-safe">
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {editingTask ? "Edit Task" : "New Task"}
              </h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveTask}
              className="flex-1 overflow-y-auto p-5 space-y-4 pb-safe"
            >
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Submit assignment or apply for role"
                  className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg px-3 py-2 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TaskCategory)}
                    className="w-full rounded-lg px-2.5 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  >
                    {TASK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full rounded-lg px-2.5 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  >
                    {TASK_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg px-2 py-2 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Time (IST)
                  </label>
                  <input
                    type="time"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="w-full rounded-lg px-2 py-2 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Repeat
                  </label>
                  <select
                    value={recurrence}
                    onChange={(e) => setRecurrence(e.target.value as RecurrenceOption)}
                    className="w-full rounded-lg px-2 py-2 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  >
                    {RECURRENCE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r === "none" ? "No repeat" : `Every ${r.replace("ly", "")}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Multiple Push Reminders
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {REMINDER_PRESETS.map((preset) => {
                    const active = reminderOffsets.some(
                      (r) => r.kind === preset.kind
                    );
                    return (
                      <button
                        key={preset.kind}
                        type="button"
                        onClick={() => togglePresetReminder(preset.kind)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] border transition ${
                          active
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <div className="pt-1">
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                    Custom reminder date & time (optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={customReminderDateTime}
                    onChange={(e) => setCustomReminderDateTime(e.target.value)}
                    className="w-full rounded-lg px-2.5 py-1.5 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Link to Job Opportunity
                  </label>
                  <select
                    value={linkedJobId}
                    onChange={(e) => setLinkedJobId(e.target.value)}
                    className="w-full rounded-lg px-2.5 py-2 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  >
                    <option value="">None</option>
                    {jobsOptions.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.companyName} — {j.jobRole}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Attached URL
                  </label>
                  <input
                    type="text"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-lg px-2.5 py-2 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={isFocus}
                  onChange={(e) => setIsFocus(e.target.checked)}
                />
                Pin to Today&apos;s Focus on Dashboard
              </label>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Additional Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg px-3 py-2 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-xl text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingTask
                  ? "Save Task Changes"
                  : "Create Task"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
