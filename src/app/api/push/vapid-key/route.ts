import { NextResponse } from "next/server";
import { isVapidConfigured } from "@/lib/reminders-engine";

export async function GET() {
  return NextResponse.json({
    publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "",
    configured: isVapidConfigured(),
  });
}
