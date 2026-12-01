import type { DataConnection, MediaConnection, Peer } from "peerjs";
import type {
  PeerState,
  RealtimeEventPayload,
  SequencedRoomEvent,
} from "@/types/helameet";

type P2PWireMessage =
  | {
      kind: "hello";
      peerState: PeerState;
      peerJsId: string;
    }
  | {
      kind: "roster";
      members: { peerState: PeerState; peerJsId: string }[];
    }
  | {
      kind: "peer-update";
      peerState: PeerState;
      peerJsId: string;
    }
  | {
      kind: "peer-leave";
      peerId: string;
    }
  | {
      kind: "room-event";
      payload: RealtimeEventPayload;
    };

export interface P2PCloudBridgeOptions {
  roomCode: string;
  getLocalPeerState: () => PeerState;
  getLocalStream: () => MediaStream | null;
  onRemotePeersChange: (remotePeers: PeerState[]) => void;
  onRemoteStream: (peerId: string, stream: MediaStream) => void;
  onRemoteEvent: (ev: SequencedRoomEvent) => void;
}

export interface P2PCloudBridgeHandle {
  broadcastEvent: (payload: RealtimeEventPayload) => void;
  broadcastPeerUpdate: (peerState: PeerState) => void;
  refreshStream: (stream: MediaStream | null) => void;
  destroy: () => void;
}

export function startP2PCloudBridge(
  opts: P2PCloudBridgeOptions
): P2PCloudBridgeHandle {
  let destroyed = false;
  let peerInstance: Peer | null = null;
  let isHub = false;
  let seqCounter = 10_000;

  const cleanSlug = opts.roomCode
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
  const hubPeerJsId = `helameet-hub-v2-${cleanSlug || "default"}`;

  // Hub state: peerJsId -> { conn, peerState }
  const hubClients = new Map<
    string,
    { conn: DataConnection; peerState: PeerState }
  >();
  // Client state: connection to hub
  let hubConn: DataConnection | null = null;

  // Known remote peers across the P2P room: peerId -> { peerState, peerJsId }
  const knownRemotes = new Map<
    string,
    { peerState: PeerState; peerJsId: string }
  >();
  const activeMediaCalls = new Map<string, MediaConnection>();

  const emitRemotePeers = () => {
    opts.onRemotePeersChange(
      Array.from(knownRemotes.values()).map((r) => r.peerState)
    );
  };

  const callRemoteIfNeeded = (remotePeerId: string, remotePeerJsId: string) => {
    if (!peerInstance || destroyed) return;
    if (remotePeerJsId === peerInstance.id) return;
    if (activeMediaCalls.has(remotePeerJsId)) return;

    const stream = opts.getLocalStream();
    if (!stream || stream.getTracks().length === 0) return;

    try {
      const call = peerInstance.call(remotePeerJsId, stream, {
        metadata: { peerId: opts.getLocalPeerState().peerId },
      });
      activeMediaCalls.set(remotePeerJsId, call);
      call.on("stream", (remoteStream) => {
        opts.onRemoteStream(remotePeerId, remoteStream);
      });
      call.on("close", () => {
        activeMediaCalls.delete(remotePeerJsId);
      });
      call.on("error", () => {
        activeMediaCalls.delete(remotePeerJsId);
      });
    } catch {
      // Ignore transient call error
    }
  };

  const wireIncomingCalls = (p: Peer) => {
    p.on("call", (call) => {
      const callerPeerId = String(call.metadata?.peerId || "");
      const localStream = opts.getLocalStream();
      try {
        call.answer(localStream ?? undefined);
      } catch {
        return;
      }
      activeMediaCalls.set(call.peer, call);
      call.on("stream", (remoteStream) => {
        if (callerPeerId) {
          opts.onRemoteStream(callerPeerId, remoteStream);
        } else {
          for (const [pid, info] of knownRemotes.entries()) {
            if (info.peerJsId === call.peer) {
              opts.onRemoteStream(pid, remoteStream);
              break;
            }
          }
        }
      });
      call.on("close", () => {
        activeMediaCalls.delete(call.peer);
      });
    });
  };

  const broadcastHubRoster = () => {
    if (!peerInstance || !isHub) return;
    const allMembers = [
      { peerState: opts.getLocalPeerState(), peerJsId: peerInstance.id },
      ...Array.from(hubClients.entries()).map(([pjsId, info]) => ({
        peerState: info.peerState,
        peerJsId: pjsId,
      })),
    ];
    const msg: P2PWireMessage = { kind: "roster", members: allMembers };
    for (const client of hubClients.values()) {
      try {
        if (client.conn.open) client.conn.send(msg);
      } catch {
        // Ignore closed
      }
    }
  };

  const handleIncomingWireMessage = (
    msg: P2PWireMessage,
    fromConn: DataConnection
  ) => {
    if (destroyed || !msg || typeof msg !== "object") return;
    const myPeerId = opts.getLocalPeerState().peerId;

    if (msg.kind === "hello" && isHub) {
      hubClients.set(msg.peerJsId, {
        conn: fromConn,
        peerState: msg.peerState,
      });
      if (msg.peerState.peerId !== myPeerId) {
        knownRemotes.set(msg.peerState.peerId, {
          peerState: msg.peerState,
          peerJsId: msg.peerJsId,
        });
        emitRemotePeers();
        callRemoteIfNeeded(msg.peerState.peerId, msg.peerJsId);
      }
      broadcastHubRoster();
    } else if (msg.kind === "roster") {
      const nextIds = new Set<string>();
      for (const m of msg.members) {
        if (m.peerState.peerId === myPeerId) continue;
        nextIds.add(m.peerState.peerId);
        knownRemotes.set(m.peerState.peerId, m);
        callRemoteIfNeeded(m.peerState.peerId, m.peerJsId);
      }
      for (const existingId of Array.from(knownRemotes.keys())) {
        if (!nextIds.has(existingId)) knownRemotes.delete(existingId);
      }
      emitRemotePeers();
    } else if (msg.kind === "peer-update") {
      if (msg.peerState.peerId !== myPeerId) {
        knownRemotes.set(msg.peerState.peerId, {
          peerState: msg.peerState,
          peerJsId: msg.peerJsId,
        });
        emitRemotePeers();
      }
      if (isHub) {
        const client = hubClients.get(msg.peerJsId);
        if (client) client.peerState = msg.peerState;
        for (const [pjsId, c] of hubClients.entries()) {
          if (pjsId !== msg.peerJsId && c.conn.open) {
            try {
              c.conn.send(msg);
            } catch {
              // Ignore
            }
          }
        }
      }
    } else if (msg.kind === "peer-leave") {
      knownRemotes.delete(msg.peerId);
      emitRemotePeers();
      if (isHub) {
        broadcastHubRoster();
      }
    } else if (msg.kind === "room-event") {
      seqCounter += 1;
      opts.onRemoteEvent({
        seq: seqCounter,
        roomCode: opts.roomCode.toLowerCase(),
        createdAt: Date.now(),
        payload: msg.payload,
      });
      if (isHub) {
        for (const c of hubClients.values()) {
          if (c.conn !== fromConn && c.conn.open) {
            try {
              c.conn.send(msg);
            } catch {
              // Ignore
            }
          }
        }
      }
    }
  };

  const bootAsClient = async (PeerCtor: typeof Peer) => {
    if (destroyed) return;
    isHub = false;
    const clientPeer = new PeerCtor({
      config: {
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:stun1.l.google.com:19302" },
        ],
      },
    });
    peerInstance = clientPeer;
    wireIncomingCalls(clientPeer);

    clientPeer.on("open", (myPeerJsId) => {
      if (destroyed) return;
      const conn = clientPeer.connect(hubPeerJsId, { reliable: true });
      hubConn = conn;

      conn.on("open", () => {
        conn.send({
          kind: "hello",
          peerState: opts.getLocalPeerState(),
          peerJsId: myPeerJsId,
        } satisfies P2PWireMessage);
      });

      conn.on("data", (raw) => {
        handleIncomingWireMessage(raw as P2PWireMessage, conn);
      });

      conn.on("close", () => {
        hubConn = null;
      });
    });

    clientPeer.on("error", () => {
      // Silent fallback to local/BroadcastChannel mode if cloud broker unreachable
    });
  };

  const boot = async () => {
    if (typeof window === "undefined") return;
    try {
      const mod = await import("peerjs");
      if (destroyed) return;
      const PeerCtor = mod.default;

      const candidateHub = new PeerCtor(hubPeerJsId, {
        config: {
          iceServers: [
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:stun1.l.google.com:19302" },
          ],
        },
      });

      candidateHub.on("open", () => {
        if (destroyed) {
          candidateHub.destroy();
          return;
        }
        isHub = true;
        peerInstance = candidateHub;
        wireIncomingCalls(candidateHub);

        candidateHub.on("connection", (conn) => {
          conn.on("data", (raw) => {
            handleIncomingWireMessage(raw as P2PWireMessage, conn);
          });
          conn.on("close", () => {
            for (const [pjsId, info] of hubClients.entries()) {
              if (info.conn === conn) {
                knownRemotes.delete(info.peerState.peerId);
                hubClients.delete(pjsId);
              }
            }
            emitRemotePeers();
            broadcastHubRoster();
          });
        });
      });

      candidateHub.on("error", (err: { type?: string }) => {
        if (err?.type === "unavailable-id") {
          try {
            candidateHub.destroy();
          } catch {
            // Ignore
          }
          void bootAsClient(PeerCtor);
        }
      });
    } catch {
      // PeerJS unavailable
    }
  };

  void boot();

  return {
    broadcastEvent(payload) {
      const msg: P2PWireMessage = { kind: "room-event", payload };
      if (isHub) {
        for (const c of hubClients.values()) {
          if (c.conn.open) {
            try {
              c.conn.send(msg);
            } catch {
              // Ignore
            }
          }
        }
      } else if (hubConn?.open) {
        try {
          hubConn.send(msg);
        } catch {
          // Ignore
        }
      }
    },

    broadcastPeerUpdate(peerState) {
      if (!peerInstance) return;
      const msg: P2PWireMessage = {
        kind: "peer-update",
        peerState,
        peerJsId: peerInstance.id,
      };
      if (isHub) {
        broadcastHubRoster();
      } else if (hubConn?.open) {
        try {
          hubConn.send(msg);
        } catch {
          // Ignore
        }
      }
    },

    refreshStream(stream) {
      if (!stream) return;
      const videoTrack = stream.getVideoTracks()[0] ?? null;
      for (const call of activeMediaCalls.values()) {
        const sender = call.peerConnection
          ?.getSenders()
          .find((s) => s.track?.kind === "video" || !s.track);
        if (sender && videoTrack) {
          sender.replaceTrack(videoTrack).catch(() => {});
        }
      }
      for (const [pid, info] of knownRemotes.entries()) {
        callRemoteIfNeeded(pid, info.peerJsId);
      }
    },

    destroy() {
      destroyed = true;
      const myPeerId = opts.getLocalPeerState().peerId;
      if (hubConn?.open) {
        try {
          hubConn.send({
            kind: "peer-leave",
            peerId: myPeerId,
          } satisfies P2PWireMessage);
        } catch {
          // Ignore
        }
      }
      activeMediaCalls.forEach((c) => c.close());
      activeMediaCalls.clear();
      try {
        peerInstance?.destroy();
      } catch {
        // Ignore
      }
    },
  };
}
