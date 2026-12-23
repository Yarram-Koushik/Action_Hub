export const APP_NAME = "ActionHub";
export const DEFAULT_TIMEZONE = process.env.NEXT_PUBLIC_APP_TIMEZONE || "Asia/Kolkata";

export const JOB_STATUSES = [
  "Saved",
  "Not Applied",
  "Ready to Apply",
  "Applied",
  "Assessment Pending",
  "Interview Scheduled",
  "On Hold",
  "Rejected",
  "Expired",
  "Offer Received",
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

export const JOB_WAITING_STATUSES: JobStatus[] = [
  "Saved",
  "Not Applied",
  "Ready to Apply",
];

export const JOB_TERMINAL_OR_SUBMITTED_STATUSES: JobStatus[] = [
  "Applied",
  "Assessment Pending",
  "Interview Scheduled",
  "Rejected",
  "Offer Received",
];

export const JOB_SOURCES = [
  "Instagram",
  "LinkedIn",
  "WhatsApp",
  "Naukri",
  "Internshala",
  "Indeed",
  "Telegram",
  "X / Twitter",
  "Company Website",
  "Referral",
  "Other",
] as const;

export type JobSource = (typeof JOB_SOURCES)[number];

export const TASK_CATEGORIES = [
  "Job Applications",
  "Assignments",
  "Learning",
  "Interviews",
  "Personal",
  "Projects",
  "Important Follow-ups",
  "Others",
] as const;

export type TaskCategory = (typeof TASK_CATEGORIES)[number];

export const TASK_PRIORITIES = ["Critical", "High", "Medium", "Low"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const SIMPLE_PRIORITIES = ["High", "Medium", "Low"] as const;
export type SimplePriority = (typeof SIMPLE_PRIORITIES)[number];

export function normalizePriority(p?: string | null): SimplePriority {
  if (p === "High" || p === "Critical") return "High";
  if (p === "Low") return "Low";
  return "Medium";
}

export const RECURRENCE_OPTIONS = [
  "none",
  "daily",
  "alternate_days",
  "consecutive_days",
  "weekly",
  "monthly",
  "custom_dates",
] as const;
export type RecurrenceOption = (typeof RECURRENCE_OPTIONS)[number];

export interface RecurrenceConfig {
  consecutiveDays?: number;
  remainingDays?: number;
  customDates?: string[];
}

export const RECURRENCE_DROPDOWN_OPTIONS: Array<{
  value: RecurrenceOption;
  label: string;
}> = [
  { value: "none", label: "Only on selected date" },
  { value: "daily", label: "Daily (Every day)" },
  { value: "alternate_days", label: "Alternate Days (Every 2 days)" },
  { value: "consecutive_days", label: "Consecutive Days (Continuous)" },
  { value: "weekly", label: "Every Week" },
  { value: "monthly", label: "Every Month" },
  { value: "custom_dates", label: "Custom Dates" },
];

export function formatRecurrenceLabel(
  recurrence: string | null | undefined,
  config?: RecurrenceConfig | null
): string {
  switch (recurrence) {
    case "daily":
      return "Daily";
    case "alternate_days":
      return "Alternate Days";
    case "consecutive_days": {
      const rem = config?.remainingDays ?? config?.consecutiveDays;
      return rem ? `Consecutive (${rem}d left)` : "Consecutive Days";
    }
    case "weekly":
      return "Weekly";
    case "monthly":
      return "Monthly";
    case "custom_dates": {
      const count = config?.customDates?.length ?? 0;
      return count > 0 ? `Custom (${count} dates)` : "Custom Dates";
    }
    default:
      return "";
  }
}

export const REMINDER_PRESETS = [
  { kind: "at_time", label: "At scheduled time", offsetMinutes: 0 },
  { kind: "15m_before", label: "15 minutes before", offsetMinutes: 15 },
  { kind: "30m_before", label: "30 minutes before", offsetMinutes: 30 },
  { kind: "1h_before", label: "1 hour before", offsetMinutes: 60 },
  { kind: "1d_before", label: "1 day before", offsetMinutes: 1440 },
] as const;

export const FREQUENCY_OPTIONS = [
  { minutes: 0, label: "Once (No repeat)" },
  { minutes: 10, label: "Every 10 minutes" },
  { minutes: 15, label: "Every 15 minutes" },
  { minutes: 30, label: "Every 30 minutes" },
  { minutes: 45, label: "Every 45 minutes" },
  { minutes: 60, label: "Every 1 hour" },
  { minutes: 120, label: "Every 2 hours" },
  { minutes: 180, label: "Every 3 hours" },
] as const;

export function formatFrequencyLabel(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return "";
  const preset = FREQUENCY_OPTIONS.find((f) => f.minutes === minutes);
  if (preset) return preset.label;
  if (minutes % 60 === 0) {
    const hrs = minutes / 60;
    return `Every ${hrs} hour${hrs > 1 ? "s" : ""}`;
  }
  return `Every ${minutes} min`;
}

export type ReminderKind =
  | "at_time"
  | "15m_before"
  | "30m_before"
  | "1h_before"
  | "1d_before"
  | "custom"
  | "overdue_initial"
  | "overdue_followup";

export interface ReminderConfig {
  kind: "at_time" | "15m_before" | "30m_before" | "1h_before" | "1d_before" | "custom";
  customIso?: string;
}

export const CATEGORY_COLORS: Record<TaskCategory, { dot: string; badge: string }> = {
  "Job Applications": {
    dot: "bg-indigo-500",
    badge: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
  },
  Assignments: {
    dot: "bg-amber-500",
    badge: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
  },
  Learning: {
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
  },
  Interviews: {
    dot: "bg-violet-500",
    badge: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20",
  },
  Personal: {
    dot: "bg-sky-500",
    badge: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
  },
  Projects: {
    dot: "bg-cyan-500",
    badge: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20",
  },
  "Important Follow-ups": {
    dot: "bg-rose-500",
    badge: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
  },
  Others: {
    dot: "bg-zinc-500",
    badge: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20",
  },
};

export const PRIORITY_COLORS: Record<TaskPriority, string> = {
  Critical: "bg-rose-500/15 text-rose-500 border-rose-500/30",
  High: "bg-rose-500/15 text-rose-500 border-rose-500/30",
  Medium: "bg-indigo-500/15 text-indigo-500 border-indigo-500/30",
  Low: "bg-teal-500/15 text-teal-500 border-teal-500/30",
};

export const PRIORITY_STYLES: Record<
  SimplePriority,
  {
    label: string;
    sign: string;
    badge: string;
    cardBorder: string;
    dot: string;
    alarmBg: string;
    alarmBorder: string;
    alarmText: string;
    pushPrefix: string;
  }
> = {
  High: {
    label: "High",
    sign: "🔴",
    badge: "bg-rose-500/15 text-rose-500 border-rose-500/35",
    cardBorder: "border-l-4 border-l-rose-500 border-rose-500/25",
    dot: "bg-rose-500",
    alarmBg: "bg-rose-600 hover:bg-rose-500",
    alarmBorder: "border-rose-500/60",
    alarmText: "text-rose-500",
    pushPrefix: "🔴 HIGH PRIORITY",
  },
  Medium: {
    label: "Medium",
    sign: "🟣",
    badge: "bg-indigo-500/15 text-indigo-500 border-indigo-500/30",
    cardBorder: "border-l-4 border-l-indigo-500",
    dot: "bg-indigo-500",
    alarmBg: "bg-indigo-600 hover:bg-indigo-500",
    alarmBorder: "border-indigo-500/50",
    alarmText: "text-indigo-500",
    pushPrefix: "",
  },
  Low: {
    label: "Low",
    sign: "🟢",
    badge: "bg-teal-500/15 text-teal-500 border-teal-500/30",
    cardBorder: "border-l-4 border-l-teal-500",
    dot: "bg-teal-500",
    alarmBg: "bg-teal-600 hover:bg-teal-500",
    alarmBorder: "border-teal-500/50",
    alarmText: "text-teal-500",
    pushPrefix: "🟢 LOW PRIORITY",
  },
};

export const JOB_STATUS_COLORS: Record<JobStatus, string> = {
  Saved: "bg-zinc-500/12 text-zinc-600 dark:text-zinc-300 border-zinc-500/25",
  "Not Applied": "bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25",
  "Ready to Apply": "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 border-indigo-500/25",
  Applied: "bg-blue-500/12 text-blue-600 dark:text-blue-400 border-blue-500/25",
  "Assessment Pending": "bg-violet-500/12 text-violet-600 dark:text-violet-400 border-violet-500/25",
  "Interview Scheduled": "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  "On Hold": "bg-orange-500/12 text-orange-600 dark:text-orange-400 border-orange-500/25",
  Rejected: "bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25",
  Expired: "bg-red-500/12 text-red-600 dark:text-red-400 border-red-500/25",
  "Offer Received": "bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-500/30",
};
