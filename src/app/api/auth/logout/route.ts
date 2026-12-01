import { NextRequest, NextResponse } from "next/server";
import {
  extractSessionToken,
  revokeSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const token = await extractSessionToken(req);
  await revokeSessionToken(token);

  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
