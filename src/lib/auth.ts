import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users, type UserRecord } from "@/db/schema";

const COOKIE_NAME = "actionhub_session";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET ||
    "actionhub-local-dev-secret-change-in-production-32chars";
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generateShortcutToken(): string {
  return `ah_${crypto.randomBytes(20).toString("hex")}`;
}

export async function createSessionToken(user: {
  id: string;
  email: string;
  isDemo: boolean;
}): Promise<string> {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    isDemo: user.isDemo,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getSecretKey());
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  const hdrs = await headers();
  const proto = hdrs.get("x-forwarded-proto") || "";
  const origin = hdrs.get("origin") || "";
  const isHttps = proto.includes("https") || origin.startsWith("https://");

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getSessionUser(): Promise<UserRecord | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.sub) return null;

    const db = await getDb();
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.id, payload.sub))
      .limit(1);

    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function getUserByShortcutToken(
  token: string | null | undefined
): Promise<UserRecord | null> {
  if (!token) return null;
  const db = await getDb();
  const rows = await db
    .select()
    .from(users)
    .where(eq(users.shortcutToken, token))
    .limit(1);
  return rows[0] ?? null;
}

export function sanitizeUserForClient(user: UserRecord) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    isDemo: user.isDemo,
    timezone: user.timezone,
    overdueFollowupHours: user.overdueFollowupHours,
    maxOverdueFollowups: user.maxOverdueFollowups,
    shortcutToken: user.shortcutToken,
    theme: user.theme,
    createdAt: user.createdAt,
  };
}
