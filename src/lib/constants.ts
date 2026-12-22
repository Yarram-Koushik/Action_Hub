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

export const RECURRENCE_OPTIONS = ["none", "daily", "weekly", "monthly"] as const;
export type RecurrenceOption = (typeof RECURRENCE_OPTIONS)[number];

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
  Critical: "bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25",
  High: "bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25",
  Medium: "bg-blue-500/12 text-blue-600 dark:text-blue-400 border-blue-500/25",
  Low: "bg-zinc-500/12 text-zinc-600 dark:text-zinc-400 border-zinc-500/25",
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
