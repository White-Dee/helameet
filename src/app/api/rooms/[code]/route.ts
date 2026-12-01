import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getAuthenticatedUser, normalizeRoomCodeInput } from "@/lib/auth";
import { getRealtimeHub } from "@/lib/realtime-hub";
import { getRoomDetailByCode } from "@/lib/rooms-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code: rawCode } = await params;
  const code = normalizeRoomCodeInput(rawCode);
  if (!code) {
    return NextResponse.json({ error: "Invalid room code" }, { status: 400 });
  }

  const ensure = req.nextUrl.searchParams.get("ensure") === "1";
  const user = await getAuthenticatedUser(req);
  const guestId = req.headers.get("x-guest-id");
  const guestName = req.headers.get("x-guest-name");

  const room = await getRoomDetailByCode(code, {
    createIfMissing: ensure,
    fallbackHostName: user?.name ?? guestName ?? "Guest Host",
    fallbackUserId: user?.id ?? null,
    fallbackGuestId: guestId ?? null,
  });

  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  return NextResponse.json({ room });
}

const patchRoomSchema = z.object({
  title: z.string().trim().min(2).max(100).optional(),
  isLocked: z.boolean().optional(),
  status: z.enum(["scheduled", "live", "ended"]).optional(),
  settings: z
    .object({
      allowScreenShare: z.boolean(),
      allowChat: z.boolean(),
      allowPolls: z.boolean(),
      lowBandwidthDefault: z.boolean(),
    })
    .optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code: rawCode } = await params;
  const code = normalizeRoomCodeInput(rawCode);
  const body = await req.json().catch(() => null);
  const parsed = patchRoomSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const db = await getDb();
  const [existing] = await db
    .select()
    .from(schema.rooms)
    .where(eq(schema.rooms.code, code))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const [updated] = await db
    .update(schema.rooms)
    .set({
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.isLocked !== undefined
        ? { isLocked: parsed.data.isLocked }
        : {}),
      ...(parsed.data.status !== undefined
        ? { status: parsed.data.status }
        : {}),
      ...(parsed.data.settings !== undefined
        ? { settings: parsed.data.settings }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.rooms.id, existing.id))
    .returning();

  const hub = getRealtimeHub();
  hub.publish(code, {
    type: "room:meta",
    title: updated.title,
    isLocked: updated.isLocked,
    status: updated.status,
    settings: updated.settings,
  });

  if (parsed.data.status === "ended") {
    hub.publish(code, {
      type: "moderation:command",
      targetPeerId: "all",
      command: "room-ended",
      byName: "Host",
    });
  }

  const detail = await getRoomDetailByCode(code);
  return NextResponse.json({ room: detail });
}
