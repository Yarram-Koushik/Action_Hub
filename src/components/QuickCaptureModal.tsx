"use client";

import React, { useEffect, useState } from "react";
import {
  AlarmClock,
  ArrowDown,
  Briefcase,
  Calendar,
  CheckSquare,
  ClipboardPaste,
  Clock,
  Flame,
  Minus,
  Repeat,
  X,
} from "lucide-react";
import { addMinutes } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastProvider";
import {
  FREQUENCY_OPTIONS,
  SIMPLE_PRIORITIES,
  type SimplePriority,
} from "@/lib/constants";
import type { ParsedQuickCapture } from "@/lib/quick-capture-parser";
import { unlockAlarmAudio } from "@/lib/alarm-sound";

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
        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: parsed?.title || raw,
            category: parsed?.category || "Personal",
            priority,
            dueDate: dateStr || null,
            dueTime: dateStr ? timeStr || "18:00" : null,
            url: parsed?.url || null,
            reminderFrequencyMinutes: effectiveFrequencyMinutes,
            reminderOffsets: dateStr ? [{ kind: "at_time" }] : [],
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast(data.error || "Could not save task", "error");
          setSaving(false);
          return;
        }
        toast(`Saved ${priority} priority Task!`, "success");
      }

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
