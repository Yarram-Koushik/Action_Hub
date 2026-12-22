import { NextResponse } from "next/server";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { addMinutes } from "date-fns";
import { z } from "zod";
import { getDb } from "@/db";
import { notificationLogs, reminders } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { processDueReminders } from "@/lib/reminders-engine";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDb();

  const upcomingReminders = await db
    .select()
    .from(reminders)
    .where(
      and(
        eq(reminders.userId, user.id),
        inArray(reminders.status, ["pending", "snoozed"])
      )
    )
    .orderBy(asc(reminders.scheduledAt))
    .limit(20);

  const logs = await db
    .select()
    .from(notificationLogs)
    .where(eq(notificationLogs.userId, user.id))
    .orderBy(desc(notificationLogs.createdAt))
    .limit(30);

  const unreadCount = logs.filter((l) => !l.isRead).length;

  return NextResponse.json({
    upcomingReminders,
    logs,
    unreadCount,
  });
}

const actionSchema = z.object({
  action: z.enum(["markAllRead", "snooze", "dismiss", "runSweep"]),
  reminderId: z.string().uuid().optional(),
  snoozeMinutes: z.number().int().min(5).max(1440).optional(),
});

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    const db = await getDb();

    if (parsed.data.action === "markAllRead") {
      await db
        .update(notificationLogs)
        .set({ isRead: true })
        .where(eq(notificationLogs.userId, user.id));
      return NextResponse.json({ ok: true });
    }

    if (parsed.data.action === "runSweep") {
      const result = await processDueReminders();
      return NextResponse.json({ ok: true, result });
    }

    if (parsed.data.action === "snooze" && parsed.data.reminderId) {
      const mins = parsed.data.snoozeMinutes ?? 30;
      const snoozedUntil = addMinutes(new Date(), mins);
      const [updated] = await db
        .update(reminders)
        .set({ status: "snoozed", snoozedUntil })
        .where(
          and(
            eq(reminders.id, parsed.data.reminderId),
            eq(reminders.userId, user.id)
          )
        )
        .returning();
      return NextResponse.json({ ok: true, reminder: updated });
    }

    if (parsed.data.action === "dismiss" && parsed.data.reminderId) {
      const [updated] = await db
        .update(reminders)
        .set({ status: "dismissed" })
        .where(
          and(
            eq(reminders.id, parsed.data.reminderId),
            eq(reminders.userId, user.id)
          )
        )
        .returning();
      return NextResponse.json({ ok: true, reminder: updated });
    }

    return NextResponse.json({ error: "Missing reminderId" }, { status: 400 });
  } catch (err) {
    console.error("Notifications action error:", err);
    return NextResponse.json({ error: "Action failed" }, { status: 500 });
  }
}
