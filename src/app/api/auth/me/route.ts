import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getAuthenticatedUser, toPublicUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  return NextResponse.json({ user });
}

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  avatarColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  bio: z.string().trim().max(200).nullable().optional(),
});

export async function PATCH(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid profile fields", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = await getDb();
  const [updated] = await db
    .update(schema.users)
    .set({
      ...(parsed.data.name ? { name: parsed.data.name } : {}),
      ...(parsed.data.avatarColor
        ? { avatarColor: parsed.data.avatarColor }
        : {}),
      ...(parsed.data.bio !== undefined ? { bio: parsed.data.bio } : {}),
    })
    .where(eq(schema.users.id, user.id))
    .returning();

  return NextResponse.json({ user: toPublicUser(updated) });
}
