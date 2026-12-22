import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { parseQuickCaptureInput } from "@/lib/quick-capture-parser";

const parseSchema = z.object({
  text: z.string().trim().min(1, "Input is required").max(1000),
});

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = parseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid text" },
        { status: 400 }
      );
    }

    const result = parseQuickCaptureInput(parsed.data.text, user.timezone);
    return NextResponse.json({ parsed: result });
  } catch (err) {
    console.error("Quick capture parse error:", err);
    return NextResponse.json({ error: "Failed to parse input" }, { status: 500 });
  }
}
