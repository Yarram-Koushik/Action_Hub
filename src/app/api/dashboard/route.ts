import { NextResponse } from "next/server";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { addHours, addDays } from "date-fns";
import { getDb } from "@/db";
import { jobs, reminders, tasks } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { JOB_WAITING_STATUSES } from "@/lib/constants";
import { autoExpireUserJobs } from "@/lib/job-maintenance";
import {
  formatReadableToday,
  getGreeting,
  getTodayDateStr,
  utcToZonedDateStr,
} from "@/lib/timezone";

const PRIORITY_WEIGHT: Record<string, number> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await autoExpireUserJobs(user.id);

  const db = await getDb();
  const tz = user.timezone || "Asia/Kolkata";
  const now = new Date();
  const todayStr = getTodayDateStr(tz);
  const next48Hours = addHours(now, 48);
  const next7Days = addDays(now, 7);

  const allTasks = await db
    .select()
    .from(tasks)
    .where(eq(tasks.userId, user.id));

  const allJobs = await db
    .select()
    .from(jobs)
    .where(eq(jobs.userId, user.id));

  const upcomingReminders = await db
    .select()
    .from(reminders)
    .where(
      and(
        eq(reminders.userId, user.id),
        inArray(reminders.status, ["pending", "snoozed"]),
        gte(reminders.scheduledAt, new Date(now.getTime() - 60_000))
      )
    )
    .orderBy(asc(reminders.scheduledAt))
    .limit(8);

  const pendingTasks = allTasks.filter((t) => t.status === "pending");
  const completedToday = allTasks.filter(
    (t) =>
      t.status === "completed" &&
      t.completedAt &&
      utcToZonedDateStr(t.completedAt, tz) === todayStr
  );
  const overdueTasks = pendingTasks.filter((t) => t.dueAt && t.dueAt < now);
  const dueSoonTasks = pendingTasks.filter(
    (t) => t.dueAt && t.dueAt >= now && t.dueAt <= next7Days
  );

  const jobsWaiting = allJobs.filter((j) =>
    JOB_WAITING_STATUSES.includes(j.status as (typeof JOB_WAITING_STATUSES)[number])
  );
  const jobsApproachingDeadline = jobsWaiting.filter(
    (j) =>
      j.applicationDeadline &&
      j.applicationDeadline >= now &&
      j.applicationDeadline <= next7Days
  );

  const immediateAttentionTasks = pendingTasks
    .filter(
      (t) =>
        (t.dueAt && t.dueAt <= next48Hours) ||
        t.priority === "Critical"
    )
    .sort((a, b) => {
      const aOverdue = a.dueAt && a.dueAt < now ? 1 : 0;
      const bOverdue = b.dueAt && b.dueAt < now ? 1 : 0;
      if (aOverdue !== bOverdue) return bOverdue - aOverdue;
      const pw = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
      if (pw !== 0) return pw;
      return (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity);
    })
    .slice(0, 6);

  const todaysFocus = [...pendingTasks]
    .sort((a, b) => {
      if (a.isFocus !== b.isFocus) return a.isFocus ? -1 : 1;
      const aOverdue = a.dueAt && a.dueAt < now ? 1 : 0;
      const bOverdue = b.dueAt && b.dueAt < now ? 1 : 0;
      if (aOverdue !== bOverdue) return bOverdue - aOverdue;
      const pw = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
      if (pw !== 0) return pw;
      return (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity);
    })
    .slice(0, 3);

  const applyTodayJobs = [...jobsWaiting]
    .sort((a, b) => {
      const aTime = a.applicationDeadline?.getTime() ?? Infinity;
      const bTime = b.applicationDeadline?.getTime() ?? Infinity;
      return aTime - bTime;
    })
    .slice(0, 6);

  const upcomingDeadlines = [
    ...dueSoonTasks.map((t) => ({
      id: t.id,
      kind: "task" as const,
      title: t.title,
      subtitle: t.category,
      priority: t.priority,
      deadlineAt: t.dueAt,
      href: `/tasks?highlight=${t.id}`,
    })),
    ...jobsApproachingDeadline.map((j) => ({
      id: j.id,
      kind: "job" as const,
      title: `${j.jobRole} at ${j.companyName}`,
      subtitle: `${j.sourcePlatform} · ${j.status}`,
      priority: "High",
      deadlineAt: j.applicationDeadline,
      href: `/jobs?highlight=${j.id}`,
    })),
  ]
    .sort(
      (a, b) =>
        (a.deadlineAt?.getTime() ?? Infinity) -
        (b.deadlineAt?.getTime() ?? Infinity)
    )
    .slice(0, 8);

  return NextResponse.json({
    greeting: getGreeting(tz),
    todayLabel: formatReadableToday(tz),
    timezone: tz,
    stats: {
      totalPendingTasks: pendingTasks.length,
      completedToday: completedToday.length,
      overdueTasks: overdueTasks.length,
      upcomingDeadlines: upcomingDeadlines.length,
      jobsWaitingToApply: jobsWaiting.length,
      immediateAttention: immediateAttentionTasks.length,
      upcomingReminders: upcomingReminders.length,
    },
    todaysFocus,
    applyTodayJobs,
    immediateAttentionTasks,
    upcomingDeadlines,
    upcomingReminders,
  });
}
