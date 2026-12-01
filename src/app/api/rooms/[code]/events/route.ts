import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  getAuthenticatedUser,
  normalizeRoomCodeInput,
  pickAvatarColor,
} from "@/lib/auth";
import { getRealtimeHub } from "@/lib/realtime-hub";
import {
  getRoomDetailByCode,
  toChatMessageItem,
  toPollItem,
  toQaItem,
} from "@/lib/rooms-service";
import type {
  ActionItem,
  FilterPreset,
  ParticipantRole,
  WebRTCSignalPayload,
  WhiteboardElement,
} from "@/types/helameet";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code: rawCode } = await params;
  const code = normalizeRoomCodeInput(rawCode);
  const peerId = req.nextUrl.searchParams.get("peerId") || "observer";
  const since = Number(req.nextUrl.searchParams.get("since") || "0");

  const hub = getRealtimeHub();
  hub.heartbeatPeer(code, peerId);
  const delta = hub.getEventsSince(code, peerId, since);

  return NextResponse.json(delta);
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code: rawCode } = await params;
  const code = normalizeRoomCodeInput(rawCode);
  const body = await req.json().catch(() => null);

  if (!body || typeof body.action !== "string") {
    return NextResponse.json({ error: "Missing action" }, { status: 400 });
  }

  const db = await getDb();
  const hub = getRealtimeHub();
  const user = await getAuthenticatedUser(req);

  const [roomRow] = await db
    .select()
    .from(schema.rooms)
    .where(eq(schema.rooms.code, code))
    .limit(1);

  if (!roomRow) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  switch (body.action as string) {
    case "peer:join": {
      const peerId = String(body.peerId || "").trim();
      const displayName = String(
        body.displayName || user?.name || "Guest"
      ).trim();
      const identityId = String(
        user?.id || body.guestId || req.headers.get("x-guest-id") || peerId
      );
      const avatarColor = String(
        body.avatarColor || user?.avatarColor || pickAvatarColor(displayName)
      );

      if (!peerId) {
        return NextResponse.json({ error: "peerId required" }, { status: 400 });
      }

      if (
        roomRow.passcode &&
        roomRow.passcode.length > 0 &&
        body.passcode !== roomRow.passcode
      ) {
        return NextResponse.json(
          { error: "Incorrect room passcode.", code: "PASSCODE_REQUIRED" },
          { status: 403 }
        );
      }

      const isRoomOwner = Boolean(
        (user?.id && roomRow.hostUserId === user.id) ||
          (body.guestId && roomRow.hostGuestId === body.guestId)
      );
      const currentPeers = hub.getActivePeers(code);
      const hasLiveHost = currentPeers.some((p) => p.role === "host");
      const role: ParticipantRole =
        isRoomOwner || !hasLiveHost ? "host" : "participant";

      // If room is locked and user is not host (and wasn't explicitly admitted), place in waiting room
      if (roomRow.isLocked && role !== "host" && !body.admittedToken) {
        const waiting = hub.enqueueWaitingPeer(code, {
          peerId,
          identityId,
          displayName,
          avatarColor,
          requestedAt: Date.now(),
        });
        return NextResponse.json({
          status: "waiting",
          waiting,
          latestSeq: hub.getLatestSeq(code),
        });
      }

      const peer = hub.upsertPeer(code, {
        peerId,
        identityId,
        displayName,
        avatarColor,
        role,
        isSimulated: false,
        audioEnabled: Boolean(body.audioEnabled ?? true),
        videoEnabled: Boolean(body.videoEnabled ?? true),
        screenSharing: false,
        handRaised: false,
        handRaisedAt: null,
        speaking: false,
        lowBandwidth: Boolean(
          body.lowBandwidth ?? roomRow.settings?.lowBandwidthDefault ?? false
        ),
        filterPreset: (body.filterPreset as FilterPreset) || "none",
        networkQuality: "excellent",
      });

      // Mark room as live if it was scheduled
      if (roomRow.status === "scheduled") {
        await db
          .update(schema.rooms)
          .set({ status: "live", updatedAt: new Date() })
          .where(eq(schema.rooms.id, roomRow.id));
      }

      // Record participation history row
      await db.insert(schema.roomParticipants).values({
        id: crypto.randomUUID(),
        roomId: roomRow.id,
        userId: user?.id ?? null,
        guestId: user ? null : identityId,
        displayName,
        avatarColor,
        role,
      });

      const detail = await getRoomDetailByCode(code);
      return NextResponse.json({
        status: "joined",
        peer,
        room: detail,
        latestSeq: hub.getLatestSeq(code),
      });
    }

    case "peer:update": {
      const peerId = String(body.peerId || "");
      const updated = hub.patchPeer(code, peerId, {
        ...(typeof body.displayName === "string"
          ? { displayName: body.displayName.slice(0, 60) }
          : {}),
        ...(typeof body.audioEnabled === "boolean"
          ? { audioEnabled: body.audioEnabled }
          : {}),
        ...(typeof body.videoEnabled === "boolean"
          ? { videoEnabled: body.videoEnabled }
          : {}),
        ...(typeof body.screenSharing === "boolean"
          ? { screenSharing: body.screenSharing }
          : {}),
        ...(typeof body.handRaised === "boolean"
          ? { handRaised: body.handRaised }
          : {}),
        ...(typeof body.speaking === "boolean"
          ? { speaking: body.speaking }
          : {}),
        ...(typeof body.lowBandwidth === "boolean"
          ? { lowBandwidth: body.lowBandwidth }
          : {}),
        ...(typeof body.filterPreset === "string"
          ? { filterPreset: body.filterPreset as FilterPreset }
          : {}),
      });
      return NextResponse.json({ peer: updated });
    }

    case "peer:heartbeat": {
      const peerId = String(body.peerId || "");
      const alive = hub.heartbeatPeer(code, peerId);
      return NextResponse.json({ alive, latestSeq: hub.getLatestSeq(code) });
    }

    case "peer:leave": {
      const peerId = String(body.peerId || "");
      hub.removePeer(code, peerId);
      if (user?.id || body.guestId) {
        const identity = user?.id ?? String(body.guestId);
        const matchCol = user?.id
          ? eq(schema.roomParticipants.userId, identity)
          : eq(schema.roomParticipants.guestId, identity);
        await db
          .update(schema.roomParticipants)
          .set({ leftAt: new Date() })
          .where(
            and(
              eq(schema.roomParticipants.roomId, roomRow.id),
              matchCol,
              isNull(schema.roomParticipants.leftAt)
            )
          );
      }
      return NextResponse.json({ ok: true });
    }

    case "webrtc:signal": {
      const fromPeerId = String(body.fromPeerId || "");
      const toPeerId = String(body.toPeerId || "");
      const signal = body.signal as WebRTCSignalPayload;
      if (!fromPeerId || !toPeerId || !signal) {
        return NextResponse.json(
          { error: "Invalid WebRTC signal" },
          { status: 400 }
        );
      }
      hub.publish(
        code,
        {
          type: "webrtc:signal",
          fromPeerId,
          toPeerId,
          signal,
        },
        toPeerId
      );
      return NextResponse.json({ ok: true });
    }

    case "chat:send": {
      const content = String(body.content || "").trim();
      if (!content) {
        return NextResponse.json({ error: "Empty message" }, { status: 400 });
      }
      const senderName = String(
        body.senderName || user?.name || "Participant"
      ).slice(0, 60);
      const senderColor = String(
        body.senderColor || user?.avatarColor || pickAvatarColor(senderName)
      );
      const senderId = String(body.senderId || user?.id || "guest");
      const kind =
        body.kind === "code" || body.kind === "system" ? body.kind : "message";

      const [created] = await db
        .insert(schema.chatMessages)
        .values({
          id: crypto.randomUUID(),
          roomId: roomRow.id,
          senderId,
          senderName,
          senderColor,
          kind,
          content: content.slice(0, 2000),
          isPinned: false,
        })
        .returning();

      const item = toChatMessageItem(created);
      hub.publish(code, { type: "chat:new", message: item });
      return NextResponse.json({ message: item });
    }

    case "chat:pin": {
      const messageId = String(body.messageId || "");
      const isPinned = Boolean(body.isPinned);
      await db
        .update(schema.chatMessages)
        .set({ isPinned })
        .where(
          and(
            eq(schema.chatMessages.id, messageId),
            eq(schema.chatMessages.roomId, roomRow.id)
          )
        );
      hub.publish(code, { type: "chat:pin", messageId, isPinned });
      return NextResponse.json({ ok: true });
    }

    case "reaction:send": {
      const emoji = String(body.emoji || "👍").slice(0, 8);
      const senderName = String(body.senderName || user?.name || "Guest").slice(
        0,
        40
      );
      const peerId = String(body.peerId || "anon");
      const reaction = {
        id: crypto.randomUUID(),
        peerId,
        senderName,
        emoji,
        timestamp: Date.now(),
      };
      hub.publish(code, { type: "reaction:burst", reaction });
      return NextResponse.json({ reaction });
    }

    case "caption:send": {
      const text = String(body.text || "").trim();
      if (!text) return NextResponse.json({ ok: true });
      const caption = {
        id: String(body.id || crypto.randomUUID()),
        peerId: String(body.peerId || "anon"),
        speakerName: String(body.speakerName || user?.name || "Speaker"),
        speakerColor: String(body.speakerColor || "#10B981"),
        text: text.slice(0, 320),
        isFinal: Boolean(body.isFinal ?? true),
        timestamp: Date.now(),
      };
      hub.publish(code, { type: "caption:utterance", caption });
      return NextResponse.json({ caption });
    }

    case "notes:save": {
      const sharedNotes = String(body.sharedNotes ?? "").slice(0, 25_000);
      const updatedBy = String(body.updatedBy || user?.name || "Participant");
      const now = new Date();
      await db
        .update(schema.rooms)
        .set({ sharedNotes, updatedAt: now })
        .where(eq(schema.rooms.id, roomRow.id));

      hub.publish(code, {
        type: "notes:update",
        sharedNotes,
        updatedBy,
        updatedAt: now.toISOString(),
      });
      return NextResponse.json({ ok: true, updatedAt: now.toISOString() });
    }

    case "actions:save": {
      const actionItems = (
        Array.isArray(body.actionItems) ? body.actionItems : []
      ) as ActionItem[];
      await db
        .update(schema.rooms)
        .set({ actionItems, updatedAt: new Date() })
        .where(eq(schema.rooms.id, roomRow.id));

      hub.publish(code, { type: "actions:update", actionItems });
      return NextResponse.json({ actionItems });
    }

    case "poll:create": {
      const question = String(body.question || "").trim();
      const rawOptions: string[] = Array.isArray(body.options)
        ? body.options
            .map((o: unknown) => String(o).trim())
            .filter((o: string) => o.length > 0)
        : [];

      if (!question || rawOptions.length < 2) {
        return NextResponse.json(
          { error: "Provide a question and at least 2 options." },
          { status: 400 }
        );
      }

      const simPeers = hub
        .getActivePeers(code)
        .filter((p) => p.isSimulated);

      const pollOptions = rawOptions.slice(0, 6).map((label, idx) => ({
        id: `opt-${idx + 1}-${crypto.randomUUID().slice(0, 4)}`,
        label,
        voterIds: [] as string[],
      }));

      // Simulated teammates participate naturally in new polls
      for (const sim of simPeers) {
        const randomChoice =
          pollOptions[Math.floor(Math.random() * pollOptions.length)];
        if (randomChoice) {
          randomChoice.voterIds.push(sim.identityId);
        }
      }

      await db.insert(schema.polls).values({
        id: crypto.randomUUID(),
        roomId: roomRow.id,
        question: question.slice(0, 240),
        options: pollOptions,
        createdBy: String(body.createdBy || user?.name || "Host"),
        isClosed: false,
        isAnonymous: Boolean(body.isAnonymous),
      });

      const rows = await db
        .select()
        .from(schema.polls)
        .where(eq(schema.polls.roomId, roomRow.id))
        .orderBy(desc(schema.polls.createdAt));

      const polls = rows.map(toPollItem);
      hub.publish(code, { type: "poll:update", polls });
      return NextResponse.json({ polls });
    }

    case "poll:vote": {
      const pollId = String(body.pollId || "");
      const optionId = String(body.optionId || "");
      const voterId = String(body.voterId || user?.id || "guest");

      const [pollRow] = await db
        .select()
        .from(schema.polls)
        .where(
          and(
            eq(schema.polls.id, pollId),
            eq(schema.polls.roomId, roomRow.id)
          )
        )
        .limit(1);

      if (!pollRow || pollRow.isClosed) {
        return NextResponse.json(
          { error: "Poll unavailable" },
          { status: 400 }
        );
      }

      const updatedOptions = pollRow.options.map((opt) => {
        const filtered = opt.voterIds.filter((id) => id !== voterId);
        return {
          ...opt,
          voterIds: opt.id === optionId ? [...filtered, voterId] : filtered,
        };
      });

      await db
        .update(schema.polls)
        .set({ options: updatedOptions })
        .where(eq(schema.polls.id, pollRow.id));

      const rows = await db
        .select()
        .from(schema.polls)
        .where(eq(schema.polls.roomId, roomRow.id))
        .orderBy(desc(schema.polls.createdAt));

      const polls = rows.map(toPollItem);
      hub.publish(code, { type: "poll:update", polls });
      return NextResponse.json({ polls });
    }

    case "poll:close": {
      const pollId = String(body.pollId || "");
      await db
        .update(schema.polls)
        .set({ isClosed: true })
        .where(
          and(
            eq(schema.polls.id, pollId),
            eq(schema.polls.roomId, roomRow.id)
          )
        );

      const rows = await db
        .select()
        .from(schema.polls)
        .where(eq(schema.polls.roomId, roomRow.id))
        .orderBy(desc(schema.polls.createdAt));

      const polls = rows.map(toPollItem);
      hub.publish(code, { type: "poll:update", polls });
      return NextResponse.json({ polls });
    }

    case "qa:ask": {
      const question = String(body.question || "").trim();
      if (!question) {
        return NextResponse.json(
          { error: "Question cannot be empty" },
          { status: 400 }
        );
      }
      const authorName = String(body.authorName || user?.name || "Guest");
      const voterId = String(body.voterId || user?.id || "guest");

      await db.insert(schema.qaQuestions).values({
        id: crypto.randomUUID(),
        roomId: roomRow.id,
        question: question.slice(0, 300),
        authorName,
        upvoterIds: [voterId],
        isAnswered: false,
      });

      const rows = await db
        .select()
        .from(schema.qaQuestions)
        .where(eq(schema.qaQuestions.roomId, roomRow.id))
        .orderBy(desc(schema.qaQuestions.createdAt));

      const qaQuestions = rows.map(toQaItem);
      hub.publish(code, { type: "qa:update", qaQuestions });
      return NextResponse.json({ qaQuestions });
    }

    case "qa:upvote": {
      const qaId = String(body.qaId || "");
      const voterId = String(body.voterId || user?.id || "guest");

      const [qaRow] = await db
        .select()
        .from(schema.qaQuestions)
        .where(
          and(
            eq(schema.qaQuestions.id, qaId),
            eq(schema.qaQuestions.roomId, roomRow.id)
          )
        )
        .limit(1);

      if (qaRow) {
        const exists = qaRow.upvoterIds.includes(voterId);
        const nextVoters = exists
          ? qaRow.upvoterIds.filter((id) => id !== voterId)
          : [...qaRow.upvoterIds, voterId];
        await db
          .update(schema.qaQuestions)
          .set({ upvoterIds: nextVoters })
          .where(eq(schema.qaQuestions.id, qaRow.id));
      }

      const rows = await db
        .select()
        .from(schema.qaQuestions)
        .where(eq(schema.qaQuestions.roomId, roomRow.id))
        .orderBy(desc(schema.qaQuestions.createdAt));

      const qaQuestions = rows.map(toQaItem);
      hub.publish(code, { type: "qa:update", qaQuestions });
      return NextResponse.json({ qaQuestions });
    }

    case "qa:resolve": {
      const qaId = String(body.qaId || "");
      const isAnswered = Boolean(body.isAnswered ?? true);
      await db
        .update(schema.qaQuestions)
        .set({ isAnswered })
        .where(
          and(
            eq(schema.qaQuestions.id, qaId),
            eq(schema.qaQuestions.roomId, roomRow.id)
          )
        );

      const rows = await db
        .select()
        .from(schema.qaQuestions)
        .where(eq(schema.qaQuestions.roomId, roomRow.id))
        .orderBy(desc(schema.qaQuestions.createdAt));

      const qaQuestions = rows.map(toQaItem);
      hub.publish(code, { type: "qa:update", qaQuestions });
      return NextResponse.json({ qaQuestions });
    }

    case "whiteboard:op": {
      const op = body.op as "add" | "remove" | "clear" | "replace";
      const actorId = String(body.actorId || "anon");
      const current: WhiteboardElement[] = Array.isArray(
        roomRow.whiteboardElements
      )
        ? roomRow.whiteboardElements
        : [];

      let nextElements = current;
      if (op === "add" && body.element) {
        nextElements = [...current, body.element as WhiteboardElement].slice(
          -400
        );
      } else if (op === "remove" && body.elementId) {
        nextElements = current.filter((el) => el.id !== body.elementId);
      } else if (op === "clear") {
        nextElements = [];
      } else if (op === "replace" && Array.isArray(body.elements)) {
        nextElements = (body.elements as WhiteboardElement[]).slice(-400);
      }

      await db
        .update(schema.rooms)
        .set({ whiteboardElements: nextElements, updatedAt: new Date() })
        .where(eq(schema.rooms.id, roomRow.id));

      hub.publish(code, {
        type: "whiteboard:op",
        op,
        element: body.element,
        elementId: body.elementId,
        elements: op === "replace" ? nextElements : undefined,
        actorId,
      });

      return NextResponse.json({ elements: nextElements });
    }

    case "whiteboard:laser": {
      if (body.cursor) {
        hub.publish(code, {
          type: "whiteboard:laser",
          cursor: body.cursor,
        });
      }
      return NextResponse.json({ ok: true });
    }

    case "demo:add": {
      const { peer, greeting } = hub.addDemoPeer(code);
      const [msgRow] = await db
        .insert(schema.chatMessages)
        .values({
          id: crypto.randomUUID(),
          roomId: roomRow.id,
          senderId: peer.identityId,
          senderName: peer.displayName,
          senderColor: peer.avatarColor,
          kind: "message",
          content: greeting,
          isPinned: false,
        })
        .returning();

      const item = toChatMessageItem(msgRow);
      hub.publish(code, { type: "chat:new", message: item });
      return NextResponse.json({ peer, message: item });
    }

    case "demo:remove": {
      const peerId = String(body.peerId || "");
      if (peerId) {
        hub.removePeer(code, peerId);
      } else {
        const sim = hub
          .getActivePeers(code)
          .filter((p) => p.isSimulated)
          .pop();
        if (sim) hub.removePeer(code, sim.peerId);
      }
      return NextResponse.json({ ok: true });
    }

    case "host:moderate": {
      const modAction = String(body.command || "");
      const targetPeerId = String(body.targetPeerId || "");
      const byName = String(body.byName || user?.name || "Host");

      if (modAction === "mute-audio") {
        if (targetPeerId === "all") {
          for (const p of hub.getActivePeers(code)) {
            if (p.peerId !== body.actorPeerId) {
              hub.patchPeer(code, p.peerId, {
                audioEnabled: false,
                speaking: false,
              });
            }
          }
          hub.publish(code, {
            type: "moderation:command",
            targetPeerId: "all",
            command: "mute-audio",
            byName,
          });
        } else {
          hub.patchPeer(code, targetPeerId, {
            audioEnabled: false,
            speaking: false,
          });
          hub.publish(
            code,
            {
              type: "moderation:command",
              targetPeerId,
              command: "mute-audio",
              byName,
            },
            targetPeerId
          );
        }
      } else if (modAction === "lower-hand") {
        hub.patchPeer(code, targetPeerId, { handRaised: false });
        hub.publish(
          code,
          {
            type: "moderation:command",
            targetPeerId,
            command: "lower-hand",
            byName,
          },
          targetPeerId
        );
      } else if (modAction === "kick") {
        hub.removePeer(code, targetPeerId);
        hub.publish(
          code,
          {
            type: "moderation:command",
            targetPeerId,
            command: "kick",
            byName,
          },
          targetPeerId
        );
      } else if (modAction === "admit-waiting") {
        hub.admitWaitingPeer(code, targetPeerId);
      } else if (modAction === "reject-waiting") {
        hub.rejectWaitingPeer(code, targetPeerId);
      } else if (modAction === "spotlight") {
        hub.publish(code, {
          type: "moderation:command",
          targetPeerId,
          command: "spotlight",
          byName,
        });
      }

      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json(
        { error: `Unknown action: ${body.action}` },
        { status: 400 }
      );
  }
}
