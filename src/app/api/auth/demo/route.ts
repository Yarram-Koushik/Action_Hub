import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionUser,
  sanitizeUserForClient,
  setSessionCookie,
} from "@/lib/auth";
import { getOrCreateDemoUser, resetDemoDataForUser } from "@/lib/demo-seed";

export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const shouldReset = url.searchParams.get("reset") === "true";

    if (shouldReset) {
      const current = await getSessionUser();
      if (!current || !current.isDemo) {
        return NextResponse.json(
          { error: "Reset is only available in Demo Mode." },
          { status: 403 }
        );
      }
      await resetDemoDataForUser(current.id, current.timezone);
      return NextResponse.json({
        user: sanitizeUserForClient(current),
        reset: true,
      });
    }

    const demoUser = await getOrCreateDemoUser();
    const token = await createSessionToken({
      id: demoUser.id,
      email: demoUser.email,
      isDemo: true,
    });
    await setSessionCookie(token);

    return NextResponse.json({ user: sanitizeUserForClient(demoUser) });
  } catch (err) {
    console.error("Demo login error:", err);
    return NextResponse.json({ error: "Failed to start demo mode" }, { status: 500 });
  }
}
