"use client";

import React, { useEffect, useState } from "react";
import {
  Briefcase,
  CheckSquare,
  ChevronDown,
  ClipboardPaste,
  Clock,
  Link as LinkIcon,
  X,
} from "lucide-react";
import { addDays, addHours, format } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastProvider";
import {
  JOB_SOURCES,
  TASK_CATEGORIES,
  type JobSource,
  type ReminderConfig,
  type TaskCategory,
  type TaskPriority,
} from "@/lib/constants";
import { detectSourceFromUrl, inferCompanyFromUrl } from "@/lib/url-utils";

interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: "job" | "task";
}

export function QuickCaptureModal({
  open,
  onClose,
  defaultTab = "job",
}: QuickCaptureModalProps) {
  const { user, triggerRefresh } = useAuth();
  const { toast } = useToast();

  const tz = user?.timezone || "Asia/Kolkata";

  const [mode, setMode] = useState<"job" | "task">(defaultTab);
  const [saving, setSaving] = useState(false);
  const [showMore, setShowMore] = useState(false);

  // Job fields
  const [jobUrl, setJobUrl] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [jobRole, setJobRole] = useState("");
  const [sourcePlatform, setSourcePlatform] = useState<JobSource>("Other");

  // Task fields
  const [taskTitle, setTaskTitle] = useState("");
  const [category, setCategory] = useState<TaskCategory>("Personal");
  const [priority, setPriority] = useState<TaskPriority>("Medium");

  // Shared simple schedule fields
  const [whenPreset, setWhenPreset] = useState<
    "1h" | "tonight" | "tomorrow" | "custom" | "none"
  >("tonight");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [notes, setNotes] = useState("");
  const [attachUrl, setAttachUrl] = useState("");

  // Silently smart-parse task natural text when user types something like "tomorrow at 6 PM"
  useEffect(() => {
    if (!open || mode !== "task" || !taskTitle.trim()) return;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/capture/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: taskTitle }),
        });
        if (!res.ok) return;
        const { parsed } = await res.json();
        if (parsed?.dueDate && parsed?.dueTime) {
          setWhenPreset("custom");
          setDueDate(parsed.dueDate);
          setDueTime(parsed.dueTime);
        }
        if (parsed?.category) setCategory(parsed.category);
        if (parsed?.priority) setPriority(parsed.priority);
        if (parsed?.url && !attachUrl) setAttachUrl(parsed.url);
      } catch {
        // ignore
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [taskTitle, open, mode, attachUrl]);

  if (!open) return null;

  function resolveSchedule(): { date: string; time: string } {
    const now = new Date();
    if (whenPreset === "none") return { date: "", time: "" };
    if (whenPreset === "1h") {
      const target = addHours(now, 1);
      return {
        date: formatInTimeZone(target, tz, "yyyy-MM-dd"),
        time: formatInTimeZone(target, tz, "HH:mm"),
      };
    }
    if (whenPreset === "tonight") {
      return {
        date: formatInTimeZone(now, tz, "yyyy-MM-dd"),
        time: "19:00",
      };
    }
    if (whenPreset === "tomorrow") {
      const tmrw = addDays(now, 1);
      return {
        date: format(tmrw, "yyyy-MM-dd"),
        time: "10:00",
      };
    }
    return { date: dueDate, time: dueTime || "18:00" };
  }

  async function handlePaste() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        toast("Clipboard is empty", "info");
        return;
      }
      if (mode === "job") {
        setJobUrl(text);
        setSourcePlatform(detectSourceFromUrl(text));
        const inferred = inferCompanyFromUrl(text);
        if (inferred && !companyName) setCompanyName(inferred);
      } else {
        if (/^https?:\/\//i.test(text)) {
          setAttachUrl(text);
        } else {
          setTaskTitle((prev) => (prev ? `${prev} ${text}` : text));
        }
      }
      toast("Pasted!", "success");
    } catch {
      toast("Tap the input box and paste directly", "info");
    }
  }

  function resetAll() {
    setJobUrl("");
    setCompanyName("");
    setJobRole("");
    setSourcePlatform("Other");
    setTaskTitle("");
    setCategory("Personal");
    setPriority("Medium");
    setWhenPreset("tonight");
    setDueDate("");
    setDueTime("");
    setNotes("");
    setAttachUrl("");
    setShowMore(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const sched = resolveSchedule();

      if (mode === "job") {
        if (!jobUrl.trim() || !companyName.trim()) {
          toast("Paste the job link and enter company name", "error");
          setSaving(false);
          return;
        }
        const res = await fetch("/api/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobUrl: jobUrl.trim(),
            companyName: companyName.trim(),
            jobRole: jobRole.trim() || "Open Position",
            sourcePlatform,
            deadlineDate: sched.date || null,
            deadlineTime: sched.time || "19:00",
            notes: notes.trim() || null,
            status: "Saved",
            reminderOffsets: sched.date
              ? [{ kind: "at_time" }, { kind: "1h_before" }]
              : [],
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast(data.error || "Could not save job", "error");
          setSaving(false);
          return;
        }
        toast(`Saved ${data.job.companyName}!`, "success");
      } else {
        if (!taskTitle.trim()) {
          toast("Type what you need to do", "error");
          setSaving(false);
          return;
        }
        const reminderOffsets: ReminderConfig[] = sched.date
          ? [{ kind: "at_time" }, { kind: "15m_before" }]
          : [];
        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: taskTitle.trim(),
            category,
            priority,
            dueDate: sched.date || null,
            dueTime: sched.date ? sched.time : null,
            url: attachUrl.trim() || null,
            notes: notes.trim() || null,
            reminderOffsets,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast(data.error || "Could not save task", "error");
          setSaving(false);
          return;
        }
        toast("Task & reminder saved!", "success");
      }

      triggerRefresh();
      resetAll();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-xs p-0 md:p-4">
      <div className="w-full md:max-w-lg rounded-t-3xl md:rounded-3xl surface-card shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h2 className="text-base font-semibold">Quick Add</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5 overflow-y-auto pb-safe">
          {/* 2 Big Choice Cards */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode("job")}
              className={`p-3.5 rounded-2xl border text-left flex items-center gap-3 transition ${
                mode === "job"
                  ? "border-indigo-500 bg-indigo-500/10 text-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)]"
              }`}
            >
              <span
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  mode === "job"
                    ? "bg-indigo-600 text-white"
                    : "bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                }`}
              >
                <Briefcase className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-semibold">Save Job</p>
                <p className="text-[11px] text-[var(--text-muted)]">Link & company</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode("task")}
              className={`p-3.5 rounded-2xl border text-left flex items-center gap-3 transition ${
                mode === "task"
                  ? "border-indigo-500 bg-indigo-500/10 text-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)]"
              }`}
            >
              <span
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  mode === "task"
                    ? "bg-indigo-600 text-white"
                    : "bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                }`}
              >
                <CheckSquare className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-semibold">Add Task</p>
                <p className="text-[11px] text-[var(--text-muted)]">To-do & alarm</p>
              </div>
            </button>
          </div>

          {mode === "job" ? (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Job Link *
                  </label>
                  <button
                    type="button"
                    onClick={handlePaste}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-500"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    Paste Link
                  </button>
                </div>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-3.5" />
                  <input
                    autoFocus
                    type="text"
                    required
                    value={jobUrl}
                    onChange={(e) => {
                      const v = e.target.value;
                      setJobUrl(v);
                      setSourcePlatform(detectSourceFromUrl(v));
                      const inferred = inferCompanyFromUrl(v);
                      if (inferred && !companyName) setCompanyName(inferred);
                    }}
                    placeholder="Paste Instagram, LinkedIn, or Naukri URL"
                    className="w-full rounded-2xl pl-10 pr-4 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-strong)] focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. TCS, Infosys, Razorpay"
                  className="w-full rounded-2xl px-4 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  What do you need to do? *
                </label>
                <input
                  autoFocus
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder='e.g. "Apply for TCS tomorrow at 6 PM"'
                  className="w-full rounded-2xl px-4 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-strong)] focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* 3 Clear Importance Buttons */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Importance
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { label: "Normal", value: "Medium" },
                      { label: "High", value: "High" },
                      { label: "Urgent", value: "Critical" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPriority(opt.value)}
                      className={`py-2.5 rounded-xl text-xs font-semibold border transition ${
                        priority === opt.value
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-[var(--bg-app)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* One-Tap Reminder Schedule Chips */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {mode === "job" ? "Remind me to apply" : "Remind me"}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: "1h", label: "In 1 Hour" },
                { key: "tonight", label: "Tonight 7 PM" },
                { key: "tomorrow", label: "Tomorrow 10 AM" },
                { key: "custom", label: "Pick Date" },
              ].map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() =>
                    setWhenPreset(
                      chip.key as "1h" | "tonight" | "tomorrow" | "custom"
                    )
                  }
                  className={`py-2.5 px-2 rounded-xl text-xs font-medium border transition ${
                    whenPreset === chip.key
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-[var(--bg-app)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {whenPreset === "custom" && (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="rounded-xl px-3 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
                <input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="rounded-xl px-3 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>
            )}
          </div>

          {/* Optional Details Accordion */}
          <div>
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform ${
                  showMore ? "rotate-180" : ""
                }`}
              />
              {showMore ? "Hide extra options" : "Add role, category, or notes (optional)"}
            </button>

            {showMore && (
              <div className="mt-3 space-y-3 p-3.5 rounded-2xl bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)]">
                {mode === "job" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={jobRole}
                      onChange={(e) => setJobRole(e.target.value)}
                      placeholder="Role (e.g. Data Analyst)"
                      className="rounded-xl px-3 py-2.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    />
                    <select
                      value={sourcePlatform}
                      onChange={(e) =>
                        setSourcePlatform(e.target.value as JobSource)
                      }
                      className="rounded-xl px-3 py-2.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    >
                      {JOB_SOURCES.map((s) => (
                        <option key={s} value={s}>
                          From: {s}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as TaskCategory)
                      }
                      className="rounded-xl px-3 py-2.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    >
                      {TASK_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={attachUrl}
                      onChange={(e) => setAttachUrl(e.target.value)}
                      placeholder="Attach link (optional)"
                      className="rounded-xl px-3 py-2.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    />
                  </div>
                )}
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
            className="w-full py-3.5 rounded-2xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : mode === "job"
              ? "Save Job & Remind Me"
              : "Save Task & Remind Me"}
          </button>
        </form>
      </div>
    </div>
  );
}
