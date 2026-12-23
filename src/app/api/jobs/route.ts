import { NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { jobHistory, jobs, tasks } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import {
  JOB_SOURCES,
  JOB_STATUSES,
  JOB_WAITING_STATUSES,
  TASK_PRIORITIES,
} from "@/lib/constants";
import { autoExpireUserJobs } from "@/lib/job-maintenance";
import { syncJobReminders } from "@/lib/reminders-engine";
import { zonedDateTimeToUtc } from "@/lib/timezone";
import {
  detectSourceFromUrl,
  inferCompanyFromUrl,
  normalizeJobUrl,
  sanitizeUrl,
} from "@/lib/url-utils";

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

const createJobSchema = z.object({
  companyName: z.string().trim().max(140).optional(),
  jobRole: z.string().trim().max(160).optional(),
  jobUrl: z.string().trim().min(3, "Job URL is required").max(1000),
  sourcePlatform: z.enum(JOB_SOURCES).optional(),
  applicationDeadline: z.string().nullable().optional(),
  deadlineDate: z.string().nullable().optional(),
  deadlineTime: z.string().nullable().optional(),
  remindAt: z.string().nullable().optional(),
  remindDate: z.string().nullable().optional(),
  remindTime: z.string().nullable().optional(),
  reminderFrequencyMinutes: z.number().int().min(0).max(1440).optional(),
  location: z.string().trim().max(120).nullable().optional(),
  salary: z.string().trim().max(120).nullable().optional(),
  experienceRequirement: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
  status: z.enum(JOB_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  manualExpirationOverride: z.boolean().optional(),
  reminderOffsets: z.array(reminderConfigSchema).optional(),
});

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await autoExpireUserJobs(user.id);

  const db = await getDb();
  const url = new URL(req.url);
  const sort = url.searchParams.get("sort") || "deadline";
  const statusFilter = url.searchParams.get("status") || "all";
  const sourceFilter = url.searchParams.get("source") || "all";
  const search = (url.searchParams.get("search") || "").trim().toLowerCase();
  const applyTodayOnly = url.searchParams.get("applyToday") === "true";

  const rows = await db
    .select()
    .from(jobs)
    .where(eq(jobs.userId, user.id))
    .orderBy(
      sort === "discovered"
        ? desc(jobs.dateDiscovered)
        : asc(jobs.applicationDeadline)
    );

  const allUserTasks = await db
    .select({
      id: tasks.id,
      linkedJobId: tasks.linkedJobId,
      status: tasks.status,
    })
    .from(tasks)
    .where(eq(tasks.userId, user.id));

  const taskCounts = new Map<string, { total: number; pending: number }>();
  for (const t of allUserTasks) {
    if (!t.linkedJobId) continue;
    const entry = taskCounts.get(t.linkedJobId) || { total: 0, pending: 0 };
    entry.total += 1;
    if (t.status === "pending") entry.pending += 1;
    taskCounts.set(t.linkedJobId, entry);
  }

  let filtered = rows.filter((j) => {
    if (statusFilter !== "all" && j.status !== statusFilter) return false;
    if (sourceFilter !== "all" && j.sourcePlatform !== sourceFilter) return false;
    if (
      applyTodayOnly &&
      !JOB_WAITING_STATUSES.includes(j.status as (typeof JOB_WAITING_STATUSES)[number])
    ) {
      return false;
    }
    if (search) {
      const hay = `${j.companyName} ${j.jobRole} ${j.sourcePlatform} ${j.location || ""} ${j.notes || ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  if (sort === "deadline") {
    filtered = filtered.sort((a, b) => {
      if (!a.applicationDeadline && !b.applicationDeadline) {
        return b.dateDiscovered.getTime() - a.dateDiscovered.getTime();
      }
      if (!a.applicationDeadline) return 1;
      if (!b.applicationDeadline) return -1;
      return a.applicationDeadline.getTime() - b.applicationDeadline.getTime();
    });
  }

  const enriched = filtered.map((j) => ({
    ...j,
    linkedTaskCount: taskCounts.get(j.id)?.total ?? 0,
    pendingTaskCount: taskCounts.get(j.id)?.pending ?? 0,
  }));

  return NextResponse.json({ jobs: enriched });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid job payload" },
        { status: 400 }
      );
    }

    const cleanUrl = sanitizeUrl(parsed.data.jobUrl);
    const normalizedUrl = normalizeJobUrl(cleanUrl);
    const db = await getDb();

    // Prevent duplicate job entries based on normalized URL
    const existing = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.userId, user.id), eq(jobs.normalizedUrl, normalizedUrl)))
      .limit(1);

    if (existing[0]) {
      return NextResponse.json(
        {
          error: "A job opportunity with this URL is already saved in your Job Inbox.",
          existingJob: existing[0],
        },
        { status: 409 }
      );
    }

    let deadlineDateObj: Date | null = null;
    if (parsed.data.applicationDeadline) {
      const d = new Date(parsed.data.applicationDeadline);
      if (!Number.isNaN(d.getTime())) deadlineDateObj = d;
    } else if (parsed.data.deadlineDate) {
      deadlineDateObj = zonedDateTimeToUtc(
        parsed.data.deadlineDate,
        parsed.data.deadlineTime || "23:59",
        user.timezone
      );
    }

    let remindAtObj: Date | null = null;
    if (parsed.data.remindAt) {
      const r = new Date(parsed.data.remindAt);
      if (!Number.isNaN(r.getTime())) remindAtObj = r;
    } else if (parsed.data.remindDate) {
      remindAtObj = zonedDateTimeToUtc(
        parsed.data.remindDate,
        parsed.data.remindTime || "18:00",
        user.timezone
      );
    }

    const detectedSource =
      parsed.data.sourcePlatform || detectSourceFromUrl(cleanUrl);
    const resolvedCompany =
      parsed.data.companyName?.trim() ||
      inferCompanyFromUrl(cleanUrl) ||
      `${detectedSource} Job`;
    const resolvedRole = parsed.data.jobRole?.trim() || "Saved Link";
    const status = parsed.data.status || "Saved";
    const isApplied = [
      "Applied",
      "Assessment Pending",
      "Interview Scheduled",
      "Offer Received",
    ].includes(status);

    const [created] = await db
      .insert(jobs)
      .values({
        userId: user.id,
        companyName: resolvedCompany,
        jobRole: resolvedRole,
        jobUrl: cleanUrl,
        normalizedUrl,
        sourcePlatform: detectedSource,
        applicationDeadline: deadlineDateObj,
        remindAt: remindAtObj,
        reminderFrequencyMinutes: parsed.data.reminderFrequencyMinutes ?? 0,
        location: parsed.data.location || null,
        salary: parsed.data.salary || null,
        experienceRequirement: parsed.data.experienceRequirement || null,
        notes: parsed.data.notes || null,
        status,
        priority: parsed.data.priority || "Medium",
        manualExpirationOverride: parsed.data.manualExpirationOverride ?? false,
        appliedAt: isApplied ? new Date() : null,
        reminderOffsets:
          parsed.data.reminderOffsets ??
          (remindAtObj
            ? [{ kind: "at_time" }]
            : deadlineDateObj
            ? [{ kind: "1d_before" }, { kind: "1h_before" }]
            : []),
      })
      .returning();

    await db.insert(jobHistory).values({
      jobId: created.id,
      userId: user.id,
      eventType: "created",
      toStatus: created.status,
      note: `Saved from ${created.sourcePlatform}`,
    });

    await syncJobReminders(created, user);

    return NextResponse.json({ job: created }, { status: 201 });
  } catch (err) {
    console.error("Create job error:", err);
    return NextResponse.json({ error: "Failed to save job" }, { status: 500 });
  }
}
