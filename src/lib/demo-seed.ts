import { eq } from "drizzle-orm";
import { addDays, addHours, subDays, subHours } from "date-fns";
import { getDb } from "@/db";
import {
  jobHistory,
  jobs,
  notificationLogs,
  reminders,
  tasks,
  users,
  type UserRecord,
} from "@/db/schema";
import { generateShortcutToken, hashPassword } from "./auth";
import { DEFAULT_TIMEZONE } from "./constants";
import { normalizeJobUrl } from "./url-utils";
import { utcToZonedDateStr, utcToZonedTimeStr } from "./timezone";

export const DEMO_EMAIL = "demo@actionhub.app";

export async function getOrCreateDemoUser(): Promise<UserRecord> {
  const db = await getDb();
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.email, DEMO_EMAIL))
    .limit(1);

  if (existing[0]) {
    const existingJobs = await db
      .select({ id: jobs.id })
      .from(jobs)
      .where(eq(jobs.userId, existing[0].id))
      .limit(1);
    const existingTasks = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(eq(tasks.userId, existing[0].id))
      .limit(1);
    if (existingJobs.length === 0 && existingTasks.length === 0) {
      await seedDemoDataForUser(existing[0].id, existing[0].timezone);
    }
    return existing[0];
  }

  const passwordHash = await hashPassword("DemoModeOnly!2026");
  const [created] = await db
    .insert(users)
    .values({
      email: DEMO_EMAIL,
      name: "Demo Workspace",
      passwordHash,
      isDemo: true,
      timezone: DEFAULT_TIMEZONE,
      overdueFollowupHours: 4,
      maxOverdueFollowups: 5,
      shortcutToken: generateShortcutToken(),
      theme: "dark",
    })
    .returning();

  await seedDemoDataForUser(created.id, created.timezone);
  return created;
}

export async function resetDemoDataForUser(userId: string, timezone: string) {
  const db = await getDb();
  await db.delete(reminders).where(eq(reminders.userId, userId));
  await db.delete(notificationLogs).where(eq(notificationLogs.userId, userId));
  await db.delete(tasks).where(eq(tasks.userId, userId));
  await db.delete(jobHistory).where(eq(jobHistory.userId, userId));
  await db.delete(jobs).where(eq(jobs.userId, userId));
  await seedDemoDataForUser(userId, timezone);
}

export async function seedDemoDataForUser(
  userId: string,
  timezone: string = DEFAULT_TIMEZONE
) {
  const db = await getDb();
  const now = new Date();

  const demoJobsInput = [
    {
      companyName: "ABC Technologies",
      jobRole: "Data Analyst",
      jobUrl: "https://www.linkedin.com/jobs/view/abc-tech-data-analyst-4012",
      sourcePlatform: "Instagram",
      dateDiscovered: subDays(now, 1),
      applicationDeadline: addHours(now, 6),
      location: "Bengaluru (Hybrid)",
      salary: "8 - 11 LPA",
      experienceRequirement: "0-2 years",
      notes: "Discovered via Instagram Reel. SQL + Python + Power BI portfolio link required.",
      status: "Ready to Apply",
      reminderOffsets: [{ kind: "at_time" as const }, { kind: "1h_before" as const }],
    },
    {
      companyName: "Razorpay",
      jobRole: "Frontend Engineer (React / Next.js)",
      jobUrl: "https://razorpay.com/jobs/frontend-engineer-nextjs",
      sourcePlatform: "LinkedIn",
      dateDiscovered: subDays(now, 2),
      applicationDeadline: addDays(now, 2),
      location: "Bengaluru",
      salary: "14 - 18 LPA",
      experienceRequirement: "1-3 years",
      notes: "Forwarded in WhatsApp dev group. Attach GitHub ActionHub project.",
      status: "Not Applied",
      reminderOffsets: [{ kind: "1d_before" as const }, { kind: "1h_before" as const }],
    },
    {
      companyName: "Zepto",
      jobRole: "Product Analyst Intern",
      jobUrl: "https://internshala.com/internship/detail/zepto-product-analyst",
      sourcePlatform: "Internshala",
      dateDiscovered: subDays(now, 3),
      applicationDeadline: addDays(now, 1),
      location: "Mumbai / Remote",
      salary: "35,000 / month",
      experienceRequirement: "Fresher / Final Year",
      notes: "Need to polish 1-page resume before submitting.",
      status: "Saved",
      reminderOffsets: [{ kind: "1h_before" as const }],
    },
    {
      companyName: "Atlassian",
      jobRole: "Software Engineer - Graduate",
      jobUrl: "https://www.atlassian.com/company/careers/details/swe-grad-2026",
      sourcePlatform: "Company Website",
      dateDiscovered: subDays(now, 6),
      applicationDeadline: addDays(now, 5),
      location: "Bengaluru",
      salary: "24 LPA",
      experienceRequirement: "0-1 years",
      notes: "Submitted resume + referral. HackerRank OA link expected.",
      status: "Assessment Pending",
      appliedAt: subDays(now, 4),
      reminderOffsets: [{ kind: "1d_before" as const }],
    },
    {
      companyName: "CRED",
      jobRole: "Backend Developer",
      jobUrl: "https://www.naukri.com/job-listings-cred-backend-dev-2026",
      sourcePlatform: "Naukri",
      dateDiscovered: subDays(now, 10),
      applicationDeadline: addDays(now, 4),
      location: "Bengaluru",
      salary: "18 - 22 LPA",
      experienceRequirement: "1-3 years",
      notes: "Technical round scheduled with hiring manager.",
      status: "Interview Scheduled",
      appliedAt: subDays(now, 8),
      reminderOffsets: [{ kind: "1h_before" as const }],
    },
    {
      companyName: "Swiggy",
      jobRole: "Associate Product Manager",
      jobUrl: "https://t.me/techjobs_india/swiggy-apm-2026",
      sourcePlatform: "Telegram",
      dateDiscovered: subDays(now, 7),
      applicationDeadline: subDays(now, 1),
      location: "Bengaluru",
      salary: "16 LPA",
      experienceRequirement: "0-2 years",
      notes: "Telegram channel link - application window closed yesterday.",
      status: "Expired",
      reminderOffsets: [],
    },
  ];

  const insertedJobs = [];
  for (const j of demoJobsInput) {
    const [inserted] = await db
      .insert(jobs)
      .values({
        userId,
        companyName: j.companyName,
        jobRole: j.jobRole,
        jobUrl: j.jobUrl,
        normalizedUrl: normalizeJobUrl(j.jobUrl),
        sourcePlatform: j.sourcePlatform,
        dateDiscovered: j.dateDiscovered,
        applicationDeadline: j.applicationDeadline,
        location: j.location,
        salary: j.salary,
        experienceRequirement: j.experienceRequirement,
        notes: j.notes,
        status: j.status,
        appliedAt: j.appliedAt ?? null,
        reminderOffsets: j.reminderOffsets,
      })
      .returning();
    insertedJobs.push(inserted);

    await db.insert(jobHistory).values({
      jobId: inserted.id,
      userId,
      eventType: "created",
      toStatus: inserted.status,
      note: `Captured from ${inserted.sourcePlatform}`,
      createdAt: j.dateDiscovered,
    });

    if (j.appliedAt) {
      await db.insert(jobHistory).values({
        jobId: inserted.id,
        userId,
        eventType: "status_changed",
        fromStatus: "Ready to Apply",
        toStatus: inserted.status,
        note: "Application submitted and updated in tracker",
        createdAt: j.appliedAt,
      });
    }
  }

  const abcJob = insertedJobs[0];
  const credJob = insertedJobs[4];

  const inTwoHours = addHours(now, 2);
  const tomorrowMorning = addDays(now, 1);
  const yesterdayDue = subHours(now, 3);
  const inThreeDays = addDays(now, 3);

  const demoTasksInput = [
    {
      title: "Submit ABC Technologies Data Analyst application",
      description: "Tailor resume bullets for SQL + Power BI and apply before tonight's cutoff.",
      category: "Job Applications",
      priority: "Critical",
      dueAt: inTwoHours,
      linkedJobId: abcJob.id,
      url: abcJob.jobUrl,
      isFocus: true,
      recurrence: "none",
      status: "pending",
      reminderOffsets: [{ kind: "at_time" as const }, { kind: "30m_before" as const }],
    },
    {
      title: "Complete System Design & DBMS Assignment #4",
      description: "Upload PDF report and ER diagram on course portal.",
      category: "Assignments",
      priority: "High",
      dueAt: tomorrowMorning,
      isFocus: true,
      recurrence: "none",
      status: "pending",
      reminderOffsets: [{ kind: "1d_before" as const }, { kind: "1h_before" as const }],
    },
    {
      title: "CRED Technical Interview Prep — Distributed Caching",
      description: "Review Redis eviction policies, rate limiting, and past project deep-dive.",
      category: "Interviews",
      priority: "High",
      dueAt: inThreeDays,
      linkedJobId: credJob.id,
      isFocus: true,
      recurrence: "none",
      status: "pending",
      reminderOffsets: [{ kind: "1d_before" as const }, { kind: "1h_before" as const }],
    },
    {
      title: "Follow up with Atlassian recruiter on referral status",
      description: "Send concise message on LinkedIn with application ID.",
      category: "Important Follow-ups",
      priority: "High",
      dueAt: yesterdayDue,
      isFocus: false,
      recurrence: "none",
      status: "pending",
      reminderOffsets: [{ kind: "at_time" as const }],
    },
    {
      title: "Daily 45-min SQL & DSA Practice",
      description: "Solve 2 medium SQL window function queries + 1 graph problem.",
      category: "Learning",
      priority: "Medium",
      dueAt: addHours(now, 4),
      isFocus: false,
      recurrence: "daily",
      status: "pending",
      reminderOffsets: [{ kind: "15m_before" as const }],
    },
    {
      title: "Update GitHub README for ActionHub project",
      description: "Add architecture diagram and screenshots.",
      category: "Projects",
      priority: "Low",
      dueAt: subHours(now, 5),
      isFocus: false,
      recurrence: "none",
      status: "completed",
      completedAt: subHours(now, 1),
      reminderOffsets: [],
    },
  ];

  for (const t of demoTasksInput) {
    const dueDate = utcToZonedDateStr(t.dueAt, timezone);
    const dueTime = utcToZonedTimeStr(t.dueAt, timezone);
    const [insertedTask] = await db
      .insert(tasks)
      .values({
        userId,
        title: t.title,
        description: t.description,
        category: t.category,
        priority: t.priority,
        dueDate,
        dueTime,
        dueAt: t.dueAt,
        reminderOffsets: t.reminderOffsets,
        recurrence: t.recurrence,
        status: t.status,
        completedAt: t.completedAt ?? null,
        url: t.url ?? null,
        linkedJobId: t.linkedJobId ?? null,
        isFocus: t.isFocus,
      })
      .returning();

    if (t.status === "pending" && t.reminderOffsets.length > 0) {
      for (const offset of t.reminderOffsets) {
        const mins =
          offset.kind === "15m_before"
            ? 15
            : offset.kind === "30m_before"
            ? 30
            : offset.kind === "1h_before"
            ? 60
            : offset.kind === "1d_before"
            ? 1440
            : 0;
        const scheduledAt = new Date(t.dueAt.getTime() - mins * 60_000);
        await db.insert(reminders).values({
          userId,
          targetType: "task",
          taskId: insertedTask.id,
          kind: offset.kind,
          scheduledAt,
          status: scheduledAt <= now ? "sent" : "pending",
          sentAt: scheduledAt <= now ? scheduledAt : null,
          title: t.priority === "Critical" ? "IMPORTANT TASK" : "ACTIONHUB REMINDER",
          body: `${t.title} — scheduled for ${dueTime} IST.`,
          actionUrl: `/tasks?highlight=${insertedTask.id}`,
          dedupeKey: `task:${insertedTask.id}:${offset.kind}:${scheduledAt.toISOString()}`,
        });
      }
    }
  }

  // Create one initial job reminder for ABC Technologies
  await db.insert(reminders).values({
    userId,
    targetType: "job",
    jobId: abcJob.id,
    kind: "1h_before",
    scheduledAt: addHours(now, 5),
    status: "pending",
    title: "JOB APPLICATION REMINDER",
    body: "You saved a Data Analyst opportunity at ABC Technologies. You haven't applied yet. Deadline: Today. Open ActionHub and complete your application.",
    actionUrl: `/jobs?highlight=${abcJob.id}`,
    dedupeKey: `job:${abcJob.id}:1h_before:${addHours(now, 5).toISOString()}`,
  });

  // Seed one recent notification log entry for the bell icon
  await db.insert(notificationLogs).values({
    userId,
    title: "JOB APPLICATION REMINDER",
    body: "You saved a Data Analyst opportunity at ABC Technologies. You haven't applied yet. Deadline: Today.",
    actionUrl: `/jobs?highlight=${abcJob.id}`,
    deliveryChannel: "in_app",
    deliveryStatus: "in_app_only",
    isRead: false,
  });
}
