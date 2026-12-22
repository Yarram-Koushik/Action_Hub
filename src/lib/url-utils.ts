import type { JobSource } from "./constants";

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "igsh",
  "igshid",
  "fbclid",
  "gclid",
  "trk",
  "trkinfo",
  "ref",
  "refid",
  "si",
  "mc_cid",
  "mc_eid",
]);

export function sanitizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function normalizeJobUrl(raw: string): string {
  const withProto = sanitizeUrl(raw);
  try {
    const parsed = new URL(withProto);
    parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hash = "";
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    const search = parsed.searchParams.toString();
    return `${parsed.protocol}//${parsed.hostname}${pathname}${search ? `?${search}` : ""}`;
  } catch {
    return withProto.toLowerCase().replace(/\/+$/, "");
  }
}

export function detectSourceFromUrl(raw: string): JobSource {
  const url = sanitizeUrl(raw).toLowerCase();
  if (url.includes("instagram.com") || url.includes("instagr.am")) return "Instagram";
  if (url.includes("linkedin.com") || url.includes("lnkd.in")) return "LinkedIn";
  if (url.includes("wa.me") || url.includes("whatsapp.com")) return "WhatsApp";
  if (url.includes("naukri.com")) return "Naukri";
  if (url.includes("internshala.com")) return "Internshala";
  if (url.includes("indeed.com") || url.includes("indeed.co.in")) return "Indeed";
  if (url.includes("t.me") || url.includes("telegram.me") || url.includes("telegram.org")) {
    return "Telegram";
  }
  if (url.includes("twitter.com") || url.includes("x.com")) return "X / Twitter";
  if (
    url.includes("greenhouse.io") ||
    url.includes("lever.co") ||
    url.includes("myworkdayjobs.com") ||
    url.includes("ashbyhq.com") ||
    url.includes("smartrecruiters.com") ||
    url.includes("careers.") ||
    url.includes("/careers") ||
    url.includes("/jobs")
  ) {
    return "Company Website";
  }
  return "Other";
}

export function inferCompanyFromUrl(raw: string): string {
  try {
    const parsed = new URL(sanitizeUrl(raw));
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const parts = host.split(".");
    if (
      host.includes("greenhouse.io") ||
      host.includes("lever.co") ||
      host.includes("ashbyhq.com")
    ) {
      const seg = parsed.pathname.split("/").filter(Boolean)[0];
      if (seg) return titleCase(seg.replace(/[-_]/g, " "));
    }
    if (host.includes("myworkdayjobs.com") && parts.length > 2) {
      return titleCase(parts[0].replace(/[-_]/g, " "));
    }
    const socialHosts = [
      "instagram.com",
      "linkedin.com",
      "naukri.com",
      "internshala.com",
      "indeed.com",
      "indeed.co.in",
      "t.me",
      "wa.me",
      "x.com",
      "twitter.com",
    ];
    if (socialHosts.some((s) => host.endsWith(s))) {
      return "";
    }
    const primary = parts[0] === "careers" || parts[0] === "jobs" ? parts[1] : parts[0];
    if (primary && primary.length > 1) {
      return titleCase(primary.replace(/[-_]/g, " "));
    }
    return "";
  } catch {
    return "";
  }
}

function titleCase(str: string): string {
  return str
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
