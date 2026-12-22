import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { deliverPushPayloadToUser } from "@/lib/reminders-engine";

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await deliverPushPayloadToUser({
    userId: user.id,
    title: "ACTIONHUB TEST NOTIFICATION",
    body: "Push notifications are active for your ActionHub workspace. You'll receive job deadline and task reminders here.",
    actionUrl: "/settings",
    tag: `test:${user.id}:${Date.now()}`,
  });

  if (result.noSubscription) {
    return NextResponse.json(
      {
        error:
          "No active push device is registered yet. Enable Push Notifications on this device or your iPhone Home Screen PWA first.",
        result,
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: result.delivered > 0, result });
}
