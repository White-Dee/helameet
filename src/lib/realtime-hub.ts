import crypto from "node:crypto";
import type {
  PeerState,
  RealtimeEventPayload,
  SequencedRoomEvent,
  WaitingPeer,
} from "@/types/helameet";

type EventSubscriber = {
  id: string;
  peerId: string;
  send: (event: SequencedRoomEvent) => void;
};

interface RoomMemoryState {
  roomCode: string;
  seq: number;
  peers: Map<string, PeerState>;
  waitingPeers: Map<string, WaitingPeer>;
  events: SequencedRoomEvent[];
  subscribers: Map<string, EventSubscriber>;
}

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
  {
    name: "Dinesh Jayawardena",
    title: "Mobile Systems",
    color: "#22C55E",
    greeting:
      "Testing low-bandwidth mode from mobile — latency is super responsive.",
  },
];

const MAX_EVENT_BUFFER = 350;
const STALE_PEER_TIMEOUT_MS = 25_000;

class RealtimeRoomHub {
  private rooms = new Map<string, RoomMemoryState>();

  private getOrCreateRoom(roomCode: string): RoomMemoryState {
    const normalized = roomCode.toLowerCase();
    let state = this.rooms.get(normalized);
    if (!state) {
      state = {
        roomCode: normalized,
        seq: 0,
        peers: new Map(),
        waitingPeers: new Map(),
        events: [],
        subscribers: new Map(),
      };
      this.rooms.set(normalized, state);
    }
    return state;
  }

  public pruneStalePeers(roomCode: string): boolean {
    const state = this.rooms.get(roomCode.toLowerCase());
    if (!state) return false;

    const now = Date.now();
    let changed = false;

    for (const [peerId, peer] of state.peers.entries()) {
      if (!peer.isSimulated && now - peer.lastSeenAt > STALE_PEER_TIMEOUT_MS) {
        state.peers.delete(peerId);
        changed = true;
      }
    }

    for (const [peerId, waiting] of state.waitingPeers.entries()) {
      if (now - waiting.requestedAt > 5 * 60_000) {
        state.waitingPeers.delete(peerId);
        changed = true;
      }
    }

    if (changed) {
      this.broadcastPeersSync(roomCode);
    }
    return changed;
  }

  public publish(
    roomCode: string,
    payload: RealtimeEventPayload,
    targetPeerId?: string
  ): SequencedRoomEvent {
    const state = this.getOrCreateRoom(roomCode);
    state.seq += 1;

    const event: SequencedRoomEvent = {
      seq: state.seq,
      roomCode: state.roomCode,
      createdAt: Date.now(),
      targetPeerId,
      payload,
    };

    state.events.push(event);
    if (state.events.length > MAX_EVENT_BUFFER) {
      state.events.splice(0, state.events.length - MAX_EVENT_BUFFER);
    }

    for (const sub of state.subscribers.values()) {
      if (!targetPeerId || sub.peerId === targetPeerId) {
        try {
          sub.send(event);
        } catch {
          state.subscribers.delete(sub.id);
        }
      }
    }

    return event;
  }

  public broadcastPeersSync(roomCode: string): void {
    const state = this.getOrCreateRoom(roomCode);
    this.publish(roomCode, {
      type: "peers:sync",
      peers: this.getActivePeers(roomCode),
      waitingPeers: this.getWaitingPeers(roomCode),
    });
  }

  public getActivePeers(roomCode: string): PeerState[] {
    const state = this.rooms.get(roomCode.toLowerCase());
    if (!state) return [];
    return Array.from(state.peers.values()).sort(
      (a, b) => a.joinedAt - b.joinedAt
    );
  }

  public getWaitingPeers(roomCode: string): WaitingPeer[] {
    const state = this.rooms.get(roomCode.toLowerCase());
    if (!state) return [];
    return Array.from(state.waitingPeers.values()).sort(
      (a, b) => a.requestedAt - b.requestedAt
    );
  }

  public getLiveCount(roomCode: string): number {
    this.pruneStalePeers(roomCode);
    const state = this.rooms.get(roomCode.toLowerCase());
    return state ? state.peers.size : 0;
  }

  public getLatestSeq(roomCode: string): number {
    const state = this.rooms.get(roomCode.toLowerCase());
    return state ? state.seq : 0;
  }

  public upsertPeer(
    roomCode: string,
    peerInput: Omit<PeerState, "joinedAt" | "lastSeenAt"> & {
      joinedAt?: number;
    }
  ): PeerState {
    this.pruneStalePeers(roomCode);
    const state = this.getOrCreateRoom(roomCode);
    const existing = state.peers.get(peerInput.peerId);
    const now = Date.now();

    const updated: PeerState = {
      ...peerInput,
      joinedAt: existing?.joinedAt ?? peerInput.joinedAt ?? now,
      lastSeenAt: now,
    };

    state.waitingPeers.delete(peerInput.peerId);
    state.peers.set(peerInput.peerId, updated);
    this.broadcastPeersSync(roomCode);
    return updated;
  }

  public patchPeer(
    roomCode: string,
    peerId: string,
    patch: Partial<PeerState>
  ): PeerState | null {
    const state = this.rooms.get(roomCode.toLowerCase());
    if (!state) return null;
    const existing = state.peers.get(peerId);
    if (!existing) return null;

    const nextHandRaisedAt =
      patch.handRaised === undefined
        ? existing.handRaisedAt
        : patch.handRaised
          ? existing.handRaisedAt ?? Date.now()
          : null;

    const updated: PeerState = {
      ...existing,
      ...patch,
      handRaisedAt: nextHandRaisedAt,
      lastSeenAt: Date.now(),
    };

    state.peers.set(peerId, updated);
    this.broadcastPeersSync(roomCode);
    return updated;
  }

  public heartbeatPeer(roomCode: string, peerId: string): boolean {
    const state = this.rooms.get(roomCode.toLowerCase());
    if (!state) return false;
    const existing = state.peers.get(peerId);
    if (existing) {
      existing.lastSeenAt = Date.now();
      this.pruneStalePeers(roomCode);
      return true;
    }
    const waiting = state.waitingPeers.get(peerId);
    if (waiting) {
      waiting.requestedAt = Date.now();
      return true;
    }
    return false;
  }

  public removePeer(roomCode: string, peerId: string): boolean {
    const state = this.rooms.get(roomCode.toLowerCase());
    if (!state) return false;
    const deletedActive = state.peers.delete(peerId);
    const deletedWaiting = state.waitingPeers.delete(peerId);
    if (deletedActive || deletedWaiting) {
      this.broadcastPeersSync(roomCode);
      return true;
    }
    return false;
  }

  public enqueueWaitingPeer(
    roomCode: string,
    waiting: WaitingPeer
  ): WaitingPeer {
    const state = this.getOrCreateRoom(roomCode);
    state.waitingPeers.set(waiting.peerId, waiting);
    this.broadcastPeersSync(roomCode);
    return waiting;
  }

  public admitWaitingPeer(roomCode: string, peerId: string): WaitingPeer | null {
    const state = this.rooms.get(roomCode.toLowerCase());
    if (!state) return null;
    const waiting = state.waitingPeers.get(peerId);
    if (!waiting) return null;
    state.waitingPeers.delete(peerId);
    this.publish(
      roomCode,
      {
        type: "moderation:command",
        targetPeerId: peerId,
        command: "admitted",
        byName: "Host",
      },
      peerId
    );
    this.broadcastPeersSync(roomCode);
    return waiting;
  }

  public rejectWaitingPeer(roomCode: string, peerId: string): boolean {
    const state = this.rooms.get(roomCode.toLowerCase());
    if (!state) return false;
    const existed = state.waitingPeers.delete(peerId);
    if (existed) {
      this.publish(
        roomCode,
        {
          type: "moderation:command",
          targetPeerId: peerId,
          command: "rejected",
          byName: "Host",
        },
        peerId
      );
      this.broadcastPeersSync(roomCode);
    }
    return existed;
  }

  public addDemoPeer(roomCode: string): {
    peer: PeerState;
    greeting: string;
  } {
    const state = this.getOrCreateRoom(roomCode);
    const activeNames = new Set(
      Array.from(state.peers.values()).map((p) => p.displayName)
    );
    const available =
      DEMO_PERSONAS.find((p) => !activeNames.has(p.name)) ??
      DEMO_PERSONAS[state.peers.size % DEMO_PERSONAS.length];

    const suffix = activeNames.has(available.name)
      ? ` (${state.peers.size + 1})`
      : "";
    const peerId = `sim_${crypto.randomUUID().slice(0, 8)}`;

    const peer = this.upsertPeer(roomCode, {
      peerId,
      identityId: peerId,
      displayName: `${available.name}${suffix}`,
      avatarColor: available.color,
      role: "participant",
      isSimulated: true,
      personaTitle: available.title,
      audioEnabled: true,
      videoEnabled: true,
      screenSharing: false,
      handRaised: false,
      handRaisedAt: null,
      speaking: false,
      lowBandwidth: false,
      filterPreset: "none",
      networkQuality: "excellent",
    });

    return { peer, greeting: available.greeting };
  }

  public getEventsSince(
    roomCode: string,
    peerId: string,
    sinceSeq: number
  ): {
    events: SequencedRoomEvent[];
    latestSeq: number;
    peers: PeerState[];
    waitingPeers: WaitingPeer[];
  } {
    this.pruneStalePeers(roomCode);
    const state = this.getOrCreateRoom(roomCode);
    const events = state.events.filter(
      (ev) =>
        ev.seq > sinceSeq && (!ev.targetPeerId || ev.targetPeerId === peerId)
    );
    return {
      events,
      latestSeq: state.seq,
      peers: this.getActivePeers(roomCode),
      waitingPeers: this.getWaitingPeers(roomCode),
    };
  }

  public subscribe(
    roomCode: string,
    peerId: string,
    send: (event: SequencedRoomEvent) => void
  ): () => void {
    const state = this.getOrCreateRoom(roomCode);
    const id = crypto.randomUUID();
    state.subscribers.set(id, { id, peerId, send });

    return () => {
      state.subscribers.delete(id);
    };
  }
}

declare global {
  var __helameetRealtimeHub: RealtimeRoomHub | undefined;
}

export function getRealtimeHub(): RealtimeRoomHub {
  if (!globalThis.__helameetRealtimeHub) {
    globalThis.__helameetRealtimeHub = new RealtimeRoomHub();
  }
  return globalThis.__helameetRealtimeHub;
}
