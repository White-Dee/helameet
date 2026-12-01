import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { generateRoomCode, getAuthenticatedUser } from "@/lib/auth";
import { listWorkspaceRooms, toRoomSummary } from "@/lib/rooms-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  const guestId =
    req.headers.get("x-guest-id") ?? req.nextUrl.searchParams.get("guestId");

  const data = await listWorkspaceRooms({
    userId: user?.id ?? null,
    guestId: guestId ?? null,
  });

  return NextResponse.json(data);
}

const createRoomSchema = z.object({
  title: z.string().trim().min(2, "Room title is required").max(100),
  description: z.string().trim().max(400).optional(),
  customCode: z.string().trim().max(40).optional(),
  hostName: z.string().trim().min(1).max(60).optional(),
  guestId: z.string().trim().max(80).optional(),
  isLocked: z.boolean().optional(),
  passcode: z.string().trim().max(32).optional(),
  scheduledFor: z.string().datetime().nullable().optional(),
  durationMinutes: z.number().int().min(10).max(480).optional(),
  initialAgenda: z.string().max(4000).optional(),
  lowBandwidthDefault: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = createRoomSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid room configuration.",
      },
      { status: 400 }
    );
  }

  const user = await getAuthenticatedUser(req);
  const db = await getDb();
  const data = parsed.data;

  let code = generateRoomCode(data.customCode);
  const existing = await db
    .select({ id: schema.rooms.id })
    .from(schema.rooms)
    .where(eq(schema.rooms.code, code))
    .limit(1);

  if (existing.length > 0) {
    code = generateRoomCode();
  }

  const hostName = user?.name ?? data.hostName ?? "Guest Host";
  const hostGuestId = user ? null : data.guestId ?? req.headers.get("x-guest-id");
  const isScheduled = Boolean(
    data.scheduledFor && new Date(data.scheduledFor).getTime() > Date.now() + 60_000
  );

  const defaultNotes =
    data.initialAgenda && data.initialAgenda.trim().length > 0
      ? data.initialAgenda.trim()
      : `# ${data.title}\n\n## Agenda\n- Introductions & context\n- Live walkthrough\n- Decisions & next steps\n`;

  const [created] = await db
    .insert(schema.rooms)
    .values({
      id: crypto.randomUUID(),
      code,
      title: data.title,
      description: data.description || null,
      hostUserId: user?.id ?? null,
      hostGuestId: hostGuestId ?? null,
      hostName,
      status: isScheduled ? "scheduled" : "live",
      isLocked: data.isLocked ?? false,
      passcode: data.passcode ? data.passcode : null,
      scheduledFor: data.scheduledFor ? new Date(data.scheduledFor) : null,
      durationMinutes: data.durationMinutes ?? 45,
      sharedNotes: defaultNotes,
      actionItems: [],
      whiteboardElements: [],
      settings: {
        allowScreenShare: true,
        allowChat: true,
        allowPolls: true,
        lowBandwidthDefault: data.lowBandwidthDefault ?? false,
      },
    })
    .returning();

  return NextResponse.json(
    { room: toRoomSummary(created) },
    { status: 201 }
  );
}
