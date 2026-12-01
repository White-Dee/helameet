import crypto from "node:crypto";
import { eq, gt, and } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { getDb, schema } from "@/db";
import type { UserPublic } from "@/types/helameet";

export const SESSION_COOKIE_NAME = "helameet_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const AVATAR_PALETTE = [
  "#10B981",
  "#14B8A6",
  "#0EA5E9",
  "#F59E0B",
  "#06B6D4",
  "#22C55E",
  "#F97316",
  "#3B82F6",
];

const ROOM_SYLLABLES = [
  "kora",
  "lanka",
  "sanda",
  "vela",
  "ruva",
  "nadi",
  "mira",
  "tara",
  "kavi",
  "deva",
  "sola",
  "nova",
];

export function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function generateRoomCode(customSlug?: string): string {
  if (customSlug && customSlug.trim().length >= 3) {
    const cleaned = customSlug
      .toLowerCase()
      .replace(/^https?:\/\/[^/]+\/room\//, "")
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36);
    if (cleaned.length >= 3) {
      return cleaned.startsWith("hela-") ? cleaned : `hela-${cleaned}`;
    }
  }
  const word =
    ROOM_SYLLABLES[Math.floor(Math.random() * ROOM_SYLLABLES.length)];
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return `hela-${word}-${digits}`;
}

export function normalizeRoomCodeInput(raw: string): string {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/\/room\/([a-zA-Z0-9_-]+)/);
  const extracted = urlMatch ? urlMatch[1] : trimmed;
  return extracted
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function toPublicUser(row: typeof schema.users.$inferSelect): UserPublic {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    avatarColor: row.avatarColor,
    personalRoomCode: row.personalRoomCode,
    bio: row.bio ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createUserSession(userId: string): Promise<{
  token: string;
  expiresAt: Date;
}> {
  const db = await getDb();
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(schema.sessions).values({
    id: crypto.randomUUID(),
    userId,
    tokenHash,
    expiresAt,
  });

  return { token, expiresAt };
}

export async function revokeSessionToken(token: string | null): Promise<void> {
  if (!token) return;
  const db = await getDb();
  const tokenHash = hashSessionToken(token);
  await db
    .delete(schema.sessions)
    .where(eq(schema.sessions.tokenHash, tokenHash));
}

export async function extractSessionToken(
  req?: NextRequest
): Promise<string | null> {
  if (req) {
    const authHeader = req.headers.get("authorization");
    if (authHeader?.toLowerCase().startsWith("bearer ")) {
      const bearer = authHeader.slice(7).trim();
      if (bearer) return bearer;
    }
    const cookieFromReq = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (cookieFromReq) return cookieFromReq;
  }

  try {
    const cookieStore = await cookies();
    return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
  } catch {
    return null;
  }
}

export async function getAuthenticatedUser(
  req?: NextRequest
): Promise<UserPublic | null> {
  const token = await extractSessionToken(req);
  if (!token) return null;

  const db = await getDb();
  const tokenHash = hashSessionToken(token);
  const now = new Date();

  const rows = await db
    .select({
      user: schema.users,
      session: schema.sessions,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(
      and(
        eq(schema.sessions.tokenHash, tokenHash),
        gt(schema.sessions.expiresAt, now)
      )
    )
    .limit(1);

  if (rows.length === 0) return null;
  return toPublicUser(rows[0].user);
}
