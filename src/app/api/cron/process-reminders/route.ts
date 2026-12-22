import { NextResponse } from "next/server";
import { processDueReminders } from "@/lib/reminders-engine";

function isAuthorizedCron(req: Request): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return process.env.NODE_ENV !== "production";
  }
  const auth = req.headers.get("authorization");
  if (auth === `Bearer ${cronSecret}`) return true;
  const headerSecret = req.headers.get("x-cron-secret");
  if (headerSecret === cronSecret) return true;
  return false;
}

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await processDueReminders();
  return NextResponse.json({ ok: true, timestamp: new Date().toISOString(), ...result });
}

export async function POST(req: Request) {
  return GET(req);
}
