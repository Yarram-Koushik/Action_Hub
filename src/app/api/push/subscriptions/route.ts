import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

const subSchema = z.object({
  endpoint: z.string().url("Valid push endpoint required"),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
  deviceLabel: z.string().max(120).optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDb();
  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, user.id))
    .orderBy(desc(pushSubscriptions.createdAt));

  return NextResponse.json({ subscriptions: subs });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = subSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid push subscription" },
        { status: 400 }
      );
    }

    const userAgent = req.headers.get("user-agent") || "";
    const inferredLabel =
      parsed.data.deviceLabel ||
      (/iPhone|iPad/i.test(userAgent)
        ? "iPhone / iPad PWA"
        : /Android/i.test(userAgent)
        ? "Android Device"
        : /Mac/i.test(userAgent)
        ? "macOS Browser"
        : /Windows/i.test(userAgent)
        ? "Windows Browser"
        : "Web Browser");

    const db = await getDb();
    const existing = await db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, parsed.data.endpoint))
      .limit(1);

    if (existing[0]) {
      const [updated] = await db
        .update(pushSubscriptions)
        .set({
          userId: user.id,
          p256dh: parsed.data.keys.p256dh,
          auth: parsed.data.keys.auth,
          deviceLabel: inferredLabel,
          userAgent,
          isActive: true,
          lastError: null,
        })
        .where(eq(pushSubscriptions.id, existing[0].id))
        .returning();

      return NextResponse.json({ subscription: updated });
    }

    const [created] = await db
      .insert(pushSubscriptions)
      .values({
        userId: user.id,
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        deviceLabel: inferredLabel,
        userAgent,
        isActive: true,
      })
      .returning();

    return NextResponse.json({ subscription: created }, { status: 201 });
  } catch (err) {
    console.error("Save push subscription error:", err);
    return NextResponse.json(
      { error: "Failed to save push subscription" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    const endpoint = url.searchParams.get("endpoint");
    const db = await getDb();

    if (id) {
      await db
        .delete(pushSubscriptions)
        .where(and(eq(pushSubscriptions.id, id), eq(pushSubscriptions.userId, user.id)));
      return NextResponse.json({ ok: true });
    }

    if (endpoint) {
      await db
        .delete(pushSubscriptions)
        .where(
          and(
            eq(pushSubscriptions.endpoint, endpoint),
            eq(pushSubscriptions.userId, user.id)
          )
        );
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      { error: "Specify id or endpoint to remove" },
      { status: 400 }
    );
  } catch (err) {
    console.error("Delete subscription error:", err);
    return NextResponse.json(
      { error: "Failed to remove subscription" },
      { status: 500 }
    );
  }
}
