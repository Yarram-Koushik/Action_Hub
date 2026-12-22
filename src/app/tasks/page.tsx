"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ExternalLink,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastProvider";
import {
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
  notes: string | null;
  url: string | null;
  linkedJobId: string | null;
  isFocus: boolean;
}

export default function TasksPage() {
  const { user, refreshTrigger, triggerRefresh } = useAuth();
  const { toast } = useToast();

  const [tasksList, setTasksList] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"pending" | "completed">("pending");
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");

  // Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<TaskCategory>("Personal");
  const [priority, setPriority] = useState<TaskPriority>("Medium");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("18:00");
  const [recurrence, setRecurrence] = useState<RecurrenceOption>("none");
  const [reminderOffsets, setReminderOffsets] = useState<ReminderConfig[]>([
    { kind: "at_time" },
  ]);
  const [notes, setNotes] = useState("");
  const [url, setUrl] = useState("");
  const [isFocus, setIsFocus] = useState(false);
  const [saving, setSaving] = useState(false);

  const tz = user?.timezone || "Asia/Kolkata";

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    params.set("status", tab);
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (priorityFilter !== "all") params.set("priority", priorityFilter);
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
  }, [tab, categoryFilter, priorityFilter, search, refreshTrigger]);

  function openNewTaskDrawer() {
    setEditingTask(null);
    setShowAdvanced(false);
    setTitle("");
    setCategory("Personal");
    setPriority("Medium");
    setDueDate(getTodayDateStr(tz));
    setDueTime("18:00");
    setRecurrence("none");
    setReminderOffsets([{ kind: "at_time" }, { kind: "15m_before" }]);
    setNotes("");
    setUrl("");
    setIsFocus(false);
    setDrawerOpen(true);
  }

  function openEditTaskDrawer(t: TaskItem) {
    setEditingTask(t);
    setShowAdvanced(false);
    setTitle(t.title);
    setCategory(t.category);
    setPriority(t.priority);
    setDueDate(t.dueDate || (t.dueAt ? utcToZonedDateStr(t.dueAt, tz) : ""));
    setDueTime(t.dueTime || (t.dueAt ? utcToZonedTimeStr(t.dueAt, tz) : "18:00"));
    setRecurrence(t.recurrence || "none");
    setReminderOffsets(
      Array.isArray(t.reminderOffsets) ? t.reminderOffsets : []
    );
    setNotes(t.notes || "");
    setUrl(t.url || "");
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
      const payload = {
        title: title.trim(),
        category,
        priority,
        dueDate: dueDate || null,
        dueTime: dueDate ? dueTime || "18:00" : null,
        recurrence,
        reminderOffsets,
        notes: notes.trim() || null,
        url: url.trim() || null,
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
        toast("Could not save task", "error");
        return;
      }

      toast(editingTask ? "Task updated" : "Task added!", "success");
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
      toast(action === "complete" ? "Done!" : "Moved back to To Do", "success");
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
            Simple checklist with automatic alarms
          </p>
        </div>
        <button
          type="button"
          onClick={openNewTaskDrawer}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition"
        >
          <Plus className="w-4 h-4" />
          Add Task
        </button>
      </div>

      {/* Simple To Do / Done Tabs + Search */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium sm:w-56 shrink-0">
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

        <div className="flex gap-2 flex-1">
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
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`px-3 rounded-2xl border flex items-center gap-1.5 text-xs ${
              showFilters
                ? "border-indigo-500 text-indigo-500 bg-indigo-500/10"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            }`}
            aria-label="Filter options"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showFilters && (
        <div className="grid grid-cols-2 gap-2.5">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-2xl px-3 py-2.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            <option value="all">All Categories</option>
            {TASK_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-2xl px-3 py-2.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            <option value="all">All Priorities</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Clean Spacious Task List */}
      {loading ? (
        <div className="h-44 rounded-3xl surface-card animate-pulse" />
      ) : tasksList.length === 0 ? (
        <div className="surface-card rounded-3xl p-10 text-center space-y-2">
          <p className="text-sm font-medium">
            {tab === "pending" ? "All caught up!" : "No completed tasks yet"}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Tap + Add Task to create one with a reminder.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {tasksList.map((task) => {
            const isOverdue =
              task.status === "pending" &&
              task.dueAt &&
              new Date(task.dueAt) < new Date();
            return (
              <div
                key={task.id}
                className="surface-card rounded-3xl p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => handleToggleComplete(task)}
                    className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                      task.status === "completed"
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "border-[var(--border-strong)] hover:border-indigo-500"
                    }`}
                    aria-label={
                      task.status === "pending" ? "Mark complete" : "Reopen"
                    }
                  >
                    {task.status === "completed" && <Check className="w-4 h-4" />}
                  </button>

                  <div
                    onClick={() => openEditTaskDrawer(task)}
                    className="min-w-0 flex-1 cursor-pointer"
                  >
                    <p
                      className={`text-sm font-medium truncate ${
                        task.status === "completed"
                          ? "line-through text-[var(--text-muted)]"
                          : ""
                      }`}
                    >
                      {task.title}
                    </p>
                    <p
                      className={`text-xs mt-0.5 ${
                        isOverdue ? "text-rose-500 font-medium" : "text-[var(--text-muted)]"
                      }`}
                    >
                      {task.dueAt
                        ? `${isOverdue ? "Overdue · " : ""}${formatDeadlineLabel(
                            task.dueAt,
                            tz
                          )}`
                        : task.category}
                      {task.priority === "Critical" ? " · Urgent" : ""}
                    </p>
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
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] h-full flex flex-col shadow-2xl pt-safe">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {editingTask ? "Edit Task" : "New Task"}
              </h3>
              <div className="flex items-center gap-1.5">
                {editingTask && (
                  <button
                    type="button"
                    onClick={() => handleDeleteTask(editingTask.id)}
                    className="p-2 rounded-xl text-[var(--text-muted)] hover:text-rose-500"
                    aria-label="Delete task"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                )}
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
                  Task Title *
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
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-2xl px-3 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Time
                  </label>
                  <input
                    type="time"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="w-full rounded-2xl px-3 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Priority
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {TASK_PRIORITIES.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`py-2 rounded-xl text-xs font-medium border ${
                        priority === p
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-[var(--bg-app)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-500"
                >
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      showAdvanced ? "rotate-180" : ""
                    }`}
                  />
                  {showAdvanced
                    ? "Hide extra options"
                    : "Category, repeat, reminders & notes"}
                </button>

                {showAdvanced && (
                  <div className="mt-3 space-y-3.5 p-4 rounded-2xl bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)]">
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        value={category}
                        onChange={(e) =>
                          setCategory(e.target.value as TaskCategory)
                        }
                        className="rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      >
                        {TASK_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <select
                        value={recurrence}
                        onChange={(e) =>
                          setRecurrence(e.target.value as RecurrenceOption)
                        }
                        className="rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      >
                        {RECURRENCE_OPTIONS.map((r) => (
                          <option key={r} value={r}>
                            {r === "none" ? "No repeat" : `Repeat ${r}`}
                          </option>
                        ))}
                      </select>
                    </div>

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
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] border ${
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

                    <input
                      type="text"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="Link (optional)"
                      className="w-full rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    />

                    <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={isFocus}
                        onChange={(e) => setIsFocus(e.target.checked)}
                      />
                      Show in Today&apos;s Focus
                    </label>

                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Notes..."
                      className="w-full rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3.5 rounded-2xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Task"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
