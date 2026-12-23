-- ActionHub Initial PostgreSQL / Supabase Migration
-- Run this in Supabase SQL Editor or via drizzle-kit push when using managed PostgreSQL.

CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "email" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "password_hash" text NOT NULL,
  "is_demo" boolean DEFAULT false NOT NULL,
  "timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
  "overdue_followup_hours" integer DEFAULT 4 NOT NULL,
  "max_overdue_followups" integer DEFAULT 5 NOT NULL,
  "shortcut_token" text NOT NULL UNIQUE,
  "theme" text DEFAULT 'system' NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "company_name" text NOT NULL,
  "job_role" text NOT NULL,
  "job_url" text NOT NULL,
  "normalized_url" text NOT NULL,
  "source_platform" text DEFAULT 'Other' NOT NULL,
  "date_discovered" timestamptz DEFAULT now() NOT NULL,
  "application_deadline" timestamptz,
  "remind_at" timestamptz,
  "reminder_frequency_minutes" integer DEFAULT 0 NOT NULL,
  "location" text,
  "salary" text,
  "experience_requirement" text,
  "notes" text,
  "status" text DEFAULT 'Saved' NOT NULL,
  "priority" text DEFAULT 'Medium' NOT NULL,
  "manual_expiration_override" boolean DEFAULT false NOT NULL,
  "applied_at" timestamptz,
  "reminder_offsets" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "jobs_user_normalized_url_idx" ON "jobs" ("user_id", "normalized_url");
CREATE INDEX IF NOT EXISTS "jobs_user_status_idx" ON "jobs" ("user_id", "status");
CREATE INDEX IF NOT EXISTS "jobs_user_deadline_idx" ON "jobs" ("user_id", "application_deadline");

CREATE TABLE IF NOT EXISTS "job_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_id" uuid NOT NULL REFERENCES "jobs"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "event_type" text NOT NULL,
  "from_status" text,
  "to_status" text,
  "note" text,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "job_history_job_idx" ON "job_history" ("job_id", "created_at");

CREATE TABLE IF NOT EXISTS "tasks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "description" text,
  "category" text DEFAULT 'Personal' NOT NULL,
  "priority" text DEFAULT 'Medium' NOT NULL,
  "due_date" text,
  "due_time" text,
  "due_at" timestamptz,
  "reminder_offsets" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "reminder_frequency_minutes" integer DEFAULT 0 NOT NULL,
  "recurrence" text DEFAULT 'none' NOT NULL,
  "recurrence_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "completed_at" timestamptz,
  "notes" text,
  "url" text,
  "linked_job_id" uuid REFERENCES "jobs"("id") ON DELETE SET NULL,
  "is_focus" boolean DEFAULT false NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "tasks_user_status_idx" ON "tasks" ("user_id", "status");
CREATE INDEX IF NOT EXISTS "tasks_user_due_at_idx" ON "tasks" ("user_id", "due_at");
CREATE INDEX IF NOT EXISTS "tasks_linked_job_idx" ON "tasks" ("linked_job_id");

CREATE TABLE IF NOT EXISTS "reminders" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "target_type" text NOT NULL,
  "task_id" uuid REFERENCES "tasks"("id") ON DELETE CASCADE,
  "job_id" uuid REFERENCES "jobs"("id") ON DELETE CASCADE,
  "kind" text NOT NULL,
  "priority" text DEFAULT 'Medium' NOT NULL,
  "scheduled_at" timestamptz NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "title" text NOT NULL,
  "body" text NOT NULL,
  "action_url" text NOT NULL,
  "dedupe_key" text NOT NULL UNIQUE,
  "followup_index" integer DEFAULT 0 NOT NULL,
  "sent_at" timestamptz,
  "snoozed_until" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "reminders_due_idx" ON "reminders" ("status", "scheduled_at");
CREATE INDEX IF NOT EXISTS "reminders_user_idx" ON "reminders" ("user_id", "status");

CREATE TABLE IF NOT EXISTS "push_subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "endpoint" text NOT NULL UNIQUE,
  "p256dh" text NOT NULL,
  "auth" text NOT NULL,
  "device_label" text,
  "user_agent" text,
  "is_active" boolean DEFAULT true NOT NULL,
  "last_success_at" timestamptz,
  "last_error" text,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "push_sub_user_idx" ON "push_subscriptions" ("user_id", "is_active");

CREATE TABLE IF NOT EXISTS "notification_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "reminder_id" uuid REFERENCES "reminders"("id") ON DELETE SET NULL,
  "subscription_id" uuid REFERENCES "push_subscriptions"("id") ON DELETE SET NULL,
  "title" text NOT NULL,
  "body" text NOT NULL,
  "action_url" text NOT NULL,
  "priority" text DEFAULT 'Medium' NOT NULL,
  "delivery_channel" text DEFAULT 'web_push' NOT NULL,
  "delivery_status" text NOT NULL,
  "error_message" text,
  "is_read" boolean DEFAULT false NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "notif_logs_user_idx" ON "notification_logs" ("user_id", "created_at");
