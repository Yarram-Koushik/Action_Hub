import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import { addDays, addMonths, addWeeks, format } from "date-fns";
import { DEFAULT_TIMEZONE, type RecurrenceOption } from "./constants";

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

export function computeNextRecurrenceDateStr(
  currentDateStr: string | null | undefined,
  recurrence: RecurrenceOption,
  timezone: string = DEFAULT_TIMEZONE
): string {
  const baseDateStr = currentDateStr || getTodayDateStr(timezone);
  const baseUtc = fromZonedTime(`${baseDateStr}T12:00:00`, timezone);
  const zoned = toZonedTime(baseUtc, timezone);

  let nextZoned: Date;
  switch (recurrence) {
    case "daily":
      nextZoned = addDays(zoned, 1);
      break;
    case "weekly":
      nextZoned = addWeeks(zoned, 1);
      break;
    case "monthly":
      nextZoned = addMonths(zoned, 1);
      break;
    default:
      nextZoned = zoned;
  }

  return format(nextZoned, "yyyy-MM-dd");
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
