"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  ChevronDown,
  Clock,
  ExternalLink,
  History,
  Link as LinkIcon,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastProvider";
import {
  JOB_SOURCES,
  JOB_STATUSES,
  JOB_STATUS_COLORS,
  JOB_WAITING_STATUSES,
  REMINDER_PRESETS,
  type JobSource,
  type JobStatus,
  type ReminderConfig,
} from "@/lib/constants";
import {
  formatDeadlineLabel,
  formatInTz,
  utcToZonedDateStr,
  utcToZonedTimeStr,
} from "@/lib/timezone";
import { detectSourceFromUrl, inferCompanyFromUrl } from "@/lib/url-utils";

interface JobItem {
  id: string;
  companyName: string;
  jobRole: string;
  jobUrl: string;
  sourcePlatform: JobSource;
  dateDiscovered: string;
  applicationDeadline: string | null;
  location: string | null;
  salary: string | null;
  experienceRequirement: string | null;
  notes: string | null;
  status: JobStatus;
  manualExpirationOverride: boolean;
  appliedAt: string | null;
  reminderOffsets: ReminderConfig[];
}

interface JobHistoryEntry {
  id: string;
  eventType: string;
  fromStatus: string | null;
  toStatus: string | null;
  note: string | null;
  createdAt: string;
}

export default function JobsPage() {
  const { user, refreshTrigger, triggerRefresh } = useAuth();
  const { toast } = useToast();

  const [jobsList, setJobsList] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"waiting" | "applied" | "all">("waiting");
  const [showFilters, setShowFilters] = useState(false);
  const [sourceFilter, setSourceFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"deadline" | "discovered">("deadline");

  // Quick Save bar
  const [quickUrl, setQuickUrl] = useState("");
  const [quickCompany, setQuickCompany] = useState("");
  const [quickAdding, setQuickAdding] = useState(false);

  // Detail Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobItem | null>(null);
  const [history, setHistory] = useState<JobHistoryEntry[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [companyName, setCompanyName] = useState("");
  const [jobRole, setJobRole] = useState("");
  const [jobUrl, setJobUrl] = useState("");
  const [sourcePlatform, setSourcePlatform] = useState<JobSource>("Other");
  const [deadlineDate, setDeadlineDate] = useState("");
  const [deadlineTime, setDeadlineTime] = useState("20:00");
  const [location, setLocation] = useState("");
  const [salary, setSalary] = useState("");
  const [experienceRequirement, setExperienceRequirement] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<JobStatus>("Saved");
  const [manualOverride, setManualOverride] = useState(false);
  const [reminderOffsets, setReminderOffsets] = useState<ReminderConfig[]>([
    { kind: "1d_before" },
    { kind: "1h_before" },
  ]);
  const [saving, setSaving] = useState(false);

  const tz = user?.timezone || "Asia/Kolkata";

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (sourceFilter !== "all") params.set("source", sourceFilter);
    params.set("sort", sortBy);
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
          setNowMs(Date.now());
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, viewMode, sourceFilter, sortBy, refreshTrigger]);

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!quickUrl.trim() || !quickCompany.trim()) return;
    setQuickAdding(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobUrl: quickUrl.trim(),
          companyName: quickCompany.trim(),
          sourcePlatform: detectSourceFromUrl(quickUrl.trim()),
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        toast("Already saved in your Job Inbox", "info");
        if (data.existingJob) openJobDrawer(data.existingJob);
        return;
      }
      if (!res.ok) {
        toast(data.error || "Could not save job", "error");
        return;
      }
      toast(`Saved ${data.job.companyName}!`, "success");
      setQuickUrl("");
      setQuickCompany("");
      triggerRefresh();
    } finally {
      setQuickAdding(false);
    }
  }

  function openNewJobDrawer() {
    setEditingJob(null);
    setHistory([]);
    setShowAdvanced(false);
    setCompanyName("");
    setJobRole("");
    setJobUrl("");
    setSourcePlatform("Other");
    setDeadlineDate("");
    setDeadlineTime("20:00");
    setLocation("");
    setSalary("");
    setExperienceRequirement("");
    setNotes("");
    setStatus("Saved");
    setManualOverride(false);
    setReminderOffsets([{ kind: "1d_before" }, { kind: "1h_before" }]);
    setDrawerOpen(true);
  }

  async function openJobDrawer(job: JobItem) {
    setEditingJob(job);
    setShowAdvanced(false);
    setCompanyName(job.companyName);
    setJobRole(job.jobRole);
    setJobUrl(job.jobUrl);
    setSourcePlatform(job.sourcePlatform);
    setDeadlineDate(
      job.applicationDeadline ? utcToZonedDateStr(job.applicationDeadline, tz) : ""
    );
    setDeadlineTime(
      job.applicationDeadline
        ? utcToZonedTimeStr(job.applicationDeadline, tz)
        : "20:00"
    );
    setLocation(job.location || "");
    setSalary(job.salary || "");
    setExperienceRequirement(job.experienceRequirement || "");
    setNotes(job.notes || "");
    setStatus(job.status);
    setManualOverride(job.manualExpirationOverride);
    setReminderOffsets(
      Array.isArray(job.reminderOffsets) ? job.reminderOffsets : []
    );
    setDrawerOpen(true);

    const res = await fetch(`/api/jobs/${job.id}`, { cache: "no-store" });
    if (res.ok) {
      const detail = await res.json();
      setHistory(detail.history || []);
    }
  }

  async function handleSaveDrawer(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        companyName: companyName.trim(),
        jobRole: jobRole.trim() || "Open Position",
        jobUrl: jobUrl.trim(),
        sourcePlatform,
        deadlineDate: deadlineDate || null,
        deadlineTime: deadlineTime || "20:00",
        location: location.trim() || null,
        salary: salary.trim() || null,
        experienceRequirement: experienceRequirement.trim() || null,
        notes: notes.trim() || null,
        status,
        manualExpirationOverride: manualOverride,
        reminderOffsets,
      };

      const res = await fetch(
        editingJob ? `/api/jobs/${editingJob.id}` : "/api/jobs",
        {
          method: editingJob ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Failed to save job", "error");
        return;
      }

      toast(editingJob ? "Job updated" : "Job saved!", "success");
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
      toast(`Updated to ${nextStatus}`, "success");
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

  function toggleReminderOffset(kind: ReminderConfig["kind"]) {
    setReminderOffsets((prev) =>
      prev.some((r) => r.kind === kind)
        ? prev.filter((r) => r.kind !== kind)
        : [...prev, { kind }]
    );
  }

  function getUrgencyBadge(job: JobItem) {
    if (job.status === "Expired") {
      return (
        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-red-500/12 text-red-500">
          Expired
        </span>
      );
    }
    if (!job.applicationDeadline) return null;
    const diffHours =
      (new Date(job.applicationDeadline).getTime() - nowMs) / 3_600_000;
    if (diffHours >= 0 && diffHours <= 48 && JOB_WAITING_STATUSES.includes(job.status)) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500">
          <AlertTriangle className="w-3 h-3" />
          Soon
        </span>
      );
    }
    return null;
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Job Inbox</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Save links before you forget them
          </p>
        </div>
        <button
          type="button"
          onClick={openNewJobDrawer}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition"
        >
          <Plus className="w-4 h-4" />
          Add Job
        </button>
      </div>

      {/* Simple 2-Field Quick Save */}
      <form
        onSubmit={handleQuickAdd}
        className="surface-card rounded-3xl p-3.5 flex flex-col sm:flex-row gap-2.5"
      >
        <div className="relative flex-1">
          <LinkIcon className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-3" />
          <input
            type="text"
            required
            value={quickUrl}
            onChange={(e) => {
              const v = e.target.value;
              setQuickUrl(v);
              const inferred = inferCompanyFromUrl(v);
              if (inferred && !quickCompany) setQuickCompany(inferred);
            }}
            placeholder="Paste job link (Instagram, LinkedIn...)"
            className="w-full rounded-2xl pl-10 pr-3 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
          />
        </div>
        <input
          type="text"
          required
          value={quickCompany}
          onChange={(e) => setQuickCompany(e.target.value)}
          placeholder="Company name"
          className="sm:w-44 rounded-2xl px-3.5 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
        />
        <button
          type="submit"
          disabled={quickAdding}
          className="px-5 py-2.5 rounded-2xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50"
        >
          {quickAdding ? "Saving..." : "Save"}
        </button>
      </form>

      {/* 3 Simple Tabs + Search */}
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

        <div className="flex gap-2 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company or role..."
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
            aria-label="Filter by source platform"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-2xl px-3 py-2.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            <option value="all">All Sources</option>
            {JOB_SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort jobs"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "deadline" | "discovered")}
            className="rounded-2xl px-3 py-2.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            <option value="deadline">Sort: Deadline</option>
            <option value="discovered">Sort: Recently Added</option>
          </select>
        </div>
      )}

      {/* Clean Card List */}
      {loading ? (
        <div className="h-44 rounded-3xl surface-card animate-pulse" />
      ) : jobsList.length === 0 ? (
        <div className="surface-card rounded-3xl p-10 text-center space-y-2">
          <Briefcase className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
          <p className="text-sm font-medium">No jobs here yet</p>
          <p className="text-xs text-[var(--text-muted)]">
            Paste any job link above to save it in one tap.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {jobsList.map((job) => (
            <div
              key={job.id}
              onClick={() => openJobDrawer(job)}
              className="surface-card rounded-3xl p-4 hover:border-[var(--border-strong)] cursor-pointer transition space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-indigo-500/12 text-indigo-500 flex items-center justify-center shrink-0 font-semibold text-sm">
                    {job.companyName.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-base font-semibold truncate">
                        {job.companyName}
                      </p>
                      {getUrgencyBadge(job)}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {job.jobRole} · {job.sourcePlatform}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {formatDeadlineLabel(job.applicationDeadline, tz)}
                    </p>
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
          ))}
        </div>
      )}

      {/* Clean Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] h-full flex flex-col shadow-2xl pt-safe">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {editingJob ? editingJob.companyName : "Add Job"}
              </h3>
              <div className="flex items-center gap-1.5">
                {editingJob && (
                  <button
                    type="button"
                    onClick={() => handleDeleteJob(editingJob.id)}
                    className="p-2 rounded-xl text-[var(--text-muted)] hover:text-rose-500"
                    aria-label="Delete job"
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
              onSubmit={handleSaveDrawer}
              className="flex-1 overflow-y-auto p-5 space-y-4 pb-safe"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full rounded-2xl px-4 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Role
                </label>
                <input
                  type="text"
                  value={jobRole}
                  onChange={(e) => setJobRole(e.target.value)}
                  placeholder="e.g. Data Analyst"
                  className="w-full rounded-2xl px-4 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Job Link *
                </label>
                <input
                  type="text"
                  required
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                  className="w-full rounded-2xl px-4 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as JobStatus)}
                    className="w-full rounded-2xl px-3 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  >
                    {JOB_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Source
                  </label>
                  <select
                    value={sourcePlatform}
                    onChange={(e) => setSourcePlatform(e.target.value as JobSource)}
                    className="w-full rounded-2xl px-3 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  >
                    {JOB_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Deadline Date
                  </label>
                  <input
                    type="date"
                    value={deadlineDate}
                    onChange={(e) => setDeadlineDate(e.target.value)}
                    className="w-full rounded-2xl px-3 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Time
                  </label>
                  <input
                    type="time"
                    value={deadlineTime}
                    onChange={(e) => setDeadlineTime(e.target.value)}
                    className="w-full rounded-2xl px-3 py-3 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
              </div>

              {/* Expandable More Details & History */}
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
                    ? "Hide extra details"
                    : "Salary, reminders, notes & history"}
                </button>

                {showAdvanced && (
                  <div className="mt-3 space-y-4 p-4 rounded-2xl bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)]">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Location"
                        className="rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      />
                      <input
                        type="text"
                        value={salary}
                        onChange={(e) => setSalary(e.target.value)}
                        placeholder="Salary"
                        className="rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      />
                      <input
                        type="text"
                        value={experienceRequirement}
                        onChange={(e) =>
                          setExperienceRequirement(e.target.value)
                        }
                        placeholder="Experience"
                        className="rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-[var(--text-secondary)]">
                        Reminders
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
                              onClick={() => toggleReminderOffset(preset.kind)}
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
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={manualOverride}
                        onChange={(e) => setManualOverride(e.target.checked)}
                      />
                      Keep open even after deadline passes
                    </label>

                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Notes..."
                      className="w-full rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    />

                    {editingJob && history.length > 0 && (
                      <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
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
                            <span className="font-mono text-[var(--text-muted)] shrink-0 inline-flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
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
