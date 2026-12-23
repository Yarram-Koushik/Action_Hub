import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import type { RecurrenceConfig, ReminderConfig } from "@/lib/constants";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  isDemo: boolean("is_demo").default(false).notNull(),
  timezone: text("timezone").default("Asia/Kolkata").notNull(),
  overdueFollowupHours: integer("overdue_followup_hours").default(4).notNull(),
  maxOverdueFollowups: integer("max_overdue_followups").default(5).notNull(),
  shortcutToken: text("shortcut_token").notNull().unique(),
  theme: text("theme").default("system").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    companyName: text("company_name").notNull(),
    jobRole: text("job_role").notNull(),
    jobUrl: text("job_url").notNull(),
    normalizedUrl: text("normalized_url").notNull(),
    sourcePlatform: text("source_platform").default("Other").notNull(),
    dateDiscovered: timestamp("date_discovered", { withTimezone: true })
      .defaultNow()
      .notNull(),
    applicationDeadline: timestamp("application_deadline", { withTimezone: true }),
    remindAt: timestamp("remind_at", { withTimezone: true }),
    reminderFrequencyMinutes: integer("reminder_frequency_minutes")
      .default(0)
      .notNull(),
    location: text("location"),
    salary: text("salary"),
    experienceRequirement: text("experience_requirement"),
    notes: text("notes"),
    status: text("status").default("Saved").notNull(),
    priority: text("priority").default("Medium").notNull(),
    manualExpirationOverride: boolean("manual_expiration_override")
      .default(false)
      .notNull(),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    reminderOffsets: jsonb("reminder_offsets")
      .$type<ReminderConfig[]>()
      .default([])
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("jobs_user_normalized_url_idx").on(table.userId, table.normalizedUrl),
    index("jobs_user_status_idx").on(table.userId, table.status),
    index("jobs_user_deadline_idx").on(table.userId, table.applicationDeadline),
  ]
);

export const jobHistory = pgTable(
  "job_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id")
      .references(() => jobs.id, { onDelete: "cascade" })
      .notNull(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    eventType: text("event_type").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("job_history_job_idx").on(table.jobId, table.createdAt)]
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    title: text("title").notNull(),
    description: text("description"),
    category: text("category").default("Personal").notNull(),
    priority: text("priority").default("Medium").notNull(),
    dueDate: text("due_date"),
    dueTime: text("due_time"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    reminderOffsets: jsonb("reminder_offsets")
      .$type<ReminderConfig[]>()
      .default([])
      .notNull(),
    reminderFrequencyMinutes: integer("reminder_frequency_minutes")
      .default(0)
      .notNull(),
    recurrence: text("recurrence").default("none").notNull(),
    recurrenceConfig: jsonb("recurrence_config")
      .$type<RecurrenceConfig>()
      .default({})
      .notNull(),
    status: text("status").default("pending").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    notes: text("notes"),
    url: text("url"),
    linkedJobId: uuid("linked_job_id").references(() => jobs.id, {
      onDelete: "set null",
    }),
    isFocus: boolean("is_focus").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("tasks_user_status_idx").on(table.userId, table.status),
    index("tasks_user_due_at_idx").on(table.userId, table.dueAt),
    index("tasks_linked_job_idx").on(table.linkedJobId),
  ]
);

export const reminders = pgTable(
  "reminders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    targetType: text("target_type").notNull(),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "cascade" }),
    jobId: uuid("job_id").references(() => jobs.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    priority: text("priority").default("Medium").notNull(),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    status: text("status").default("pending").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    actionUrl: text("action_url").notNull(),
    dedupeKey: text("dedupe_key").notNull().unique(),
    followupIndex: integer("followup_index").default(0).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    snoozedUntil: timestamp("snoozed_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("reminders_due_idx").on(table.status, table.scheduledAt),
    index("reminders_user_idx").on(table.userId, table.status),
  ]
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    deviceLabel: text("device_label"),
    userAgent: text("user_agent"),
    isActive: boolean("is_active").default(true).notNull(),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("push_sub_user_idx").on(table.userId, table.isActive)]
);

export const notificationLogs = pgTable(
  "notification_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    reminderId: uuid("reminder_id").references(() => reminders.id, {
      onDelete: "set null",
    }),
    subscriptionId: uuid("subscription_id").references(() => pushSubscriptions.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    actionUrl: text("action_url").notNull(),
    priority: text("priority").default("Medium").notNull(),
    deliveryChannel: text("delivery_channel").default("web_push").notNull(),
    deliveryStatus: text("delivery_status").notNull(),
    errorMessage: text("error_message"),
    isRead: boolean("is_read").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("notif_logs_user_idx").on(table.userId, table.createdAt)]
);

export type UserRecord = typeof users.$inferSelect;
export type JobRecord = typeof jobs.$inferSelect;
export type JobHistoryRecord = typeof jobHistory.$inferSelect;
export type TaskRecord = typeof tasks.$inferSelect;
export type ReminderRecord = typeof reminders.$inferSelect;
export type PushSubscriptionRecord = typeof pushSubscriptions.$inferSelect;
export type NotificationLogRecord = typeof notificationLogs.$inferSelect;
