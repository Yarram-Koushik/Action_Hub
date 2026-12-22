import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { jobs, reminders, tasks } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { autoExpireUserJobs } from "@/lib/job-maintenance";
import { utcToZonedDateStr, utcToZonedTimeStr } from "@/lib/timezone";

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

  const events = [
    ...userTasks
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
      })),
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
          priority: j.status === "Expired" ? "Low" : "High",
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
      priority: "Medium" as const,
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
