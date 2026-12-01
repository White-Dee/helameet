import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  createUserSession,
  generateRoomCode,
  hashPassword,
  pickAvatarColor,
  SESSION_COOKIE_NAME,
  toPublicUser,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(60),
  email: z.string().trim().email("Valid email address required").toLowerCase(),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Please check your registration details.",
      },
      { status: 400 }
    );
  }

  const { name, email, password } = parsed.data;
  const db = await getDb();

  const existing = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json(
      { error: "An account with this email already exists. Try signing in." },
      { status: 409 }
    );
  }

  const slugBase = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 14);
  const personalRoomCode = generateRoomCode(
    `${slugBase || "studio"}-${Math.floor(100 + Math.random() * 900)}`
  );
  const avatarColor = pickAvatarColor(email);
  const userId = crypto.randomUUID();

  const [createdUser] = await db
    .insert(schema.users)
    .values({
      id: userId,
      name,
      email,
      passwordHash: hashPassword(password),
      avatarColor,
      personalRoomCode,
      bio: "HelaMeet Workspace Member",
    })
    .returning();

  // Create the user's personal always-ready meeting room
  await db
    .insert(schema.rooms)
    .values({
      id: crypto.randomUUID(),
      code: personalRoomCode,
      title: `${name}'s Personal Studio`,
      description: "Always-on personal video room for quick 1:1s and drop-ins.",
      hostUserId: userId,
      hostName: name,
      status: "live",
      isLocked: false,
      durationMinutes: 60,
      sharedNotes: `# ${name}'s Personal Studio\n\n## Quick Notes\n- `,
      actionItems: [],
      whiteboardElements: [],
    })
    .onConflictDoNothing();

  const { token, expiresAt } = await createUserSession(userId);
  const isSecure =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https";

  const res = NextResponse.json(
    {
      user: toPublicUser(createdUser),
      sessionToken: token,
    },
    { status: 201 }
  );

  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    path: "/",
    expires: expiresAt,
    sameSite: isSecure ? "none" : "lax",
    secure: isSecure,
  });

  return res;
}
