import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { jobs, reminders, tasks } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { type RecurrenceConfig, type RecurrenceOption } from "@/lib/constants";
import { autoExpireUserJobs } from "@/lib/job-maintenance";
import {
  projectFutureRecurrenceDates,
  utcToZonedDateStr,
  utcToZonedTimeStr,
} from "@/lib/timezone";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await autoExpireUserJobs(user.id);

  const db = await getDb();
  const tz = user.timezone || "Asia/Kolkata";

  const [userTasks, userJobs, userReminders] = await Promise.all([
    db.select().from(tasks).where(eq(tasks.userId, user.id)),
    db.select().from(jobs).where(eq(jobs.userId, user.id)),
    db
      .select()
      .from(reminders)
      .where(
        and(
          eq(reminders.userId, user.id),
          inArray(reminders.status, ["pending", "snoozed"])
        )
      ),
  ]);

  const taskEvents = userTasks
    .filter((t) => t.dueDate || t.dueAt)
    .map((t) => ({
      id: `task-${t.id}`,
      entityId: t.id,
      kind: "task" as const,
      title: t.title,
      category: t.category,
      priority: t.priority,
      status: t.status,
      dateStr: t.dueDate || utcToZonedDateStr(t.dueAt, tz),
      timeStr: t.dueTime || (t.dueAt ? utcToZonedTimeStr(t.dueAt, tz) : "09:00"),
      isoAt: t.dueAt ? t.dueAt.toISOString() : null,
      url: t.url,
      description: t.description,
      linkedJobId: t.linkedJobId,
      reminderFrequencyMinutes: t.reminderFrequencyMinutes,
      recurrence: t.recurrence,
    }));

  // Project upcoming recurring dates onto the calendar for active repeating tasks
  const projectedTaskEvents = userTasks
    .filter(
      (t) =>
        t.status === "pending" &&
        t.recurrence !== "none" &&
        (t.dueDate || t.dueAt)
    )
    .flatMap((t) => {
      const startDate = t.dueDate || utcToZonedDateStr(t.dueAt, tz);
      const timeStr =
        t.dueTime || (t.dueAt ? utcToZonedTimeStr(t.dueAt, tz) : "09:00");
      const futureDates = projectFutureRecurrenceDates(
        startDate,
        t.recurrence as RecurrenceOption,
        t.recurrenceConfig as RecurrenceConfig,
        tz,
        35
      );
      return futureDates.map((d) => ({
        id: `task-${t.id}-proj-${d}`,
        entityId: t.id,
        kind: "task" as const,
        title: t.title,
        category: t.category,
        priority: t.priority,
        status: "pending",
        dateStr: d,
        timeStr,
        isoAt: null,
        url: t.url,
        description: t.description,
        linkedJobId: t.linkedJobId,
        reminderFrequencyMinutes: t.reminderFrequencyMinutes,
        recurrence: t.recurrence,
        isProjected: true,
      }));
    });

  const events = [
    ...taskEvents,
    ...projectedTaskEvents,
    ...userJobs
      .filter((j) => j.remindAt || j.applicationDeadline)
      .map((j) => {
        const targetAt = (j.remindAt || j.applicationDeadline)!;
        return {
          id: `job-${j.id}`,
          entityId: j.id,
          kind: "job" as const,
          title:
            j.jobRole && j.jobRole !== "Saved Link" && j.jobRole !== "Open Position"
              ? `${j.companyName} — ${j.jobRole}`
              : j.companyName,
          category: "Job Applications" as const,
          priority: j.priority || "Medium",
          status: j.status,
          dateStr: utcToZonedDateStr(targetAt, tz),
          timeStr: utcToZonedTimeStr(targetAt, tz),
          isoAt: targetAt.toISOString(),
          url: j.jobUrl,
          description: j.notes,
          sourcePlatform: j.sourcePlatform,
          reminderFrequencyMinutes: j.reminderFrequencyMinutes,
        };
      }),
    ...userReminders.map((r) => ({
      id: `rem-${r.id}`,
      entityId: r.id,
      kind: "reminder" as const,
      title: `Reminder: ${r.title}`,
      category: "Important Follow-ups" as const,
      priority: r.priority || "Medium",
      status: r.status,
      dateStr: utcToZonedDateStr(r.scheduledAt, tz),
      timeStr: utcToZonedTimeStr(r.scheduledAt, tz),
      isoAt: r.scheduledAt.toISOString(),
      url: r.actionUrl,
      description: r.body,
    })),
  ];

  return NextResponse.json({ events, timezone: tz });
}
