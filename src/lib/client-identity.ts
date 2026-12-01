import { handleBrowserApiRequest } from "@/lib/browser-backend";
import type {
  ActionItem,
  ChatMessageItem,
  GuestIdentity,
  PollItem,
  RoomSummary,
} from "@/types/helameet";

const GUEST_STORAGE_KEY = "helameet_guest_v1";
const TOKEN_STORAGE_KEY = "helameet_session_token_v1";

export const IS_GITHUB_PAGES =
  process.env.NEXT_PUBLIC_GITHUB_PAGES === "true";

export const APP_BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

const AVATAR_COLORS = [
  "#10B981",
  "#14B8A6",
  "#0EA5E9",
  "#F59E0B",
  "#06B6D4",
  "#22C55E",
  "#F97316",
  "#3B82F6",
];

let memoryGuest: GuestIdentity | null = null;
let memoryToken: string | null = null;
let runtimeDetectedStaticHost = IS_GITHUB_PAGES;

export function isStaticHostMode(): boolean {
  if (runtimeDetectedStaticHost) return true;
  if (
    typeof window !== "undefined" &&
    window.location.hostname.endsWith("github.io")
  ) {
    runtimeDetectedStaticHost = true;
    return true;
  }
  return false;
}

export function getRoomRouteHref(code: string): string {
  return `/room?code=${encodeURIComponent(code)}`;
}

export function getRoomShareUrl(code: string): string {
  if (typeof window === "undefined") {
    return `${APP_BASE_PATH}/room/?code=${encodeURIComponent(code)}`;
  }
  const detectedBase =
    APP_BASE_PATH ||
    (window.location.pathname.startsWith("/helameet") ? "/helameet" : "");
  return `${window.location.origin}${detectedBase}/room/?code=${encodeURIComponent(
    code
  )}`;
}

export function extractRoomCodeFromInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  try {
    if (trimmed.includes("?") || trimmed.startsWith("http")) {
      const parsed = new URL(
        trimmed,
        typeof window !== "undefined"
          ? window.location.origin
          : "https://helameet.local"
      );
      const qCode = parsed.searchParams.get("code");
      if (qCode) {
        return qCode
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-+|-+$/g, "");
      }
    }
  } catch {
    // Fall through to regex extraction
  }

  const pathMatch = trimmed.match(/\/room\/([a-zA-Z0-9_-]+)/);
  const candidate = pathMatch ? pathMatch[1] : trimmed;
  return candidate
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function randomId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 12)}`;
}

export function getStoredGuest(): GuestIdentity {
  if (typeof window === "undefined") {
    return {
      guestId: "guest_ssr",
      displayName: "Guest Collaborator",
      avatarColor: "#10B981",
    };
  }

  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GuestIdentity;
      if (parsed.guestId && parsed.displayName) {
        memoryGuest = parsed;
        return parsed;
      }
    }
  } catch {
    if (memoryGuest) return memoryGuest;
  }

  const suffix = Math.floor(100 + Math.random() * 900);
  const created: GuestIdentity = {
    guestId: randomId("guest"),
    displayName: `Guest ${suffix}`,
    avatarColor: AVATAR_COLORS[suffix % AVATAR_COLORS.length],
  };
  saveStoredGuest(created);
  return created;
}

export function saveStoredGuest(guest: GuestIdentity): void {
  memoryGuest = guest;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(guest));
  } catch {
    // Ignore storage quota / strict privacy errors
  }
}

export function getStoredSessionToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY) ?? memoryToken;
  } catch {
    return memoryToken;
  }
}

export function saveStoredSessionToken(token: string | null): void {
  memoryToken = token;
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const guest = getStoredGuest();
  const token = getStoredSessionToken();
  const headers = new Headers(options.headers || {});

  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("X-Guest-Id", guest.guestId);
  headers.set("X-Guest-Name", encodeURIComponent(guest.displayName));
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (isStaticHostMode()) {
    return handleBrowserApiRequest<T>(path, options, headers);
  }

  try {
    const res = await fetch(`${APP_BASE_PATH}${path}`, {
      ...options,
      headers,
      credentials: "include",
    });

    // If deployed to a static host without API routes (e.g. GitHub Pages), switch seamlessly to browser backend
    const contentType = res.headers.get("content-type") || "";
    if (
      (res.status === 404 || res.status === 405) &&
      !contentType.includes("application/json")
    ) {
      runtimeDetectedStaticHost = true;
      return handleBrowserApiRequest<T>(path, options, headers);
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(
        (data && typeof data.error === "string" && data.error) ||
          `Request failed (${res.status})`
      ) as Error & { status?: number; code?: string };
      err.status = res.status;
      err.code = data?.code;
      throw err;
    }

    return data as T;
  } catch (err) {
    if (err instanceof TypeError) {
      runtimeDetectedStaticHost = true;
      return handleBrowserApiRequest<T>(path, options, headers);
    }
    throw err;
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "HM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function downloadRoomIcs(room: RoomSummary): void {
  if (typeof window === "undefined") return;
  const start = room.scheduledFor
    ? new Date(room.scheduledFor)
    : new Date(Date.now() + 15 * 60_000);
  const end = new Date(start.getTime() + room.durationMinutes * 60_000);

  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");

  const joinUrl = getRoomShareUrl(room.code);
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HelaMeet//Real-Time Collaboration//EN",
    "BEGIN:VEVENT",
    `UID:${room.id}@helameet`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${room.title.replace(/\n/g, " ")}`,
    `DESCRIPTION:Join HelaMeet video room: ${joinUrl}`,
    `LOCATION:${joinUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${room.code}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadMeetingBriefMarkdown(params: {
  title: string;
  code: string;
  durationSeconds: number;
  participants: string[];
  sharedNotes: string;
  actionItems: ActionItem[];
  polls: PollItem[];
  chatMessages: ChatMessageItem[];
}): void {
  const mins = Math.max(1, Math.round(params.durationSeconds / 60));
  const lines: string[] = [
    `# ${params.title} — HelaMeet Brief`,
    "",
    `- **Room Code:** \`${params.code}\``,
    `- **Exported At:** ${new Date().toLocaleString()}`,
    `- **Session Duration:** ~${mins} min`,
    `- **Participants:** ${params.participants.join(", ") || "Solo session"}`,
    "",
    "---",
    "",
    "## Shared Meeting Notes",
    "",
    params.sharedNotes.trim() || "_No shared notes recorded._",
    "",
    "## Action Items",
    "",
    ...(params.actionItems.length > 0
      ? params.actionItems.map(
          (item) =>
            `- [${item.completed ? "x" : " "}] **${item.text}** _(Owner: ${
              item.assignee || "Unassigned"
            })_`
        )
      : ["_No action items added._"]),
    "",
    "## Poll Results",
    "",
    ...(params.polls.length > 0
      ? params.polls.flatMap((p) => [
          `### ${p.question} ${p.isClosed ? "(Closed)" : "(Open)"}`,
          ...p.options.map(
            (opt) => `- ${opt.label}: **${opt.voterIds.length} vote(s)**`
          ),
          "",
        ])
      : ["_No polls conducted._"]),
    "",
    "## Room Chat Log",
    "",
    ...(params.chatMessages.length > 0
      ? params.chatMessages.map(
          (m) =>
            `- **[${new Date(m.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}] ${m.senderName}:** ${m.content}`
        )
      : ["_No chat messages._"]),
    "",
  ];

  const blob = new Blob([lines.join("\n")], {
    type: "text/markdown;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${params.code}-brief.md`;
  a.click();
  URL.revokeObjectURL(url);
}
