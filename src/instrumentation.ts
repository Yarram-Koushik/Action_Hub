export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const g = globalThis as unknown as { __actionhubSchedulerStarted?: boolean };
    if (g.__actionhubSchedulerStarted) return;
    g.__actionhubSchedulerStarted = true;

    const { processDueReminders } = await import("@/lib/reminders-engine");

    // Run once shortly after boot, then every 30 seconds
    setTimeout(() => {
      processDueReminders().catch((err) => {
        console.error("[ActionHub Scheduler] Initial sweep error:", err);
      });
    }, 3000);

    setInterval(() => {
      processDueReminders().catch((err) => {
        console.error("[ActionHub Scheduler] Sweep error:", err);
      });
    }, 30_000);
  }
}
