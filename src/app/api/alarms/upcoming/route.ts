import { NextResponse } from "next/server";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { addHours } from "date-fns";
import { getDb } from "@/db";
import { reminders } from "@/db/schema";
import { getSessionUser, getUserByShortcutToken } from "@/lib/auth";
import { formatInTz } from "@/lib/timezone";

export async function GET(req: Request) {
  const reqUrl = new URL(req.url);
  const token =
    req.headers.get("x-actionhub-token") || reqUrl.searchParams.get("token");

  const user = token
    ? await getUserByShortcutToken(token)
    : await getSessionUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const hoursParam = Number.parseInt(reqUrl.searchParams.get("hours") || "24", 10);
  const windowHours =
    Number.isFinite(hoursParam) && hoursParam > 0 && hoursParam <= 168
      ? hoursParam
      : 24;

  const now = new Date();
  const until = addHours(now, windowHours);
  const db = await getDb();

  const upcoming = await db
    .select()
    .from(reminders)
    .where(
      and(
        eq(reminders.userId, user.id),
        inArray(reminders.status, ["pending", "snoozed"]),
        gte(reminders.scheduledAt, now),
        lte(reminders.scheduledAt, until)
      )
    )
    .orderBy(asc(reminders.scheduledAt))
    .limit(15);

  const tz = user.timezone || "Asia/Kolkata";
  const alarms = upcoming.map((r) => ({
    id: r.id,
    label: `${r.title}: ${r.body}`.slice(0, 120),
    title: r.title,
    date: formatInTz(r.scheduledAt, "yyyy-MM-dd", tz),
    time24: formatInTz(r.scheduledAt, "HH:mm", tz),
    time12: formatInTz(r.scheduledAt, "h:mm a", tz),
    hour: Number.parseInt(formatInTz(r.scheduledAt, "H", tz), 10),
    minute: Number.parseInt(formatInTz(r.scheduledAt, "m", tz), 10),
    iso: r.scheduledAt.toISOString(),
  }));

  return NextResponse.json({
    timezone: tz,
    count: alarms.length,
    alarms,
  });
}
