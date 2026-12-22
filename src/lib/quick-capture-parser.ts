import { addDays, addHours, addMinutes, format, nextDay, type Day } from "date-fns";
import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import {
  DEFAULT_TIMEZONE,
  type JobSource,
  type ReminderConfig,
  type TaskCategory,
  type TaskPriority,
} from "./constants";
import { detectSourceFromUrl, inferCompanyFromUrl, sanitizeUrl } from "./url-utils";

export interface ParsedQuickCapture {
  kind: "job" | "task";
  rawText: string;
  title: string;
  companyName: string;
  jobRole: string;
  url: string;
  sourcePlatform: JobSource;
  category: TaskCategory;
  priority: TaskPriority;
  dueDate: string;
  dueTime: string;
  reminderOffsets: ReminderConfig[];
  confidence: "high" | "medium" | "low";
  needsConfirmation: boolean;
  extractionNotes: string[];
}

const WEEKDAY_MAP: Record<string, Day> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

export function parseQuickCaptureInput(
  input: string,
  timezone: string = DEFAULT_TIMEZONE
): ParsedQuickCapture {
  const rawText = input.trim();
  const notes: string[] = [];

  // 1. Extract URL if present
  const urlMatch = rawText.match(/https?:\/\/[^\s]+/i);
  const url = urlMatch ? sanitizeUrl(urlMatch[0]) : "";
  const sourcePlatform: JobSource = url ? detectSourceFromUrl(url) : "Other";

  let textWithoutUrl = rawText.replace(/https?:\/\/[^\s]+/gi, "").trim();

  // 2. Determine priority
  let priority: TaskPriority = "Medium";
  if (/\b(critical|urgent|asap|immediately|!critical)\b/i.test(textWithoutUrl)) {
    priority = "Critical";
  } else if (/\b(high|important|!high)\b/i.test(textWithoutUrl)) {
    priority = "High";
  } else if (/\b(low|whenever|!low)\b/i.test(textWithoutUrl)) {
    priority = "Low";
  }

  // 3. Determine category
  let category: TaskCategory = "Personal";
  const lower = textWithoutUrl.toLowerCase();
  if (
    url ||
    /\b(apply|job|vacancy|opening|intern|internship|role|position|hiring|career|resume|naukri|linkedin|internshala)\b/i.test(
      lower
    )
  ) {
    category = "Job Applications";
  } else if (/\b(interview|round|hr call|technical round|oa|assessment)\b/i.test(lower)) {
    category = "Interviews";
  } else if (/\b(assignment|homework|submission|lab|exam|quiz|project report)\b/i.test(lower)) {
    category = "Assignments";
  } else if (/\b(follow\s*up|followup|ping|reply|email|call back|message)\b/i.test(lower)) {
    category = "Important Follow-ups";
  } else if (/\b(study|learn|course|dsa|sql|practice|read|tutorial)\b/i.test(lower)) {
    category = "Learning";
  } else if (/\b(project|build|deploy|repo|github|feature|bug)\b/i.test(lower)) {
    category = "Projects";
  }

  // 4. Date & Time extraction in user timezone
  const now = new Date();
  const todayStr = formatInTimeZone(now, timezone, "yyyy-MM-dd");
  const zonedNow = toZonedTime(fromZonedTime(`${todayStr}T12:00:00`, timezone), timezone);

  let dueDate = "";
  let dueTime = "";
  let dateFound = false;
  let timeFound = false;

  // Check relative hours: "in 2 hours" / "in 30 mins"
  const relHourMatch = textWithoutUrl.match(/\bin\s+(\d+)\s*(hour|hours|hr|hrs)\b/i);
  const relMinMatch = textWithoutUrl.match(/\bin\s+(\d+)\s*(min|mins|minute|minutes)\b/i);
  if (relHourMatch) {
    const target = addHours(now, Number.parseInt(relHourMatch[1], 10));
    dueDate = formatInTimeZone(target, timezone, "yyyy-MM-dd");
    dueTime = formatInTimeZone(target, timezone, "HH:mm");
    dateFound = true;
    timeFound = true;
    textWithoutUrl = textWithoutUrl.replace(relHourMatch[0], "").trim();
  } else if (relMinMatch) {
    const target = addMinutes(now, Number.parseInt(relMinMatch[1], 10));
    dueDate = formatInTimeZone(target, timezone, "yyyy-MM-dd");
    dueTime = formatInTimeZone(target, timezone, "HH:mm");
    dateFound = true;
    timeFound = true;
    textWithoutUrl = textWithoutUrl.replace(relMinMatch[0], "").trim();
  }

  // Check date keywords
  if (!dateFound) {
    if (/\btoday\b|\btonight\b/i.test(textWithoutUrl)) {
      dueDate = todayStr;
      dateFound = true;
      if (/\btonight\b/i.test(textWithoutUrl) && !timeFound) {
        dueTime = "20:00";
      }
      textWithoutUrl = textWithoutUrl.replace(/\b(today|tonight)\b/gi, "").trim();
    } else if (/\btomorrow\b|\btmrw\b/i.test(textWithoutUrl)) {
      dueDate = format(addDays(zonedNow, 1), "yyyy-MM-dd");
      dateFound = true;
      textWithoutUrl = textWithoutUrl.replace(/\b(tomorrow|tmrw)\b/gi, "").trim();
    } else {
      const weekdayMatch = textWithoutUrl.match(
        /\b(?:on|by|next|this)?\s*(sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thurs|friday|fri|saturday|sat)\b/i
      );
      if (weekdayMatch) {
        const dayKey = weekdayMatch[1].toLowerCase();
        const targetDay = WEEKDAY_MAP[dayKey];
        if (targetDay !== undefined) {
          dueDate = format(nextDay(zonedNow, targetDay), "yyyy-MM-dd");
          dateFound = true;
          textWithoutUrl = textWithoutUrl.replace(weekdayMatch[0], "").trim();
        }
      }
    }
  }

  // Check ISO or DD/MM date
  if (!dateFound) {
    const isoMatch = textWithoutUrl.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const dmyMatch = textWithoutUrl.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
    if (isoMatch) {
      dueDate = isoMatch[1];
      dateFound = true;
      textWithoutUrl = textWithoutUrl.replace(isoMatch[0], "").trim();
    } else if (dmyMatch) {
      const day = Number.parseInt(dmyMatch[1], 10);
      const month = Number.parseInt(dmyMatch[2], 10);
      const yearRaw = dmyMatch[3];
      const currentYear = Number.parseInt(formatInTimeZone(now, timezone, "yyyy"), 10);
      const year = yearRaw
        ? yearRaw.length === 2
          ? 2000 + Number.parseInt(yearRaw, 10)
          : Number.parseInt(yearRaw, 10)
        : currentYear;
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
        dueDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        dateFound = true;
        textWithoutUrl = textWithoutUrl.replace(dmyMatch[0], "").trim();
      }
    }
  }

  // Check explicit time: "at 6 PM", "at 6:30pm", "18:00"
  if (!timeFound) {
    const ampmMatch = textWithoutUrl.match(
      /\b(?:at|by)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i
    );
    const milMatch = textWithoutUrl.match(/\b(?:at|by)?\s*([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (ampmMatch) {
      let hour = Number.parseInt(ampmMatch[1], 10);
      const min = ampmMatch[2] ? Number.parseInt(ampmMatch[2], 10) : 0;
      const meridiem = ampmMatch[3].toLowerCase();
      if (meridiem === "pm" && hour < 12) hour += 12;
      if (meridiem === "am" && hour === 12) hour = 0;
      if (hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
        dueTime = `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
        timeFound = true;
        textWithoutUrl = textWithoutUrl.replace(ampmMatch[0], "").trim();
      }
    } else if (milMatch) {
      const hour = Number.parseInt(milMatch[1], 10);
      const min = Number.parseInt(milMatch[2], 10);
      dueTime = `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
      timeFound = true;
      textWithoutUrl = textWithoutUrl.replace(milMatch[0], "").trim();
    }
  }

  // Clean dangling prepositions at end
  const cleanedTitle = textWithoutUrl
    .replace(/\s+(at|by|on|for)$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  // 5. Job vs Task heuristic & Company/Role extraction
  let companyName = url ? inferCompanyFromUrl(url) : "";
  let jobRole = "";

  // Pattern: "Apply for <Company> <Role> position" or "<Role> at <Company>"
  const atCompanyMatch = cleanedTitle.match(/^(.+?)\s+(?:at|@)\s+([A-Z][\w.&\- ]{1,35})$/i);
  const applyForMatch = cleanedTitle.match(
    /^(?:apply\s+(?:for|to)\s+)?([A-Z][A-Za-z0-9.&]+)\s+(.+?)\s*(?:position|role|job|opening|internship)?$/i
  );

  if (atCompanyMatch) {
    jobRole = atCompanyMatch[1].replace(/^apply\s+(?:for|to)\s+/i, "").trim();
    companyName = atCompanyMatch[2].trim();
  } else if (category === "Job Applications" && applyForMatch) {
    companyName = companyName || applyForMatch[1].trim();
    jobRole = applyForMatch[2].trim();
  }

  const isJob =
    Boolean(url && (sourcePlatform !== "Other" || /\b(job|apply|intern|role|career|hiring)\b/i.test(rawText))) ||
    (category === "Job Applications" && Boolean(url));

  const title =
    cleanedTitle ||
    (companyName && jobRole
      ? `Apply for ${jobRole} at ${companyName}`
      : url
      ? `Review ${sourcePlatform} opportunity`
      : rawText);

  if (!dateFound && timeFound) {
    dueDate = todayStr;
    notes.push("Time detected without date — defaulted to today.");
  } else if (dateFound && !timeFound) {
    dueTime = dueTime || "18:00";
    notes.push("Date detected without specific time — defaulted to 6:00 PM IST.");
  } else if (!dateFound && !timeFound) {
    notes.push("No date or time detected — confirm schedule before saving if needed.");
  }

  const confidence: "high" | "medium" | "low" =
    dateFound && timeFound
      ? "high"
      : dateFound || timeFound || Boolean(url)
      ? "medium"
      : "low";

  const needsConfirmation = confidence !== "high";

  const reminderOffsets: ReminderConfig[] =
    dueDate && dueTime
      ? [{ kind: "at_time" }, { kind: "30m_before" }]
      : [];

  return {
    kind: isJob ? "job" : "task",
    rawText,
    title,
    companyName: companyName || (isJob ? "Unknown Company" : ""),
    jobRole: jobRole || (isJob ? cleanedTitle || "Role TBD" : ""),
    url,
    sourcePlatform,
    category,
    priority,
    dueDate,
    dueTime,
    reminderOffsets,
    confidence,
    needsConfirmation,
    extractionNotes: notes,
  };
}
