import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { count, sql } from "drizzle-orm";
import * as schema from "./schema";

export type AppDatabase = PgDatabase<PgQueryResultHKT, typeof schema>;

declare global {
  var __helameetDbInstance: AppDatabase | undefined;
  var __helameetDbInitPromise: Promise<AppDatabase> | undefined;
}

async function createDatabaseConnection(): Promise<AppDatabase> {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (databaseUrl) {
    const pool = new Pool({
      connectionString: databaseUrl,
      max: 10,
    });
    return drizzleNodePg(pool, { schema }) as unknown as AppDatabase;
  }

  const dataDir = path.join(process.cwd(), ".local", "helameet-pgdata");
  try {
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
    const client = await PGlite.create(dataDir);
    return drizzlePglite(client, { schema }) as unknown as AppDatabase;
  } catch {
    // Fallback to in-memory embedded Postgres if data directory is locked by another build worker
    const memoryClient = await PGlite.create();
    return drizzlePglite(memoryClient, { schema }) as unknown as AppDatabase;
  }
}

async function bootstrapSchemaAndSeed(db: AppDatabase): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      avatar_color TEXT NOT NULL DEFAULT '#10B981',
      personal_room_code TEXT NOT NULL UNIQUE,
      bio TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT,
      host_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      host_guest_id TEXT,
      host_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'live',
      is_locked BOOLEAN NOT NULL DEFAULT FALSE,
      passcode TEXT,
      scheduled_for TIMESTAMPTZ,
      duration_minutes INTEGER NOT NULL DEFAULT 45,
      shared_notes TEXT NOT NULL DEFAULT '',
      action_items JSONB NOT NULL DEFAULT '[]'::jsonb,
      whiteboard_elements JSONB NOT NULL DEFAULT '[]'::jsonb,
      settings JSONB NOT NULL DEFAULT '{"allowScreenShare":true,"allowChat":true,"allowPolls":true,"lowBandwidthDefault":false}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS room_participants (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      guest_id TEXT,
      display_name TEXT NOT NULL,
      avatar_color TEXT NOT NULL DEFAULT '#14B8A6',
      role TEXT NOT NULL DEFAULT 'participant',
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      left_at TIMESTAMPTZ
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_color TEXT NOT NULL DEFAULT '#10B981',
      kind TEXT NOT NULL DEFAULT 'message',
      content TEXT NOT NULL,
      is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS polls (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      options JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_by TEXT NOT NULL,
      is_closed BOOLEAN NOT NULL DEFAULT FALSE,
      is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS qa_questions (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      author_name TEXT NOT NULL,
      upvoter_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      is_answered BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const [{ total }] = await db.select({ total: count() }).from(schema.rooms);
  if (Number(total) > 0) {
    return;
  }

  const now = new Date();
  const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000);
  const tomorrowMorning = new Date(now.getTime() + 20 * 60 * 60 * 1000);

  const designRoomId = crypto.randomUUID();
  const standupRoomId = crypto.randomUUID();
  const townhallRoomId = crypto.randomUUID();

  await db.insert(schema.rooms).values([
    {
      id: designRoomId,
      code: "hela-design-sync",
      title: "Product & Real-Time Studio Sync",
      description:
        "Open studio room for reviewing multi-stream layouts, whiteboard flows, and release readiness.",
      hostName: "Kasun Perera",
      hostGuestId: "seed-host-kasun",
      status: "live",
      isLocked: false,
      durationMinutes: 45,
      sharedNotes: [
        "# Product & Real-Time Studio Sync",
        "",
        "## Agenda",
        "- Review WebRTC multi-peer latency & low-bandwidth audio fallback",
        "- Walk through live collaborative whiteboard + sticky notes",
        "- Finalize mobile dock ergonomics before Friday cut",
        "",
        "## Key Decisions",
        "- Keep instant guest join frictionless; accounts unlock synced history & personal room slugs.",
        "- Ship Markdown brief export at call wrap-up.",
      ].join("\n"),
      actionItems: [
        {
          id: "act-1",
          text: "Verify low-bandwidth audio-first toggle on 3G profiles",
          assignee: "Nimali",
          completed: true,
          createdAt: now.toISOString(),
        },
        {
          id: "act-2",
          text: "Share updated onboarding flow deck in room chat",
          assignee: "Kasun",
          completed: false,
          createdAt: now.toISOString(),
        },
        {
          id: "act-3",
          text: "Benchmark screen-share + live whiteboard split layout",
          assignee: "Arjun",
          completed: false,
          createdAt: now.toISOString(),
        },
      ],
      whiteboardElements: [
        {
          id: "wb-seed-1",
          type: "rect",
          points: [
            { x: 110, y: 110 },
            { x: 330, y: 210 },
          ],
          color: "#10B981",
          strokeWidth: 3,
          authorId: "seed-host-kasun",
          authorName: "Kasun Perera",
          createdAt: now.toISOString(),
        },
        {
          id: "wb-seed-2",
          type: "text",
          points: [{ x: 135, y: 165 }],
          color: "#E2E8F0",
          strokeWidth: 2,
          text: "Browser Peer <-> WebRTC Mesh",
          authorId: "seed-host-kasun",
          authorName: "Kasun Perera",
          createdAt: now.toISOString(),
        },
        {
          id: "wb-seed-3",
          type: "arrow",
          points: [
            { x: 335, y: 160 },
            { x: 470, y: 160 },
          ],
          color: "#14B8A6",
          strokeWidth: 3,
          authorId: "seed-host-kasun",
          authorName: "Kasun Perera",
          createdAt: now.toISOString(),
        },
        {
          id: "wb-seed-4",
          type: "sticky",
          points: [{ x: 480, y: 100 }],
          color: "#F59E0B",
          strokeWidth: 2,
          text: "Goal: <150ms signaling + zero-setup guest links",
          authorId: "seed-nimali",
          authorName: "Nimali Fernando",
          createdAt: now.toISOString(),
        },
      ],
      settings: {
        allowScreenShare: true,
        allowChat: true,
        allowPolls: true,
        lowBandwidthDefault: false,
      },
    },
    {
      id: standupRoomId,
      code: "hela-eng-standup",
      title: "Platform Engineering Daily Standup",
      description:
        "15-minute async + live engineering sync covering API latency, edge relays, and blockers.",
      hostName: "Arjun Selvam",
      hostGuestId: "seed-host-arjun",
      status: "scheduled",
      isLocked: false,
      scheduledFor: inTwoHours,
      durationMinutes: 25,
      sharedNotes:
        "# Engineering Standup\n\n## Yesterday\n- Completed TURN/STUN ICE candidate batching\n\n## Today\n- Load test 8-way collaboration room\n\n## Blockers\n- None reported yet",
      actionItems: [
        {
          id: "act-4",
          text: "Publish P95 signaling metrics to dashboard",
          assignee: "Arjun",
          completed: false,
          createdAt: now.toISOString(),
        },
      ],
      whiteboardElements: [],
      settings: {
        allowScreenShare: true,
        allowChat: true,
        allowPolls: true,
        lowBandwidthDefault: false,
      },
    },
    {
      id: townhallRoomId,
      code: "hela-colombo-builders",
      title: "Colombo & Remote Builders Community Demo",
      description:
        "Weekly open demo floor with live Q&A upvoting, audience polls, and lightning talks.",
      hostName: "Maya Wijesinghe",
      hostGuestId: "seed-host-maya",
      status: "scheduled",
      isLocked: false,
      scheduledFor: tomorrowMorning,
      durationMinutes: 60,
      sharedNotes:
        "# Builders Community Demo\n\n1. Lightning Talk #1 — Edge-first Collaboration\n2. Lightning Talk #2 — Designing Calm Video Rooms\n3. Open Audience Q&A",
      actionItems: [],
      whiteboardElements: [],
      settings: {
        allowScreenShare: true,
        allowChat: true,
        allowPolls: true,
        lowBandwidthDefault: false,
      },
    },
  ]);

  await db.insert(schema.chatMessages).values([
    {
      id: crypto.randomUUID(),
      roomId: designRoomId,
      senderId: "seed-host-kasun",
      senderName: "Kasun Perera",
      senderColor: "#10B981",
      kind: "message",
      content:
        "Welcome in! Pinned the architecture checklist above — feel free to jump onto the Whiteboard tab or add a Demo Peer from the top bar to test multi-stream layouts.",
      isPinned: true,
    },
    {
      id: crypto.randomUUID(),
      roomId: designRoomId,
      senderId: "seed-nimali",
      senderName: "Nimali Fernando",
      senderColor: "#0EA5E9",
      kind: "message",
      content:
        "Audio clarity and reaction animations feel super snappy. Added two items to Shared Notes as well.",
      isPinned: false,
    },
  ]);

  await db.insert(schema.polls).values([
    {
      id: crypto.randomUUID(),
      roomId: designRoomId,
      question: "Which collaboration view should open by default during architecture reviews?",
      options: [
        {
          id: "opt-1",
          label: "Auto Video Grid + Collapsible Notes",
          voterIds: ["seed-host-kasun", "seed-nimali"],
        },
        {
          id: "opt-2",
          label: "Split Stage + Live Whiteboard",
          voterIds: ["seed-arjun"],
        },
        {
          id: "opt-3",
          label: "Compact Speaker Bar",
          voterIds: [],
        },
      ],
      createdBy: "Kasun Perera",
      isClosed: false,
      isAnonymous: false,
    },
  ]);

  await db.insert(schema.qaQuestions).values([
    {
      id: crypto.randomUUID(),
      roomId: designRoomId,
      question:
        "Can guests export the shared meeting notes and action items as Markdown without creating an account?",
      authorName: "Nimali Fernando",
      upvoterIds: ["seed-host-kasun", "seed-arjun"],
      isAnswered: false,
    },
  ]);
}

export async function getDb(): Promise<AppDatabase> {
  if (globalThis.__helameetDbInstance) {
    return globalThis.__helameetDbInstance;
  }
  if (!globalThis.__helameetDbInitPromise) {
    globalThis.__helameetDbInitPromise = (async () => {
      const db = await createDatabaseConnection();
      await bootstrapSchemaAndSeed(db);
      globalThis.__helameetDbInstance = db;
      return db;
    })();
  }
  return globalThis.__helameetDbInitPromise;
}

export { schema };
