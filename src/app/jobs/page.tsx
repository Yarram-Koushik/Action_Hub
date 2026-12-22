"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Link as LinkIcon,
  Plus,
  Search,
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
  linkedTaskCount: number;
  pendingTaskCount: number;
}

interface JobHistoryEntry {
  id: string;
  eventType: string;
  fromStatus: string | null;
  toStatus: string | null;
  note: string | null;
  createdAt: string;
}

interface LinkedTaskSummary {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueAt: string | null;
}

export default function JobsPage() {
  const { user, refreshTrigger, triggerRefresh } = useAuth();
  const { toast } = useToast();

  const [jobsList, setJobsList] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"deadline" | "discovered">("deadline");
  const [applyTodayOnly, setApplyTodayOnly] = useState(false);

  // Quick Add Bar (URL + Company Name)
  const [quickUrl, setQuickUrl] = useState("");
  const [quickCompany, setQuickCompany] = useState("");
  const [quickAdding, setQuickAdding] = useState(false);

  // Detail / Edit Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobItem | null>(null);
  const [history, setHistory] = useState<JobHistoryEntry[]>([]);
  const [linkedTasks, setLinkedTasks] = useState<LinkedTaskSummary[]>([]);
  const [newLinkedTaskTitle, setNewLinkedTaskTitle] = useState("");

  // Form fields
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
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (sourceFilter !== "all") params.set("source", sourceFilter);
    params.set("sort", sortBy);
    if (applyTodayOnly) params.set("applyToday", "true");

    fetch(`/api/jobs?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setJobsList(data.jobs || []);
          setNowMs(Date.now());
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, statusFilter, sourceFilter, sortBy, applyTodayOnly, refreshTrigger]);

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
        toast("Duplicate link detected — this job is already in your inbox", "info");
        if (data.existingJob) openJobDrawer(data.existingJob);
        return;
      }
      if (!res.ok) {
        toast(data.error || "Failed to save job", "error");
        return;
      }
      toast(`Saved ${data.job.companyName} (${data.job.sourcePlatform})`, "success");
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
    setLinkedTasks([]);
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
      setLinkedTasks(detail.linkedTasks || []);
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

      toast(
        editingJob ? "Job opportunity updated" : "Job opportunity added",
        "success"
      );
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
      toast(`Status updated to ${nextStatus}`, "success");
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

  async function handleAddLinkedTask() {
    if (!editingJob || !newLinkedTaskTitle.trim()) return;
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newLinkedTaskTitle.trim(),
        category: "Job Applications",
        priority: "High",
        linkedJobId: editingJob.id,
        url: editingJob.jobUrl,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setLinkedTasks((prev) => [data.task, ...prev]);
      setNewLinkedTaskTitle("");
      toast("Linked task added", "success");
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

  const applyTodayJobs = jobsList.filter((j) =>
    JOB_WAITING_STATUSES.includes(j.status as (typeof JOB_WAITING_STATUSES)[number])
  );

  function getUrgencyBadge(job: JobItem) {
    if (job.status === "Expired") {
      return (
        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-red-500/12 text-red-500">
          Expired
        </span>
      );
    }
    if (!job.applicationDeadline) return null;
    const diffHours =
      (new Date(job.applicationDeadline).getTime() - nowMs) / 3_600_000;
    if (diffHours < 0 && JOB_WAITING_STATUSES.includes(job.status)) {
      return (
        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-rose-500/12 text-rose-500">
          Overdue
        </span>
      );
    }
    if (diffHours >= 0 && diffHours <= 48 && JOB_WAITING_STATUSES.includes(job.status)) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500">
          <AlertTriangle className="w-2.5 h-2.5" />
          Closing Soon
        </span>
      );
    }
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Job Inbox</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Capture opportunities from Instagram, LinkedIn, WhatsApp & portals before deadlines expire.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewJobDrawer}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white transition"
        >
          <Plus className="w-4 h-4" />
          Add Job Opportunity
        </button>
      </div>

      {/* Quick 2-Field Job Capture Bar */}
      <form
        onSubmit={handleQuickAdd}
        className="surface-card rounded-2xl p-3.5 flex flex-col md:flex-row gap-2.5 items-stretch md:items-center"
      >
        <div className="relative flex-1">
          <LinkIcon className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-3" />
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
            placeholder="Paste job URL (Instagram, LinkedIn, Naukri, WhatsApp...)"
            className="w-full rounded-xl pl-8 pr-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
          />
        </div>
        <input
          type="text"
          required
          value={quickCompany}
          onChange={(e) => setQuickCompany(e.target.value)}
          placeholder="Company name"
          className="md:w-52 rounded-xl px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
        />
        <button
          type="submit"
          disabled={quickAdding}
          className="px-4 py-2 rounded-xl text-xs font-medium bg-[var(--bg-elevated)] hover:bg-indigo-600 hover:text-white border border-[var(--border-subtle)] transition disabled:opacity-50"
        >
          {quickAdding ? "Saving..." : "Quick Save"}
        </button>
      </form>

      {/* Apply Today Highlight Strip */}
      {applyTodayJobs.length > 0 && (
        <section className="surface-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-indigo-500" />
              <h2 className="text-sm font-semibold">
                Apply Today ({applyTodayJobs.length} waiting)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setApplyTodayOnly((v) => !v)}
              className={`text-xs px-2.5 py-1 rounded-lg border transition ${
                applyTodayOnly
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              {applyTodayOnly ? "Showing Apply Today Only" : "Filter Table to Waiting"}
            </button>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {applyTodayJobs.slice(0, 5).map((job) => (
              <div
                key={job.id}
                className="min-w-[250px] max-w-[270px] rounded-xl p-3 bg-[var(--bg-elevated)]/65 border border-[var(--border-subtle)] flex flex-col justify-between gap-2.5 shrink-0"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">
                      {job.companyName}
                    </span>
                    {getUrgencyBadge(job)}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {job.jobRole}
                  </p>
                  <p className="text-[11px] font-mono text-[var(--text-muted)]">
                    {job.sourcePlatform} ·{" "}
                    {formatDeadlineLabel(job.applicationDeadline, tz)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <a
                    href={job.jobUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]"
                  >
                    Open Link
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleQuickStatus(job.id, "Applied")}
                    className="flex-1 py-1.5 rounded-lg text-[11px] font-medium bg-indigo-600 hover:bg-indigo-500 text-white"
                  >
                    Mark Applied
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, role, location, notes..."
            className="w-full rounded-xl pl-8 pr-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:flex gap-2">
          <select
            aria-label="Filter by job status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl px-2.5 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            <option value="all">All Statuses</option>
            {JOB_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by source platform"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-xl px-2.5 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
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
            className="col-span-2 sm:col-span-1 rounded-xl px-2.5 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            <option value="deadline">Sort: Deadline</option>
            <option value="discovered">Sort: Date Added</option>
          </select>
        </div>
      </div>

      {/* Job Table (Desktop) & Cards (Mobile) */}
      {loading ? (
        <div className="h-48 rounded-2xl surface-card animate-pulse" />
      ) : jobsList.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center space-y-2">
          <Briefcase className="w-6 h-6 text-[var(--text-muted)] mx-auto" />
          <p className="text-sm font-medium">No job opportunities match your filters</p>
          <p className="text-xs text-[var(--text-muted)]">
            Paste any job link above to save it in seconds.
          </p>
        </div>
      ) : (
        <>
          <div className="hidden md:block surface-card rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)] bg-[var(--bg-elevated)]/40">
                  <th className="py-2.5 px-4 font-medium">Company & Role</th>
                  <th className="py-2.5 px-3 font-medium">Source</th>
                  <th className="py-2.5 px-3 font-medium">Deadline</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                {jobsList.map((job) => (
                  <tr
                    key={job.id}
                    onClick={() => openJobDrawer(job)}
                    className="hover:bg-[var(--bg-elevated)]/45 cursor-pointer transition"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{job.companyName}</span>
                        {getUrgencyBadge(job)}
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {job.jobRole}
                        {job.location ? ` · ${job.location}` : ""}
                        {job.salary ? ` · ${job.salary}` : ""}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--text-secondary)]">
                      {job.sourcePlatform}
                    </td>
                    <td className="py-3 px-3 text-xs font-mono text-[var(--text-secondary)]">
                      {formatDeadlineLabel(job.applicationDeadline, tz)}
                    </td>
                    <td
                      className="py-3 px-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        value={job.status}
                        onChange={(e) =>
                          handleQuickStatus(job.id, e.target.value as JobStatus)
                        }
                        className={`text-xs font-medium px-2 py-1 rounded-lg border bg-transparent ${
                          JOB_STATUS_COLORS[job.status]
                        }`}
                      >
                        {JOB_STATUSES.map((s) => (
                          <option key={s} value={s} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td
                      className="py-3 px-4 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <a
                          href={job.jobUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
                        >
                          Open
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => openJobDrawer(job)}
                          className="px-2.5 py-1 rounded-lg text-xs border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
                        >
                          Details
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-2.5">
            {jobsList.map((job) => (
              <div
                key={job.id}
                onClick={() => openJobDrawer(job)}
                className="surface-card rounded-2xl p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold truncate">{job.companyName}</p>
                      {getUrgencyBadge(job)}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {job.jobRole}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-medium px-2 py-0.5 rounded-full border shrink-0 ${
                      JOB_STATUS_COLORS[job.status]
                    }`}
                  >
                    {job.status}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>{job.sourcePlatform}</span>
                  <span className="font-mono">
                    {formatDeadlineLabel(job.applicationDeadline, tz)}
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
                    className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg text-xs border border-[var(--border-subtle)]"
                  >
                    Open Link <ExternalLink className="w-3 h-3" />
                  </a>
                  {JOB_WAITING_STATUSES.includes(job.status) && (
                    <button
                      type="button"
                      onClick={() => handleQuickStatus(job.id, "Applied")}
                      className="flex-1 py-2 rounded-lg text-xs font-medium bg-indigo-600 text-white"
                    >
                      Mark Applied
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Job Detail / Edit Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] h-full flex flex-col shadow-2xl pt-safe">
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {editingJob ? `${editingJob.companyName} — Details` : "Add Job Opportunity"}
              </h3>
              <div className="flex items-center gap-2">
                {editingJob && (
                  <button
                    type="button"
                    onClick={() => handleDeleteJob(editingJob.id)}
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-[var(--bg-elevated)]"
                    title="Delete job"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSaveDrawer}
              className="flex-1 overflow-y-auto p-5 space-y-4 pb-safe"
            >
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
                    className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Job Role
                  </label>
                  <input
                    type="text"
                    value={jobRole}
                    onChange={(e) => setJobRole(e.target.value)}
                    placeholder="Data Analyst"
                    className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Job Application URL *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={jobUrl}
                    onChange={(e) => {
                      setJobUrl(e.target.value);
                      if (!editingJob) {
                        setSourcePlatform(detectSourceFromUrl(e.target.value));
                      }
                    }}
                    className="flex-1 rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                  {jobUrl && (
                    <a
                      href={jobUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-xs"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Source Platform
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
                    Application Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as JobStatus)}
                    className="w-full rounded-lg px-2.5 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  >
                    {JOB_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Application Deadline
                  </label>
                  <input
                    type="date"
                    value={deadlineDate}
                    onChange={(e) => setDeadlineDate(e.target.value)}
                    className="w-full rounded-lg px-2.5 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Deadline Time (IST)
                  </label>
                  <input
                    type="time"
                    value={deadlineTime}
                    onChange={(e) => setDeadlineTime(e.target.value)}
                    className="w-full rounded-lg px-2.5 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={manualOverride}
                  onChange={(e) => setManualOverride(e.target.checked)}
                  className="rounded border-[var(--border-strong)]"
                />
                Manual expiration override (keep open even after deadline passes)
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Location"
                  className="rounded-lg px-3 py-2 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
                <input
                  type="text"
                  value={salary}
                  onChange={(e) => setSalary(e.target.value)}
                  placeholder="Salary (optional)"
                  className="rounded-lg px-3 py-2 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
                <input
                  type="text"
                  value={experienceRequirement}
                  onChange={(e) => setExperienceRequirement(e.target.value)}
                  placeholder="Experience req."
                  className="rounded-lg px-3 py-2 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Push Reminder Schedule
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
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Job Description / Notes
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Requirements, recruiter details, resume version..."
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
                  : editingJob
                  ? "Save Job Changes"
                  : "Save Job Opportunity"}
              </button>

              {editingJob && (
                <>
                  {/* Linked Tasks */}
                  <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
                    <h4 className="text-xs font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500" />
                      Linked Tasks ({linkedTasks.length})
                    </h4>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newLinkedTaskTitle}
                        onChange={(e) => setNewLinkedTaskTitle(e.target.value)}
                        placeholder="Add follow-up or prep task for this job..."
                        className="flex-1 rounded-lg px-2.5 py-1.5 text-xs bg-[var(--bg-app)] border border-[var(--border-subtle)]"
                      />
                      <button
                        type="button"
                        onClick={handleAddLinkedTask}
                        className="px-3 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
                      >
                        Add
                      </button>
                    </div>
                    {linkedTasks.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)]/60"
                      >
                        <span
                          className={
                            t.status === "completed"
                              ? "line-through text-[var(--text-muted)]"
                              : ""
                          }
                        >
                          {t.title}
                        </span>
                        <span className="text-[10px] font-mono text-[var(--text-muted)]">
                          {t.status}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Application History Timeline */}
                  <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
                    <h4 className="text-xs font-semibold flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      Application History
                    </h4>
                    <div className="space-y-2">
                      {history.map((h) => (
                        <div
                          key={h.id}
                          className="text-xs flex items-start justify-between gap-2 text-[var(--text-secondary)]"
                        >
                          <div>
                            <span className="font-medium text-[var(--text-primary)]">
                              {h.toStatus || h.eventType}
                            </span>
                            {h.note && <span className="ml-1.5">— {h.note}</span>}
                          </div>
                          <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0 inline-flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5" />
                            {formatInTz(h.createdAt, "MMM d, h:mm a", tz)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
