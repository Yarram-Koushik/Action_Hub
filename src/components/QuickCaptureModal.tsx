"use client";

import React, { useEffect, useState } from "react";
import {
  Briefcase,
  CheckSquare,
  ClipboardPaste,
  Link as LinkIcon,
  Sparkles,
  X,
  AlertTriangle,
} from "lucide-react";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastProvider";
import {
  JOB_SOURCES,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  type JobSource,
  type ReminderConfig,
  type TaskCategory,
  type TaskPriority,
} from "@/lib/constants";
import type { ParsedQuickCapture } from "@/lib/quick-capture-parser";
import { detectSourceFromUrl, inferCompanyFromUrl } from "@/lib/url-utils";

interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: "smart" | "job";
}

export function QuickCaptureModal({
  open,
  onClose,
  defaultTab = "smart",
}: QuickCaptureModalProps) {
  const { user, triggerRefresh } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState<"smart" | "job">(defaultTab);
  const [rawInput, setRawInput] = useState("");
  const [parsed, setParsed] = useState<ParsedQuickCapture | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Editable confirmation fields
  const [saveKind, setSaveKind] = useState<"task" | "job">("task");
  const [title, setTitle] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [jobRole, setJobRole] = useState("");
  const [url, setUrl] = useState("");
  const [sourcePlatform, setSourcePlatform] = useState<JobSource>("Other");
  const [category, setCategory] = useState<TaskCategory>("Personal");
  const [priority, setPriority] = useState<TaskPriority>("Medium");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open || tab !== "smart" || !rawInput.trim()) return;

    const timer = setTimeout(async () => {
      setParsing(true);
      try {
        const res = await fetch("/api/capture/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: rawInput }),
        });
        if (res.ok) {
          const data = await res.json();
          const p: ParsedQuickCapture = data.parsed;
          setParsed(p);
          setSaveKind(p.kind);
          setTitle(p.title);
          setCompanyName(p.companyName);
          setJobRole(p.jobRole);
          setUrl(p.url);
          setSourcePlatform(p.sourcePlatform);
          setCategory(p.category);
          setPriority(p.priority);
          setDueDate(p.dueDate);
          setDueTime(p.dueTime);
        }
      } finally {
        setParsing(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [rawInput, open, tab]);

  if (!open) return null;

  async function handlePasteClipboard() {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip) {
        toast("Clipboard is empty", "info");
        return;
      }
      if (tab === "smart") {
        setRawInput((prev) => (prev ? `${prev} ${clip}` : clip));
      } else {
        setUrl(clip.trim());
        setSourcePlatform(detectSourceFromUrl(clip.trim()));
        const inferred = inferCompanyFromUrl(clip.trim());
        if (inferred && !companyName) setCompanyName(inferred);
      }
      toast("Pasted from clipboard", "success");
    } catch {
      toast("Clipboard permission unavailable — paste directly into the field", "info");
    }
  }

  function resetForm() {
    setRawInput("");
    setParsed(null);
    setTitle("");
    setCompanyName("");
    setJobRole("");
    setUrl("");
    setSourcePlatform("Other");
    setCategory("Personal");
    setPriority("Medium");
    setDueDate("");
    setDueTime("");
    setNotes("");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const isJobSave = tab === "job" || saveKind === "job";

      if (isJobSave) {
        if (!url.trim() || !companyName.trim()) {
          toast("Job URL and Company Name are required", "error");
          setSaving(false);
          return;
        }
        const res = await fetch("/api/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            companyName: companyName.trim(),
            jobRole: jobRole.trim() || "Open Position",
            jobUrl: url.trim(),
            sourcePlatform,
            deadlineDate: dueDate || null,
            deadlineTime: dueTime || "20:00",
            notes: notes.trim() || (rawInput && tab === "smart" ? rawInput : null),
            status: "Saved",
            reminderOffsets: dueDate
              ? [{ kind: "1d_before" }, { kind: "1h_before" }]
              : [],
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast(data.error || "Failed to save job", "error");
          setSaving(false);
          return;
        }
        toast(`Saved ${data.job.companyName} to Job Inbox`, "success");
      } else {
        const finalTitle = title.trim() || rawInput.trim();
        if (!finalTitle) {
          toast("Enter a task title", "error");
          setSaving(false);
          return;
        }
        const reminderOffsets: ReminderConfig[] =
          dueDate && dueTime
            ? [{ kind: "at_time" }, { kind: "30m_before" }]
            : [];

        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: finalTitle,
            category,
            priority,
            dueDate: dueDate || null,
            dueTime: dueTime || null,
            url: url.trim() || null,
            notes: notes.trim() || null,
            reminderOffsets,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast(data.error || "Failed to create task", "error");
          setSaving(false);
          return;
        }
        toast("Task captured with reminders", "success");
      }

      triggerRefresh();
      resetForm();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-xs p-0 md:p-4">
      <div className="w-full md:max-w-xl rounded-t-2xl md:rounded-2xl surface-card shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-500" />
            <span className="text-sm font-semibold">Quick Capture</span>
            <span className="hidden sm:inline text-[11px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)]">
              {user?.timezone || "Asia/Kolkata"}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePasteClipboard}
              className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              Paste
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 pt-3">
          <div className="grid grid-cols-2 p-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium">
            <button
              type="button"
              onClick={() => setTab("smart")}
              className={`py-1.5 rounded-md transition flex items-center justify-center gap-1.5 ${
                tab === "smart"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              Smart Text / Link
            </button>
            <button
              type="button"
              onClick={() => setTab("job")}
              className={`py-1.5 rounded-md transition flex items-center justify-center gap-1.5 ${
                tab === "job"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              Quick Job URL
            </button>
          </div>
        </div>

        <form onSubmit={handleSave} className="p-4 space-y-4 overflow-y-auto pb-safe">
          {tab === "smart" ? (
            <>
              <div className="space-y-1.5">
                <input
                  autoFocus
                  type="text"
                  value={rawInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRawInput(val);
                    if (!val.trim()) setParsed(null);
                  }}
                  placeholder='e.g. "Apply for TCS Data Analyst position tomorrow at 6 PM" or paste URL'
                  className="w-full rounded-xl px-3.5 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-strong)] focus:outline-none focus:border-indigo-500"
                />
                <p className="text-[11px] text-[var(--text-muted)]">
                  Type naturally or paste any Instagram, LinkedIn, WhatsApp, or Naukri link.
                  {parsing ? " Parsing..." : ""}
                </p>
              </div>

              {parsed && (
                <div className="rounded-xl p-3.5 bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-medium">
                      <span>Detected:</span>
                      <button
                        type="button"
                        onClick={() => setSaveKind("task")}
                        className={`px-2 py-0.5 rounded-md border text-[11px] ${
                          saveKind === "task"
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                        }`}
                      >
                        Task
                      </button>
                      <button
                        type="button"
                        onClick={() => setSaveKind("job")}
                        className={`px-2 py-0.5 rounded-md border text-[11px] ${
                          saveKind === "job"
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                        }`}
                      >
                        Job Opportunity
                      </button>
                    </div>
                    {parsed.needsConfirmation && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-500">
                        <AlertTriangle className="w-3 h-3" />
                        Confirm details
                      </span>
                    )}
                  </div>

                  {parsed.extractionNotes.length > 0 && (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {parsed.extractionNotes[0]}
                    </p>
                  )}

                  {saveKind === "job" ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Company name"
                        className="rounded-lg px-2.5 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      />
                      <input
                        type="text"
                        value={jobRole}
                        onChange={(e) => setJobRole(e.target.value)}
                        placeholder="Job role"
                        className="rounded-lg px-2.5 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      />
                      <input
                        type="text"
                        required
                        value={url}
                        onChange={(e) => {
                          setUrl(e.target.value);
                          setSourcePlatform(detectSourceFromUrl(e.target.value));
                        }}
                        placeholder="https://..."
                        className="sm:col-span-2 rounded-lg px-2.5 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Task title"
                        className="w-full rounded-lg px-2.5 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value as TaskCategory)}
                          className="rounded-lg px-2.5 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                        >
                          {TASK_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <select
                          value={priority}
                          onChange={(e) => setPriority(e.target.value as TaskPriority)}
                          className="rounded-lg px-2.5 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                        >
                          {TASK_PRIORITIES.map((p) => (
                            <option key={p} value={p}>
                              {p} Priority
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] text-[var(--text-muted)] mb-1">
                        {saveKind === "job" ? "Deadline Date" : "Due Date"}
                      </label>
                      <input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="w-full rounded-lg px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[var(--text-muted)] mb-1">
                        Time (IST)
                      </label>
                      <input
                        type="time"
                        value={dueTime}
                        onChange={(e) => setDueTime(e.target.value)}
                        className="w-full rounded-lg px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Job URL *
                </label>
                <div className="relative">
                  <LinkIcon className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-3" />
                  <input
                    autoFocus
                    type="text"
                    required
                    value={url}
                    onChange={(e) => {
                      const v = e.target.value;
                      setUrl(v);
                      setSourcePlatform(detectSourceFromUrl(v));
                      const inferred = inferCompanyFromUrl(v);
                      if (inferred && !companyName) setCompanyName(inferred);
                    }}
                    placeholder="https://instagram.com/... or linkedin.com/jobs/..."
                    className="w-full rounded-lg pl-8 pr-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="ABC Technologies"
                    className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Role (optional)
                  </label>
                  <input
                    type="text"
                    value={jobRole}
                    onChange={(e) => setJobRole(e.target.value)}
                    placeholder="Data Analyst"
                    className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Source
                  </label>
                  <select
                    value={sourcePlatform}
                    onChange={(e) => setSourcePlatform(e.target.value as JobSource)}
                    className="w-full rounded-lg px-2.5 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  >
                    {JOB_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Deadline Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg px-2.5 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Time
                  </label>
                  <input
                    type="time"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="w-full rounded-lg px-2.5 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
              </div>

              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes, referral info, or JD highlights..."
                className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : tab === "job" || saveKind === "job"
                ? "Save to Job Inbox"
                : "Save Task & Reminders"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
