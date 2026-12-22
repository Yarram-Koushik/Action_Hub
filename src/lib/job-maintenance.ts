import { and, eq, inArray, lte, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { jobHistory, jobs, reminders } from "@/db/schema";
import { JOB_WAITING_STATUSES } from "./constants";

export async function autoExpireUserJobs(userId: string): Promise<number> {
  const db = await getDb();
  const now = new Date();

  const expiredCandidates = await db
    .select()
    .from(jobs)
    .where(
      and(
        eq(jobs.userId, userId),
        inArray(jobs.status, JOB_WAITING_STATUSES),
        eq(jobs.manualExpirationOverride, false),
        lte(jobs.applicationDeadline, now)
      )
    );

  let count = 0;
  for (const job of expiredCandidates) {
    const [updated] = await db
      .update(jobs)
      .set({ status: "Expired", updatedAt: now })
      .where(and(eq(jobs.id, job.id), ne(jobs.status, "Expired")))
      .returning();

    if (updated) {
      count += 1;
      await db.insert(jobHistory).values({
        jobId: job.id,
        userId,
        eventType: "expired_auto",
        fromStatus: job.status,
        toStatus: "Expired",
        note: "Automatically marked Expired after deadline passed.",
      });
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
  return count;
}
