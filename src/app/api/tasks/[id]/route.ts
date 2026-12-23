import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { tasks } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import {
  RECURRENCE_OPTIONS,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  type RecurrenceConfig,
  type RecurrenceOption,
} from "@/lib/constants";
import { syncTaskReminders } from "@/lib/reminders-engine";
import {
  computeNextRecurrence,
  zonedDateTimeToUtc,
} from "@/lib/timezone";
import { sanitizeUrl } from "@/lib/url-utils";

const reminderConfigSchema = z.object({
  kind: z.enum([
    "at_time",
    "15m_before",
    "30m_before",
    "1h_before",
    "1d_before",
    "custom",
  ]),
  customIso: z.string().optional(),
});

const recurrenceConfigSchema = z.object({
  consecutiveDays: z.number().int().min(1).max(365).optional(),
  remainingDays: z.number().int().min(0).max(365).optional(),
  customDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
});

const patchTaskSchema = z.object({
  action: z.enum(["complete", "reopen", "reschedule", "duplicate"]).optional(),
  title: z.string().trim().min(1).max(220).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  category: z.enum(TASK_CATEGORIES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  dueDate: z.string().nullable().optional(),
  dueTime: z.string().nullable().optional(),
  reminderOffsets: z.array(reminderConfigSchema).optional(),
  reminderFrequencyMinutes: z.number().int().min(0).max(1440).optional(),
  recurrence: z.enum(RECURRENCE_OPTIONS).optional(),
  recurrenceConfig: recurrenceConfigSchema.optional(),
  status: z.enum(["pending", "completed"]).optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
  url: z.string().trim().max(1000).nullable().optional(),
  linkedJobId: z.string().uuid().nullable().optional(),
  isFocus: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const db = await getDb();

  const [existing] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = patchTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid task update" },
        { status: 400 }
      );
    }

    if (parsed.data.action === "duplicate") {
      const [duplicated] = await db
        .insert(tasks)
        .values({
          userId: user.id,
          title: `${existing.title} (Copy)`,
          description: existing.description,
          category: existing.category,
          priority: existing.priority,
          dueDate: existing.dueDate,
          dueTime: existing.dueTime,
          dueAt: existing.dueAt,
          reminderOffsets: existing.reminderOffsets,
          reminderFrequencyMinutes: existing.reminderFrequencyMinutes,
          recurrence: existing.recurrence,
          recurrenceConfig: existing.recurrenceConfig,
          status: "pending",
          notes: existing.notes,
          url: existing.url,
          linkedJobId: existing.linkedJobId,
          isFocus: false,
        })
        .returning();

      await syncTaskReminders(duplicated, user);
      return NextResponse.json({ task: duplicated });
    }

    const updates: Partial<typeof tasks.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.description !== undefined) {
      updates.description = parsed.data.description;
    }
    if (parsed.data.category !== undefined) updates.category = parsed.data.category;
    if (parsed.data.priority !== undefined) updates.priority = parsed.data.priority;
    if (parsed.data.recurrence !== undefined) updates.recurrence = parsed.data.recurrence;
    if (parsed.data.recurrenceConfig !== undefined) {
      const nextRec = parsed.data.recurrence ?? existing.recurrence;
      const cfg: RecurrenceConfig = { ...parsed.data.recurrenceConfig };
      if (nextRec === "consecutive_days" && cfg.consecutiveDays && cfg.remainingDays === undefined) {
        cfg.remainingDays = cfg.consecutiveDays;
      }
      updates.recurrenceConfig = cfg;
    }
    if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes;
    if (parsed.data.url !== undefined) {
      updates.url = parsed.data.url ? sanitizeUrl(parsed.data.url) : null;
    }
    if (parsed.data.linkedJobId !== undefined) {
      updates.linkedJobId = parsed.data.linkedJobId;
    }
    if (parsed.data.isFocus !== undefined) updates.isFocus = parsed.data.isFocus;
    if (parsed.data.reminderOffsets !== undefined) {
      updates.reminderOffsets = parsed.data.reminderOffsets;
    }
    if (parsed.data.reminderFrequencyMinutes !== undefined) {
      updates.reminderFrequencyMinutes = parsed.data.reminderFrequencyMinutes;
    }

    if (parsed.data.dueDate !== undefined || parsed.data.dueTime !== undefined) {
      const nextDueDate =
        parsed.data.dueDate !== undefined ? parsed.data.dueDate : existing.dueDate;
      const nextDueTime =
        parsed.data.dueTime !== undefined
          ? parsed.data.dueTime
          : existing.dueTime || (nextDueDate ? "18:00" : null);
      updates.dueDate = nextDueDate || null;
      updates.dueTime = nextDueTime || null;
      updates.dueAt = zonedDateTimeToUtc(
        updates.dueDate,
        updates.dueTime,
        user.timezone
      );
    }

    const isCompleting =
      parsed.data.action === "complete" || parsed.data.status === "completed";
    const isReopening =
      parsed.data.action === "reopen" || parsed.data.status === "pending";

    if (isCompleting) {
      updates.status = "completed";
      updates.completedAt = new Date();
    } else if (isReopening) {
      updates.status = "pending";
      updates.completedAt = null;
    }

    const [updated] = await db
      .update(tasks)
      .set(updates)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .returning();

    await syncTaskReminders(updated, user);

    let nextRecurringTask = null;
    if (
      isCompleting &&
      existing.status !== "completed" &&
      updated.recurrence !== "none"
    ) {
      const { nextDateStr, nextConfig } = computeNextRecurrence(
        updated.dueDate,
        updated.recurrence as RecurrenceOption,
        updated.recurrenceConfig as RecurrenceConfig,
        user.timezone
      );

      if (nextDateStr) {
        const nextTimeStr = updated.dueTime || "09:00";
        const nextDueAt = zonedDateTimeToUtc(nextDateStr, nextTimeStr, user.timezone);
        const [createdNext] = await db
          .insert(tasks)
          .values({
            userId: user.id,
            title: updated.title,
            description: updated.description,
            category: updated.category,
            priority: updated.priority,
            dueDate: nextDateStr,
            dueTime: nextTimeStr,
            dueAt: nextDueAt,
            reminderOffsets:
              Array.isArray(updated.reminderOffsets) && updated.reminderOffsets.length > 0
                ? updated.reminderOffsets
                : [{ kind: "at_time" }],
            reminderFrequencyMinutes: updated.reminderFrequencyMinutes,
            recurrence: updated.recurrence,
            recurrenceConfig: nextConfig,
            status: "pending",
            notes: updated.notes,
            url: updated.url,
            linkedJobId: updated.linkedJobId,
            isFocus: false,
          })
          .returning();

        await syncTaskReminders(createdNext, user);
        nextRecurringTask = createdNext;
      }
    }

    return NextResponse.json({ task: updated, nextRecurringTask });
  } catch (err) {
    console.error("Update task error:", err);
    return NextResponse.json({ error: "Failed to update task" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const db = await getDb();

  const deleted = await db
    .delete(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
    .returning();

  if (!deleted[0]) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  return NextResponse.json({ deletedId: id });
}
