"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Bell,
  Briefcase,
  CalendarDays,
  Check,
  CheckSquare,
  ExternalLink,
  Plus,
  Star,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastProvider";
import { formatDeadlineLabel } from "@/lib/timezone";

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
    category: string;
    priority: string;
    dueAt: string | null;
    url: string | null;
  }>;
  applyTodayJobs: Array<{
    id: string;
    companyName: string;
    jobRole: string;
    jobUrl: string;
    sourcePlatform: string;
    applicationDeadline: string | null;
    status: string;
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
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshTrigger]);

  function openQuickAdd(tab: "job" | "task") {
    window.dispatchEvent(
      new CustomEvent("actionhub:open-capture", { detail: { tab } })
    );
  }

  async function completeTask(id: string) {
    const res = await fetch(`/api/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "complete" }),
    });
    if (res.ok) {
      toast("Done!", "success");
      triggerRefresh();
    }
  }

  async function markJobApplied(id: string) {
    const res = await fetch(`/api/jobs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "Applied" }),
    });
    if (res.ok) {
      toast("Marked as Applied!", "success");
      triggerRefresh();
    }
  }

  if (loading || !data) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-14 w-64 rounded-2xl bg-[var(--bg-elevated)]" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-24 rounded-3xl bg-[var(--bg-elevated)]" />
          <div className="h-24 rounded-3xl bg-[var(--bg-elevated)]" />
        </div>
        <div className="h-44 rounded-3xl bg-[var(--bg-elevated)]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div>
        <p className="text-xs font-medium text-[var(--text-muted)]">
          {data.todayLabel}
        </p>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight mt-0.5">
          {data.greeting}, {user?.name?.split(" ")[0] || "there"}
        </h1>
      </div>

      {/* 2 Big Clear Action Tiles */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => openQuickAdd("job")}
          className="surface-card rounded-3xl p-4 md:p-5 text-left hover:border-indigo-500/60 active:scale-[0.99] transition flex flex-col gap-3"
        >
          <span className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
            <Briefcase className="w-6 h-6" />
          </span>
          <div>
            <p className="text-sm md:text-base font-semibold">Save a Job</p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Paste link &amp; set reminder
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => openQuickAdd("task")}
          className="surface-card rounded-3xl p-4 md:p-5 text-left hover:border-emerald-500/60 active:scale-[0.99] transition flex flex-col gap-3"
        >
          <span className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
            <CheckSquare className="w-6 h-6" />
          </span>
          <div>
            <p className="text-sm md:text-base font-semibold">Add a Task</p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              To-do with alarm alert
            </p>
          </div>
        </button>
      </div>

      {/* Simple 3-Number Overview Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <Link
          href="/tasks"
          className="surface-card rounded-2xl px-3.5 py-3 text-center hover:border-[var(--border-strong)] transition"
        >
          <p className="text-xl font-semibold font-mono">
            {data.stats.totalPendingTasks}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Tasks Left
          </p>
        </Link>
        <Link
          href="/jobs"
          className="surface-card rounded-2xl px-3.5 py-3 text-center hover:border-[var(--border-strong)] transition"
        >
          <p className="text-xl font-semibold font-mono text-indigo-500">
            {data.stats.jobsWaitingToApply}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Jobs to Apply
          </p>
        </Link>
        <Link
          href="/tasks"
          className="surface-card rounded-2xl px-3.5 py-3 text-center hover:border-[var(--border-strong)] transition"
        >
          <p className="text-xl font-semibold font-mono text-emerald-500">
            {data.stats.completedToday}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Done Today
          </p>
        </Link>
      </div>

      {/* Today's Top 3 Tasks */}
      <section className="surface-card rounded-3xl p-4 md:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-amber-500/12 text-amber-500 flex items-center justify-center">
              <Star className="w-4 h-4" />
            </span>
            <h2 className="text-base font-semibold">Today&apos;s Focus</h2>
          </div>
          <Link
            href="/tasks"
            className="text-xs font-medium text-indigo-500 whitespace-nowrap"
          >
            All Tasks →
          </Link>
        </div>

        {data.todaysFocus.length === 0 ? (
          <button
            type="button"
            onClick={() => openQuickAdd("task")}
            className="w-full rounded-2xl border border-dashed border-[var(--border-strong)] p-5 text-center space-y-1.5 hover:bg-[var(--bg-elevated)]/40 transition"
          >
            <Plus className="w-5 h-5 text-indigo-500 mx-auto" />
            <p className="text-sm font-medium">Nothing urgent right now</p>
            <p className="text-xs text-[var(--text-muted)]">
              Tap here to add a task or reminder
            </p>
          </button>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {data.todaysFocus.map((task) => {
              const isOverdue = task.dueAt && new Date(task.dueAt) < new Date();
              return (
                <div
                  key={task.id}
                  className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => completeTask(task.id)}
                      className="w-7 h-7 rounded-full border-2 border-[var(--border-strong)] hover:border-emerald-500 hover:bg-emerald-500/10 flex items-center justify-center shrink-0 transition"
                      aria-label="Complete task"
                    >
                      <Check className="w-3.5 h-3.5 text-transparent hover:text-emerald-500" />
                    </button>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{task.title}</p>
                      <p
                        className={`text-xs ${
                          isOverdue ? "text-rose-500 font-medium" : "text-[var(--text-muted)]"
                        }`}
                      >
                        {task.dueAt
                          ? `${isOverdue ? "Overdue · " : ""}${formatDeadlineLabel(
                              task.dueAt,
                              data.timezone
                            )}`
                          : task.category}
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
      </section>

      {/* Jobs Waiting to Apply */}
      <section className="surface-card rounded-3xl p-4 md:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-indigo-500/12 text-indigo-500 flex items-center justify-center">
              <Briefcase className="w-4 h-4" />
            </span>
            <h2 className="text-base font-semibold">Apply Today</h2>
          </div>
          <Link
            href="/jobs"
            className="text-xs font-medium text-indigo-500 whitespace-nowrap"
          >
            All Jobs →
          </Link>
        </div>

        {data.applyTodayJobs.length === 0 ? (
          <button
            type="button"
            onClick={() => openQuickAdd("job")}
            className="w-full rounded-2xl border border-dashed border-[var(--border-strong)] p-5 text-center space-y-1.5 hover:bg-[var(--bg-elevated)]/40 transition"
          >
            <Plus className="w-5 h-5 text-indigo-500 mx-auto" />
            <p className="text-sm font-medium">No saved jobs waiting</p>
            <p className="text-xs text-[var(--text-muted)]">
              Tap here to paste an Instagram or LinkedIn job link
            </p>
          </button>
        ) : (
          <div className="space-y-2.5">
            {data.applyTodayJobs.slice(0, 4).map((job) => (
              <div
                key={job.id}
                className="rounded-2xl p-3.5 bg-[var(--bg-elevated)]/55 border border-[var(--border-subtle)] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">
                    {job.companyName}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {job.jobRole} · {job.sourcePlatform}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {formatDeadlineLabel(job.applicationDeadline, data.timezone)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={job.jobUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  >
                    Open
                  </a>
                  <button
                    type="button"
                    onClick={() => markJobApplied(job.id)}
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white"
                  >
                    Applied
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Big Friendly Shortcuts for Calendar, Stats, and Push */}
      <div className="grid grid-cols-3 gap-2.5">
        <Link
          href="/calendar"
          className="surface-card rounded-2xl p-3.5 flex flex-col items-center gap-2 text-center hover:border-[var(--border-strong)] transition"
        >
          <CalendarDays className="w-6 h-6 text-indigo-500" />
          <span className="text-xs font-medium">Calendar</span>
        </Link>
        <Link
          href="/analytics"
          className="surface-card rounded-2xl p-3.5 flex flex-col items-center gap-2 text-center hover:border-[var(--border-strong)] transition"
        >
          <BarChart3 className="w-6 h-6 text-emerald-500" />
          <span className="text-xs font-medium">Stats</span>
        </Link>
        <Link
          href="/settings"
          className="surface-card rounded-2xl p-3.5 flex flex-col items-center gap-2 text-center hover:border-[var(--border-strong)] transition"
        >
          <Bell className="w-6 h-6 text-amber-500" />
          <span className="text-xs font-medium">Push &amp; Alarm</span>
        </Link>
      </div>
    </div>
  );
}
