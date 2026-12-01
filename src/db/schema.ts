import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type {
  ActionItem,
  ParticipantRole,
  PollOption,
  RoomSettings,
  RoomStatus,
  WhiteboardElement,
} from "@/types/helameet";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  avatarColor: text("avatar_color").notNull().default("#10B981"),
  personalRoomCode: text("personal_room_code").notNull().unique(),
  bio: text("bio"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const rooms = pgTable("rooms", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  hostUserId: text("host_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  hostGuestId: text("host_guest_id"),
  hostName: text("host_name").notNull(),
  status: text("status").$type<RoomStatus>().notNull().default("live"),
  isLocked: boolean("is_locked").notNull().default(false),
  passcode: text("passcode"),
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }),
  durationMinutes: integer("duration_minutes").notNull().default(45),
  sharedNotes: text("shared_notes").notNull().default(""),
  actionItems: jsonb("action_items")
    .$type<ActionItem[]>()
    .notNull()
    .default([]),
  whiteboardElements: jsonb("whiteboard_elements")
    .$type<WhiteboardElement[]>()
    .notNull()
    .default([]),
  settings: jsonb("settings")
    .$type<RoomSettings>()
    .notNull()
    .default({
      allowScreenShare: true,
      allowChat: true,
      allowPolls: true,
      lowBandwidthDefault: false,
    }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const roomParticipants = pgTable("room_participants", {
  id: text("id").primaryKey(),
  roomId: text("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  guestId: text("guest_id"),
  displayName: text("display_name").notNull(),
  avatarColor: text("avatar_color").notNull().default("#14B8A6"),
  role: text("role").$type<ParticipantRole>().notNull().default("participant"),
  joinedAt: timestamp("joined_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  leftAt: timestamp("left_at", { withTimezone: true }),
});

export const chatMessages = pgTable("chat_messages", {
  id: text("id").primaryKey(),
  roomId: text("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  senderId: text("sender_id").notNull(),
  senderName: text("sender_name").notNull(),
  senderColor: text("sender_color").notNull().default("#10B981"),
  kind: text("kind")
    .$type<"message" | "system" | "code">()
    .notNull()
    .default("message"),
  content: text("content").notNull(),
  isPinned: boolean("is_pinned").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const polls = pgTable("polls", {
  id: text("id").primaryKey(),
  roomId: text("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  options: jsonb("options").$type<PollOption[]>().notNull().default([]),
  createdBy: text("created_by").notNull(),
  isClosed: boolean("is_closed").notNull().default(false),
  isAnonymous: boolean("is_anonymous").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const qaQuestions = pgTable("qa_questions", {
  id: text("id").primaryKey(),
  roomId: text("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  authorName: text("author_name").notNull(),
  upvoterIds: jsonb("upvoter_ids").$type<string[]>().notNull().default([]),
  isAnswered: boolean("is_answered").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
