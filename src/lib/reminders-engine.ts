import * as webpush from "web-push";
import { and, eq, inArray, lte, ne } from "drizzle-orm";
import { addHours, addMinutes } from "date-fns";
import { getDb } from "@/db";
import {
  jobHistory,
  jobs,
  notificationLogs,
  pushSubscriptions,
  reminders,
  tasks,
  users,
  type JobRecord,
  type TaskRecord,
  type UserRecord,
} from "@/db/schema";
import {
  DEFAULT_TIMEZONE,
  JOB_WAITING_STATUSES,
  REMINDER_PRESETS,
  formatFrequencyLabel,
  normalizePriority,
  type ReminderConfig,
  type SimplePriority,
} from "./constants";
import { formatDeadlineLabel } from "./timezone";

let vapidConfigured = false;

export function isVapidConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
      process.env.VAPID_PRIVATE_KEY &&
      process.env.VAPID_SUBJECT
  );
}

function ensureVapidSetup(): boolean {
  if (vapidConfigured) return true;
  if (!isVapidConfigured()) return false;

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT!,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
  vapidConfigured = true;
  return true;
}

function getOffsetMinutes(kind: ReminderConfig["kind"]): number {
  const found = REMINDER_PRESETS.find((p) => p.kind === kind);
  return found ? found.offsetMinutes : 0;
}

function formatPriorityTitle(baseTitle: string, priority: SimplePriority): string {
  if (priority === "High") return `🔴 HIGH PRIORITY · ${baseTitle}`;
  if (priority === "Low") return `🟢 LOW PRIORITY · ${baseTitle}`;
  return baseTitle;
}

export async function syncTaskReminders(task: TaskRecord, user: UserRecord): Promise<void> {
  const db = await getDb();
  const tz = user.timezone || DEFAULT_TIMEZONE;

  // Cancel all currently pending/snoozed reminders for this task so edits stay clean
  await db
    .update(reminders)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(reminders.taskId, task.id),
        inArray(reminders.status, ["pending", "snoozed"])
      )
    );

  if (task.status === "completed") {
    return;
  }

  const now = new Date();
  const priority = normalizePriority(task.priority);
  const offsets: ReminderConfig[] =
    Array.isArray(task.reminderOffsets) && task.reminderOffsets.length > 0
      ? task.reminderOffsets
      : task.dueAt
      ? [{ kind: "at_time" }]
      : [];

  const title = formatPriorityTitle(
    priority === "High" || task.category === "Assignments"
      ? "IMPORTANT TASK"
      : "TASK REMINDER",
    priority
  );

  const whenLabel = task.dueAt ? formatDeadlineLabel(task.dueAt, tz) : "soon";
  const body = `${task.title} — scheduled for ${whenLabel}.`;
  const actionUrl = `/tasks?highlight=${task.id}`;

  for (const config of offsets) {
    let scheduledAt: Date | null = null;
    if (config.kind === "custom" && config.customIso) {
      const parsed = new Date(config.customIso);
      if (!Number.isNaN(parsed.getTime())) scheduledAt = parsed;
    } else if (task.dueAt) {
      const offsetMins = getOffsetMinutes(config.kind);
      scheduledAt = new Date(task.dueAt.getTime() - offsetMins * 60_000);
    }

    if (!scheduledAt) continue;

    // If reminder is already more than 10 minutes in the past at creation/edit time, skip pre-reminders
    if (scheduledAt.getTime() < now.getTime() - 10 * 60_000 && config.kind !== "at_time") {
      continue;
    }

    const dedupeKey = `task:${task.id}:${config.kind}:${scheduledAt.toISOString()}`;

    await db
      .insert(reminders)
      .values({
        userId: user.id,
        targetType: "task",
        taskId: task.id,
        kind: config.kind,
        priority,
        scheduledAt,
        status: "pending",
        title,
        body,
        actionUrl,
        dedupeKey,
      })
      .onConflictDoNothing();
  }
}

export async function syncJobReminders(job: JobRecord, user: UserRecord): Promise<void> {
  const db = await getDb();
  const tz = user.timezone || DEFAULT_TIMEZONE;

  await db
    .update(reminders)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(reminders.jobId, job.id),
        inArray(reminders.status, ["pending", "snoozed"])
      )
    );

  const isWaiting = JOB_WAITING_STATUSES.includes(job.status as (typeof JOB_WAITING_STATUSES)[number]);
  const anchorAt = job.remindAt || job.applicationDeadline;
  if (!isWaiting || !anchorAt) {
    return;
  }

  const now = new Date();
  const priority = normalizePriority(job.priority);
  const offsets: ReminderConfig[] =
    Array.isArray(job.reminderOffsets) && job.reminderOffsets.length > 0
      ? job.reminderOffsets
      : [{ kind: "at_time" }];

  const whenLabel = formatDeadlineLabel(anchorAt, tz);
  const title = formatPriorityTitle("JOB APPLICATION REMINDER", priority);
  const body =
    job.jobRole && job.jobRole !== "Open Position" && job.jobRole !== "Saved Link"
      ? `Apply: ${job.jobRole} at ${job.companyName} (${job.sourcePlatform}). Scheduled: ${whenLabel}.`
      : `Saved ${job.sourcePlatform} job link (${job.companyName}). Scheduled: ${whenLabel}. Open ActionHub to apply!`;
  const actionUrl = `/jobs?highlight=${job.id}`;

  for (const config of offsets) {
    let scheduledAt: Date | null = null;
    if (config.kind === "custom" && config.customIso) {
      const parsed = new Date(config.customIso);
      if (!Number.isNaN(parsed.getTime())) scheduledAt = parsed;
    } else {
      const offsetMins = getOffsetMinutes(config.kind);
      scheduledAt = new Date(anchorAt.getTime() - offsetMins * 60_000);
    }

    if (!scheduledAt) continue;
    if (scheduledAt.getTime() < now.getTime() - 10 * 60_000 && config.kind !== "at_time") {
      continue;
    }

    const dedupeKey = `job:${job.id}:${config.kind}:${scheduledAt.toISOString()}`;

    await db
      .insert(reminders)
      .values({
        userId: user.id,
        targetType: "job",
        jobId: job.id,
        kind: config.kind,
        priority,
        scheduledAt,
        status: "pending",
        title,
        body,
        actionUrl,
        dedupeKey,
      })
      .onConflictDoNothing();
  }
}

export async function deliverPushPayloadToUser(params: {
  userId: string;
  reminderId?: string;
  priority?: SimplePriority;
  title: string;
  body: string;
  actionUrl: string;
  tag: string;
}): Promise<{ delivered: number; failed: number; noSubscription: boolean }> {
  const db = await getDb();
  const priority = normalizePriority(params.priority);
  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.userId, params.userId),
        eq(pushSubscriptions.isActive, true)
      )
    );

  if (subs.length === 0) {
    await db.insert(notificationLogs).values({
      userId: params.userId,
      reminderId: params.reminderId ?? null,
      title: params.title,
      body: params.body,
      actionUrl: params.actionUrl,
      priority,
      deliveryChannel: "in_app",
      deliveryStatus: "no_subscription",
      isRead: false,
    });
    return { delivered: 0, failed: 0, noSubscription: true };
  }

  const vapidReady = ensureVapidSetup();
  if (!vapidReady) {
    await db.insert(notificationLogs).values({
      userId: params.userId,
      reminderId: params.reminderId ?? null,
      title: params.title,
      body: params.body,
      actionUrl: params.actionUrl,
      priority,
      deliveryChannel: "in_app",
      deliveryStatus: "failed",
      errorMessage: "VAPID keys are not configured on server",
      isRead: false,
    });
    return { delivered: 0, failed: subs.length, noSubscription: false };
  }

  const payload = JSON.stringify({
    title: params.title,
    body: params.body,
    url: params.actionUrl,
    tag: params.tag,
    reminderId: params.reminderId,
    priority,
    timestamp: Date.now(),
  });

  const pushUrgency =
    priority === "High" ? "high" : priority === "Low" ? "low" : "normal";

  let delivered = 0;
  let failed = 0;

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
        },
        payload,
        { TTL: 60 * 60 * 12, urgency: pushUrgency }
      );

      delivered += 1;
      await db
        .update(pushSubscriptions)
        .set({ lastSuccessAt: new Date(), lastError: null })
        .where(eq(pushSubscriptions.id, sub.id));

      await db.insert(notificationLogs).values({
        userId: params.userId,
        reminderId: params.reminderId ?? null,
        subscriptionId: sub.id,
        title: params.title,
        body: params.body,
        actionUrl: params.actionUrl,
        priority,
        deliveryChannel: "web_push",
        deliveryStatus: "delivered",
        isRead: false,
      });
    } catch (err: unknown) {
      failed += 1;
      const statusCode =
        typeof err === "object" && err !== null && "statusCode" in err
          ? Number((err as { statusCode?: number }).statusCode)
          : 0;
      const message = err instanceof Error ? err.message : "Push delivery failed";

      if (statusCode === 404 || statusCode === 410) {
        await db
          .update(pushSubscriptions)
          .set({ isActive: false, lastError: `Expired subscription (${statusCode})` })
          .where(eq(pushSubscriptions.id, sub.id));
      } else {
        await db
          .update(pushSubscriptions)
          .set({ lastError: message })
          .where(eq(pushSubscriptions.id, sub.id));
      }

      await db.insert(notificationLogs).values({
        userId: params.userId,
        reminderId: params.reminderId ?? null,
        subscriptionId: sub.id,
        title: params.title,
        body: params.body,
        actionUrl: params.actionUrl,
        priority,
        deliveryChannel: "web_push",
        deliveryStatus: "failed",
        errorMessage: message,
        isRead: false,
      });
    }
  }

  return { delivered, failed, noSubscription: false };
}

export async function processDueReminders(): Promise<{
  expiredJobs: number;
  overdueQueued: number;
  processedReminders: number;
  pushDelivered: number;
}> {
  const db = await getDb();
  const now = new Date();
  let expiredJobs = 0;
  let overdueQueued = 0;
  let processedReminders = 0;
  let pushDelivered = 0;

  // 1. Auto-expire jobs past deadline unless manually overridden
  const waitingJobs = await db
    .select()
    .from(jobs)
    .where(
      and(
        inArray(jobs.status, JOB_WAITING_STATUSES),
        eq(jobs.manualExpirationOverride, false),
        lte(jobs.applicationDeadline, now)
      )
    );

  for (const job of waitingJobs) {
    const updated = await db
      .update(jobs)
      .set({ status: "Expired", updatedAt: now })
      .where(and(eq(jobs.id, job.id), ne(jobs.status, "Expired")))
      .returning();

    if (updated[0]) {
      expiredJobs += 1;
      await db.insert(jobHistory).values({
        jobId: job.id,
        userId: job.userId,
        eventType: "expired_auto",
        fromStatus: job.status,
        toStatus: "Expired",
        note: "Automatically marked as Expired because the application deadline passed.",
      });

      // Cancel pending pre-deadline reminders for this expired job
      await db
        .update(reminders)
        .set({ status: "cancelled" })
        .where(
          and(
            eq(reminders.jobId, job.id),
            inArray(reminders.status, ["pending", "snoozed"])
          )
        );
    }
  }

  // 2. Detect newly overdue pending tasks and ensure an initial overdue reminder is queued
  //    only if no at_time / repeat / overdue reminder already exists for this task.
  const overdueTasks = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.status, "pending"), lte(tasks.dueAt, now)));

  for (const task of overdueTasks) {
    if (!task.dueAt) continue;

    const existingForTask = await db
      .select({ id: reminders.id })
      .from(reminders)
      .where(
        and(
          eq(reminders.taskId, task.id),
          inArray(reminders.kind, ["at_time", "overdue_initial", "repeat_followup"]),
          inArray(reminders.status, ["pending", "sent", "snoozed"])
        )
      )
      .limit(1);

    if (existingForTask[0]) continue;

    const priority = normalizePriority(task.priority);
    const dedupeKey = `task:${task.id}:overdue_initial:${task.updatedAt.toISOString()}`;
    const inserted = await db
      .insert(reminders)
      .values({
        userId: task.userId,
        targetType: "task",
        taskId: task.id,
        kind: "overdue_initial",
        priority,
        scheduledAt: task.dueAt,
        status: "pending",
        title: formatPriorityTitle("OVERDUE TASK", priority),
        body: `"${task.title}" is now overdue. Open ActionHub to complete, snooze, or reschedule it.`,
        actionUrl: `/tasks?highlight=${task.id}`,
        dedupeKey,
        followupIndex: 0,
      })
      .onConflictDoNothing()
      .returning();

    if (inserted[0]) {
      overdueQueued += 1;
    }
  }

  // 3. Re-activate snoozed reminders whose snooze window elapsed
  await db
    .update(reminders)
    .set({ status: "pending", scheduledAt: now })
    .where(and(eq(reminders.status, "snoozed"), lte(reminders.snoozedUntil, now)));

  // 4. Fetch due pending reminders
  const dueReminders = await db
    .select()
    .from(reminders)
    .where(and(eq(reminders.status, "pending"), lte(reminders.scheduledAt, now)));

  for (const rem of dueReminders) {
    // Atomic claim to prevent duplicate delivery across concurrent runners
    const claimed = await db
      .update(reminders)
      .set({ status: "sent", sentAt: now })
      .where(and(eq(reminders.id, rem.id), eq(reminders.status, "pending")))
      .returning();

    if (!claimed[0]) continue;

    // Verify target is still actionable before sending
    let stillActionable = true;
    if (rem.targetType === "task" && rem.taskId) {
      const [t] = await db
        .select()
        .from(tasks)
        .where(eq(tasks.id, rem.taskId))
        .limit(1);
      if (!t || t.status === "completed") stillActionable = false;
    } else if (rem.targetType === "job" && rem.jobId) {
      const [j] = await db
        .select()
        .from(jobs)
        .where(eq(jobs.id, rem.jobId))
        .limit(1);
      if (!j || !JOB_WAITING_STATUSES.includes(j.status as (typeof JOB_WAITING_STATUSES)[number])) {
        stillActionable = false;
      }
    }

    if (!stillActionable) {
      await db
        .update(reminders)
        .set({ status: "cancelled" })
        .where(eq(reminders.id, rem.id));
      continue;
    }

    processedReminders += 1;
    const remPriority = normalizePriority(rem.priority);
    const delivery = await deliverPushPayloadToUser({
      userId: rem.userId,
      reminderId: rem.id,
      priority: remPriority,
      title: rem.title,
      body: rem.body,
      actionUrl: rem.actionUrl,
      tag: rem.dedupeKey,
    });
    pushDelivered += delivery.delivered;

    // 5. Schedule follow-up / repeat frequency if task or job is still active
    if (rem.targetType === "task" && rem.taskId) {
      const [task] = await db
        .select()
        .from(tasks)
        .where(eq(tasks.id, rem.taskId))
        .limit(1);
      const [owner] = await db
        .select()
        .from(users)
        .where(eq(users.id, rem.userId))
        .limit(1);

      if (task && owner && task.status === "pending") {
        const taskPriority = normalizePriority(task.priority);
        const freqMins = task.reminderFrequencyMinutes || 0;
        const atOrPastDue = !task.dueAt || task.dueAt.getTime() <= now.getTime() + 60_000;

        if (freqMins > 0 && atOrPastDue && rem.followupIndex < 30) {
          const nextIndex = rem.followupIndex + 1;
          const nextScheduled = addMinutes(now, freqMins);
          const repeatDedupe = `task:${task.id}:repeat:${task.updatedAt.toISOString()}:${nextIndex}`;
          const freqLabel = formatFrequencyLabel(freqMins);

          await db
            .insert(reminders)
            .values({
              userId: owner.id,
              targetType: "task",
              taskId: task.id,
              kind: "repeat_followup",
              priority: taskPriority,
              scheduledAt: nextScheduled,
              status: "pending",
              title: formatPriorityTitle("TASK REMINDER", taskPriority),
              body: `${task.title} (${freqLabel}). Open ActionHub to mark Done.`,
              actionUrl: `/tasks?highlight=${task.id}`,
              dedupeKey: repeatDedupe,
              followupIndex: nextIndex,
            })
            .onConflictDoNothing();
        } else if (
          freqMins === 0 &&
          task.dueAt &&
          task.dueAt <= now &&
          rem.followupIndex < owner.maxOverdueFollowups
        ) {
          const nextIndex = rem.followupIndex + 1;
          const nextScheduled = addHours(now, owner.overdueFollowupHours || 4);
          const followupDedupe = `task:${task.id}:followup:${task.dueAt.toISOString()}:${nextIndex}`;

          await db
            .insert(reminders)
            .values({
              userId: owner.id,
              targetType: "task",
              taskId: task.id,
              kind: "overdue_followup",
              priority: taskPriority,
              scheduledAt: nextScheduled,
              status: "pending",
              title: formatPriorityTitle("FOLLOW-UP REMINDER", taskPriority),
              body: `Still pending: "${task.title}". Mark complete or reschedule in ActionHub.`,
              actionUrl: `/tasks?highlight=${task.id}`,
              dedupeKey: followupDedupe,
              followupIndex: nextIndex,
            })
            .onConflictDoNothing();
        }
      }
    } else if (rem.targetType === "job" && rem.jobId) {
      const [job] = await db
        .select()
        .from(jobs)
        .where(eq(jobs.id, rem.jobId))
        .limit(1);

      if (
        job &&
        JOB_WAITING_STATUSES.includes(
          job.status as (typeof JOB_WAITING_STATUSES)[number]
        ) &&
        job.reminderFrequencyMinutes > 0 &&
        rem.followupIndex < 30
      ) {
        const jobPriority = normalizePriority(job.priority);
        const anchorAt = job.remindAt || job.applicationDeadline;
        const atOrPastAnchor =
          !anchorAt || anchorAt.getTime() <= now.getTime() + 60_000;

        if (atOrPastAnchor) {
          const nextIndex = rem.followupIndex + 1;
          const nextScheduled = addMinutes(now, job.reminderFrequencyMinutes);
          const repeatDedupe = `job:${job.id}:repeat:${job.updatedAt.toISOString()}:${nextIndex}`;
          const freqLabel = formatFrequencyLabel(job.reminderFrequencyMinutes);

          await db
            .insert(reminders)
            .values({
              userId: job.userId,
              targetType: "job",
              jobId: job.id,
              kind: "repeat_followup",
              priority: jobPriority,
              scheduledAt: nextScheduled,
              status: "pending",
              title: formatPriorityTitle("JOB REMINDER", jobPriority),
              body: `Still waiting to apply: ${job.companyName} (${job.sourcePlatform}) · ${freqLabel}. Open ActionHub to apply!`,
              actionUrl: `/jobs?highlight=${job.id}`,
              dedupeKey: repeatDedupe,
              followupIndex: nextIndex,
            })
            .onConflictDoNothing();
        }
      }
    }
  }

  return {
    expiredJobs,
    overdueQueued,
    processedReminders,
    pushDelivered,
  };
}
