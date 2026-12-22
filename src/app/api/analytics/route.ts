import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { addDays, format, subDays } from "date-fns";
import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import { getDb } from "@/db";
import { jobs, tasks } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import {
  JOB_TERMINAL_OR_SUBMITTED_STATUSES,
  JOB_WAITING_STATUSES,
  TASK_CATEGORIES,
} from "@/lib/constants";
import { autoExpireUserJobs } from "@/lib/job-maintenance";
import { getTodayDateStr, utcToZonedDateStr } from "@/lib/timezone";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await autoExpireUserJobs(user.id);

  const db = await getDb();
  const tz = user.timezone || "Asia/Kolkata";
  const now = new Date();
  const weekAgo = subDays(now, 7);

  const allTasks = await db
    .select()
    .from(tasks)
    .where(eq(tasks.userId, user.id));
  const allJobs = await db
    .select()
    .from(jobs)
    .where(eq(jobs.userId, user.id));

  const tasksCompletedThisWeek = allTasks.filter(
    (t) => t.status === "completed" && t.completedAt && t.completedAt >= weekAgo
  ).length;
  const tasksPending = allTasks.filter((t) => t.status === "pending").length;
  const tasksOverdue = allTasks.filter(
    (t) => t.status === "pending" && t.dueAt && t.dueAt < now
  ).length;

  const jobsSaved = allJobs.length;
  const applicationsSubmitted = allJobs.filter((j) =>
    JOB_TERMINAL_OR_SUBMITTED_STATUSES.includes(
      j.status as (typeof JOB_TERMINAL_OR_SUBMITTED_STATUSES)[number]
    )
  ).length;
  const jobsWaiting = allJobs.filter((j) =>
    JOB_WAITING_STATUSES.includes(j.status as (typeof JOB_WAITING_STATUSES)[number])
  ).length;
  const interviewsAndOffers = allJobs.filter(
    (j) => j.status === "Interview Scheduled" || j.status === "Offer Received"
  ).length;
  const offersReceived = allJobs.filter((j) => j.status === "Offer Received").length;
  const expiredJobs = allJobs.filter((j) => j.status === "Expired").length;

  const conversionFunnel = [
    { stage: "Saved Opportunities", count: jobsSaved },
    { stage: "Waiting to Apply", count: jobsWaiting },
    { stage: "Applied / Active", count: applicationsSubmitted },
    { stage: "Interviews / Offers", count: interviewsAndOffers },
    { stage: "Offers Received", count: offersReceived },
  ];

  // Last 7 days productivity trend in user's timezone
  const todayStr = getTodayDateStr(tz);
  const zonedToday = toZonedTime(
    fromZonedTime(`${todayStr}T12:00:00`, tz),
    tz
  );

  const weeklyTrend = [];
  for (let i = 6; i >= 0; i--) {
    const dayDate = addDays(zonedToday, -i);
    const dayStr = format(dayDate, "yyyy-MM-dd");
    const label = formatInTimeZone(
      fromZonedTime(`${dayStr}T12:00:00`, tz),
      tz,
      "EEE"
    );

    const completedCount = allTasks.filter(
      (t) =>
        t.status === "completed" &&
        t.completedAt &&
        utcToZonedDateStr(t.completedAt, tz) === dayStr
    ).length;

    const createdCount = allTasks.filter(
      (t) => utcToZonedDateStr(t.createdAt, tz) === dayStr
    ).length;

    const appliedCount = allJobs.filter(
      (j) => j.appliedAt && utcToZonedDateStr(j.appliedAt, tz) === dayStr
    ).length;

    weeklyTrend.push({
      date: dayStr,
      day: label,
      completedTasks: completedCount,
      createdTasks: createdCount,
      applicationsSubmitted: appliedCount,
    });
  }

  const categoryBreakdown = TASK_CATEGORIES.map((category) => {
    const items = allTasks.filter((t) => t.category === category);
    return {
      category,
      total: items.length,
      pending: items.filter((t) => t.status === "pending").length,
      completed: items.filter((t) => t.status === "completed").length,
    };
  }).filter((c) => c.total > 0);

  return NextResponse.json({
    summary: {
      tasksCompletedThisWeek,
      tasksPending,
      tasksOverdue,
      jobsSaved,
      applicationsSubmitted,
      jobsWaiting,
      interviewsAndOffers,
      offersReceived,
      expiredJobs,
      submissionRate:
        jobsSaved > 0 ? Math.round((applicationsSubmitted / jobsSaved) * 100) : 0,
    },
    conversionFunnel,
    weeklyTrend,
    categoryBreakdown,
  });
}
