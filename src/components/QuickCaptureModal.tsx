"use client";

import React, { useEffect, useState } from "react";
import {
  AlarmClock,
  ArrowDown,
  Briefcase,
  Calendar,
  CalendarDays,
  CheckSquare,
  ClipboardPaste,
  Clock,
  Flame,
  Minus,
  Plus,
  Repeat,
  X,
} from "lucide-react";
import { addMinutes } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastProvider";
import {
  FREQUENCY_OPTIONS,
  RECURRENCE_DROPDOWN_OPTIONS,
  RECURRENCE_OPTIONS,
  SIMPLE_PRIORITIES,
  type RecurrenceConfig,
  type SimplePriority,
} from "@/lib/constants";
import type { ParsedQuickCapture } from "@/lib/quick-capture-parser";
import { unlockAlarmAudio } from "@/lib/alarm-sound";

type RecurrenceOption = (typeof RECURRENCE_OPTIONS)[number];

interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
}

export function QuickCaptureModal({ open, onClose }: QuickCaptureModalProps) {
  const { user, triggerRefresh } = useAuth();
  const { toast } = useToast();

  const tz = user?.timezone || "Asia/Kolkata";

  const [defaultInit] = useState(() => {
    const target = addMinutes(new Date(), 30);
    return {
      date: formatInTimeZone(target, tz, "yyyy-MM-dd"),
      time: formatInTimeZone(target, tz, "HH:mm"),
    };
  });

  const [inputText, setInputText] = useState("");
  const [parsed, setParsed] = useState<ParsedQuickCapture | null>(null);
  const [overrideKind, setOverrideKind] = useState<"auto" | "job" | "task">("auto");
  const [dateStr, setDateStr] = useState(defaultInit.date);
  const [timeStr, setTimeStr] = useState(defaultInit.time);
  const [priority, setPriority] = useState<SimplePriority>("Medium");
  const [frequencyPreset, setFrequencyPreset] = useState<number | "custom">(30);
  const [customMinutes, setCustomMinutes] = useState("20");
  const [recurrence, setRecurrence] = useState<RecurrenceOption>("none");
  const [consecutiveDays, setConsecutiveDays] = useState("5");
  const [customDateInput, setCustomDateInput] = useState(defaultInit.date);
  const [customDates, setCustomDates] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !inputText.trim()) return;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/capture/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: inputText }),
        });
        if (!res.ok) return;
        const data = await res.json();
        const p: ParsedQuickCapture = data.parsed;
        setParsed(p);
        if (p.dueDate) setDateStr(p.dueDate);
        if (p.dueTime) setTimeStr(p.dueTime);
      } catch {
        // ignore transient errors
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [inputText, open]);

  if (!open) return null;

  const hasUrl = /https?:\/\/[^\s]+/i.test(inputText);
  const detectedKind: "job" | "task" =
    overrideKind !== "auto"
      ? overrideKind
      : parsed?.kind || (hasUrl ? "job" : "task");

  const effectiveFrequencyMinutes =
    frequencyPreset === "custom"
      ? Math.max(1, Math.min(1440, Number.parseInt(customMinutes || "30", 10) || 30))
      : frequencyPreset;

  async function handlePaste() {
    try {
      const clip = (await navigator.clipboard.readText()).trim();
      if (!clip) {
        toast("Clipboard is empty", "info");
        return;
      }
      setInputText((prev) => (prev ? `${prev} ${clip}` : clip));
      toast("Pasted!", "success");
    } catch {
      toast("Tap inside the box and paste directly", "info");
    }
  }

  function handleAddCustomDate() {
    if (!customDateInput) return;
    setCustomDates((prev) =>
      prev.includes(customDateInput) ? prev : [...prev, customDateInput].sort()
    );
  }

  function handleRemoveCustomDate(d: string) {
    setCustomDates((prev) => prev.filter((item) => item !== d));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const raw = inputText.trim();
    if (!raw) {
      toast("Paste a link or enter a task first", "error");
      return;
    }

    unlockAlarmAudio();
    setSaving(true);

    try {
      if (detectedKind === "job") {
        const urlMatch = raw.match(/https?:\/\/[^\s]+/i);
        const jobUrl = urlMatch ? urlMatch[0] : raw;
        const extraNote = raw.replace(/https?:\/\/[^\s]+/gi, "").trim();

        const res = await fetch("/api/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobUrl,
            companyName:
              parsed?.companyName && parsed.companyName !== "Unknown Company"
                ? parsed.companyName
                : undefined,
            jobRole: extraNote || parsed?.jobRole || "Saved Link",
            notes: extraNote || null,
            priority,
            remindDate: dateStr || null,
            remindTime: timeStr || "18:00",
            reminderFrequencyMinutes: effectiveFrequencyMinutes,
            reminderOffsets: dateStr ? [{ kind: "at_time" }] : [],
          }),
        });
        const data = await res.json();
        if (res.status === 409) {
          toast("This job link is already saved in Jobs", "info");
          onClose();
          return;
        }
        if (!res.ok) {
          toast(data.error || "Could not save job", "error");
          setSaving(false);
          return;
        }
        toast(`Saved ${priority} priority Job!`, "success");
      } else {
        let effectiveDueDate = dateStr || null;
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
              : dateStr
              ? [dateStr]
              : [];
          if (mergedDates.length > 0) {
            effectiveDueDate = mergedDates[0];
          }
          recurrenceConfig = { customDates: mergedDates };
        }

        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: parsed?.title || raw,
            category: parsed?.category || "Personal",
            priority,
            dueDate: effectiveDueDate,
            dueTime: effectiveDueDate ? timeStr || "18:00" : null,
            url: parsed?.url || null,
            reminderFrequencyMinutes: effectiveFrequencyMinutes,
            reminderOffsets: effectiveDueDate ? [{ kind: "at_time" }] : [],
            recurrence,
            recurrenceConfig,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast(data.error || "Could not save task", "error");
          setSaving(false);
          return;
        }
        toast(
          recurrence !== "none"
            ? `Saved ${priority} priority recurring Task!`
            : `Saved ${priority} priority Task!`,
          "success"
        );
      }

      setInputText("");
      setParsed(null);
      setOverrideKind("auto");
      setPriority("Medium");
      setRecurrence("none");
      setConsecutiveDays("5");
      setCustomDates([]);
      triggerRefresh();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-xs p-0 md:p-4">
      <div className="w-full md:max-w-md rounded-t-3xl md:rounded-3xl surface-card shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Compact Modal Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlarmClock className="w-5 h-5 text-indigo-500" />
            <h2 className="text-base font-semibold">New Action</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4 overflow-y-auto pb-safe">
          {/* 1. Intelligent Text Box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Link or Task
              </label>
              <button
                type="button"
                onClick={handlePaste}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-500"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Paste
              </button>
            </div>

            <textarea
              autoFocus
              rows={3}
              value={inputText}
              onChange={(e) => {
                const v = e.target.value;
                setInputText(v);
                if (!v.trim()) setParsed(null);
              }}
              placeholder={'Paste job link (Instagram, LinkedIn, Naukri...)\nOR type a task like "Newton School exam"'}
              className="w-full rounded-2xl px-4 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-strong)] focus:outline-none focus:border-indigo-500 resize-none"
            />

            {inputText.trim() && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/12 text-indigo-500 font-medium">
                  {detectedKind === "job" ? (
                    <>
                      <Briefcase className="w-3.5 h-3.5" />
                      Detected: Job Link
                      {parsed?.sourcePlatform && parsed.sourcePlatform !== "Other"
                        ? ` (${parsed.sourcePlatform})`
                        : ""}
                    </>
                  ) : (
                    <>
                      <CheckSquare className="w-3.5 h-3.5" />
                      Detected: Task
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setOverrideKind(detectedKind === "job" ? "task" : "job")
                  }
                  className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] underline"
                >
                  Save as {detectedKind === "job" ? "Task" : "Job"} instead
                </button>
              </div>
            )}
          </div>

          {/* 2. Date & Time */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5 min-w-0">
              <label className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                Date
              </label>
              <input
                type="date"
                required
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full min-w-0 appearance-none rounded-2xl px-3 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <label className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                Time
              </label>
              <input
                type="time"
                required
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                className="w-full min-w-0 appearance-none rounded-2xl px-3 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* 3. Priority Selector (High, Medium [default], Low) */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Priority (Notification Color &amp; Urgency)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {SIMPLE_PRIORITIES.map((p) => {
                const selected = priority === p;
                const activeStyle =
                  p === "High"
                    ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                    : p === "Medium"
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                    : "bg-teal-600 text-white border-teal-600 shadow-xs";
                const inactiveDot =
                  p === "High"
                    ? "text-rose-500"
                    : p === "Medium"
                    ? "text-indigo-500"
                    : "text-teal-500";

                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`py-2.5 px-2 rounded-2xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition ${
                      selected
                        ? activeStyle
                        : "bg-[var(--bg-app)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                    }`}
                  >
                    {p === "High" && (
                      <Flame className={`w-3.5 h-3.5 ${selected ? "text-white" : inactiveDot}`} />
                    )}
                    {p === "Medium" && (
                      <Minus className={`w-3.5 h-3.5 ${selected ? "text-white" : inactiveDot}`} />
                    )}
                    {p === "Low" && (
                      <ArrowDown className={`w-3.5 h-3.5 ${selected ? "text-white" : inactiveDot}`} />
                    )}
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Repeat Frequency */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
              <Repeat className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              Repeat Notification Frequency
            </label>
            <select
              aria-label="Repeat Notification Frequency"
              value={frequencyPreset}
              onChange={(e) => {
                const v = e.target.value;
                setFrequencyPreset(v === "custom" ? "custom" : Number(v));
              }}
              className="w-full rounded-2xl px-3.5 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
            >
              {FREQUENCY_OPTIONS.map((opt) => (
                <option key={opt.minutes} value={opt.minutes}>
                  {opt.label}
                </option>
              ))}
              <option value="custom">Custom (minutes)...</option>
            </select>

            {frequencyPreset === "custom" && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  placeholder="Minutes (e.g. 20)"
                  className="flex-1 rounded-2xl px-3.5 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
                <span className="text-xs text-[var(--text-muted)] shrink-0">
                  minutes after
                </span>
              </div>
            )}

            <p className="text-[11px] text-[var(--text-muted)]">
              Notifies at {timeStr || "the set time"}
              {effectiveFrequencyMinutes > 0
                ? `, then repeats every ${effectiveFrequencyMinutes} min until done.`
                : " (one-time alert)."}
            </p>
          </div>

          {/* 5. Repeat Days / Schedule Tag (Tasks) */}
          {detectedKind === "task" && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-[var(--text-muted)]" />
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
                    dateStr
                  ) {
                    setCustomDates([dateStr]);
                  }
                }}
                className="w-full rounded-2xl px-3.5 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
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
                    placeholder="Days (e.g. 5)"
                    className="w-28 rounded-2xl px-3.5 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                  <span className="text-xs text-[var(--text-muted)]">
                    consecutive days starting from selected date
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
                      onClick={handleAddCustomDate}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-2xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Date
                    </button>
                  </div>
                  {customDates.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {customDates.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => handleRemoveCustomDate(d)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-indigo-500/15 text-indigo-400 border border-indigo-500/25 hover:bg-rose-500/15 hover:text-rose-400 transition"
                          title="Tap to remove date"
                        >
                          {d}
                          <X className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {recurrence !== "none" && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Done for the day moves to Done; active schedule stays in Everyday for the next day.
                </p>
              )}
            </div>
          )}

          {/* Save Button */}
          <button
            type="submit"
            disabled={saving}
            className="w-full py-3.5 rounded-2xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : detectedKind === "job"
              ? "Save Job & Set Reminder"
              : "Save Task & Set Reminder"}
          </button>
        </form>
      </div>
    </div>
  );
}
