import type {
  ActionItem,
  ChatMessageItem,
  FilterPreset,
  ParticipantRole,
  PeerState,
  PollItem,
  QaItem,
  RealtimeEventPayload,
  RoomDetail,
  RoomSettings,
  RoomStatus,
  RoomSummary,
  SequencedRoomEvent,
  UserPublic,
  WaitingPeer,
  WebRTCSignalPayload,
  WhiteboardElement,
} from "@/types/helameet";

interface StoredUser extends UserPublic {
  password: string;
}

interface StoredRoom {
  id: string;
  code: string;
  title: string;
  description: string | null;
  hostUserId: string | null;
  hostGuestId: string | null;
  hostName: string;
  status: RoomStatus;
  isLocked: boolean;
  passcode: string | null;
  scheduledFor: string | null;
  durationMinutes: number;
  sharedNotes: string;
  actionItems: ActionItem[];
  whiteboardElements: WhiteboardElement[];
  settings: RoomSettings;
  createdAt: string;
  updatedAt: string;
}

interface StaticDatabase {
  users: StoredUser[];
  sessions: Record<string, string>; // token -> userId
  rooms: StoredRoom[];
  chatMessages: ChatMessageItem[];
  polls: PollItem[];
  qaQuestions: QaItem[];
  historyRoomIdsByActor: Record<string, string[]>;
}

const DB_STORAGE_KEY = "helameet_browser_db_v1";
const CHANNEL_NAME = "helameet_realtime_bus_v1";

const DEMO_PERSONAS = [
  {
    name: "Kasun Perera",
    title: "Principal Product Designer",
    color: "#10B981",
    greeting:
      "Hey team! Ready to review the layout transitions and whiteboard flows.",
  },
  {
    name: "Nimali Fernando",
    title: "Staff WebRTC Engineer",
    color: "#0EA5E9",
    greeting:
      "Joined from Colombo — audio & video bitrate look crisp on my end!",
  },
  {
    name: "Arjun Selvam",
    title: "Platform Lead",
    color: "#F59E0B",
    greeting:
      "Happy to be here! Feel free to spin up a poll or test screen share.",
  },
  {
    name: "Maya Wijesinghe",
    title: "Engineering Manager",
    color: "#14B8A6",
    greeting:
      "Tracking action items in Shared Notes so we can export the brief after.",
  },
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
  "sola",
];

const AVATAR_PALETTE = [
  "#10B981",
  "#14B8A6",
  "#0EA5E9",
  "#F59E0B",
  "#22C55E",
  "#F97316",
];

function uid(prefix = "id"): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 12)}`;
}

function pickColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}

function makeRoomCode(customSlug?: string): string {
  if (customSlug && customSlug.trim().length >= 3) {
    const cleaned = customSlug
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36);
    if (cleaned.length >= 3) {
      return cleaned.startsWith("hela-") ? cleaned : `hela-${cleaned}`;
    }
  }
  const w = ROOM_SYLLABLES[Math.floor(Math.random() * ROOM_SYLLABLES.length)];
  const d = Math.floor(1000 + Math.random() * 9000);
  return `hela-${w}-${d}`;
}

function createInitialSeedDb(): StaticDatabase {
  const now = new Date();
  const inTwoHours = new Date(now.getTime() + 2 * 60 * 60_000).toISOString();
  const tomorrow = new Date(now.getTime() + 20 * 60 * 60_000).toISOString();
  const nowIso = now.toISOString();

  const designRoomId = "room_seed_design";
  const standupRoomId = "room_seed_standup";
  const buildersRoomId = "room_seed_builders";

  return {
    users: [],
    sessions: {},
    rooms: [
      {
        id: designRoomId,
        code: "hela-design-sync",
        title: "Product & Real-Time Studio Sync",
        description:
          "Open studio room for reviewing multi-stream layouts, whiteboard flows, and release readiness.",
        hostUserId: null,
        hostGuestId: "seed-host-kasun",
        hostName: "Kasun Perera",
        status: "live",
        isLocked: false,
        passcode: null,
        scheduledFor: null,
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
            text: "Verify low-bandwidth audio-first toggle on mobile profiles",
            assignee: "Nimali",
            completed: true,
            createdAt: nowIso,
          },
          {
            id: "act-2",
            text: "Share updated onboarding flow deck in room chat",
            assignee: "Kasun",
            completed: false,
            createdAt: nowIso,
          },
          {
            id: "act-3",
            text: "Benchmark screen-share + live whiteboard split layout",
            assignee: "Arjun",
            completed: false,
            createdAt: nowIso,
          },
        ],
        whiteboardElements: [
          {
            id: "wb-seed-1",
            type: "rect",
            points: [
              { x: 110, y: 110 },
              { x: 340, y: 210 },
            ],
            color: "#10B981",
            strokeWidth: 3,
            authorId: "seed-host-kasun",
            authorName: "Kasun Perera",
            createdAt: nowIso,
          },
          {
            id: "wb-seed-2",
            type: "text",
            points: [{ x: 132, y: 165 }],
            color: "#E2E8F0",
            strokeWidth: 2,
            text: "Browser Peer <-> WebRTC P2P",
            authorId: "seed-host-kasun",
            authorName: "Kasun Perera",
            createdAt: nowIso,
          },
          {
            id: "wb-seed-3",
            type: "arrow",
            points: [
              { x: 345, y: 160 },
              { x: 475, y: 160 },
            ],
            color: "#14B8A6",
            strokeWidth: 3,
            authorId: "seed-host-kasun",
            authorName: "Kasun Perera",
            createdAt: nowIso,
          },
          {
            id: "wb-seed-4",
            type: "sticky",
            points: [{ x: 485, y: 102 }],
            color: "#F59E0B",
            strokeWidth: 2,
            text: "Share room link to collaborate live across browsers!",
            authorId: "seed-nimali",
            authorName: "Nimali Fernando",
            createdAt: nowIso,
          },
        ],
        settings: {
          allowScreenShare: true,
          allowChat: true,
          allowPolls: true,
          lowBandwidthDefault: false,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: standupRoomId,
        code: "hela-eng-standup",
        title: "Platform Engineering Daily Standup",
        description:
          "15-minute async + live engineering sync covering P2P latency, edge relays, and blockers.",
        hostUserId: null,
        hostGuestId: "seed-host-arjun",
        hostName: "Arjun Selvam",
        status: "scheduled",
        isLocked: false,
        passcode: null,
        scheduledFor: inTwoHours,
        durationMinutes: 25,
        sharedNotes:
          "# Engineering Standup\n\n## Yesterday\n- Completed WebRTC ICE candidate batching\n\n## Today\n- Test multi-peer collaboration room\n\n## Blockers\n- None reported",
        actionItems: [
          {
            id: "act-4",
            text: "Publish P95 signaling metrics to dashboard",
            assignee: "Arjun",
            completed: false,
            createdAt: nowIso,
          },
        ],
        whiteboardElements: [],
        settings: {
          allowScreenShare: true,
          allowChat: true,
          allowPolls: true,
          lowBandwidthDefault: false,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: buildersRoomId,
        code: "hela-colombo-builders",
        title: "Colombo & Remote Builders Community Demo",
        description:
          "Weekly open demo floor with live Q&A upvoting, audience polls, and lightning talks.",
        hostUserId: null,
        hostGuestId: "seed-host-maya",
        hostName: "Maya Wijesinghe",
        status: "scheduled",
        isLocked: false,
        passcode: null,
        scheduledFor: tomorrow,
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
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    chatMessages: [
      {
        id: "msg_seed_1",
        roomId: designRoomId,
        senderId: "seed-host-kasun",
        senderName: "Kasun Perera",
        senderColor: "#10B981",
        kind: "message",
        content:
          "Welcome to HelaMeet! Copy the room link from the top bar to invite teammates across browsers, or click '+ Demo Peer' to test multi-tile layouts solo.",
        isPinned: true,
        createdAt: nowIso,
      },
      {
        id: "msg_seed_2",
        roomId: designRoomId,
        senderId: "seed-nimali",
        senderName: "Nimali Fernando",
        senderColor: "#0EA5E9",
        kind: "message",
        content:
          "Whiteboard and Shared Notes are pre-loaded with our architecture notes.",
        isPinned: false,
        createdAt: nowIso,
      },
    ],
    polls: [
      {
        id: "poll_seed_1",
        roomId: designRoomId,
        question:
          "Which collaboration view should open by default during architecture reviews?",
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
        createdAt: nowIso,
      },
    ],
    qaQuestions: [
      {
        id: "qa_seed_1",
        roomId: designRoomId,
        question:
          "Can guests export the shared meeting notes and action items as Markdown without creating an account?",
        authorName: "Nimali Fernando",
        upvoterIds: ["seed-host-kasun", "seed-arjun"],
        isAnswered: false,
        createdAt: nowIso,
      },
    ],
    historyRoomIdsByActor: {},
  };
}

let memoryFallbackDb: StaticDatabase | null = null;

function readStaticDb(): StaticDatabase {
  if (typeof window === "undefined") {
    return memoryFallbackDb ?? createInitialSeedDb();
  }
  try {
    const raw = window.localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as StaticDatabase;
    }
  } catch {
    if (memoryFallbackDb) return memoryFallbackDb;
  }
  const seeded = createInitialSeedDb();
  writeStaticDb(seeded);
  return seeded;
}

function writeStaticDb(db: StaticDatabase): void {
  memoryFallbackDb = db;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota issues
  }
}

// In-browser Real-Time Room State + Cross-Tab BroadcastChannel
interface BrowserRoomRuntime {
  seq: number;
  peers: Map<string, PeerState>;
  waitingPeers: Map<string, WaitingPeer>;
  events: SequencedRoomEvent[];
}

const roomRuntimes = new Map<string, BrowserRoomRuntime>();
const localSubscribers = new Map<
  string,
  { roomCode: string; peerId: string; cb: (ev: SequencedRoomEvent) => void }
>();

let broadcastChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!broadcastChannel) {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
    broadcastChannel.onmessage = (msg) => {
      const data = msg.data as
        | { kind: "event"; event: SequencedRoomEvent }
        | undefined;
      if (data?.kind === "event") {
        const ev = data.event;
        const runtime = getRuntime(ev.roomCode);
        if (ev.seq > runtime.seq) runtime.seq = ev.seq;
        if (ev.payload.type === "peers:sync") {
          runtime.peers = new Map(ev.payload.peers.map((p) => [p.peerId, p]));
          runtime.waitingPeers = new Map(
            ev.payload.waitingPeers.map((w) => [w.peerId, w])
          );
        }
        runtime.events.push(ev);
        for (const sub of localSubscribers.values()) {
          if (
            sub.roomCode === ev.roomCode &&
            (!ev.targetPeerId || ev.targetPeerId === sub.peerId)
          ) {
            sub.cb(ev);
          }
        }
      }
    };
  }
  return broadcastChannel;
}

function getRuntime(roomCode: string): BrowserRoomRuntime {
  const code = roomCode.toLowerCase();
  let rt = roomRuntimes.get(code);
  if (!rt) {
    rt = {
      seq: 0,
      peers: new Map(),
      waitingPeers: new Map(),
      events: [],
    };
    roomRuntimes.set(code, rt);
  }
  return rt;
}

export function emitBrowserRoomEvent(
  roomCode: string,
  payload: RealtimeEventPayload,
  targetPeerId?: string
): SequencedRoomEvent {
  const code = roomCode.toLowerCase();
  const rt = getRuntime(code);
  rt.seq += 1;

  const ev: SequencedRoomEvent = {
    seq: rt.seq,
    roomCode: code,
    createdAt: Date.now(),
    targetPeerId,
    payload,
  };

  rt.events.push(ev);
  if (rt.events.length > 250) {
    rt.events.splice(0, rt.events.length - 250);
  }

  for (const sub of localSubscribers.values()) {
    if (
      sub.roomCode === code &&
      (!targetPeerId || sub.peerId === targetPeerId)
    ) {
      sub.cb(ev);
    }
  }

  try {
    getChannel()?.postMessage({ kind: "event", event: ev });
  } catch {
    // Ignore channel errors
  }

  return ev;
}

export function subscribeBrowserRoomEvents(
  roomCode: string,
  peerId: string,
  cb: (ev: SequencedRoomEvent) => void
): () => void {
  getChannel();
  const id = uid("sub");
  localSubscribers.set(id, {
    roomCode: roomCode.toLowerCase(),
    peerId,
    cb,
  });
  return () => {
    localSubscribers.delete(id);
  };
}

function toSummary(room: StoredRoom): RoomSummary {
  const rt = getRuntime(room.code);
  return {
    id: room.id,
    code: room.code,
    title: room.title,
    description: room.description,
    hostName: room.hostName,
    status: room.status,
    isLocked: room.isLocked,
    hasPasscode: Boolean(room.passcode),
    scheduledFor: room.scheduledFor,
    durationMinutes: room.durationMinutes,
    liveParticipantCount: rt.peers.size,
    actionItemCount: room.actionItems.length,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}

function buildRoomDetail(db: StaticDatabase, room: StoredRoom): RoomDetail {
  const rt = getRuntime(room.code);
  return {
    ...toSummary(room),
    hostUserId: room.hostUserId,
    hostGuestId: room.hostGuestId,
    sharedNotes: room.sharedNotes,
    actionItems: room.actionItems,
    whiteboardElements: room.whiteboardElements,
    settings: room.settings,
    chatMessages: db.chatMessages.filter((m) => m.roomId === room.id),
    polls: db.polls.filter((p) => p.roomId === room.id),
    qaQuestions: db.qaQuestions.filter((q) => q.roomId === room.id),
    activePeers: Array.from(rt.peers.values()),
    waitingPeers: Array.from(rt.waitingPeers.values()),
    latestSeq: rt.seq,
  };
}

function getUserFromHeaders(
  db: StaticDatabase,
  headers: Headers
): UserPublic | null {
  const auth = headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  const userId = db.sessions[token];
  if (!userId) return null;
  const found = db.users.find((u) => u.id === userId);
  if (!found) return null;
  const { password: _pw, ...pub } = found;
  void _pw;
  return pub;
}

export async function handleBrowserApiRequest<T>(
  path: string,
  options: RequestInit = {},
  headers: Headers
): Promise<T> {
  const url = new URL(path, "https://helameet.local");
  const pathname = url.pathname;
  const method = (options.method || "GET").toUpperCase();
  const body =
    typeof options.body === "string" && options.body.length > 0
      ? JSON.parse(options.body)
      : {};

  const db = readStaticDb();
  const currentUser = getUserFromHeaders(db, headers);

  // --- AUTH ---
  if (pathname === "/api/auth/me") {
    if (method === "GET") {
      return { user: currentUser } as T;
    }
    if (method === "PATCH" && currentUser) {
      const idx = db.users.findIndex((u) => u.id === currentUser.id);
      if (idx >= 0) {
        db.users[idx] = {
          ...db.users[idx],
          ...(body.name ? { name: String(body.name) } : {}),
          ...(body.avatarColor ? { avatarColor: String(body.avatarColor) } : {}),
          ...(body.bio !== undefined ? { bio: body.bio } : {}),
        };
        writeStaticDb(db);
        const { password: _p, ...pub } = db.users[idx];
        void _p;
        return { user: pub } as T;
      }
    }
  }

  if (pathname === "/api/auth/register" && method === "POST") {
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (name.length < 2 || !email.includes("@") || password.length < 6) {
      throw new Error("Please enter a valid name, email, and 6+ char password.");
    }
    if (db.users.some((u) => u.email === email)) {
      throw new Error("An account with this email already exists.");
    }

    const slugBase = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 14);
    const personalRoomCode = makeRoomCode(
      `${slugBase || "studio"}-${Math.floor(100 + Math.random() * 900)}`
    );
    const nowIso = new Date().toISOString();
    const newUser: StoredUser = {
      id: uid("usr"),
      name,
      email,
      password,
      avatarColor: pickColor(email),
      personalRoomCode,
      bio: "HelaMeet Workspace Member",
      createdAt: nowIso,
    };
    db.users.push(newUser);

    db.rooms.unshift({
      id: uid("room"),
      code: personalRoomCode,
      title: `${name}'s Personal Studio`,
      description: "Always-on personal video room for quick 1:1s and drop-ins.",
      hostUserId: newUser.id,
      hostGuestId: null,
      hostName: name,
      status: "live",
      isLocked: false,
      passcode: null,
      scheduledFor: null,
      durationMinutes: 60,
      sharedNotes: `# ${name}'s Personal Studio\n\n## Quick Notes\n- `,
      actionItems: [],
      whiteboardElements: [],
      settings: {
        allowScreenShare: true,
        allowChat: true,
        allowPolls: true,
        lowBandwidthDefault: false,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const sessionToken = uid("tok");
    db.sessions[sessionToken] = newUser.id;
    writeStaticDb(db);

    const { password: _pw, ...pub } = newUser;
    void _pw;
    return { user: pub, sessionToken } as T;
  }

  if (pathname === "/api/auth/login" && method === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const found = db.users.find(
      (u) => u.email === email && u.password === password
    );
    if (!found) {
      throw new Error("Invalid email or password.");
    }
    const sessionToken = uid("tok");
    db.sessions[sessionToken] = found.id;
    writeStaticDb(db);
    const { password: _pw, ...pub } = found;
    void _pw;
    return { user: pub, sessionToken } as T;
  }

  if (pathname === "/api/auth/logout" && method === "POST") {
    const auth = headers.get("Authorization") || "";
    if (auth.startsWith("Bearer ")) {
      delete db.sessions[auth.slice(7).trim()];
      writeStaticDb(db);
    }
    return { ok: true } as T;
  }

  // --- ROOMS LIST & CREATE ---
  if (pathname === "/api/rooms") {
    if (method === "GET") {
      const guestId =
        url.searchParams.get("guestId") || headers.get("X-Guest-Id") || "";
      const actorKey = currentUser?.id || guestId;
      const historyIds = new Set(db.historyRoomIdsByActor[actorKey] || []);
      const summaries = db.rooms.map(toSummary);
      const recentRooms = summaries.filter(
        (s) =>
          historyIds.has(s.id) ||
          db.rooms.find((r) => r.id === s.id)?.hostUserId === currentUser?.id ||
          db.rooms.find((r) => r.id === s.id)?.hostGuestId === guestId
      );
      return { rooms: summaries, recentRooms } as T;
    }

    if (method === "POST") {
      const nowIso = new Date().toISOString();
      let code = makeRoomCode(body.customCode);
      if (db.rooms.some((r) => r.code === code)) {
        code = makeRoomCode();
      }
      const isScheduled = Boolean(
        body.scheduledFor &&
          new Date(body.scheduledFor).getTime() > Date.now() + 60_000
      );
      const title = String(body.title || "Collaboration Room").trim();
      const created: StoredRoom = {
        id: uid("room"),
        code,
        title,
        description: body.description ? String(body.description) : null,
        hostUserId: currentUser?.id ?? null,
        hostGuestId: currentUser
          ? null
          : String(body.guestId || headers.get("X-Guest-Id") || ""),
        hostName:
          currentUser?.name || String(body.hostName || "Guest Host"),
        status: isScheduled ? "scheduled" : "live",
        isLocked: Boolean(body.isLocked),
        passcode: body.passcode ? String(body.passcode) : null,
        scheduledFor: body.scheduledFor ? String(body.scheduledFor) : null,
        durationMinutes: Number(body.durationMinutes || 45),
        sharedNotes:
          body.initialAgenda && String(body.initialAgenda).trim()
            ? String(body.initialAgenda).trim()
            : `# ${title}\n\n## Agenda\n- Context & goals\n- Live collaboration\n- Next steps\n`,
        actionItems: [],
        whiteboardElements: [],
        settings: {
          allowScreenShare: true,
          allowChat: true,
          allowPolls: true,
          lowBandwidthDefault: Boolean(body.lowBandwidthDefault),
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.rooms.unshift(created);
      writeStaticDb(db);
      return { room: toSummary(created) } as T;
    }
  }

  // --- SINGLE ROOM DETAIL & PATCH ---
  const roomDetailMatch = pathname.match(/^\/api\/rooms\/([^/]+)$/);
  if (roomDetailMatch) {
    const code = decodeURIComponent(roomDetailMatch[1]).toLowerCase();
    let room = db.rooms.find((r) => r.code === code);

    if (!room && url.searchParams.get("ensure") === "1") {
      const nowIso = new Date().toISOString();
      const pretty = code
        .replace(/^hela-/, "")
        .split("-")
        .map((s) => (s ? s[0].toUpperCase() + s.slice(1) : ""))
        .join(" ");
      room = {
        id: uid("room"),
        code,
        title: pretty ? `${pretty} Room` : "Instant Collaboration Room",
        description: "Live browser-to-browser video & collaboration studio",
        hostUserId: currentUser?.id ?? null,
        hostGuestId: headers.get("X-Guest-Id"),
        hostName:
          currentUser?.name ||
          decodeURIComponent(headers.get("X-Guest-Name") || "Guest Host"),
        status: "live",
        isLocked: false,
        passcode: null,
        scheduledFor: null,
        durationMinutes: 45,
        sharedNotes: `# ${pretty ? `${pretty} Room` : "Meeting Notes"}\n\n## Key Points\n- `,
        actionItems: [],
        whiteboardElements: [],
        settings: {
          allowScreenShare: true,
          allowChat: true,
          allowPolls: true,
          lowBandwidthDefault: false,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.rooms.unshift(room);
      writeStaticDb(db);
    }

    if (!room) {
      throw new Error("Room not found");
    }

    if (method === "GET") {
      return { room: buildRoomDetail(db, room) } as T;
    }

    if (method === "PATCH") {
      if (body.title !== undefined) room.title = String(body.title);
      if (body.isLocked !== undefined) room.isLocked = Boolean(body.isLocked);
      if (body.status !== undefined) room.status = body.status as RoomStatus;
      if (body.settings !== undefined) room.settings = body.settings;
      room.updatedAt = new Date().toISOString();
      writeStaticDb(db);

      emitBrowserRoomEvent(code, {
        type: "room:meta",
        title: room.title,
        isLocked: room.isLocked,
        status: room.status,
        settings: room.settings,
      });

      return { room: buildRoomDetail(db, room) } as T;
    }
  }

  // --- ROOM REALTIME EVENTS ---
  const eventsMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/events$/);
  if (eventsMatch) {
    const code = decodeURIComponent(eventsMatch[1]).toLowerCase();
    const room = db.rooms.find((r) => r.code === code);
    if (!room) throw new Error("Room not found");

    const rt = getRuntime(code);

    if (method === "GET") {
      const peerId = url.searchParams.get("peerId") || "";
      const since = Number(url.searchParams.get("since") || "0");
      const existing = rt.peers.get(peerId);
      if (existing) existing.lastSeenAt = Date.now();

      return {
        events: rt.events.filter(
          (e) => e.seq > since && (!e.targetPeerId || e.targetPeerId === peerId)
        ),
        latestSeq: rt.seq,
        peers: Array.from(rt.peers.values()),
        waitingPeers: Array.from(rt.waitingPeers.values()),
      } as T;
    }

    if (method === "POST") {
      const action = String(body.action || "");

      switch (action) {
        case "peer:join": {
          const peerId = String(body.peerId || "");
          const displayName = String(
            body.displayName || currentUser?.name || "Guest"
          );
          const identityId = String(
            currentUser?.id ||
              body.guestId ||
              headers.get("X-Guest-Id") ||
              peerId
          );
          const avatarColor = String(
            body.avatarColor || currentUser?.avatarColor || pickColor(displayName)
          );

          if (room.passcode && body.passcode !== room.passcode) {
            throw new Error("Incorrect room passcode.");
          }

          const hasHost = Array.from(rt.peers.values()).some(
            (p) => p.role === "host"
          );
          const isOwner = Boolean(
            (currentUser?.id && room.hostUserId === currentUser.id) ||
              (body.guestId && room.hostGuestId === body.guestId)
          );
          const role: ParticipantRole =
            isOwner || !hasHost ? "host" : "participant";

          if (room.isLocked && role !== "host" && !body.admittedToken) {
            const waiting: WaitingPeer = {
              peerId,
              identityId,
              displayName,
              avatarColor,
              requestedAt: Date.now(),
            };
            rt.waitingPeers.set(peerId, waiting);
            emitBrowserRoomEvent(code, {
              type: "peers:sync",
              peers: Array.from(rt.peers.values()),
              waitingPeers: Array.from(rt.waitingPeers.values()),
            });
            return {
              status: "waiting",
              waiting,
              latestSeq: rt.seq,
            } as T;
          }

          const peer: PeerState = {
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
            lowBandwidth: Boolean(body.lowBandwidth ?? false),
            filterPreset: (body.filterPreset as FilterPreset) || "none",
            networkQuality: "excellent",
            joinedAt: Date.now(),
            lastSeenAt: Date.now(),
          };
          rt.waitingPeers.delete(peerId);
          rt.peers.set(peerId, peer);

          const historyList = db.historyRoomIdsByActor[identityId] || [];
          if (!historyList.includes(room.id)) {
            db.historyRoomIdsByActor[identityId] = [room.id, ...historyList];
          }
          if (room.status === "scheduled") room.status = "live";
          writeStaticDb(db);

          emitBrowserRoomEvent(code, {
            type: "peers:sync",
            peers: Array.from(rt.peers.values()),
            waitingPeers: Array.from(rt.waitingPeers.values()),
          });

          return {
            status: "joined",
            peer,
            room: buildRoomDetail(db, room),
            latestSeq: rt.seq,
          } as T;
        }

        case "peer:update": {
          const peerId = String(body.peerId || "");
          const existing = rt.peers.get(peerId);
          if (existing) {
            const updated: PeerState = {
              ...existing,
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
                ? {
                    handRaised: body.handRaised,
                    handRaisedAt: body.handRaised ? Date.now() : null,
                  }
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
              lastSeenAt: Date.now(),
            };
            rt.peers.set(peerId, updated);
            emitBrowserRoomEvent(code, {
              type: "peers:sync",
              peers: Array.from(rt.peers.values()),
              waitingPeers: Array.from(rt.waitingPeers.values()),
            });
          }
          return { ok: true } as T;
        }

        case "peer:leave": {
          const peerId = String(body.peerId || "");
          rt.peers.delete(peerId);
          rt.waitingPeers.delete(peerId);
          emitBrowserRoomEvent(code, {
            type: "peers:sync",
            peers: Array.from(rt.peers.values()),
            waitingPeers: Array.from(rt.waitingPeers.values()),
          });
          return { ok: true } as T;
        }

        case "webrtc:signal": {
          emitBrowserRoomEvent(
            code,
            {
              type: "webrtc:signal",
              fromPeerId: String(body.fromPeerId),
              toPeerId: String(body.toPeerId),
              signal: body.signal as WebRTCSignalPayload,
            },
            String(body.toPeerId)
          );
          return { ok: true } as T;
        }

        case "chat:send": {
          const message: ChatMessageItem = {
            id: uid("msg"),
            roomId: room.id,
            senderId: String(body.senderId || "guest"),
            senderName: String(body.senderName || "Participant"),
            senderColor: String(body.senderColor || "#10B981"),
            kind: body.kind === "code" ? "code" : "message",
            content: String(body.content || "").trim(),
            isPinned: false,
            createdAt: new Date().toISOString(),
          };
          db.chatMessages.push(message);
          writeStaticDb(db);
          emitBrowserRoomEvent(code, { type: "chat:new", message });
          return { message } as T;
        }

        case "chat:pin": {
          const msgId = String(body.messageId || "");
          const isPinned = Boolean(body.isPinned);
          db.chatMessages = db.chatMessages.map((m) =>
            m.id === msgId ? { ...m, isPinned } : m
          );
          writeStaticDb(db);
          emitBrowserRoomEvent(code, {
            type: "chat:pin",
            messageId: msgId,
            isPinned,
          });
          return { ok: true } as T;
        }

        case "reaction:send": {
          const reaction = {
            id: uid("react"),
            peerId: String(body.peerId || "anon"),
            senderName: String(body.senderName || "Guest"),
            emoji: String(body.emoji || "👍"),
            timestamp: Date.now(),
          };
          emitBrowserRoomEvent(code, { type: "reaction:burst", reaction });
          return { reaction } as T;
        }

        case "caption:send": {
          const caption = {
            id: String(body.id || uid("cap")),
            peerId: String(body.peerId || "anon"),
            speakerName: String(body.speakerName || "Speaker"),
            speakerColor: String(body.speakerColor || "#10B981"),
            text: String(body.text || ""),
            isFinal: Boolean(body.isFinal ?? true),
            timestamp: Date.now(),
          };
          emitBrowserRoomEvent(code, { type: "caption:utterance", caption });
          return { caption } as T;
        }

        case "notes:save": {
          room.sharedNotes = String(body.sharedNotes ?? "");
          room.updatedAt = new Date().toISOString();
          writeStaticDb(db);
          emitBrowserRoomEvent(code, {
            type: "notes:update",
            sharedNotes: room.sharedNotes,
            updatedBy: String(body.updatedBy || "Participant"),
            updatedAt: room.updatedAt,
          });
          return { ok: true } as T;
        }

        case "actions:save": {
          room.actionItems = Array.isArray(body.actionItems)
            ? (body.actionItems as ActionItem[])
            : [];
          room.updatedAt = new Date().toISOString();
          writeStaticDb(db);
          emitBrowserRoomEvent(code, {
            type: "actions:update",
            actionItems: room.actionItems,
          });
          return { actionItems: room.actionItems } as T;
        }

        case "poll:create": {
          const simPeers = Array.from(rt.peers.values()).filter(
            (p) => p.isSimulated
          );
          const opts = (body.options as string[]).map((label, idx) => ({
            id: `opt_${idx}_${uid("o")}`,
            label,
            voterIds: [] as string[],
          }));
          for (const sim of simPeers) {
            const pick = opts[Math.floor(Math.random() * opts.length)];
            if (pick) pick.voterIds.push(sim.identityId);
          }
          const newPoll: PollItem = {
            id: uid("poll"),
            roomId: room.id,
            question: String(body.question || ""),
            options: opts,
            createdBy: String(body.createdBy || "Host"),
            isClosed: false,
            isAnonymous: false,
            createdAt: new Date().toISOString(),
          };
          db.polls.unshift(newPoll);
          writeStaticDb(db);
          const roomPolls = db.polls.filter((p) => p.roomId === room.id);
          emitBrowserRoomEvent(code, { type: "poll:update", polls: roomPolls });
          return { polls: roomPolls } as T;
        }

        case "poll:vote": {
          const pollId = String(body.pollId || "");
          const optionId = String(body.optionId || "");
          const voterId = String(body.voterId || "guest");
          const target = db.polls.find((p) => p.id === pollId);
          if (target && !target.isClosed) {
            target.options = target.options.map((o) => {
              const filtered = o.voterIds.filter((v) => v !== voterId);
              return {
                ...o,
                voterIds: o.id === optionId ? [...filtered, voterId] : filtered,
              };
            });
            writeStaticDb(db);
          }
          const roomPolls = db.polls.filter((p) => p.roomId === room.id);
          emitBrowserRoomEvent(code, { type: "poll:update", polls: roomPolls });
          return { polls: roomPolls } as T;
        }

        case "poll:close": {
          const pollId = String(body.pollId || "");
          const target = db.polls.find((p) => p.id === pollId);
          if (target) {
            target.isClosed = true;
            writeStaticDb(db);
          }
          const roomPolls = db.polls.filter((p) => p.roomId === room.id);
          emitBrowserRoomEvent(code, { type: "poll:update", polls: roomPolls });
          return { polls: roomPolls } as T;
        }

        case "qa:ask": {
          const qa: QaItem = {
            id: uid("qa"),
            roomId: room.id,
            question: String(body.question || ""),
            authorName: String(body.authorName || "Guest"),
            upvoterIds: [String(body.voterId || "guest")],
            isAnswered: false,
            createdAt: new Date().toISOString(),
          };
          db.qaQuestions.unshift(qa);
          writeStaticDb(db);
          const roomQa = db.qaQuestions.filter((q) => q.roomId === room.id);
          emitBrowserRoomEvent(code, {
            type: "qa:update",
            qaQuestions: roomQa,
          });
          return { qaQuestions: roomQa } as T;
        }

        case "qa:upvote": {
          const qaId = String(body.qaId || "");
          const voterId = String(body.voterId || "guest");
          const qa = db.qaQuestions.find((q) => q.id === qaId);
          if (qa) {
            qa.upvoterIds = qa.upvoterIds.includes(voterId)
              ? qa.upvoterIds.filter((v) => v !== voterId)
              : [...qa.upvoterIds, voterId];
            writeStaticDb(db);
          }
          const roomQa = db.qaQuestions.filter((q) => q.roomId === room.id);
          emitBrowserRoomEvent(code, {
            type: "qa:update",
            qaQuestions: roomQa,
          });
          return { qaQuestions: roomQa } as T;
        }

        case "qa:resolve": {
          const qaId = String(body.qaId || "");
          const qa = db.qaQuestions.find((q) => q.id === qaId);
          if (qa) {
            qa.isAnswered = Boolean(body.isAnswered);
            writeStaticDb(db);
          }
          const roomQa = db.qaQuestions.filter((q) => q.roomId === room.id);
          emitBrowserRoomEvent(code, {
            type: "qa:update",
            qaQuestions: roomQa,
          });
          return { qaQuestions: roomQa } as T;
        }

        case "whiteboard:op": {
          const op = body.op as "add" | "remove" | "clear" | "replace";
          if (op === "add" && body.element) {
            room.whiteboardElements = [
              ...room.whiteboardElements,
              body.element as WhiteboardElement,
            ].slice(-400);
          } else if (op === "remove" && body.elementId) {
            room.whiteboardElements = room.whiteboardElements.filter(
              (el) => el.id !== body.elementId
            );
          } else if (op === "clear") {
            room.whiteboardElements = [];
          } else if (op === "replace" && Array.isArray(body.elements)) {
            room.whiteboardElements = body.elements as WhiteboardElement[];
          }
          writeStaticDb(db);
          emitBrowserRoomEvent(code, {
            type: "whiteboard:op",
            op,
            element: body.element,
            elementId: body.elementId,
            elements: op === "replace" ? room.whiteboardElements : undefined,
            actorId: String(body.actorId || "anon"),
          });
          return { elements: room.whiteboardElements } as T;
        }

        case "whiteboard:laser": {
          if (body.cursor) {
            emitBrowserRoomEvent(code, {
              type: "whiteboard:laser",
              cursor: body.cursor,
            });
          }
          return { ok: true } as T;
        }

        case "demo:add": {
          const activeNames = new Set(
            Array.from(rt.peers.values()).map((p) => p.displayName)
          );
          const persona =
            DEMO_PERSONAS.find((p) => !activeNames.has(p.name)) ??
            DEMO_PERSONAS[rt.peers.size % DEMO_PERSONAS.length];
          const simId = uid("sim");
          const simPeer: PeerState = {
            peerId: simId,
            identityId: simId,
            displayName: persona.name,
            avatarColor: persona.color,
            role: "participant",
            isSimulated: true,
            personaTitle: persona.title,
            audioEnabled: true,
            videoEnabled: true,
            screenSharing: false,
            handRaised: false,
            handRaisedAt: null,
            speaking: false,
            lowBandwidth: false,
            filterPreset: "none",
            networkQuality: "excellent",
            joinedAt: Date.now(),
            lastSeenAt: Date.now(),
          };
          rt.peers.set(simId, simPeer);
          emitBrowserRoomEvent(code, {
            type: "peers:sync",
            peers: Array.from(rt.peers.values()),
            waitingPeers: Array.from(rt.waitingPeers.values()),
          });

          const message: ChatMessageItem = {
            id: uid("msg"),
            roomId: room.id,
            senderId: simId,
            senderName: simPeer.displayName,
            senderColor: simPeer.avatarColor,
            kind: "message",
            content: persona.greeting,
            isPinned: false,
            createdAt: new Date().toISOString(),
          };
          db.chatMessages.push(message);
          writeStaticDb(db);
          emitBrowserRoomEvent(code, { type: "chat:new", message });

          return { peer: simPeer, message } as T;
        }

        case "host:moderate": {
          const cmd = String(body.command || "");
          const targetPeerId = String(body.targetPeerId || "");
          const byName = String(body.byName || "Host");

          if (cmd === "mute-audio") {
            if (targetPeerId === "all") {
              for (const [pid, p] of rt.peers.entries()) {
                if (pid !== body.actorPeerId) {
                  rt.peers.set(pid, {
                    ...p,
                    audioEnabled: false,
                    speaking: false,
                  });
                }
              }
            } else {
              const t = rt.peers.get(targetPeerId);
              if (t) {
                rt.peers.set(targetPeerId, {
                  ...t,
                  audioEnabled: false,
                  speaking: false,
                });
              }
            }
          } else if (cmd === "lower-hand") {
            const t = rt.peers.get(targetPeerId);
            if (t) rt.peers.set(targetPeerId, { ...t, handRaised: false });
          } else if (cmd === "kick") {
            rt.peers.delete(targetPeerId);
          } else if (cmd === "admit-waiting") {
            rt.waitingPeers.delete(targetPeerId);
            emitBrowserRoomEvent(
              code,
              {
                type: "moderation:command",
                targetPeerId,
                command: "admitted",
                byName,
              },
              targetPeerId
            );
          } else if (cmd === "reject-waiting") {
            rt.waitingPeers.delete(targetPeerId);
            emitBrowserRoomEvent(
              code,
              {
                type: "moderation:command",
                targetPeerId,
                command: "rejected",
                byName,
              },
              targetPeerId
            );
          }

          emitBrowserRoomEvent(code, {
            type: "peers:sync",
            peers: Array.from(rt.peers.values()),
            waitingPeers: Array.from(rt.waitingPeers.values()),
          });
          emitBrowserRoomEvent(
            code,
            {
              type: "moderation:command",
              targetPeerId: targetPeerId || "all",
              command: cmd as "mute-audio",
              byName,
            },
            targetPeerId === "all" ? undefined : targetPeerId
          );
          return { ok: true } as T;
        }
      }
    }
  }

  return {} as T;
}
