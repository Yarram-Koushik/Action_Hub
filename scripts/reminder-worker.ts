import fs from "node:fs";
import path from "node:path";

function loadEnvFile(filename: string) {
  const filePath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const rawValue = trimmed.slice(eqIndex + 1).trim();
    const value = rawValue.replace(/^(['"])(.*)\1$/, "$2");
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

async function main() {
  const { processDueReminders } = await import("../src/lib/reminders-engine");
  console.log("[ActionHub Worker] Started persistent reminder scheduler (30s interval)...");

  const runOnce = async () => {
    try {
      const res = await processDueReminders();
      if (
        res.expiredJobs > 0 ||
        res.overdueQueued > 0 ||
        res.processedReminders > 0 ||
        res.pushDelivered > 0
      ) {
        console.log(
          `[ActionHub Worker] ${new Date().toISOString()} ->`,
          JSON.stringify(res)
        );
      }
    } catch (err) {
      console.error("[ActionHub Worker] Error:", err);
    }
  };

  await runOnce();
  setInterval(runOnce, 30_000);
}

main().catch((err) => {
  console.error("[ActionHub Worker] Fatal error:", err);
  process.exit(1);
});
