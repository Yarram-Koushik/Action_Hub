import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { jobHistory, jobs, tasks } from "@/db/schema";
import { getSessionUser, getUserByShortcutToken } from "@/lib/auth";
import { parseQuickCaptureInput } from "@/lib/quick-capture-parser";
import { syncJobReminders, syncTaskReminders } from "@/lib/reminders-engine";
import { zonedDateTimeToUtc } from "@/lib/timezone";
import {
  detectSourceFromUrl,
  inferCompanyFromUrl,
  normalizeJobUrl,
  sanitizeUrl,
} from "@/lib/url-utils";

const shortcutSchema = z.object({
  token: z.string().optional(),
  text: z.string().trim().max(1500).optional(),
  url: z.string().trim().max(1000).optional(),
  companyName: z.string().trim().max(140).optional(),
  jobRole: z.string().trim().max(160).optional(),
  kind: z.enum(["auto", "job", "task"]).optional(),
});

export async function POST(req: Request) {
  try {
    const reqUrl = new URL(req.url);
    const headerToken = req.headers.get("x-actionhub-token");
    const queryToken = reqUrl.searchParams.get("token");

    const body = await req.json().catch(() => ({}));
    const parsed = shortcutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const token = headerToken || queryToken || parsed.data.token;
    const user = token
      ? await getUserByShortcutToken(token)
      : await getSessionUser();

    if (!user) {
      return NextResponse.json(
        { error: "Invalid or missing shortcut token." },
        { status: 401 }
      );
    }

    const combinedInput = [parsed.data.text, parsed.data.url]
      .filter(Boolean)
      .join(" ")
      .trim();

    if (!combinedInput) {
      return NextResponse.json(
        { error: "Provide text or url to capture." },
        { status: 400 }
      );
    }

    const analysis = parseQuickCaptureInput(combinedInput, user.timezone);
    const targetKind =
      parsed.data.kind && parsed.data.kind !== "auto"
        ? parsed.data.kind
        : analysis.kind;

    const db = await getDb();

    if (targetKind === "job" && (analysis.url || parsed.data.url)) {
      const cleanUrl = sanitizeUrl(parsed.data.url || analysis.url);
      const normalized = normalizeJobUrl(cleanUrl);

      const existing = await db
        .select()
        .from(jobs)
        .where(and(eq(jobs.userId, user.id), eq(jobs.normalizedUrl, normalized)))
        .limit(1);

      if (existing[0]) {
        return NextResponse.json({
          capturedAs: "job",
          duplicate: true,
          message: "Already saved in your Job Inbox",
          job: existing[0],
        });
      }

      const companyName =
        parsed.data.companyName ||
        (analysis.companyName && analysis.companyName !== "Unknown Company"
          ? analysis.companyName
          : inferCompanyFromUrl(cleanUrl) || "Saved Opportunity");
      const jobRole =
        parsed.data.jobRole ||
        analysis.jobRole ||
        "Role TBD";

      const deadline =
        analysis.dueDate
          ? zonedDateTimeToUtc(
              analysis.dueDate,
              analysis.dueTime || "20:00",
              user.timezone
            )
          : null;

      const [createdJob] = await db
        .insert(jobs)
        .values({
          userId: user.id,
          companyName,
          jobRole,
          jobUrl: cleanUrl,
          normalizedUrl: normalized,
          sourcePlatform: detectSourceFromUrl(cleanUrl),
          applicationDeadline: deadline,
          notes: parsed.data.text || null,
          status: "Saved",
          reminderOffsets: [{ kind: "1d_before" }, { kind: "1h_before" }],
        })
        .returning();

      await db.insert(jobHistory).values({
        jobId: createdJob.id,
        userId: user.id,
        eventType: "created",
        toStatus: "Saved",
        note: "Captured via Quick Capture / iOS Shortcut",
      });

      await syncJobReminders(createdJob, user);

      return NextResponse.json(
        { capturedAs: "job", duplicate: false, job: createdJob },
        { status: 201 }
      );
    }

    const dueAt = zonedDateTimeToUtc(
      analysis.dueDate || null,
      analysis.dueTime || null,
      user.timezone
    );

    const [createdTask] = await db
      .insert(tasks)
      .values({
        userId: user.id,
        title: analysis.title,
        category: analysis.category,
        priority: analysis.priority,
        dueDate: analysis.dueDate || null,
        dueTime: analysis.dueTime || null,
        dueAt,
        reminderOffsets: analysis.reminderOffsets,
        url: analysis.url || null,
        status: "pending",
      })
      .returning();

    await syncTaskReminders(createdTask, user);

    return NextResponse.json(
      { capturedAs: "task", task: createdTask },
      { status: 201 }
    );
  } catch (err) {
    console.error("Shortcut capture error:", err);
    return NextResponse.json({ error: "Capture failed" }, { status: 500 });
  }
}
