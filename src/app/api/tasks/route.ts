import { NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { jobs, tasks } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import {
  RECURRENCE_OPTIONS,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  type RecurrenceConfig,
} from "@/lib/constants";
import { syncTaskReminders } from "@/lib/reminders-engine";
import { getTodayDateStr, zonedDateTimeToUtc } from "@/lib/timezone";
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

const createTaskSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(220),
  description: z.string().trim().max(2000).nullable().optional(),
  category: z.enum(TASK_CATEGORIES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  dueDate: z.string().nullable().optional(),
  dueTime: z.string().nullable().optional(),
  reminderOffsets: z.array(reminderConfigSchema).optional(),
  reminderFrequencyMinutes: z.number().int().min(0).max(1440).optional(),
  recurrence: z.enum(RECURRENCE_OPTIONS).optional(),
  recurrenceConfig: recurrenceConfigSchema.optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
  url: z.string().trim().max(1000).nullable().optional(),
  linkedJobId: z.string().uuid().nullable().optional(),
  isFocus: z.boolean().optional(),
});

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDb();
  const url = new URL(req.url);
  const statusFilter = url.searchParams.get("status") || "all";
  const scopeFilter = url.searchParams.get("scope") || "all";
  const categoryFilter = url.searchParams.get("category") || "all";
  const priorityFilter = url.searchParams.get("priority") || "all";
  const deadlineFilter = url.searchParams.get("deadline") || "all";
  const search = (url.searchParams.get("search") || "").trim().toLowerCase();

  const userTasks = await db
    .select()
    .from(tasks)
    .where(eq(tasks.userId, user.id))
    .orderBy(asc(tasks.dueAt), desc(tasks.createdAt));

  const userJobs = await db
    .select({
      id: jobs.id,
      companyName: jobs.companyName,
      jobRole: jobs.jobRole,
      jobUrl: jobs.jobUrl,
      status: jobs.status,
    })
    .from(jobs)
    .where(eq(jobs.userId, user.id));

  const jobMap = new Map(userJobs.map((j) => [j.id, j]));
  const todayStr = getTodayDateStr(user.timezone);
  const now = new Date();

  const filtered = userTasks.filter((t) => {
    if (statusFilter === "everyday") {
      if (t.status !== "pending" || t.recurrence === "none") return false;
    } else if (statusFilter !== "all" && t.status !== statusFilter) {
      return false;
    }

    // In "today" scope (To Do tab), hide future-scheduled recurring instances until their day arrives
    if (
      scopeFilter === "today" &&
      t.status === "pending" &&
      t.recurrence !== "none" &&
      t.dueDate &&
      t.dueDate > todayStr
    ) {
      return false;
    }

    if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
    if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;

    if (deadlineFilter === "today" && t.dueDate !== todayStr) return false;
    if (
      deadlineFilter === "overdue" &&
      !(t.status === "pending" && t.dueAt && t.dueAt < now)
    ) {
      return false;
    }
    if (
      deadlineFilter === "upcoming" &&
      !(t.status === "pending" && t.dueAt && t.dueAt >= now)
    ) {
      return false;
    }

    if (search) {
      const linked = t.linkedJobId ? jobMap.get(t.linkedJobId) : undefined;
      const hay = `${t.title} ${t.description || ""} ${t.category} ${t.notes || ""} ${
        linked ? `${linked.companyName} ${linked.jobRole}` : ""
      }`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const enriched = filtered.map((t) => ({
    ...t,
    linkedJob: t.linkedJobId ? jobMap.get(t.linkedJobId) ?? null : null,
  }));

  return NextResponse.json({ tasks: enriched });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid task payload" },
        { status: 400 }
      );
    }

    const recurrence = parsed.data.recurrence || "none";
    const rawConfig: RecurrenceConfig = parsed.data.recurrenceConfig || {};
    let dueDate = parsed.data.dueDate?.trim() || null;

    const normalizedConfig: RecurrenceConfig = {};
    if (recurrence === "consecutive_days") {
      const days = rawConfig.consecutiveDays ?? 5;
      normalizedConfig.consecutiveDays = days;
      normalizedConfig.remainingDays = days;
    } else if (recurrence === "custom_dates") {
      const combined = Array.from(
        new Set([...(rawConfig.customDates || []), ...(dueDate ? [dueDate] : [])])
      ).sort();
      normalizedConfig.customDates = combined;
      if (!dueDate && combined.length > 0) {
        dueDate = combined[0];
      } else if (dueDate && combined.length > 0 && combined[0] < dueDate) {
        // Keep the earliest selected custom date as the active occurrence if user didn't force another
        dueDate = combined[0];
      }
    }

    const dueTime = parsed.data.dueTime?.trim() || (dueDate ? "18:00" : null);
    const dueAt = zonedDateTimeToUtc(dueDate, dueTime, user.timezone);
    const reminderOffsets =
      parsed.data.reminderOffsets ??
      (dueAt ? [{ kind: "at_time" as const }] : []);

    const db = await getDb();
    const [created] = await db
      .insert(tasks)
      .values({
        userId: user.id,
        title: parsed.data.title,
        description: parsed.data.description || null,
        category: parsed.data.category || "Personal",
        priority: parsed.data.priority || "Medium",
        dueDate,
        dueTime,
        dueAt,
        reminderOffsets,
        reminderFrequencyMinutes: parsed.data.reminderFrequencyMinutes ?? 0,
        recurrence,
        recurrenceConfig: normalizedConfig,
        status: "pending",
        notes: parsed.data.notes || null,
        url: parsed.data.url ? sanitizeUrl(parsed.data.url) : null,
        linkedJobId: parsed.data.linkedJobId || null,
        isFocus: parsed.data.isFocus ?? false,
      })
      .returning();

    await syncTaskReminders(created, user);

    return NextResponse.json({ task: created }, { status: 201 });
  } catch (err) {
    console.error("Create task error:", err);
    return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  }
}
