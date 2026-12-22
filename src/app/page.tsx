"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Bell,
  Briefcase,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Star,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastProvider";
import {
  CATEGORY_COLORS,
  JOB_STATUS_COLORS,
  PRIORITY_COLORS,
  type JobStatus,
  type TaskCategory,
  type TaskPriority,
} from "@/lib/constants";
import { formatDeadlineLabel, formatInTz } from "@/lib/timezone";

interface DashboardPayload {
  greeting: string;
  todayLabel: string;
  timezone: string;
  stats: {
    totalPendingTasks: number;
    completedToday: number;
    overdueTasks: number;
    upcomingDeadlines: number;
    jobsWaitingToApply: number;
    immediateAttention: number;
    upcomingReminders: number;
  };
  todaysFocus: Array<{
    id: string;
    title: string;
    description: string | null;
    category: TaskCategory;
    priority: TaskPriority;
    dueAt: string | null;
    url: string | null;
    isFocus: boolean;
  }>;
  applyTodayJobs: Array<{
    id: string;
    companyName: string;
    jobRole: string;
    jobUrl: string;
    sourcePlatform: string;
    applicationDeadline: string | null;
    status: JobStatus;
    location: string | null;
  }>;
  immediateAttentionTasks: Array<{
    id: string;
    title: string;
    category: TaskCategory;
    priority: TaskPriority;
    dueAt: string | null;
    url: string | null;
  }>;
  upcomingDeadlines: Array<{
    id: string;
    kind: "task" | "job";
    title: string;
    subtitle: string;
    priority: string;
    deadlineAt: string | null;
    href: string;
  }>;
  upcomingReminders: Array<{
    id: string;
    title: string;
    body: string;
    scheduledAt: string;
    actionUrl: string;
  }>;
}

export default function DashboardPage() {
  const { user, refreshTrigger, triggerRefresh } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshTrigger]);

  async function completeTask(id: string) {
    const res = await fetch(`/api/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "complete" }),
    });
    if (res.ok) {
      toast("Task marked completed", "success");
      triggerRefresh();
    }
  }

  async function markJobApplied(id: string) {
    const res = await fetch(`/api/jobs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "Applied",
        historyNote: "Marked Applied from Dashboard Apply Today queue",
      }),
    });
    if (res.ok) {
      toast("Job updated to Applied", "success");
      triggerRefresh();
    }
  }

  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-14 w-72 rounded-xl bg-[var(--bg-elevated)]" />
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-20 rounded-xl bg-[var(--bg-elevated)]" />
          ))}
        </div>
        <div className="h-44 rounded-2xl bg-[var(--bg-elevated)]" />
      </div>
    );
  }

  const statCards = [
    {
      label: "Pending Tasks",
      value: data.stats.totalPendingTasks,
      href: "/tasks",
      tone: "text-[var(--text-primary)]",
    },
    {
      label: "Completed Today",
      value: data.stats.completedToday,
      href: "/tasks?tab=completed",
      tone: "text-emerald-500",
    },
    {
      label: "Overdue",
      value: data.stats.overdueTasks,
      href: "/tasks?deadline=overdue",
      tone: data.stats.overdueTasks > 0 ? "text-rose-500" : "text-[var(--text-primary)]",
    },
    {
      label: "Jobs to Apply",
      value: data.stats.jobsWaitingToApply,
      href: "/jobs?applyToday=true",
      tone: "text-indigo-500",
    },
    {
      label: "Upcoming Deadlines",
      value: data.stats.upcomingDeadlines,
      href: "/calendar",
      tone: "text-[var(--text-primary)]",
    },
    {
      label: "Active Reminders",
      value: data.stats.upcomingReminders,
      href: "/settings",
      tone: "text-[var(--text-primary)]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-[var(--text-muted)]">
            {data.todayLabel} · {data.timezone}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight mt-0.5">
            {data.greeting}, {user?.name?.split(" ")[0] || "there"}
          </h1>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <Link
            href="/analytics"
            className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition"
          >
            View Analytics
          </Link>
          <Link
            href="/jobs"
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition"
          >
            Job Inbox ({data.stats.jobsWaitingToApply})
          </Link>
        </div>
      </div>

      {/* Compact Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {statCards.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="surface-card rounded-xl p-3.5 hover:border-[var(--border-strong)] transition group"
          >
            <p className="text-[11px] font-medium text-[var(--text-muted)]">
              {s.label}
            </p>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className={`text-2xl font-semibold tracking-tight font-mono ${s.tone}`}>
                {s.value}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition" />
            </div>
          </Link>
        ))}
      </div>

      {/* Today's Focus — Top 3 Priority Tasks */}
      <section className="surface-card rounded-2xl p-4 md:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-indigo-500/12 text-indigo-500">
              <Star className="w-3.5 h-3.5" />
            </span>
            <div>
              <h2 className="text-sm font-semibold">Today&apos;s Focus</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Your 3 highest-leverage tasks right now
              </p>
            </div>
          </div>
          <Link
            href="/tasks"
            className="text-xs font-medium text-indigo-500 hover:text-indigo-400 whitespace-nowrap shrink-0"
          >
            All Tasks →
          </Link>
        </div>

        {data.todaysFocus.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
            You&apos;re clear! Add tasks via Quick Capture or pin tasks to Today&apos;s Focus.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {data.todaysFocus.map((task, idx) => {
              const isOverdue = task.dueAt && new Date(task.dueAt) < new Date();
              const catColor =
                CATEGORY_COLORS[task.category]?.dot || "bg-zinc-500";
              return (
                <div
                  key={task.id}
                  className="rounded-xl p-3.5 bg-[var(--bg-elevated)]/55 border border-[var(--border-subtle)] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                        Focus #{idx + 1}
                      </span>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                          PRIORITY_COLORS[task.priority]
                        }`}
                      >
                        {task.priority}
                      </span>
                    </div>
                    <p className="text-sm font-medium leading-snug">{task.title}</p>
                    {task.description && (
                      <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                        {task.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${catColor}`} />
                      <span
                        className={`text-[11px] truncate ${
                          isOverdue ? "text-rose-500 font-medium" : "text-[var(--text-muted)]"
                        }`}
                      >
                        {task.dueAt
                          ? formatDeadlineLabel(task.dueAt, data.timezone)
                          : task.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {task.url && (
                        <a
                          href={task.url}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                          title="Open link"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => completeTask(task.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-emerald-500/40 hover:text-emerald-500 transition"
                      >
                        <Check className="w-3 h-3" />
                        Done
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Apply Today + Immediate Attention Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Apply Today Job Queue */}
        <section className="surface-card rounded-2xl p-4 md:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-indigo-500" />
              <h2 className="text-sm font-semibold">Apply Today</h2>
            </div>
            <Link
              href="/jobs"
              className="text-xs font-medium text-indigo-500 hover:text-indigo-400 whitespace-nowrap shrink-0"
            >
              Manage Jobs →
            </Link>
          </div>

          {data.applyTodayJobs.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">
              No pending job applications waiting. Paste any link via Quick Capture!
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {data.applyTodayJobs.map((job) => (
                <div
                  key={job.id}
                  className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium truncate">
                        {job.companyName}
                      </p>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                          JOB_STATUS_COLORS[job.status]
                        }`}
                      >
                        {job.status}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {job.jobRole} · {job.sourcePlatform}
                    </p>
                    <p className="text-[11px] font-mono text-[var(--text-muted)]">
                      Deadline: {formatDeadlineLabel(job.applicationDeadline, data.timezone)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={job.jobUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                    >
                      Open
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => markJobApplied(job.id)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white transition"
                    >
                      Applied
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Immediate Attention & Overdue */}
        <section className="surface-card rounded-2xl p-4 md:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-rose-500" />
              <h2 className="text-sm font-semibold">Requires Immediate Attention</h2>
            </div>
            <Link
              href="/tasks"
              className="text-xs font-medium text-indigo-500 hover:text-indigo-400 whitespace-nowrap shrink-0"
            >
              Open Tasks →
            </Link>
          </div>

          {data.immediateAttentionTasks.length === 0 ? (
            <div className="py-6 text-center space-y-1">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 mx-auto" />
              <p className="text-xs text-[var(--text-muted)]">
                No overdue or critical tasks requiring immediate action.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {data.immediateAttentionTasks.map((task) => {
                const overdue = task.dueAt && new Date(task.dueAt) < new Date();
                return (
                  <div
                    key={task.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        {overdue && (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        )}
                        <p className="text-sm font-medium truncate">{task.title}</p>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>{task.category}</span>
                        <span>·</span>
                        <span className={overdue ? "text-rose-500 font-medium" : ""}>
                          {overdue ? "Overdue: " : "Due: "}
                          {formatDeadlineLabel(task.dueAt, data.timezone)}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => completeTask(task.id)}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
                    >
                      <Check className="w-3 h-3 text-emerald-500" />
                      Done
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Upcoming Deadlines & Upcoming Reminders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="surface-card rounded-2xl p-4 md:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-semibold">Upcoming Deadlines (7 Days)</h2>
            </div>
            <Link
              href="/calendar"
              className="text-xs font-medium text-indigo-500 hover:text-indigo-400 whitespace-nowrap shrink-0"
            >
              Calendar →
            </Link>
          </div>
          {data.upcomingDeadlines.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-4 text-center">
              No deadlines in the next 7 days.
            </p>
          ) : (
            <div className="space-y-2">
              {data.upcomingDeadlines.map((item) => (
                <Link
                  key={`${item.kind}-${item.id}`}
                  href={item.href}
                  className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] transition"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">{item.title}</p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">
                      {item.subtitle}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--text-secondary)] shrink-0">
                    {formatDeadlineLabel(item.deadlineAt, data.timezone)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="surface-card rounded-2xl p-4 md:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-emerald-500" />
              <h2 className="text-sm font-semibold">Scheduled Push Reminders</h2>
            </div>
            <Link
              href="/settings"
              className="text-xs font-medium text-indigo-500 hover:text-indigo-400 whitespace-nowrap shrink-0"
            >
              iPhone Push Setup →
            </Link>
          </div>
          {data.upcomingReminders.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-4 text-center">
              No pending reminders queued. Add due times to tasks or jobs to schedule alerts.
            </p>
          ) : (
            <div className="space-y-2">
              {data.upcomingReminders.map((rem) => (
                <Link
                  key={rem.id}
                  href={rem.actionUrl}
                  className="block rounded-xl px-3 py-2 border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{rem.title}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)]">
                      <Clock className="w-3 h-3" />
                      {formatInTz(rem.scheduledAt, "MMM d, h:mm a", data.timezone)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-1 mt-0.5">
                    {rem.body}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
