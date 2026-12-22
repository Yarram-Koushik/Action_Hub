import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import {
  generateShortcutToken,
  getSessionUser,
  sanitizeUserForClient,
} from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ authenticated: false, user: null });
  }
  return NextResponse.json({
    authenticated: true,
    user: sanitizeUserForClient(user),
  });
}

const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  timezone: z.string().trim().min(1).max(60).optional(),
  overdueFollowupHours: z.number().int().min(1).max(72).optional(),
  maxOverdueFollowups: z.number().int().min(0).max(20).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
  regenerateShortcutToken: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settings" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const updates: Partial<typeof users.$inferInsert> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.timezone !== undefined) updates.timezone = parsed.data.timezone;
    if (parsed.data.overdueFollowupHours !== undefined) {
      updates.overdueFollowupHours = parsed.data.overdueFollowupHours;
    }
    if (parsed.data.maxOverdueFollowups !== undefined) {
      updates.maxOverdueFollowups = parsed.data.maxOverdueFollowups;
    }
    if (parsed.data.theme !== undefined) updates.theme = parsed.data.theme;
    if (parsed.data.regenerateShortcutToken) {
      updates.shortcutToken = generateShortcutToken();
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, user.id))
      .returning();

    return NextResponse.json({ user: sanitizeUserForClient(updated) });
  } catch (err) {
    console.error("Update user error:", err);
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
