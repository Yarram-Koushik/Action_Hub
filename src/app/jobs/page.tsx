"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowDown,
  Briefcase,
  ChevronDown,
  Clock,
  ExternalLink,
  Flame,
  History,
  Link as LinkIcon,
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
  JOB_SOURCES,
  JOB_STATUSES,
  JOB_STATUS_COLORS,
  JOB_WAITING_STATUSES,
  PRIORITY_STYLES,
  SIMPLE_PRIORITIES,
  formatFrequencyLabel,
  normalizePriority,
  type JobSource,
  type JobStatus,
  type SimplePriority,
} from "@/lib/constants";
import {
  formatDeadlineLabel,
  formatInTz,
  utcToZonedDateStr,
  utcToZonedTimeStr,
} from "@/lib/timezone";
import { detectSourceFromUrl } from "@/lib/url-utils";

interface JobItem {
  id: string;
  companyName: string;
  jobRole: string;
  jobUrl: string;
  sourcePlatform: JobSource;
  dateDiscovered: string;
  applicationDeadline: string | null;
  remindAt: string | null;
  reminderFrequencyMinutes: number;
  notes: string | null;
  status: JobStatus;
  priority: string;
}

interface JobHistoryEntry {
  id: string;
  eventType: string;
  fromStatus: string | null;
  toStatus: string | null;
  note: string | null;
  createdAt: string;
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

export default function JobsPage() {
  const { user, refreshTrigger, triggerRefresh } = useAuth();
  const { toast } = useToast();

  const [jobsList, setJobsList] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"waiting" | "applied" | "all">("waiting");

  // Detail Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobItem | null>(null);
  const [history, setHistory] = useState<JobHistoryEntry[]>([]);
  const [showMore, setShowMore] = useState(false);

  const [jobUrl, setJobUrl] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [jobRole, setJobRole] = useState("");
  const [sourcePlatform, setSourcePlatform] = useState<JobSource>("Other");
  const [status, setStatus] = useState<JobStatus>("Saved");
  const [priority, setPriority] = useState<SimplePriority>("Medium");
  const [remindDate, setRemindDate] = useState("");
  const [remindTime, setRemindTime] = useState("18:00");
  const [frequencyPreset, setFrequencyPreset] = useState<number | "custom">(0);
  const [customMinutes, setCustomMinutes] = useState("20");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const tz = user?.timezone || "Asia/Kolkata";

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    params.set("sort", "discovered");
    if (viewMode === "waiting") params.set("applyToday", "true");

    fetch(`/api/jobs?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          let rows: JobItem[] = data.jobs || [];
          if (viewMode === "applied") {
            rows = rows.filter(
              (j) =>
                !JOB_WAITING_STATUSES.includes(j.status) && j.status !== "Expired"
            );
          }
          setJobsList(rows);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, viewMode, refreshTrigger]);

  function openNewActionModal() {
    window.dispatchEvent(new CustomEvent("actionhub:open-capture"));
  }

  async function openJobDrawer(job: JobItem) {
    setEditingJob(job);
    setShowMore(false);
    setJobUrl(job.jobUrl);
    setCompanyName(job.companyName);
    setJobRole(job.jobRole);
    setSourcePlatform(job.sourcePlatform);
    setStatus(job.status);
    setPriority(normalizePriority(job.priority));

    const anchor = job.remindAt || job.applicationDeadline;
    setRemindDate(anchor ? utcToZonedDateStr(anchor, tz) : "");
    setRemindTime(anchor ? utcToZonedTimeStr(anchor, tz) : "18:00");

    const freq = job.reminderFrequencyMinutes || 0;
    if (FREQUENCY_OPTIONS.some((f) => f.minutes === freq)) {
      setFrequencyPreset(freq);
    } else {
      setFrequencyPreset("custom");
      setCustomMinutes(String(freq));
    }

    setNotes(job.notes || "");
    setDrawerOpen(true);

    const res = await fetch(`/api/jobs/${job.id}`, { cache: "no-store" });
    if (res.ok) {
      const detail = await res.json();
      setHistory(detail.history || []);
    }
  }

  async function handleSaveDrawer(e: React.FormEvent) {
    e.preventDefault();
    if (!editingJob) return;
    setSaving(true);
    try {
      const freqMinutes =
        frequencyPreset === "custom"
          ? Math.max(1, Math.min(1440, Number.parseInt(customMinutes || "30", 10) || 30))
          : frequencyPreset;

      const res = await fetch(`/api/jobs/${editingJob.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobUrl: jobUrl.trim(),
          companyName: companyName.trim() || undefined,
          jobRole: jobRole.trim() || "Saved Link",
          sourcePlatform,
          status,
          priority,
          remindDate: remindDate || null,
          remindTime: remindDate ? remindTime || "18:00" : null,
          reminderFrequencyMinutes: freqMinutes,
          reminderOffsets: remindDate ? [{ kind: "at_time" }] : [],
          notes: notes.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Failed to update job", "error");
        return;
      }

      toast("Job updated!", "success");
      setDrawerOpen(false);
      triggerRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(jobId: string, nextStatus: JobStatus) {
    const res = await fetch(`/api/jobs/${jobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      toast(`Marked ${nextStatus}!`, "success");
      triggerRefresh();
    }
  }

  async function handleDeleteJob(jobId: string) {
    const res = await fetch(`/api/jobs/${jobId}`, { method: "DELETE" });
    if (res.ok) {
      toast("Job deleted", "info");
      setDrawerOpen(false);
      triggerRefresh();
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Jobs</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Saved links waiting to be applied
          </p>
        </div>
        <button
          type="button"
          onClick={openNewActionModal}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition"
        >
          <Plus className="w-4 h-4" />
          Add Link
        </button>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium sm:w-72 shrink-0">
          {(
            [
              { key: "waiting", label: "To Apply" },
              { key: "applied", label: "Applied" },
              { key: "all", label: "All" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setViewMode(tab.key)}
              className={`py-2 rounded-xl transition ${
                viewMode === tab.key
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search links or notes..."
            className="w-full rounded-2xl pl-10 pr-3 py-2 text-sm bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          />
        </div>
      </div>

      {/* Priority-Highlighted Card List */}
      {loading ? (
        <div className="h-44 rounded-3xl surface-card animate-pulse" />
      ) : jobsList.length === 0 ? (
        <div className="surface-card rounded-3xl p-10 text-center space-y-2">
          <Briefcase className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
          <p className="text-sm font-medium">No saved job links here</p>
          <p className="text-xs text-[var(--text-muted)]">
            Tap Add Link or create one from Today.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {jobsList.map((job) => {
            const anchor = job.remindAt || job.applicationDeadline;
            const freqLabel = formatFrequencyLabel(job.reminderFrequencyMinutes);
            const prio = normalizePriority(job.priority);
            const pStyle = PRIORITY_STYLES[prio];

            return (
              <div
                key={job.id}
                onClick={() => openJobDrawer(job)}
                className={`surface-card rounded-3xl p-4 hover:border-[var(--border-strong)] cursor-pointer transition space-y-3 ${pStyle.cardBorder}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                        prio === "High"
                          ? "bg-rose-500/15 text-rose-500"
                          : prio === "Low"
                          ? "bg-teal-500/15 text-teal-500"
                          : "bg-indigo-500/15 text-indigo-500"
                      }`}
                    >
                      {prio === "High" ? (
                        <Flame className="w-5 h-5" />
                      ) : (
                        <LinkIcon className="w-5 h-5" />
                      )}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold truncate">
                          {job.companyName}
                          {job.jobRole &&
                          job.jobRole !== "Saved Link" &&
                          job.jobRole !== "Open Position"
                            ? ` — ${job.jobRole}`
                            : ""}
                        </p>
                        <PriorityBadge priority={prio} />
                      </div>
                      <p className="text-xs text-[var(--text-muted)] truncate">
                        {job.sourcePlatform} · {job.jobUrl}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-[var(--text-secondary)]">
                        {anchor && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-indigo-500" />
                            {formatDeadlineLabel(anchor, tz)}
                          </span>
                        )}
                        {freqLabel && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 font-medium">
                            <Repeat className="w-2.5 h-2.5" />
                            {freqLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`text-[11px] font-medium px-2.5 py-1 rounded-full border shrink-0 whitespace-nowrap ${
                      JOB_STATUS_COLORS[job.status]
                    }`}
                  >
                    {job.status}
                  </span>
                </div>

                <div
                  className="flex items-center gap-2 pt-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <a
                    href={job.jobUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-app)] hover:bg-[var(--bg-elevated)]"
                  >
                    Open Link
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  {JOB_WAITING_STATUSES.includes(job.status) && (
                    <button
                      type="button"
                      onClick={() => handleQuickStatus(job.id, "Applied")}
                      className="flex-1 py-2.5 rounded-2xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition"
                    >
                      Mark Applied
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Clean Edit Drawer */}
      {drawerOpen && editingJob && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] h-full flex flex-col shadow-2xl pt-safe">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-base font-semibold truncate">
                {editingJob.companyName}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDeleteJob(editingJob.id)}
                  className="p-2 rounded-xl text-[var(--text-muted)] hover:text-rose-500"
                  aria-label="Delete job"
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
              onSubmit={handleSaveDrawer}
              className="flex-1 overflow-y-auto p-5 space-y-4 pb-safe"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Job Link
                </label>
                <input
                  type="text"
                  required
                  value={jobUrl}
                  onChange={(e) => {
                    setJobUrl(e.target.value);
                    setSourcePlatform(detectSourceFromUrl(e.target.value));
                  }}
                  className="w-full rounded-2xl px-4 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Remind Date
                  </label>
                  <input
                    type="date"
                    value={remindDate}
                    onChange={(e) => setRemindDate(e.target.value)}
                    className="w-full min-w-0 appearance-none rounded-2xl px-3 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Remind Time
                  </label>
                  <input
                    type="time"
                    value={remindTime}
                    onChange={(e) => setRemindTime(e.target.value)}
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

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Status
                </label>
                <select
                  aria-label="Application Status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as JobStatus)}
                  className="w-full rounded-2xl px-3.5 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                >
                  {JOB_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowMore((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-500"
                >
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      showMore ? "rotate-180" : ""
                    }`}
                  />
                  {showMore
                    ? "Hide optional details"
                    : "Optional label, notes & history"}
                </button>

                {showMore && (
                  <div className="mt-3 space-y-3 p-4 rounded-2xl bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)]">
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Label / Company (optional)"
                      className="w-full rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    />
                    <input
                      type="text"
                      value={jobRole}
                      onChange={(e) => setJobRole(e.target.value)}
                      placeholder="Role / Note (optional)"
                      className="w-full rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    />
                    <select
                      aria-label="Source platform"
                      value={sourcePlatform}
                      onChange={(e) =>
                        setSourcePlatform(e.target.value as JobSource)
                      }
                      className="w-full rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    >
                      {JOB_SOURCES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Notes..."
                      className="w-full rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    />

                    {history.length > 0 && (
                      <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                        <p className="text-xs font-semibold flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5" />
                          History
                        </p>
                        {history.map((h) => (
                          <div
                            key={h.id}
                            className="text-[11px] flex justify-between gap-2 text-[var(--text-secondary)]"
                          >
                            <span>
                              <strong>{h.toStatus || h.eventType}</strong>
                              {h.note ? ` — ${h.note}` : ""}
                            </span>
                            <span className="font-mono text-[var(--text-muted)] shrink-0">
                              {formatInTz(h.createdAt, "MMM d", tz)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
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
