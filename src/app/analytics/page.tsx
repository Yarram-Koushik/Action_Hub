"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Briefcase, CheckCircle2, TrendingUp } from "lucide-react";
import { useAuth } from "@/components/AuthContext";

interface AnalyticsPayload {
  summary: {
    tasksCompletedThisWeek: number;
    tasksPending: number;
    tasksOverdue: number;
    jobsSaved: number;
    applicationsSubmitted: number;
    jobsWaiting: number;
    interviewsAndOffers: number;
    offersReceived: number;
    expiredJobs: number;
    submissionRate: number;
  };
  conversionFunnel: Array<{ stage: string; count: number }>;
  weeklyTrend: Array<{
    date: string;
    day: string;
    completedTasks: number;
    createdTasks: number;
    applicationsSubmitted: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    total: number;
    pending: number;
    completed: number;
  }>;
}

export default function AnalyticsPage() {
  const { refreshTrigger } = useAuth();
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    try {
      const res = await fetch("/api/analytics", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, refreshTrigger]);

  if (loading || !data) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-24 rounded-2xl bg-[var(--bg-elevated)]" />
        <div className="h-64 rounded-2xl bg-[var(--bg-elevated)]" />
      </div>
    );
  }

  const maxTrendVal = Math.max(
    1,
    ...data.weeklyTrend.map((d) =>
      Math.max(d.completedTasks, d.applicationsSubmitted)
    )
  );
  const maxFunnelVal = Math.max(
    1,
    ...data.conversionFunnel.map((f) => f.count)
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Productivity Analytics
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Practical weekly execution and job application conversion metrics.
        </p>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Completed (7d)", value: data.summary.tasksCompletedThisWeek },
          { label: "Pending Tasks", value: data.summary.tasksPending },
          { label: "Overdue Tasks", value: data.summary.tasksOverdue },
          { label: "Jobs Saved", value: data.summary.jobsSaved },
          { label: "Apps Submitted", value: data.summary.applicationsSubmitted },
          { label: "Apply Rate", value: `${data.summary.submissionRate}%` },
        ].map((kpi) => (
          <div key={kpi.label} className="surface-card rounded-xl p-3.5">
            <p className="text-[11px] text-[var(--text-muted)]">{kpi.label}</p>
            <p className="text-2xl font-semibold font-mono mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* 7-Day Trend + Job Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-500" />
              <h2 className="text-sm font-semibold">7-Day Productivity Trend</h2>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-indigo-500" /> Tasks Done
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-emerald-500" /> Jobs Applied
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 h-44 items-end pt-4">
            {data.weeklyTrend.map((d) => {
              const taskH = Math.round((d.completedTasks / maxTrendVal) * 100);
              const jobH = Math.round((d.applicationsSubmitted / maxTrendVal) * 100);
              return (
                <div
                  key={d.date}
                  className="flex flex-col items-center gap-2 h-full justify-end"
                >
                  <div className="flex items-end gap-1 h-32 w-full justify-center">
                    <div
                      title={`${d.completedTasks} tasks completed`}
                      style={{ height: `${Math.max(taskH, d.completedTasks > 0 ? 12 : 4)}%` }}
                      className={`w-3 rounded-t ${
                        d.completedTasks > 0
                          ? "bg-indigo-500"
                          : "bg-[var(--border-subtle)]"
                      }`}
                    />
                    <div
                      title={`${d.applicationsSubmitted} applications submitted`}
                      style={{
                        height: `${Math.max(jobH, d.applicationsSubmitted > 0 ? 12 : 4)}%`,
                      }}
                      className={`w-3 rounded-t ${
                        d.applicationsSubmitted > 0
                          ? "bg-emerald-500"
                          : "bg-[var(--border-subtle)]"
                      }`}
                    />
                  </div>
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    {d.day}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Application Conversion Progress */}
        <section className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-emerald-500" />
            <h2 className="text-sm font-semibold">Application Conversion Funnel</h2>
          </div>

          <div className="space-y-3">
            {data.conversionFunnel.map((stage) => {
              const pct = Math.round((stage.count / maxFunnelVal) * 100);
              return (
                <div key={stage.stage} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">{stage.stage}</span>
                    <span className="font-mono font-medium">{stage.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-indigo-500 transition-all"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Category Breakdown */}
      <section className="surface-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-amber-500" />
          <h2 className="text-sm font-semibold">Tasks by Category</h2>
        </div>

        {data.categoryBreakdown.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4">
            Create tasks across categories to see completion breakdown here.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.categoryBreakdown.map((c) => (
              <div
                key={c.category}
                className="rounded-xl p-3 bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] space-y-1.5"
              >
                <p className="text-xs font-medium">{c.category}</p>
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>{c.pending} pending</span>
                  <span className="inline-flex items-center gap-1 text-emerald-500">
                    <CheckCircle2 className="w-3 h-3" />
                    {c.completed} done
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
