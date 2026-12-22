import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { deliverPushPayloadToUser } from "@/lib/reminders-engine";

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDb();
  const activeSubs = await db
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.userId, user.id),
        eq(pushSubscriptions.isActive, true)
      )
    );

  if (activeSubs.length === 0) {
    return NextResponse.json(
      {
        error:
          "This device is not connected yet. Tap 'Connect This Phone' first.",
      },
      { status: 400 }
    );
  }

  const result = await deliverPushPayloadToUser({
    userId: user.id,
    title: "ACTIONHUB TEST NOTIFICATION",
    body: "Push notifications are active on this device. You will receive job & task reminders here.",
    actionUrl: "/settings",
    tag: `test:${user.id}:${Date.now()}`,
  });

  return NextResponse.json({ ok: result.delivered > 0, result });
}
