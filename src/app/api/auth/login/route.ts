import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  createUserSession,
  SESSION_COOKIE_NAME,
  toPublicUser,
  verifyPassword,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid credentials." },
      { status: 400 }
    );
  }

  const { email, password } = parsed.data;
  const db = await getDb();

  const [userRow] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);

  if (!userRow || !verifyPassword(password, userRow.passwordHash)) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  const { token, expiresAt } = await createUserSession(userRow.id);
  const isSecure =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https";

  const res = NextResponse.json({
    user: toPublicUser(userRow),
    sessionToken: token,
  });

  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    path: "/",
    expires: expiresAt,
    sameSite: isSecure ? "none" : "lax",
    secure: isSecure,
  });

  return res;
}
