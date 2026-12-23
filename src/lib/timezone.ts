import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import { addDays, addMonths, addWeeks, format } from "date-fns";
import {
  DEFAULT_TIMEZONE,
  type RecurrenceConfig,
  type RecurrenceOption,
} from "./constants";

export function getGreeting(timezone: string = DEFAULT_TIMEZONE): string {
  const hourStr = formatInTimeZone(new Date(), timezone, "H");
  const hour = Number.parseInt(hourStr, 10);
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

export function getTodayDateStr(timezone: string = DEFAULT_TIMEZONE): string {
  return formatInTimeZone(new Date(), timezone, "yyyy-MM-dd");
}

export function getCurrentTimeStr(timezone: string = DEFAULT_TIMEZONE): string {
  return formatInTimeZone(new Date(), timezone, "HH:mm");
}

export function formatReadableToday(timezone: string = DEFAULT_TIMEZONE): string {
  return formatInTimeZone(new Date(), timezone, "EEEE, MMMM d, yyyy");
}

export function formatInTz(
  date: Date | string | null | undefined,
  pattern: string,
  timezone: string = DEFAULT_TIMEZONE
): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return formatInTimeZone(d, timezone, pattern);
}

/**
 * Converts a local date ("YYYY-MM-DD") and optional time ("HH:mm", defaults to "09:00")
 * in the user's timezone (e.g. Asia/Kolkata) into an exact UTC Date object.
 */
export function zonedDateTimeToUtc(
  dateStr: string | null | undefined,
  timeStr: string | null | undefined,
  timezone: string = DEFAULT_TIMEZONE
): Date | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const safeTime =
    timeStr && /^\d{2}:\d{2}$/.test(timeStr) ? `${timeStr}:00` : "09:00:00";
  const localIso = `${dateStr}T${safeTime}`;
  const utcDate = fromZonedTime(localIso, timezone);
  return Number.isNaN(utcDate.getTime()) ? null : utcDate;
}

export function utcToZonedDateStr(
  date: Date | string | null | undefined,
  timezone: string = DEFAULT_TIMEZONE
): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return formatInTimeZone(d, timezone, "yyyy-MM-dd");
}

export function utcToZonedTimeStr(
  date: Date | string | null | undefined,
  timezone: string = DEFAULT_TIMEZONE
): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return formatInTimeZone(d, timezone, "HH:mm");
}

export function computeNextRecurrence(
  currentDateStr: string | null | undefined,
  recurrence: RecurrenceOption,
  recurrenceConfig: RecurrenceConfig | null | undefined,
  timezone: string = DEFAULT_TIMEZONE
): { nextDateStr: string | null; nextConfig: RecurrenceConfig } {
  const todayStr = getTodayDateStr(timezone);
  const current = currentDateStr || todayStr;
  // Advance from max(current, today) so overdue recurring tasks schedule cleanly into the future
  const baseDateStr = current > todayStr ? current : todayStr;
  const baseUtc = fromZonedTime(`${baseDateStr}T12:00:00`, timezone);
  const zoned = toZonedTime(baseUtc, timezone);
  const cfg: RecurrenceConfig = recurrenceConfig ? { ...recurrenceConfig } : {};

  switch (recurrence) {
    case "daily":
      return {
        nextDateStr: format(addDays(zoned, 1), "yyyy-MM-dd"),
        nextConfig: cfg,
      };
    case "alternate_days":
      return {
        nextDateStr: format(addDays(zoned, 2), "yyyy-MM-dd"),
        nextConfig: cfg,
      };
    case "consecutive_days": {
      const currentRemaining =
        cfg.remainingDays ?? cfg.consecutiveDays ?? 1;
      const nextRemaining = currentRemaining - 1;
      if (nextRemaining <= 0) {
        return { nextDateStr: null, nextConfig: { ...cfg, remainingDays: 0 } };
      }
      return {
        nextDateStr: format(addDays(zoned, 1), "yyyy-MM-dd"),
        nextConfig: { ...cfg, remainingDays: nextRemaining },
      };
    }
    case "weekly":
      return {
        nextDateStr: format(addWeeks(zoned, 1), "yyyy-MM-dd"),
        nextConfig: cfg,
      };
    case "monthly":
      return {
        nextDateStr: format(addMonths(zoned, 1), "yyyy-MM-dd"),
        nextConfig: cfg,
      };
    case "custom_dates": {
      const sorted = Array.from(new Set(cfg.customDates || [])).sort();
      const nextDate = sorted.find((d) => d > current && d >= todayStr) || null;
      return { nextDateStr: nextDate, nextConfig: cfg };
    }
    default:
      return { nextDateStr: null, nextConfig: cfg };
  }
}

export function computeNextRecurrenceDateStr(
  currentDateStr: string | null | undefined,
  recurrence: RecurrenceOption,
  timezone: string = DEFAULT_TIMEZONE
): string {
  return (
    computeNextRecurrence(currentDateStr, recurrence, undefined, timezone)
      .nextDateStr || getTodayDateStr(timezone)
  );
}

export function projectFutureRecurrenceDates(
  startDateStr: string,
  recurrence: RecurrenceOption,
  recurrenceConfig: RecurrenceConfig | null | undefined,
  timezone: string = DEFAULT_TIMEZONE,
  horizonDays: number = 35
): string[] {
  if (!startDateStr || recurrence === "none") return [];

  if (recurrence === "custom_dates") {
    const sorted = Array.from(new Set(recurrenceConfig?.customDates || [])).sort();
    return sorted.filter((d) => d > startDateStr);
  }

  const dates: string[] = [];
  const baseUtc = fromZonedTime(`${startDateStr}T12:00:00`, timezone);
  let cursor = toZonedTime(baseUtc, timezone);
  const limit =
    recurrence === "consecutive_days"
      ? Math.max(0, (recurrenceConfig?.remainingDays ?? recurrenceConfig?.consecutiveDays ?? 1) - 1)
      : 16;

  const endBoundary = format(
    addDays(toZonedTime(fromZonedTime(`${getTodayDateStr(timezone)}T12:00:00`, timezone), timezone), horizonDays),
    "yyyy-MM-dd"
  );

  for (let i = 0; i < limit; i++) {
    if (recurrence === "daily" || recurrence === "consecutive_days") {
      cursor = addDays(cursor, 1);
    } else if (recurrence === "alternate_days") {
      cursor = addDays(cursor, 2);
    } else if (recurrence === "weekly") {
      cursor = addWeeks(cursor, 1);
    } else if (recurrence === "monthly") {
      cursor = addMonths(cursor, 1);
    }
    const str = format(cursor, "yyyy-MM-dd");
    if (str > endBoundary) break;
    dates.push(str);
  }
  return dates;
}

export function formatDeadlineLabel(
  deadline: Date | string | null | undefined,
  timezone: string = DEFAULT_TIMEZONE
): string {
  if (!deadline) return "No deadline";
  const d = typeof deadline === "string" ? new Date(deadline) : deadline;
  if (Number.isNaN(d.getTime())) return "No deadline";

  const todayStr = getTodayDateStr(timezone);
  const tomorrowUtc = fromZonedTime(`${todayStr}T12:00:00`, timezone);
  const tomorrowStr = format(addDays(toZonedTime(tomorrowUtc, timezone), 1), "yyyy-MM-dd");
  const targetStr = formatInTimeZone(d, timezone, "yyyy-MM-dd");

  if (targetStr === todayStr) return `Today, ${formatInTimeZone(d, timezone, "h:mm a")}`;
  if (targetStr === tomorrowStr) return `Tomorrow, ${formatInTimeZone(d, timezone, "h:mm a")}`;
  return formatInTimeZone(d, timezone, "MMM d, h:mm a");
}
