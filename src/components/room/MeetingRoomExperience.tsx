"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Captions,
  Check,
  CircleDot,
  Copy,
  Download,
  FileText,
  Grid,
  Hand,
  Keyboard,
  LayoutPanelLeft,
  Loader2,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PenTool,
  PhoneOff,
  RotateCcw,
  Smile,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import { useIdentity } from "@/context/IdentityContext";
import { subscribeBrowserRoomEvents } from "@/lib/browser-backend";
import {
  apiFetch,
  downloadMeetingBriefMarkdown,
  getRoomShareUrl,
  isStaticHostMode,
} from "@/lib/client-identity";
import {
  startP2PCloudBridge,
  type P2PCloudBridgeHandle,
} from "@/lib/p2p-cloud-bridge";
import {
  attachAudioLevelMeter,
  createDemoPresentationStream,
  createStudioAvatarStream,
  type SyntheticStreamHandle,
} from "@/lib/media-studio";
import type {
  ActionItem,
  CaptionUtterance,
  ChatMessageItem,
  FilterPreset,
  LaserCursor,
  PeerState,
  PollItem,
  QaItem,
  ReactionBurst,
  RoomDetail,
  SequencedRoomEvent,
  WaitingPeer,
  WebRTCSignalPayload,
  WhiteboardElement,
} from "@/types/helameet";
import { GreenroomLobby } from "./GreenroomLobby";
import { VideoTile } from "./VideoTile";
import { CollaborativeWhiteboard } from "./CollaborativeWhiteboard";
import { SharedNotesPanel } from "./SharedNotesPanel";
import { PollsAndQaPanel } from "./PollsAndQaPanel";
import { ChatPanel } from "./ChatPanel";
import { ParticipantsPanel } from "./ParticipantsPanel";

type RoomStage = "loading" | "lobby" | "waiting" | "in-call" | "left";
type LayoutMode = "grid" | "stage" | "whiteboard";
type DrawerTab = "chat" | "notes" | "polls" | "people" | null;

const REACTION_EMOJIS = ["👍", "🔥", "🎉", "👏", "❤️", "💡"];

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export function MeetingRoomExperience({ roomCode }: { roomCode: string }) {
  const { user, effectiveIdentity, updateGuest, openAuthModal } = useIdentity();

  const [localPeerId] = useState<string>(
    () => `peer_${Math.random().toString(36).slice(2, 10)}`
  );

  const [stage, setStage] = useState<RoomStage>("loading");
  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Pre-join & local media state
  const [displayNameOverride, setDisplayNameOverride] = useState<string | null>(
    null
  );
  const displayName = displayNameOverride ?? effectiveIdentity.name;
  const [passcode, setPasscode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const studioCamRef = useRef<SyntheticStreamHandle | null>(null);
  const screenShareHandleRef = useRef<SyntheticStreamHandle | null>(null);
  const screenMediaRef = useRef<MediaStream | null>(null);

  const [mountTimestamp] = useState<number>(() => Date.now());
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [usingStudioCam, setUsingStudioCam] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [handRaisedAt, setHandRaisedAt] = useState<number | null>(null);
  const [lowBandwidth, setLowBandwidth] = useState(false);
  const [filterPreset, setFilterPreset] = useState<FilterPreset>("none");
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [mediaHint, setMediaHint] = useState<string | null>(null);

  // Room real-time state
  const [peers, setPeers] = useState<PeerState[]>([]);
  const [p2pRemotePeers, setP2pRemotePeers] = useState<PeerState[]>([]);
  const p2pBridgeRef = useRef<P2PCloudBridgeHandle | null>(null);
  const [waitingPeers, setWaitingPeers] = useState<WaitingPeer[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [qaQuestions, setQaQuestions] = useState<QaItem[]>([]);
  const [sharedNotes, setSharedNotes] = useState("");
  const [notesLastEditor, setNotesLastEditor] = useState<string | null>(null);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [whiteboardElements, setWhiteboardElements] = useState<
    WhiteboardElement[]
  >([]);
  const [laserCursors, setLaserCursors] = useState<LaserCursor[]>([]);
  const [reactions, setReactions] = useState<ReactionBurst[]>([]);
  const [captions, setCaptions] = useState<CaptionUtterance[]>([]);

  // In-call UI state
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("grid");
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("chat");
  const [unreadChat, setUnreadChat] = useState(0);
  const [pinnedPeerId, setPinnedPeerId] = useState<string | null>(null);
  const [showReactionMenu, setShowReactionMenu] = useState(false);
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [screenFallbackPrompt, setScreenFallbackPrompt] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Call duration & local recording
  const [callSeconds, setCallSeconds] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  // WebRTC PeerConnections & Remote Streams
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const [remoteStreams, setRemoteStreams] = useState<
    Record<string, MediaStream>
  >({});

  const latestSeqRef = useRef<number>(0);
  const drawerTabRef = useRef<DrawerTab>(drawerTab);
  const localPeerSnapshotRef = useRef<PeerState>({
    peerId: localPeerId,
    identityId: effectiveIdentity.id,
    displayName,
    avatarColor: effectiveIdentity.avatarColor,
    role: "participant",
    isSimulated: false,
    audioEnabled,
    videoEnabled,
    screenSharing,
    handRaised,
    handRaisedAt,
    speaking: isSpeaking,
    lowBandwidth,
    filterPreset,
    networkQuality: "excellent",
    joinedAt: mountTimestamp,
    lastSeenAt: mountTimestamp,
  });

  useEffect(() => {
    drawerTabRef.current = drawerTab;
  }, [drawerTab]);

  useEffect(() => {
    const snap: PeerState = {
      peerId: localPeerId,
      identityId: effectiveIdentity.id,
      displayName,
      avatarColor: effectiveIdentity.avatarColor,
      role: "participant",
      isSimulated: false,
      audioEnabled,
      videoEnabled,
      screenSharing,
      handRaised,
      handRaisedAt,
      speaking: isSpeaking,
      lowBandwidth,
      filterPreset,
      networkQuality: "excellent",
      joinedAt: mountTimestamp,
      lastSeenAt: mountTimestamp,
    };
    localPeerSnapshotRef.current = snap;
    p2pBridgeRef.current?.broadcastPeerUpdate(snap);
  }, [
    localPeerId,
    effectiveIdentity.id,
    effectiveIdentity.avatarColor,
    displayName,
    audioEnabled,
    videoEnabled,
    screenSharing,
    handRaised,
    handRaisedAt,
    isSpeaking,
    lowBandwidth,
    filterPreset,
    mountTimestamp,
  ]);

  useEffect(() => {
    p2pBridgeRef.current?.refreshStream(
      screenSharing && screenStream ? screenStream : localStream
    );
  }, [screenSharing, screenStream, localStream]);

  const notifyToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  // 1. Load Room Metadata (auto-initializing ad-hoc room links with ensure=1)
  useEffect(() => {
    let cancelled = false;
    apiFetch<{ room: RoomDetail }>(
      `/api/rooms/${encodeURIComponent(roomCode)}?ensure=1`
    )
      .then(({ room: fetched }) => {
        if (cancelled) return;
        setRoom(fetched);
        setPeers(fetched.activePeers);
        setWaitingPeers(fetched.waitingPeers);
        setChatMessages(fetched.chatMessages);
        setPolls(fetched.polls);
        setQaQuestions(fetched.qaQuestions);
        setSharedNotes(fetched.sharedNotes);
        setActionItems(fetched.actionItems);
        setWhiteboardElements(fetched.whiteboardElements);
        setLowBandwidth(Boolean(fetched.settings?.lowBandwidthDefault));
        latestSeqRef.current = fetched.latestSeq;
        setStage("lobby");
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : "Unable to load room."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [roomCode]);

  // 2. Initialize Hardware Media in Greenroom (with graceful fallback)
  useEffect(() => {
    if (stage !== "lobby") return;
    let mounted = true;

    const acquireMedia = async () => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setVideoEnabled(false);
        setAudioEnabled(false);
        setMediaHint(
          "Browser camera API unavailable here — click 'Studio Avatar Cam' for a live 24fps feed."
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (!mounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        setLocalStream(stream);
        setAudioEnabled(true);
        setVideoEnabled(true);
        setMediaHint(null);
      } catch {
        // Retry audio-only before falling back cleanly
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
          if (!mounted) {
            audioOnly.getTracks().forEach((t) => t.stop());
            return;
          }
          localStreamRef.current = audioOnly;
          setLocalStream(audioOnly);
          setAudioEnabled(true);
          setVideoEnabled(false);
          setMediaHint(
            "No physical camera detected — toggle 'Studio Avatar Cam' for a live video feed."
          );
        } catch {
          if (!mounted) return;
          setAudioEnabled(false);
          setVideoEnabled(false);
          setMediaHint(
            "Mic/Camera permission not granted — join directly or enable 'Studio Avatar Cam'."
          );
        }
      }
    };

    acquireMedia();
    return () => {
      mounted = false;
    };
  }, [stage]);

  // Cleanup all streams & peer connections on unmount
  useEffect(() => {
    const peerConnections = pcsRef.current;
    return () => {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      studioCamRef.current?.stop();
      screenShareHandleRef.current?.stop();
      screenMediaRef.current?.getTracks().forEach((t) => t.stop());
      for (const pc of peerConnections.values()) {
        pc.close();
      }
      peerConnections.clear();
    };
  }, []);

  // 3. Attach WebAudio Mic Level & Speaking Detector
  useEffect(() => {
    if (!localStream || !audioEnabled) {
      return;
    }
    const detach = attachAudioLevelMeter(localStream, (lvl, speaking) => {
      setMicLevel(lvl);
      setIsSpeaking(speaking);
    });
    return () => {
      detach();
      setMicLevel(0);
      setIsSpeaking(false);
    };
  }, [localStream, audioEnabled]);

  // Sync speaking state to room peers when in call
  const prevSpeakingRef = useRef(false);
  useEffect(() => {
    if (stage !== "in-call") return;
    if (prevSpeakingRef.current === isSpeaking) return;
    prevSpeakingRef.current = isSpeaking;

    apiFetch(`/api/rooms/${encodeURIComponent(roomCode)}/events`, {
      method: "POST",
      body: JSON.stringify({
        action: "peer:update",
        peerId: localPeerId,
        speaking: isSpeaking,
      }),
    }).catch(() => {});
  }, [isSpeaking, stage, roomCode, localPeerId]);

  // Replace video tracks across all active RTCPeerConnections
  const replaceOutgoingVideoTrack = useCallback(
    async (newTrack: MediaStreamTrack | null) => {
      for (const pc of pcsRef.current.values()) {
        const sender = pc
          .getSenders()
          .find((s) => s.track?.kind === "video" || !s.track);
        if (sender) {
          await sender.replaceTrack(newTrack).catch(() => {});
        } else if (newTrack && localStreamRef.current) {
          pc.addTrack(newTrack, localStreamRef.current);
        }
      }
    },
    []
  );

  // Send Room Action Helper
  const postRoomEvent = useCallback(
    async <T = Record<string, unknown>>(payload: Record<string, unknown>) => {
      return apiFetch<T>(`/api/rooms/${encodeURIComponent(roomCode)}/events`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    [roomCode]
  );

  // Handle Incoming WebRTC Signal
  const ensurePeerConnection = useCallback(
    (remotePeerId: string): RTCPeerConnection => {
      const existing = pcsRef.current.get(remotePeerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcsRef.current.set(remotePeerId, pc);

      const currentStream =
        screenMediaRef.current ?? localStreamRef.current ?? null;
      if (currentStream) {
        currentStream.getTracks().forEach((track) => {
          pc.addTrack(track, currentStream);
        });
      }

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (remoteStream) {
          setRemoteStreams((prev) => ({
            ...prev,
            [remotePeerId]: remoteStream,
          }));
        }
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          postRoomEvent({
            action: "webrtc:signal",
            fromPeerId: localPeerId,
            toPeerId: remotePeerId,
            signal: {
              signalType: "ice",
              candidate: ev.candidate.toJSON(),
            } satisfies WebRTCSignalPayload,
          }).catch(() => {});
        }
      };

      return pc;
    },
    [localPeerId, postRoomEvent]
  );

  const handleWebRTCSignal = useCallback(
    async (fromPeerId: string, signal: WebRTCSignalPayload) => {
      try {
        const pc = ensurePeerConnection(fromPeerId);

        if (signal.signalType === "offer") {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          const queued = pendingIceRef.current.get(fromPeerId) || [];
          for (const cand of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          pendingIceRef.current.delete(fromPeerId);

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await postRoomEvent({
            action: "webrtc:signal",
            fromPeerId: localPeerId,
            toPeerId: fromPeerId,
            signal: {
              signalType: "answer",
              sdp: pc.localDescription!,
            } satisfies WebRTCSignalPayload,
          });
        } else if (signal.signalType === "answer") {
          if (pc.signalingState === "have-local-offer") {
            await pc.setRemoteDescription(
              new RTCSessionDescription(signal.sdp)
            );
            const queued = pendingIceRef.current.get(fromPeerId) || [];
            for (const cand of queued) {
              await pc
                .addIceCandidate(new RTCIceCandidate(cand))
                .catch(() => {});
            }
            pendingIceRef.current.delete(fromPeerId);
          }
        } else if (signal.signalType === "ice") {
          if (pc.remoteDescription) {
            await pc
              .addIceCandidate(new RTCIceCandidate(signal.candidate))
              .catch(() => {});
          } else {
            const existing = pendingIceRef.current.get(fromPeerId) || [];
            pendingIceRef.current.set(fromPeerId, [
              ...existing,
              signal.candidate,
            ]);
          }
        }
      } catch {
        // Ignore transient WebRTC negotiation glare
      }
    },
    [ensurePeerConnection, localPeerId, postRoomEvent]
  );

  // Process Sequenced Real-Time Events (idempotent via latestSeqRef)
  const applySequencedEvent = useCallback(
    (ev: SequencedRoomEvent) => {
      if (ev.seq <= latestSeqRef.current) return;
      latestSeqRef.current = ev.seq;

      const p = ev.payload;
      switch (p.type) {
        case "peers:sync":
          setPeers(p.peers);
          setWaitingPeers(p.waitingPeers);
          break;

        case "webrtc:signal":
          if (p.toPeerId === localPeerId) {
            handleWebRTCSignal(p.fromPeerId, p.signal);
          }
          break;

        case "chat:new":
          setChatMessages((prev) =>
            prev.some((m) => m.id === p.message.id)
              ? prev
              : [...prev, p.message]
          );
          if (drawerTabRef.current !== "chat") {
            setUnreadChat((c) => c + 1);
          }
          break;

        case "chat:pin":
          setChatMessages((prev) =>
            prev.map((m) =>
              m.id === p.messageId ? { ...m, isPinned: p.isPinned } : m
            )
          );
          break;

        case "reaction:burst":
          setReactions((prev) => [...prev.slice(-18), p.reaction]);
          window.setTimeout(() => {
            setReactions((prev) =>
              prev.filter((r) => r.id !== p.reaction.id)
            );
          }, 3400);
          break;

        case "caption:utterance":
          setCaptions((prev) => {
            const filtered = prev.filter((c) => c.id !== p.caption.id);
            return [...filtered.slice(-4), p.caption];
          });
          break;

        case "notes:update":
          setSharedNotes(p.sharedNotes);
          setNotesLastEditor(p.updatedBy);
          break;

        case "actions:update":
          setActionItems(p.actionItems);
          break;

        case "poll:update":
          setPolls(p.polls);
          break;

        case "qa:update":
          setQaQuestions(p.qaQuestions);
          break;

        case "whiteboard:op":
          if (p.op === "add" && p.element) {
            const added = p.element;
            setWhiteboardElements((prev) =>
              prev.some((el) => el.id === added.id) ? prev : [...prev, added]
            );
          } else if (p.op === "remove" && p.elementId) {
            setWhiteboardElements((prev) =>
              prev.filter((el) => el.id !== p.elementId)
            );
          } else if (p.op === "clear") {
            setWhiteboardElements([]);
          } else if (p.op === "replace" && p.elements) {
            setWhiteboardElements(p.elements);
          }
          break;

        case "whiteboard:laser":
          setLaserCursors((prev) => {
            const others = prev.filter(
              (c) => c.peerId !== p.cursor.peerId
            );
            return [...others, p.cursor];
          });
          break;

        case "room:meta":
          setRoom((prev) =>
            prev
              ? {
                  ...prev,
                  title: p.title,
                  isLocked: p.isLocked,
                  status: p.status,
                  settings: p.settings,
                }
              : prev
          );
          break;

        case "moderation:command":
          if (
            p.targetPeerId === localPeerId ||
            p.targetPeerId === "all"
          ) {
            if (p.command === "mute-audio") {
              localStreamRef.current
                ?.getAudioTracks()
                .forEach((t) => (t.enabled = false));
              setAudioEnabled(false);
              notifyToast(`Muted by ${p.byName}`);
            } else if (p.command === "lower-hand") {
              setHandRaised(false);
            } else if (p.command === "kick" || p.command === "room-ended") {
              setStage("left");
              notifyToast(
                p.command === "room-ended"
                  ? "Session ended by host"
                  : "Removed from room by host"
              );
            } else if (p.command === "admitted") {
              const snap = localPeerSnapshotRef.current;
              postRoomEvent<{
                status: string;
                room?: RoomDetail;
                latestSeq: number;
              }>({
                action: "peer:join",
                peerId: localPeerId,
                displayName: snap.displayName,
                avatarColor: snap.avatarColor,
                guestId: snap.identityId,
                audioEnabled: snap.audioEnabled,
                videoEnabled: snap.videoEnabled,
                lowBandwidth: snap.lowBandwidth,
                filterPreset: snap.filterPreset,
                admittedToken: true,
              }).then((res) => {
                if (res.status === "joined") {
                  if (res.room) setPeers(res.room.activePeers);
                  setStage("in-call");
                  notifyToast("Host admitted you to the room");
                }
              });
            } else if (p.command === "rejected") {
              setStage("lobby");
              setJoinError("The host declined the join request.");
            }
          }
          break;
      }
    },
    [handleWebRTCSignal, localPeerId, notifyToast, postRoomEvent]
  );

  // 4. Subscribe to SSE Stream (Server Mode) OR Browser Bus + PeerJS Cloud P2P (GitHub Pages Mode)
  useEffect(() => {
    if (stage !== "in-call" && stage !== "waiting") return;

    if (isStaticHostMode()) {
      const unsubLocalBus = subscribeBrowserRoomEvents(
        roomCode,
        localPeerId,
        (ev) => {
          applySequencedEvent(ev);
          if (ev.payload.type !== "peers:sync" && ev.payload.type !== "webrtc:signal") {
            p2pBridgeRef.current?.broadcastEvent(ev.payload);
          }
        }
      );

      let bridge: P2PCloudBridgeHandle | null = null;
      if (stage === "in-call") {
        bridge = startP2PCloudBridge({
          roomCode,
          getLocalPeerState: () => localPeerSnapshotRef.current,
          getLocalStream: () =>
            screenMediaRef.current ?? localStreamRef.current,
          onRemotePeersChange: (remotes) => {
            setP2pRemotePeers(remotes);
          },
          onRemoteStream: (remoteId, stream) => {
            setRemoteStreams((prev) => ({ ...prev, [remoteId]: stream }));
          },
          onRemoteEvent: (ev) => {
            applySequencedEvent(ev);
          },
        });
        p2pBridgeRef.current = bridge;
      }

      return () => {
        unsubLocalBus();
        bridge?.destroy();
        p2pBridgeRef.current = null;
        setP2pRemotePeers([]);
      };
    }

    const url = `/api/rooms/${encodeURIComponent(
      roomCode
    )}/stream?peerId=${encodeURIComponent(localPeerId)}&since=${
      latestSeqRef.current
    }`;
    const es = new EventSource(url);

    es.addEventListener("connected", (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as {
          latestSeq: number;
          peers: PeerState[];
          waitingPeers: WaitingPeer[];
        };
        setPeers(data.peers);
        setWaitingPeers(data.waitingPeers);
      } catch {
        // Ignore malformed frame
      }
    });

    es.addEventListener("room", (e) => {
      try {
        const ev = JSON.parse((e as MessageEvent).data) as SequencedRoomEvent;
        applySequencedEvent(ev);
      } catch {
        // Ignore malformed frame
      }
    });

    // Resilient fallback delta poll + heartbeat every 4s
    const deltaInterval = window.setInterval(async () => {
      try {
        const delta = await apiFetch<{
          events: SequencedRoomEvent[];
          latestSeq: number;
          peers: PeerState[];
          waitingPeers: WaitingPeer[];
        }>(
          `/api/rooms/${encodeURIComponent(
            roomCode
          )}/events?peerId=${encodeURIComponent(localPeerId)}&since=${
            latestSeqRef.current
          }`
        );
        for (const ev of delta.events) {
          applySequencedEvent(ev);
        }
        setPeers(delta.peers);
        setWaitingPeers(delta.waitingPeers);
      } catch {
        // Ignore transient network hiccup
      }
    }, 4000);

    const handleBeforeUnload = () => {
      navigator.sendBeacon(
        `/api/rooms/${encodeURIComponent(roomCode)}/events`,
        new Blob(
          [JSON.stringify({ action: "peer:leave", peerId: localPeerId })],
          { type: "application/json" }
        )
      );
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      es.close();
      window.clearInterval(deltaInterval);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [stage, roomCode, localPeerId, applySequencedEvent]);

  // 5. Establish WebRTC Mesh Offers with Real Remote Peers
  useEffect(() => {
    if (stage !== "in-call") return;

    const activeRealRemoteIds = new Set(
      peers
        .filter((p) => !p.isSimulated && p.peerId !== localPeerId)
        .map((p) => p.peerId)
    );

    // Cleanup disconnected peers
    for (const [remoteId, pc] of pcsRef.current.entries()) {
      if (!activeRealRemoteIds.has(remoteId)) {
        pc.close();
        pcsRef.current.delete(remoteId);
        setRemoteStreams((prev) => {
          const copy = { ...prev };
          delete copy[remoteId];
          return copy;
        });
      }
    }

    // Deterministic initiator: lexicographically smaller peerId initiates SDP offer
    for (const remoteId of activeRealRemoteIds) {
      if (!pcsRef.current.has(remoteId) && localPeerId < remoteId) {
        const pc = ensurePeerConnection(remoteId);
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => {
            if (pc.localDescription) {
              return postRoomEvent({
                action: "webrtc:signal",
                fromPeerId: localPeerId,
                toPeerId: remoteId,
                signal: {
                  signalType: "offer",
                  sdp: pc.localDescription,
                } satisfies WebRTCSignalPayload,
              });
            }
          })
          .catch(() => {});
      }
    }
  }, [peers, stage, localPeerId, ensurePeerConnection, postRoomEvent]);

  // 6. Call Timer & Demo Peer Natural Liveliness
  useEffect(() => {
    if (stage !== "in-call") return;
    const t = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [stage]);

  useEffect(() => {
    if (!isRecording) return;
    const t = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [isRecording]);

  // 7. Web Speech API Live Closed Captions (CC)
  useEffect(() => {
    if (!captionsEnabled || stage !== "in-call" || !audioEnabled) return;
    if (typeof window === "undefined") return;

    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        }
      ).webkitSpeechRecognition;

    interface SpeechRecognitionLike {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((ev: {
        resultIndex: number;
        results: ArrayLike<{
          isFinal: boolean;
          0: { transcript: string };
        }>;
      }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    }

    if (!SpeechRecognitionCtor) {
      return;
    }

    let active = true;
    const rec = new SpeechRecognitionCtor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";

    rec.onresult = (event) => {
      const latest = event.results[event.results.length - 1];
      if (!latest) return;
      const text = latest[0]?.transcript?.trim();
      if (!text) return;
      postRoomEvent({
        action: "caption:send",
        id: `${localPeerId}_${event.resultIndex}`,
        peerId: localPeerId,
        speakerName: displayName,
        speakerColor: effectiveIdentity.avatarColor,
        text,
        isFinal: latest.isFinal,
      }).catch(() => {});
    };

    rec.onend = () => {
      if (active) {
        try {
          rec.start();
        } catch {
          // Ignore restart race
        }
      }
    };

    try {
      rec.start();
    } catch {
      // Ignore if already started
    }

    return () => {
      active = false;
      try {
        rec.stop();
      } catch {
        // Ignore
      }
    };
  }, [
    captionsEnabled,
    stage,
    audioEnabled,
    localPeerId,
    displayName,
    effectiveIdentity.avatarColor,
    postRoomEvent,
  ]);

  // Media Control Handlers
  const handleToggleAudio = useCallback(() => {
    const next = !audioEnabled;
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = next;
      });
    }
    setAudioEnabled(next);
    if (stage === "in-call") {
      postRoomEvent({
        action: "peer:update",
        peerId: localPeerId,
        audioEnabled: next,
        speaking: false,
      }).catch(() => {});
    }
  }, [audioEnabled, stage, localPeerId, postRoomEvent]);

  const handleToggleStudioCam = useCallback(async () => {
    if (usingStudioCam) {
      studioCamRef.current?.stop();
      studioCamRef.current = null;
      setUsingStudioCam(false);
      setVideoEnabled(false);
      await replaceOutgoingVideoTrack(null);
      if (stage === "in-call") {
        postRoomEvent({
          action: "peer:update",
          peerId: localPeerId,
          videoEnabled: false,
        }).catch(() => {});
      }
      return;
    }

    const handle = createStudioAvatarStream({
      displayName: displayName || effectiveIdentity.name,
      accentColor: effectiveIdentity.avatarColor,
    });
    studioCamRef.current = handle;

    // Preserve any existing microphone track alongside the Studio Avatar video track
    const combined = new MediaStream([
      ...handle.stream.getVideoTracks(),
      ...(localStreamRef.current?.getAudioTracks() ?? []),
    ]);
    localStreamRef.current = combined;
    setLocalStream(combined);
    setUsingStudioCam(true);
    setVideoEnabled(true);
    setLowBandwidth(false);
    await replaceOutgoingVideoTrack(handle.stream.getVideoTracks()[0] ?? null);

    if (stage === "in-call") {
      postRoomEvent({
        action: "peer:update",
        peerId: localPeerId,
        videoEnabled: true,
        lowBandwidth: false,
      }).catch(() => {});
    }
  }, [
    usingStudioCam,
    displayName,
    effectiveIdentity.name,
    effectiveIdentity.avatarColor,
    replaceOutgoingVideoTrack,
    stage,
    postRoomEvent,
    localPeerId,
  ]);

  const handleToggleVideo = useCallback(async () => {
    const next = !videoEnabled;
    const videoTracks = localStreamRef.current?.getVideoTracks() ?? [];

    if (next && videoTracks.length === 0) {
      // Try hardware camera first; if unavailable, activate Studio Avatar Cam seamlessly
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        const newVideoTrack = camStream.getVideoTracks()[0];
        const combined = new MediaStream([
          newVideoTrack,
          ...(localStreamRef.current?.getAudioTracks() ?? []),
        ]);
        localStreamRef.current = combined;
        setLocalStream(combined);
        setVideoEnabled(true);
        setLowBandwidth(false);
        await replaceOutgoingVideoTrack(newVideoTrack);
      } catch {
        await handleToggleStudioCam();
        return;
      }
    } else {
      videoTracks.forEach((t) => {
        t.enabled = next;
      });
      setVideoEnabled(next);
    }

    if (stage === "in-call") {
      postRoomEvent({
        action: "peer:update",
        peerId: localPeerId,
        videoEnabled: next,
      }).catch(() => {});
    }
  }, [
    videoEnabled,
    replaceOutgoingVideoTrack,
    handleToggleStudioCam,
    stage,
    postRoomEvent,
    localPeerId,
  ]);

  const stopScreenShare = useCallback(async () => {
    screenShareHandleRef.current?.stop();
    screenShareHandleRef.current = null;
    screenMediaRef.current?.getTracks().forEach((t) => t.stop());
    screenMediaRef.current = null;
    setScreenStream(null);
    setScreenSharing(false);

    const camTrack = localStreamRef.current?.getVideoTracks()[0] ?? null;
    await replaceOutgoingVideoTrack(camTrack);

    postRoomEvent({
      action: "peer:update",
      peerId: localPeerId,
      screenSharing: false,
    }).catch(() => {});
  }, [localPeerId, postRoomEvent, replaceOutgoingVideoTrack]);

  const startDemoPresentationShare = useCallback(async () => {
    setScreenFallbackPrompt(false);
    const handle = createDemoPresentationStream(
      room?.title || "HelaMeet Studio",
      displayName
    );
    screenShareHandleRef.current = handle;
    screenMediaRef.current = handle.stream;
    setScreenStream(handle.stream);
    setScreenSharing(true);
    setLayoutMode("stage");

    const screenTrack = handle.stream.getVideoTracks()[0] ?? null;
    await replaceOutgoingVideoTrack(screenTrack);

    postRoomEvent({
      action: "peer:update",
      peerId: localPeerId,
      screenSharing: true,
      videoEnabled: true,
    }).catch(() => {});
    notifyToast("Presenting live architecture deck to the room");
  }, [
    room?.title,
    displayName,
    replaceOutgoingVideoTrack,
    postRoomEvent,
    localPeerId,
    notifyToast,
  ]);

  const handleToggleScreenShare = useCallback(async () => {
    if (screenSharing) {
      await stopScreenShare();
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getDisplayMedia
    ) {
      setScreenFallbackPrompt(true);
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      const track = displayStream.getVideoTracks()[0];
      screenMediaRef.current = displayStream;
      setScreenStream(displayStream);
      setScreenSharing(true);
      setLayoutMode("stage");

      track.onended = () => {
        stopScreenShare();
      };

      await replaceOutgoingVideoTrack(track);
      postRoomEvent({
        action: "peer:update",
        peerId: localPeerId,
        screenSharing: true,
      }).catch(() => {});
    } catch {
      // Offer clean 1-click presentation stream if browser/iframe blocks screen capture
      setScreenFallbackPrompt(true);
    }
  }, [
    screenSharing,
    stopScreenShare,
    replaceOutgoingVideoTrack,
    postRoomEvent,
    localPeerId,
  ]);

  const handleToggleHand = useCallback(() => {
    const next = !handRaised;
    setHandRaised(next);
    setHandRaisedAt(next ? Date.now() : null);
    postRoomEvent({
      action: "peer:update",
      peerId: localPeerId,
      handRaised: next,
    }).catch(() => {});
  }, [handRaised, localPeerId, postRoomEvent]);

  const handleSendReaction = useCallback(
    (emoji: string) => {
      setShowReactionMenu(false);
      postRoomEvent({
        action: "reaction:send",
        peerId: localPeerId,
        senderName: displayName,
        emoji,
      }).catch(() => {});
    },
    [localPeerId, displayName, postRoomEvent]
  );

  // Join Room Handler from Greenroom
  const handleJoinCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;

    if (effectiveIdentity.isGuest) {
      updateGuest({ displayName: displayName.trim() });
    }

    setJoining(true);
    setJoinError(null);

    try {
      const res = await postRoomEvent<{
        status: "joined" | "waiting";
        room?: RoomDetail;
        latestSeq: number;
      }>({
        action: "peer:join",
        peerId: localPeerId,
        displayName: displayName.trim(),
        avatarColor: effectiveIdentity.avatarColor,
        guestId: effectiveIdentity.id,
        passcode: passcode || undefined,
        audioEnabled,
        videoEnabled,
        lowBandwidth,
        filterPreset,
      });

      latestSeqRef.current = res.latestSeq;
      if (res.status === "waiting") {
        setStage("waiting");
      } else {
        if (res.room) {
          setRoom(res.room);
          setPeers(res.room.activePeers);
          setWaitingPeers(res.room.waitingPeers);
          setChatMessages(res.room.chatMessages);
          setPolls(res.room.polls);
          setQaQuestions(res.room.qaQuestions);
        }
        setStage("in-call");
      }
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : "Could not join room."
      );
    } finally {
      setJoining(false);
    }
  };

  const handleLeaveCall = useCallback(async () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    await postRoomEvent({
      action: "peer:leave",
      peerId: localPeerId,
      guestId: effectiveIdentity.id,
    }).catch(() => {});

    for (const pc of pcsRef.current.values()) {
      pc.close();
    }
    pcsRef.current.clear();
    setStage("left");
  }, [effectiveIdentity.id, localPeerId, postRoomEvent]);

  // Local Session Recording (WebM)
  const handleToggleRecording = useCallback(() => {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    const activeSource =
      screenMediaRef.current ??
      localStreamRef.current ??
      createStudioAvatarStream({
        displayName,
        accentColor: effectiveIdentity.avatarColor,
      }).stream;

    try {
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";
      const recorder = new MediaRecorder(activeSource, { mimeType });
      recordedChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, {
          type: "video/webm",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${roomCode}-recording.webm`;
        a.click();
        URL.revokeObjectURL(url);
        notifyToast("Saved local WebM recording");
      };

      recorder.start(1000);
      recorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsRecording(true);
      notifyToast("Local session recording started");
    } catch {
      notifyToast("Recording requires an active studio or camera stream");
    }
  }, [
    isRecording,
    displayName,
    effectiveIdentity.avatarColor,
    roomCode,
    notifyToast,
  ]);

  // Keyboard Shortcuts in Active Call
  useEffect(() => {
    if (stage !== "in-call") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === "m") {
        e.preventDefault();
        handleToggleAudio();
      } else if (key === "v") {
        e.preventDefault();
        handleToggleVideo();
      } else if (key === "h") {
        e.preventDefault();
        handleToggleHand();
      } else if (key === "b") {
        e.preventDefault();
        setLayoutMode((m) => (m === "whiteboard" ? "grid" : "whiteboard"));
      } else if (key === "c") {
        e.preventDefault();
        setDrawerTab((t) => (t === "chat" ? null : "chat"));
        setUnreadChat(0);
      } else if (key === "n") {
        e.preventDefault();
        setDrawerTab((t) => (t === "notes" ? null : "notes"));
      } else if (e.key === "?") {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    stage,
    handleToggleAudio,
    handleToggleVideo,
    handleToggleHand,
  ]);

  const localSelfPeer: PeerState = useMemo(() => {
    const serverCopy = peers.find((p) => p.peerId === localPeerId);
    return (
      serverCopy ?? {
        peerId: localPeerId,
        identityId: effectiveIdentity.id,
        displayName,
        avatarColor: effectiveIdentity.avatarColor,
        role: "host",
        isSimulated: false,
        audioEnabled,
        videoEnabled,
        screenSharing,
        handRaised,
        handRaisedAt,
        speaking: isSpeaking,
        lowBandwidth,
        filterPreset,
        networkQuality: "excellent",
        joinedAt: mountTimestamp,
        lastSeenAt: mountTimestamp,
      }
    );
  }, [
    peers,
    localPeerId,
    effectiveIdentity.id,
    effectiveIdentity.avatarColor,
    displayName,
    audioEnabled,
    videoEnabled,
    screenSharing,
    handRaised,
    handRaisedAt,
    isSpeaking,
    lowBandwidth,
    filterPreset,
    mountTimestamp,
  ]);

  const allCallPeers = useMemo(() => {
    const othersMap = new Map<string, PeerState>();
    for (const p of peers) {
      if (p.peerId !== localPeerId) othersMap.set(p.peerId, p);
    }
    for (const p of p2pRemotePeers) {
      if (p.peerId !== localPeerId) othersMap.set(p.peerId, p);
    }
    return [
      {
        ...localSelfPeer,
        audioEnabled,
        videoEnabled,
        screenSharing,
        handRaised,
        speaking: isSpeaking,
        lowBandwidth,
        filterPreset,
      },
      ...Array.from(othersMap.values()),
    ];
  }, [
    peers,
    p2pRemotePeers,
    localPeerId,
    localSelfPeer,
    audioEnabled,
    videoEnabled,
    screenSharing,
    handRaised,
    isSpeaking,
    lowBandwidth,
    filterPreset,
  ]);

  const isHostViewer = localSelfPeer.role === "host" || localSelfPeer.role === "cohost";

  const handQueueOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    allCallPeers
      .filter((p) => p.handRaised)
      .sort((a, b) => (a.handRaisedAt ?? 0) - (b.handRaisedAt ?? 0))
      .forEach((p, idx) => map.set(p.peerId, idx + 1));
    return map;
  }, [allCallPeers]);

  const spotlightPeer = useMemo(() => {
    if (pinnedPeerId) {
      const found = allCallPeers.find((p) => p.peerId === pinnedPeerId);
      if (found) return found;
    }
    const presenter = allCallPeers.find((p) => p.screenSharing);
    if (presenter) return presenter;
    const speaker = allCallPeers.find((p) => p.speaking && p.audioEnabled);
    return speaker ?? allCallPeers[0];
  }, [allCallPeers, pinnedPeerId]);

  const getStreamForPeer = (peer: PeerState): MediaStream | null => {
    if (peer.peerId === localPeerId) {
      return screenSharing && screenStream ? screenStream : localStream;
    }
    return remoteStreams[peer.peerId] ?? null;
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const handleCopyInvite = async () => {
    const url = getRoomShareUrl(roomCode);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      notifyToast("Room invite link copied to clipboard");
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      notifyToast(`Share code: ${roomCode}`);
    }
  };

  const handleExportBrief = () => {
    downloadMeetingBriefMarkdown({
      title: room?.title || roomCode,
      code: roomCode,
      durationSeconds: callSeconds,
      participants: allCallPeers.map((p) => p.displayName),
      sharedNotes,
      actionItems,
      polls,
      chatMessages,
    });
    notifyToast("Exported Markdown meeting brief");
  };

  // --- STAGE RENDERING ---
  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#090D14] p-6 text-center text-slate-100">
        <p className="text-lg font-semibold text-rose-300">{loadError}</p>
        <Link
          href="/"
          className="mt-4 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950"
        >
          Back to Workspace
        </Link>
      </div>
    );
  }

  if (stage === "loading" || !room) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090D14] text-slate-300">
        <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-emerald-400" />
        <span className="text-sm font-medium">
          Connecting to HelaMeet studio ({roomCode})...
        </span>
      </div>
    );
  }

  if (stage === "lobby") {
    return (
      <GreenroomLobby
        room={room}
        displayName={displayName}
        avatarColor={effectiveIdentity.avatarColor}
        onChangeDisplayName={setDisplayNameOverride}
        localStream={localStream}
        audioEnabled={audioEnabled}
        videoEnabled={videoEnabled}
        usingStudioCam={usingStudioCam}
        lowBandwidth={lowBandwidth}
        filterPreset={filterPreset}
        micLevel={micLevel}
        mediaHint={mediaHint}
        passcode={passcode}
        onChangePasscode={setPasscode}
        joinError={joinError}
        joining={joining}
        onToggleAudio={handleToggleAudio}
        onToggleVideo={handleToggleVideo}
        onToggleStudioCam={handleToggleStudioCam}
        onToggleLowBandwidth={() => setLowBandwidth((v) => !v)}
        onChangeFilter={setFilterPreset}
        onJoinCall={handleJoinCall}
      />
    );
  }

  if (stage === "waiting") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#090D14] p-6 text-center text-slate-100">
        <div className="max-w-md rounded-2xl border border-slate-800 bg-[#101622] p-8 shadow-2xl space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold">Waiting for Host Admission</h2>
          <p className="text-xs leading-relaxed text-slate-400">
            We notified the host of{" "}
            <span className="text-slate-200 font-medium">{room.title}</span>{" "}
            that <span className="text-emerald-300">{displayName}</span> is in
            the waiting room. You will enter automatically once admitted.
          </p>
          <div className="flex items-center justify-center gap-2 pt-2 text-xs text-emerald-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Listening for host response...</span>
          </div>
          <button
            type="button"
            onClick={() => setStage("lobby")}
            className="mt-2 text-xs text-slate-400 hover:text-slate-200 underline"
          >
            Back to greenroom
          </button>
        </div>
      </div>
    );
  }

  if (stage === "left") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#090D14] p-6 text-slate-100">
        <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#101622] p-7 shadow-2xl space-y-6">
          <div className="space-y-1.5 text-center">
            <span className="inline-block rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-0.5 text-[11px] font-medium text-emerald-300">
              Session Wrap-Up
            </span>
            <h1 className="text-2xl font-bold text-slate-50">
              You left {room.title}
            </h1>
            <p className="text-xs text-slate-400">
              Duration {formatTimer(callSeconds)} · {actionItems.length} action
              item{actionItems.length === 1 ? "" : "s"} · {chatMessages.length}{" "}
              chat message{chatMessages.length === 1 ? "" : "s"}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleExportBrief}
              className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <Download className="h-4 w-4" />
              <span>Download Brief (.md)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCallSeconds(0);
                setStage("lobby");
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#0B0F17] py-2.5 text-xs font-semibold text-slate-200 transition hover:border-slate-600"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Rejoin Room</span>
            </button>
          </div>

          {!user && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B0F17] p-3.5">
              <p className="text-xs text-slate-300">
                Create a free account to keep permanent access to your meeting
                notes and personal studio link.
              </p>
              <button
                type="button"
                onClick={() => openAuthModal("register")}
                className="shrink-0 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-white"
              >
                Save Account
              </button>
            </div>
          )}

          <div className="text-center">
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-xl bg-emerald-500 px-6 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Return to HelaMeet Workspace
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Dynamic Grid Columns Calculation
  const tileCount = allCallPeers.length;
  const gridColsClass =
    tileCount <= 1
      ? "grid-cols-1 max-w-4xl mx-auto"
      : tileCount === 2
        ? "grid-cols-1 md:grid-cols-2"
        : tileCount <= 4
          ? "grid-cols-1 sm:grid-cols-2"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#070B11] text-slate-100">
      {/* Top Studio Header */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800/80 bg-[#0B1019] px-3.5 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/"
            title="Return to workspace"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
          >
            <Video className="h-4 w-4" />
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-semibold text-slate-100">
                {room.title}
              </h1>
              {room.isLocked && (
                <Lock
                  className="h-3.5 w-3.5 shrink-0 text-amber-400"
                  aria-label="Room locked"
                />
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="font-mono text-emerald-400">
                {formatTimer(callSeconds)}
              </span>
              <span>·</span>
              <span>
                {allCallPeers.length} participant
                {allCallPeers.length === 1 ? "" : "s"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyInvite}
            className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-[#111826] px-2.5 py-1 font-mono text-[11px] text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300 md:flex"
          >
            {copiedLink ? (
              <Check className="h-3 w-3 text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3 text-slate-400" />
            )}
            <span>{roomCode}</span>
          </button>

          {isRecording && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-rose-300">
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
              REC {formatTimer(recordingSeconds)}
            </span>
          )}
        </div>

        {/* Layout Mode & Quick Demo Teammate Spawner */}
        <div className="flex items-center gap-2">
          <div className="hidden items-center rounded-xl border border-slate-800 bg-[#070B11] p-0.5 sm:flex">
            <button
              type="button"
              onClick={() => setLayoutMode("grid")}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                layoutMode === "grid"
                  ? "bg-slate-800 text-emerald-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("stage")}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                layoutMode === "stage"
                  ? "bg-slate-800 text-emerald-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <LayoutPanelLeft className="h-3.5 w-3.5" />
              <span>Stage</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("whiteboard")}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                layoutMode === "whiteboard"
                  ? "bg-slate-800 text-emerald-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <PenTool className="h-3.5 w-3.5" />
              <span>Board</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              postRoomEvent({ action: "demo:add" }).then(() =>
                notifyToast("Added live demo collaborator to room")
              )
            }
            title="Add a simulated live teammate to test multi-participant layouts & polls"
            className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">+ Demo Peer</span>
          </button>

          {!user && (
            <button
              type="button"
              onClick={() => openAuthModal("login")}
              title="Sign in without leaving the call"
              className="hidden items-center gap-1 rounded-xl border border-slate-800 bg-[#111826] px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-700 md:flex"
            >
              <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Sign In</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowShortcutsModal(true)}
            title="Keyboard shortcuts (?)"
            className="rounded-lg border border-slate-800 bg-[#111826] p-1.5 text-slate-400 hover:text-slate-200"
          >
            <Keyboard className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Center Stage + Collapsible Collaboration Sidebar */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Main Video / Whiteboard Area */}
        <div className="relative flex flex-1 flex-col min-w-0 p-3 sm:p-4">
          {layoutMode === "whiteboard" ? (
            <div className="flex h-full w-full gap-3">
              <div className="flex-1 min-w-0 h-full">
                <CollaborativeWhiteboard
                  elements={whiteboardElements}
                  laserCursors={laserCursors}
                  actorId={effectiveIdentity.id}
                  actorName={displayName}
                  actorColor={effectiveIdentity.avatarColor}
                  onAddElement={(element) => {
                    setWhiteboardElements((prev) => [...prev, element]);
                    postRoomEvent({
                      action: "whiteboard:op",
                      op: "add",
                      element,
                      actorId: effectiveIdentity.id,
                    }).catch(() => {});
                  }}
                  onRemoveElement={(elementId) => {
                    setWhiteboardElements((prev) =>
                      prev.filter((el) => el.id !== elementId)
                    );
                    postRoomEvent({
                      action: "whiteboard:op",
                      op: "remove",
                      elementId,
                      actorId: effectiveIdentity.id,
                    }).catch(() => {});
                  }}
                  onClearBoard={() => {
                    setWhiteboardElements([]);
                    postRoomEvent({
                      action: "whiteboard:op",
                      op: "clear",
                      actorId: effectiveIdentity.id,
                    }).catch(() => {});
                  }}
                  onSendLaser={(x, y) => {
                    const cursor: LaserCursor = {
                      peerId: localPeerId,
                      name: displayName,
                      color: effectiveIdentity.avatarColor,
                      x,
                      y,
                      updatedAt: Date.now(),
                    };
                    postRoomEvent({
                      action: "whiteboard:laser",
                      cursor,
                    }).catch(() => {});
                  }}
                  onClose={() => setLayoutMode("grid")}
                />
              </div>

              {/* Compact Video Strip alongside Whiteboard */}
              <div className="hidden w-56 shrink-0 flex-col gap-2.5 overflow-y-auto md:flex">
                {allCallPeers.map((peer) => (
                  <VideoTile
                    key={peer.peerId}
                    peer={peer}
                    stream={getStreamForPeer(peer)}
                    isLocal={peer.peerId === localPeerId}
                    isPinned={pinnedPeerId === peer.peerId}
                    isHostViewer={isHostViewer}
                    handOrder={handQueueOrderMap.get(peer.peerId)}
                    compact
                    mirrorVideo={
                      peer.peerId === localPeerId &&
                      !usingStudioCam &&
                      !screenSharing
                    }
                    onTogglePin={(id) =>
                      setPinnedPeerId((curr) => (curr === id ? null : id))
                    }
                  />
                ))}
              </div>
            </div>
          ) : layoutMode === "stage" && spotlightPeer ? (
            <div className="flex h-full w-full flex-col gap-3 lg:flex-row">
              <div className="flex-1 min-h-0">
                <VideoTile
                  peer={spotlightPeer}
                  stream={getStreamForPeer(spotlightPeer)}
                  isLocal={spotlightPeer.peerId === localPeerId}
                  isPinned={pinnedPeerId === spotlightPeer.peerId}
                  isHostViewer={isHostViewer}
                  handOrder={handQueueOrderMap.get(spotlightPeer.peerId)}
                  mirrorVideo={
                    spotlightPeer.peerId === localPeerId &&
                    !usingStudioCam &&
                    !screenSharing
                  }
                  onTogglePin={(id) =>
                    setPinnedPeerId((curr) => (curr === id ? null : id))
                  }
                  onHostMute={(id) =>
                    postRoomEvent({
                      action: "host:moderate",
                      command: "mute-audio",
                      targetPeerId: id,
                      byName: displayName,
                    })
                  }
                  onHostLowerHand={(id) =>
                    postRoomEvent({
                      action: "host:moderate",
                      command: "lower-hand",
                      targetPeerId: id,
                      byName: displayName,
                    })
                  }
                  onHostKick={(id) =>
                    postRoomEvent({
                      action: "host:moderate",
                      command: "kick",
                      targetPeerId: id,
                      byName: displayName,
                    })
                  }
                />
              </div>

              {allCallPeers.length > 1 && (
                <div className="flex gap-2.5 overflow-x-auto lg:w-64 lg:flex-col lg:overflow-y-auto">
                  {allCallPeers
                    .filter((p) => p.peerId !== spotlightPeer.peerId)
                    .map((peer) => (
                      <div
                        key={peer.peerId}
                        className="w-48 shrink-0 lg:w-full"
                      >
                        <VideoTile
                          peer={peer}
                          stream={getStreamForPeer(peer)}
                          isLocal={peer.peerId === localPeerId}
                          isPinned={pinnedPeerId === peer.peerId}
                          isHostViewer={isHostViewer}
                          handOrder={handQueueOrderMap.get(peer.peerId)}
                          compact
                          mirrorVideo={
                            peer.peerId === localPeerId &&
                            !usingStudioCam &&
                            !screenSharing
                          }
                          onTogglePin={(id) =>
                            setPinnedPeerId((curr) => (curr === id ? null : id))
                          }
                        />
                      </div>
                    ))}
                </div>
              )}
            </div>
          ) : (
            <div
              className={`grid h-full w-full flex-1 auto-rows-fr gap-3 ${gridColsClass}`}
            >
              {allCallPeers.map((peer) => (
                <VideoTile
                  key={peer.peerId}
                  peer={peer}
                  stream={getStreamForPeer(peer)}
                  isLocal={peer.peerId === localPeerId}
                  isPinned={pinnedPeerId === peer.peerId}
                  isHostViewer={isHostViewer}
                  handOrder={handQueueOrderMap.get(peer.peerId)}
                  mirrorVideo={
                    peer.peerId === localPeerId &&
                    !usingStudioCam &&
                    !screenSharing
                  }
                  onTogglePin={(id) => {
                    setPinnedPeerId((curr) => (curr === id ? null : id));
                    setLayoutMode("stage");
                  }}
                  onHostMute={(id) =>
                    postRoomEvent({
                      action: "host:moderate",
                      command: "mute-audio",
                      targetPeerId: id,
                      byName: displayName,
                    })
                  }
                  onHostLowerHand={(id) =>
                    postRoomEvent({
                      action: "host:moderate",
                      command: "lower-hand",
                      targetPeerId: id,
                      byName: displayName,
                    })
                  }
                  onHostKick={(id) =>
                    postRoomEvent({
                      action: "host:moderate",
                      command: "kick",
                      targetPeerId: id,
                      byName: displayName,
                    })
                  }
                />
              ))}
            </div>
          )}

          {/* Floating Emoji Reactions */}
          <div className="pointer-events-none absolute bottom-6 left-8 z-30 flex items-end gap-3">
            {reactions.map((r) => (
              <div
                key={r.id}
                className="animate-reaction-float flex flex-col items-center"
              >
                <span className="text-3xl drop-shadow-lg">{r.emoji}</span>
                <span className="mt-0.5 rounded-full bg-slate-950/85 px-2 py-0.5 text-[10px] font-medium text-slate-200">
                  {r.senderName}
                </span>
              </div>
            ))}
          </div>

          {/* Live Captions (CC) Subtitle Overlay */}
          {captionsEnabled && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-6">
              <div className="max-w-2xl rounded-xl border border-slate-700/80 bg-slate-950/85 px-4 py-2 text-center backdrop-blur-md">
                {captions.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Live captions active — speak into your microphone to
                    broadcast real-time subtitles...
                  </p>
                ) : (
                  captions.slice(-2).map((c) => (
                    <p key={c.id} className="text-xs text-slate-100">
                      <span
                        className="mr-1.5 font-semibold"
                        style={{ color: c.speakerColor }}
                      >
                        {c.speakerName}:
                      </span>
                      <span>{c.text}</span>
                    </p>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Screen Share Fallback Prompt for Restricted Browser Iframes */}
          {screenFallbackPrompt && (
            <div className="absolute inset-x-0 bottom-5 z-40 mx-auto max-w-md rounded-2xl border border-emerald-500/40 bg-[#101827]/95 p-4 shadow-2xl backdrop-blur-md">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-100">
                    Browser Screen Capture Restricted or Cancelled
                  </p>
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    Embedded browser previews often block OS window capture. You
                    can stream our live Presentation Deck or open the synced
                    Whiteboard for everyone instead!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setScreenFallbackPrompt(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={startDemoPresentationShare}
                  className="flex-1 rounded-xl bg-emerald-500 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Present Live Architecture Deck
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScreenFallbackPrompt(false);
                    setLayoutMode("whiteboard");
                  }}
                  className="rounded-xl border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  Open Whiteboard
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Collaboration Sidebar Drawer */}
        {drawerTab && (
          <aside className="flex h-full w-full shrink-0 flex-col border-l border-slate-800/90 bg-[#0D131F] sm:w-88 lg:w-96 absolute inset-0 z-30 sm:static">
            <div className="flex items-center justify-between border-b border-slate-800/80 bg-[#090E17] px-3 py-2 sm:hidden">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Room Collaboration
              </span>
              <button
                type="button"
                onClick={() => setDrawerTab(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0">
              {drawerTab === "chat" && (
                <ChatPanel
                  messages={chatMessages}
                  currentSenderId={effectiveIdentity.id}
                  isHost={isHostViewer}
                  allowChat={room.settings.allowChat}
                  onSendMessage={async (content, kind) => {
                    await postRoomEvent({
                      action: "chat:send",
                      senderId: effectiveIdentity.id,
                      senderName: displayName,
                      senderColor: effectiveIdentity.avatarColor,
                      content,
                      kind,
                    });
                  }}
                  onTogglePinMessage={async (messageId, isPinned) => {
                    await postRoomEvent({
                      action: "chat:pin",
                      messageId,
                      isPinned,
                    });
                  }}
                />
              )}

              {drawerTab === "notes" && (
                <SharedNotesPanel
                  sharedNotes={sharedNotes}
                  lastEditor={notesLastEditor}
                  actionItems={actionItems}
                  peers={allCallPeers}
                  onSaveNotes={(notes) => {
                    setSharedNotes(notes);
                    postRoomEvent({
                      action: "notes:save",
                      sharedNotes: notes,
                      updatedBy: displayName,
                    }).catch(() => {});
                  }}
                  onSaveActions={(items) => {
                    setActionItems(items);
                    postRoomEvent({
                      action: "actions:save",
                      actionItems: items,
                    }).catch(() => {});
                  }}
                  onExportBrief={handleExportBrief}
                />
              )}

              {drawerTab === "polls" && (
                <PollsAndQaPanel
                  polls={polls}
                  qaQuestions={qaQuestions}
                  voterId={effectiveIdentity.id}
                  isHost={isHostViewer}
                  onCreatePoll={async (question, options) => {
                    const res = await postRoomEvent<{ polls: PollItem[] }>({
                      action: "poll:create",
                      question,
                      options,
                      createdBy: displayName,
                    });
                    setPolls(res.polls);
                  }}
                  onVotePoll={async (pollId, optionId) => {
                    const res = await postRoomEvent<{ polls: PollItem[] }>({
                      action: "poll:vote",
                      pollId,
                      optionId,
                      voterId: effectiveIdentity.id,
                    });
                    setPolls(res.polls);
                  }}
                  onClosePoll={async (pollId) => {
                    const res = await postRoomEvent<{ polls: PollItem[] }>({
                      action: "poll:close",
                      pollId,
                    });
                    setPolls(res.polls);
                  }}
                  onAskQuestion={async (question) => {
                    const res = await postRoomEvent<{ qaQuestions: QaItem[] }>({
                      action: "qa:ask",
                      question,
                      authorName: displayName,
                      voterId: effectiveIdentity.id,
                    });
                    setQaQuestions(res.qaQuestions);
                  }}
                  onUpvoteQuestion={async (qaId) => {
                    const res = await postRoomEvent<{ qaQuestions: QaItem[] }>({
                      action: "qa:upvote",
                      qaId,
                      voterId: effectiveIdentity.id,
                    });
                    setQaQuestions(res.qaQuestions);
                  }}
                  onResolveQuestion={async (qaId, isAnswered) => {
                    const res = await postRoomEvent<{ qaQuestions: QaItem[] }>({
                      action: "qa:resolve",
                      qaId,
                      isAnswered,
                    });
                    setQaQuestions(res.qaQuestions);
                  }}
                />
              )}

              {drawerTab === "people" && (
                <ParticipantsPanel
                  peers={allCallPeers}
                  waitingPeers={waitingPeers}
                  localPeerId={localPeerId}
                  pinnedPeerId={pinnedPeerId}
                  isHost={isHostViewer}
                  isLocked={room.isLocked}
                  onTogglePin={(id) => {
                    setPinnedPeerId((curr) => (curr === id ? null : id));
                    setLayoutMode("stage");
                  }}
                  onToggleLockRoom={async () => {
                    const nextLocked = !room.isLocked;
                    await apiFetch(
                      `/api/rooms/${encodeURIComponent(roomCode)}`,
                      {
                        method: "PATCH",
                        body: JSON.stringify({ isLocked: nextLocked }),
                      }
                    );
                    setRoom((r) => (r ? { ...r, isLocked: nextLocked } : r));
                    notifyToast(
                      nextLocked
                        ? "Room locked — waiting room enabled"
                        : "Room unlocked"
                    );
                  }}
                  onMuteAll={() => {
                    postRoomEvent({
                      action: "host:moderate",
                      command: "mute-audio",
                      targetPeerId: "all",
                      actorPeerId: localPeerId,
                      byName: displayName,
                    });
                    notifyToast("Muted all other participants");
                  }}
                  onMutePeer={(id) =>
                    postRoomEvent({
                      action: "host:moderate",
                      command: "mute-audio",
                      targetPeerId: id,
                      byName: displayName,
                    })
                  }
                  onLowerHand={(id) =>
                    postRoomEvent({
                      action: "host:moderate",
                      command: "lower-hand",
                      targetPeerId: id,
                      byName: displayName,
                    })
                  }
                  onKickPeer={(id) =>
                    postRoomEvent({
                      action: "host:moderate",
                      command: "kick",
                      targetPeerId: id,
                      byName: displayName,
                    })
                  }
                  onAdmitWaiting={(id) =>
                    postRoomEvent({
                      action: "host:moderate",
                      command: "admit-waiting",
                      targetPeerId: id,
                      byName: displayName,
                    })
                  }
                  onRejectWaiting={(id) =>
                    postRoomEvent({
                      action: "host:moderate",
                      command: "reject-waiting",
                      targetPeerId: id,
                      byName: displayName,
                    })
                  }
                  onAddDemoPeer={() =>
                    postRoomEvent({ action: "demo:add" }).then(() =>
                      notifyToast("Added demo teammate")
                    )
                  }
                />
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Studio Control Dock */}
      <footer className="relative z-40 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 bg-[#0B1019] px-3 py-2.5 sm:px-6">
        {/* Left Media Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleToggleAudio}
            title="Toggle Microphone (M)"
            className={`relative flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
              audioEnabled
                ? "border border-slate-700/90 bg-[#141D2D] text-slate-100 hover:bg-slate-800"
                : "bg-rose-500 text-white hover:bg-rose-400"
            }`}
          >
            {audioEnabled ? (
              <Mic
                className={`h-4 w-4 ${
                  isSpeaking ? "text-emerald-400" : "text-slate-200"
                }`}
              />
            ) : (
              <MicOff className="h-4 w-4" />
            )}
            <span className="hidden md:inline">
              {audioEnabled ? "Mic" : "Muted"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleVideo}
            title="Toggle Camera (V)"
            className={`flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
              videoEnabled && !lowBandwidth
                ? "border border-slate-700/90 bg-[#141D2D] text-slate-100 hover:bg-slate-800"
                : "bg-rose-500 text-white hover:bg-rose-400"
            }`}
          >
            {videoEnabled && !lowBandwidth ? (
              <Video className="h-4 w-4 text-slate-200" />
            ) : (
              <VideoOff className="h-4 w-4" />
            )}
            <span className="hidden md:inline">
              {videoEnabled && !lowBandwidth ? "Video" : "Cam Off"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleStudioCam}
            title="Toggle 24fps Virtual Studio Avatar Stream"
            className={`hidden items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition lg:flex ${
              usingStudioCam
                ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                : "border-slate-800 bg-[#111826] text-slate-300 hover:border-slate-700"
            }`}
          >
            <Sparkles className="h-4 w-4 text-emerald-400" />
            <span>Studio Cam</span>
          </button>
        </div>

        {/* Center Collaboration Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleToggleScreenShare}
            title="Share Screen or Presentation"
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
              screenSharing
                ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-200"
                : "border-slate-800 bg-[#141D2D] text-slate-200 hover:border-slate-700"
            }`}
          >
            {screenSharing ? (
              <MonitorOff className="h-4 w-4 text-emerald-400" />
            ) : (
              <MonitorUp className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">
              {screenSharing ? "Stop Share" : "Present"}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setLayoutMode((m) => (m === "whiteboard" ? "grid" : "whiteboard"))
            }
            title="Collaborative Whiteboard (B)"
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
              layoutMode === "whiteboard"
                ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-200"
                : "border-slate-800 bg-[#141D2D] text-slate-200 hover:border-slate-700"
            }`}
          >
            <PenTool className="h-4 w-4" />
            <span className="hidden sm:inline">Whiteboard</span>
          </button>

          <button
            type="button"
            onClick={handleToggleHand}
            title="Raise or Lower Hand (H)"
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
              handRaised
                ? "border-amber-500/60 bg-amber-500/20 text-amber-300"
                : "border-slate-800 bg-[#141D2D] text-slate-200 hover:border-slate-700"
            }`}
          >
            <Hand className="h-4 w-4" />
            <span className="hidden lg:inline">
              {handRaised ? "Lower Hand" : "Hand"}
            </span>
          </button>

          {/* Reactions Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowReactionMenu((v) => !v)}
              title="Send Live Reaction"
              className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#141D2D] px-3 py-2.5 text-xs font-medium text-slate-200 transition hover:border-slate-700"
            >
              <Smile className="h-4 w-4" />
            </button>

            {showReactionMenu && (
              <div className="absolute bottom-13 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl border border-slate-700 bg-[#121927] px-3 py-2 shadow-2xl">
                {REACTION_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => handleSendReaction(em)}
                    className="rounded-xl p-1.5 text-xl transition hover:scale-125 hover:bg-slate-800"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCaptionsEnabled((v) => !v)}
            title="Live Captions (CC)"
            className={`hidden items-center gap-1 rounded-xl border px-3 py-2.5 text-xs font-medium transition md:flex ${
              captionsEnabled
                ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                : "border-slate-800 bg-[#141D2D] text-slate-300 hover:border-slate-700"
            }`}
          >
            <Captions className="h-4 w-4" />
            <span>CC</span>
          </button>

          <button
            type="button"
            onClick={handleToggleRecording}
            title="Record Local WebM Clip"
            className={`hidden items-center gap-1 rounded-xl border px-3 py-2.5 text-xs font-medium transition xl:flex ${
              isRecording
                ? "border-rose-500/60 bg-rose-500/20 text-rose-300"
                : "border-slate-800 bg-[#141D2D] text-slate-300 hover:border-slate-700"
            }`}
          >
            <CircleDot
              className={`h-4 w-4 ${isRecording ? "text-rose-400 animate-pulse" : ""}`}
            />
            <span>{isRecording ? "Stop Rec" : "Record"}</span>
          </button>
        </div>

        {/* Right Collaboration Drawers & Leave */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              setDrawerTab((t) => (t === "chat" ? null : "chat"));
              setUnreadChat(0);
            }}
            title="Room Chat (C)"
            className={`relative flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
              drawerTab === "chat"
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                : "border-slate-800 bg-[#141D2D] text-slate-300 hover:border-slate-700"
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span className="hidden xl:inline">Chat</span>
            {unreadChat > 0 && drawerTab !== "chat" && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-slate-950">
                {unreadChat}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setDrawerTab((t) => (t === "notes" ? null : "notes"))
            }
            title="Shared Notes & Action Items (N)"
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
              drawerTab === "notes"
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                : "border-slate-800 bg-[#141D2D] text-slate-300 hover:border-slate-700"
            }`}
          >
            <FileText className="h-4 w-4" />
            <span className="hidden xl:inline">Notes</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setDrawerTab((t) => (t === "polls" ? null : "polls"))
            }
            title="Polls & Audience Q&A"
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
              drawerTab === "polls"
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                : "border-slate-800 bg-[#141D2D] text-slate-300 hover:border-slate-700"
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span className="hidden xl:inline">Polls</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setDrawerTab((t) => (t === "people" ? null : "people"))
            }
            title="Participants & Host Controls"
            className={`relative flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
              drawerTab === "people"
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                : "border-slate-800 bg-[#141D2D] text-slate-300 hover:border-slate-700"
            }`}
          >
            <Users className="h-4 w-4" />
            <span className="font-mono text-[11px]">{allCallPeers.length}</span>
            {waitingPeers.length > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-slate-950">
                {waitingPeers.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleLeaveCall}
            title="Leave Call"
            className="flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-rose-500/20 transition hover:bg-rose-400"
          >
            <PhoneOff className="h-4 w-4" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </footer>

      {/* Keyboard Shortcuts Modal */}
      {showShortcutsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setShowShortcutsModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-800 bg-[#111826] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">
                Room Keyboard Shortcuts
              </h3>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ["M", "Mute / Unmute microphone"],
                ["V", "Turn camera on / off"],
                ["H", "Raise or lower hand"],
                ["B", "Toggle Collaborative Whiteboard"],
                ["C", "Toggle Room Chat"],
                ["N", "Toggle Shared Meeting Notes"],
                ["?", "Show shortcut cheat sheet"],
              ].map(([k, desc]) => (
                <div
                  key={k}
                  className="flex items-center justify-between rounded-lg bg-[#0A0E16] px-3 py-2"
                >
                  <span className="text-slate-300">{desc}</span>
                  <kbd className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Room Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-emerald-500/35 bg-[#111927]/95 px-4 py-2 text-xs font-medium text-emerald-200 shadow-2xl backdrop-blur-md">
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
