import crypto from "node:crypto";
import { asc, desc, eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getRealtimeHub } from "@/lib/realtime-hub";
import type {
  ChatMessageItem,
  PollItem,
  QaItem,
  RoomDetail,
  RoomSummary,
} from "@/types/helameet";

export function toRoomSummary(
  row: typeof schema.rooms.$inferSelect
): RoomSummary {
  const hub = getRealtimeHub();
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description ?? null,
    hostName: row.hostName,
    status: row.status,
    isLocked: row.isLocked,
    hasPasscode: Boolean(row.passcode && row.passcode.length > 0),
    scheduledFor: row.scheduledFor ? row.scheduledFor.toISOString() : null,
    durationMinutes: row.durationMinutes,
    liveParticipantCount: hub.getLiveCount(row.code),
    actionItemCount: Array.isArray(row.actionItems)
      ? row.actionItems.length
      : 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toChatMessageItem(
  row: typeof schema.chatMessages.$inferSelect
): ChatMessageItem {
  return {
    id: row.id,
    roomId: row.roomId,
    senderId: row.senderId,
    senderName: row.senderName,
    senderColor: row.senderColor,
    kind: row.kind,
    content: row.content,
    isPinned: row.isPinned,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toPollItem(row: typeof schema.polls.$inferSelect): PollItem {
  return {
    id: row.id,
    roomId: row.roomId,
    question: row.question,
    options: Array.isArray(row.options) ? row.options : [],
    createdBy: row.createdBy,
    isClosed: row.isClosed,
    isAnonymous: row.isAnonymous,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toQaItem(row: typeof schema.qaQuestions.$inferSelect): QaItem {
  return {
    id: row.id,
    roomId: row.roomId,
    question: row.question,
    authorName: row.authorName,
    upvoterIds: Array.isArray(row.upvoterIds) ? row.upvoterIds : [],
    isAnswered: row.isAnswered,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getRoomDetailByCode(
  rawCode: string,
  options?: {
    createIfMissing?: boolean;
    fallbackHostName?: string;
    fallbackUserId?: string | null;
    fallbackGuestId?: string | null;
  }
): Promise<RoomDetail | null> {
  const db = await getDb();
  const code = rawCode.trim().toLowerCase();

  let [roomRow] = await db
    .select()
    .from(schema.rooms)
    .where(eq(schema.rooms.code, code))
    .limit(1);

  if (!roomRow && options?.createIfMissing) {
    const newId = crypto.randomUUID();
    const prettyLabel = code
      .replace(/^hela-/, "")
      .split("-")
      .map((s) => (s ? s[0].toUpperCase() + s.slice(1) : ""))
      .join(" ");

    [roomRow] = await db
      .insert(schema.rooms)
      .values({
        id: newId,
        code,
        title: prettyLabel ? `${prettyLabel} Room` : "Instant Collaboration Room",
        description: "Ad-hoc real-time video & collaboration room",
        hostUserId: options.fallbackUserId ?? null,
        hostGuestId: options.fallbackGuestId ?? null,
        hostName: options.fallbackHostName || "Guest Host",
        status: "live",
        isLocked: false,
        durationMinutes: 45,
        sharedNotes: `# ${prettyLabel ? `${prettyLabel} Room` : "Meeting Notes"}\n\n## Key Points\n- `,
        actionItems: [],
        whiteboardElements: [],
      })
      .returning();
  }

  if (!roomRow) return null;

  const [messagesRows, pollsRows, qaRows] = await Promise.all([
    db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.roomId, roomRow.id))
      .orderBy(asc(schema.chatMessages.createdAt)),
    db
      .select()
      .from(schema.polls)
      .where(eq(schema.polls.roomId, roomRow.id))
      .orderBy(desc(schema.polls.createdAt)),
    db
      .select()
      .from(schema.qaQuestions)
      .where(eq(schema.qaQuestions.roomId, roomRow.id))
      .orderBy(desc(schema.qaQuestions.createdAt)),
  ]);

  const hub = getRealtimeHub();
  hub.pruneStalePeers(roomRow.code);

  return {
    ...toRoomSummary(roomRow),
    hostUserId: roomRow.hostUserId ?? null,
    hostGuestId: roomRow.hostGuestId ?? null,
    sharedNotes: roomRow.sharedNotes,
    actionItems: Array.isArray(roomRow.actionItems) ? roomRow.actionItems : [],
    whiteboardElements: Array.isArray(roomRow.whiteboardElements)
      ? roomRow.whiteboardElements
      : [],
    settings: roomRow.settings ?? {
      allowScreenShare: true,
      allowChat: true,
      allowPolls: true,
      lowBandwidthDefault: false,
    },
    chatMessages: messagesRows.map(toChatMessageItem),
    polls: pollsRows.map(toPollItem),
    qaQuestions: qaRows.map(toQaItem),
    activePeers: hub.getActivePeers(roomRow.code),
    waitingPeers: hub.getWaitingPeers(roomRow.code),
    latestSeq: hub.getLatestSeq(roomRow.code),
  };
}

export async function listWorkspaceRooms(params: {
  userId?: string | null;
  guestId?: string | null;
}): Promise<{
  rooms: RoomSummary[];
  recentRooms: RoomSummary[];
}> {
  const db = await getDb();
  const allRows = await db
    .select()
    .from(schema.rooms)
    .orderBy(desc(schema.rooms.updatedAt))
    .limit(40);

  const summaries = allRows.map(toRoomSummary);

  const conditions = [];
  if (params.userId) {
    conditions.push(eq(schema.roomParticipants.userId, params.userId));
  }
  if (params.guestId) {
    conditions.push(eq(schema.roomParticipants.guestId, params.guestId));
  }

  let recentRoomIds = new Set<string>();
  if (conditions.length > 0) {
    const joinedRows = await db
      .select({ roomId: schema.roomParticipants.roomId })
      .from(schema.roomParticipants)
      .where(conditions.length === 1 ? conditions[0] : or(...conditions))
      .orderBy(desc(schema.roomParticipants.joinedAt))
      .limit(20);
    recentRoomIds = new Set(joinedRows.map((r) => r.roomId));
  }

  const recentRooms = summaries.filter(
    (r) =>
      recentRoomIds.has(r.id) ||
      (params.userId &&
        allRows.find((row) => row.id === r.id)?.hostUserId === params.userId) ||
      (params.guestId &&
        allRows.find((row) => row.id === r.id)?.hostGuestId === params.guestId)
  );

  return {
    rooms: summaries,
    recentRooms,
  };
}
