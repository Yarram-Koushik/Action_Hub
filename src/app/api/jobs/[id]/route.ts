import { NextResponse } from "next/server";
import { and, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { jobHistory, jobs, tasks } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { JOB_SOURCES, JOB_STATUSES, TASK_PRIORITIES } from "@/lib/constants";
import { syncJobReminders } from "@/lib/reminders-engine";
import { zonedDateTimeToUtc } from "@/lib/timezone";
import { normalizeJobUrl, sanitizeUrl } from "@/lib/url-utils";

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

const patchJobSchema = z.object({
  companyName: z.string().trim().min(1).max(140).optional(),
  jobRole: z.string().trim().min(1).max(160).optional(),
  jobUrl: z.string().trim().min(3).max(1000).optional(),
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
  historyNote: z.string().trim().max(400).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const db = await getDb();

  const [job] = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.id, id), eq(jobs.userId, user.id)))
    .limit(1);

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const history = await db
    .select()
    .from(jobHistory)
    .where(and(eq(jobHistory.jobId, id), eq(jobHistory.userId, user.id)))
    .orderBy(desc(jobHistory.createdAt));

  const linkedTasks = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.linkedJobId, id), eq(tasks.userId, user.id)))
    .orderBy(desc(tasks.createdAt));

  return NextResponse.json({ job, history, linkedTasks });
}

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
    .from(jobs)
    .where(and(eq(jobs.id, id), eq(jobs.userId, user.id)))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = patchJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update" },
        { status: 400 }
      );
    }

    const updates: Partial<typeof jobs.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (parsed.data.companyName !== undefined) updates.companyName = parsed.data.companyName;
    if (parsed.data.jobRole !== undefined) updates.jobRole = parsed.data.jobRole;
    if (parsed.data.sourcePlatform !== undefined) {
      updates.sourcePlatform = parsed.data.sourcePlatform;
    }
    if (parsed.data.location !== undefined) updates.location = parsed.data.location;
    if (parsed.data.salary !== undefined) updates.salary = parsed.data.salary;
    if (parsed.data.experienceRequirement !== undefined) {
      updates.experienceRequirement = parsed.data.experienceRequirement;
    }
    if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes;
    if (parsed.data.priority !== undefined) updates.priority = parsed.data.priority;
    if (parsed.data.manualExpirationOverride !== undefined) {
      updates.manualExpirationOverride = parsed.data.manualExpirationOverride;
    }
    if (parsed.data.reminderOffsets !== undefined) {
      updates.reminderOffsets = parsed.data.reminderOffsets;
    }
    if (parsed.data.reminderFrequencyMinutes !== undefined) {
      updates.reminderFrequencyMinutes = parsed.data.reminderFrequencyMinutes;
    }

    if (parsed.data.jobUrl !== undefined) {
      const cleanUrl = sanitizeUrl(parsed.data.jobUrl);
      const normalized = normalizeJobUrl(cleanUrl);
      const dup = await db
        .select({ id: jobs.id })
        .from(jobs)
        .where(
          and(
            eq(jobs.userId, user.id),
            eq(jobs.normalizedUrl, normalized),
            ne(jobs.id, id)
          )
        )
        .limit(1);
      if (dup[0]) {
        return NextResponse.json(
          { error: "Another saved job already uses this URL." },
          { status: 409 }
        );
      }
      updates.jobUrl = cleanUrl;
      updates.normalizedUrl = normalized;
    }

    if (parsed.data.applicationDeadline !== undefined) {
      if (parsed.data.applicationDeadline === null || parsed.data.applicationDeadline === "") {
        updates.applicationDeadline = null;
      } else {
        const d = new Date(parsed.data.applicationDeadline);
        if (!Number.isNaN(d.getTime())) updates.applicationDeadline = d;
      }
    } else if (parsed.data.deadlineDate !== undefined) {
      if (!parsed.data.deadlineDate) {
        updates.applicationDeadline = null;
      } else {
        updates.applicationDeadline = zonedDateTimeToUtc(
          parsed.data.deadlineDate,
          parsed.data.deadlineTime || "23:59",
          user.timezone
        );
      }
    }

    if (parsed.data.remindAt !== undefined) {
      if (parsed.data.remindAt === null || parsed.data.remindAt === "") {
        updates.remindAt = null;
      } else {
        const r = new Date(parsed.data.remindAt);
        if (!Number.isNaN(r.getTime())) updates.remindAt = r;
      }
    } else if (parsed.data.remindDate !== undefined) {
      if (!parsed.data.remindDate) {
        updates.remindAt = null;
      } else {
        updates.remindAt = zonedDateTimeToUtc(
          parsed.data.remindDate,
          parsed.data.remindTime || "18:00",
          user.timezone
        );
      }
    }

    if (parsed.data.status !== undefined) {
      updates.status = parsed.data.status;
      if (
        ["Applied", "Assessment Pending", "Interview Scheduled", "Offer Received"].includes(
          parsed.data.status
        ) &&
        !existing.appliedAt
      ) {
        updates.appliedAt = new Date();
      }
    }

    const [updated] = await db
      .update(jobs)
      .set(updates)
      .where(and(eq(jobs.id, id), eq(jobs.userId, user.id)))
      .returning();

    if (parsed.data.status && parsed.data.status !== existing.status) {
      await db.insert(jobHistory).values({
        jobId: id,
        userId: user.id,
        eventType: parsed.data.status === "Applied" ? "applied" : "status_changed",
        fromStatus: existing.status,
        toStatus: parsed.data.status,
        note: parsed.data.historyNote || `Status updated to ${parsed.data.status}`,
      });
    } else {
      await db.insert(jobHistory).values({
        jobId: id,
        userId: user.id,
        eventType: "edited",
        fromStatus: existing.status,
        toStatus: updated.status,
        note: parsed.data.historyNote || "Updated job details",
      });
    }

    await syncJobReminders(updated, user);

    return NextResponse.json({ job: updated });
  } catch (err) {
    console.error("Update job error:", err);
    return NextResponse.json({ error: "Failed to update job" }, { status: 500 });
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
    .delete(jobs)
    .where(and(eq(jobs.id, id), eq(jobs.userId, user.id)))
    .returning();

  if (!deleted[0]) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  return NextResponse.json({ deletedId: id });
}
