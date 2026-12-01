export type ParticipantRole = "host" | "cohost" | "participant";

export type RoomStatus = "scheduled" | "live" | "ended";

export type FilterPreset = "none" | "warm" | "cool" | "noir" | "studio-glow";

export type NetworkQuality = "excellent" | "good" | "fair";

export interface UserPublic {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  personalRoomCode: string;
  bio: string | null;
  createdAt: string;
}

export interface GuestIdentity {
  guestId: string;
  displayName: string;
  avatarColor: string;
}

export interface ActionItem {
  id: string;
  text: string;
  assignee: string;
  completed: boolean;
  createdAt: string;
}

export type WhiteboardTool =
  | "pen"
  | "highlighter"
  | "line"
  | "arrow"
  | "rect"
  | "ellipse"
  | "sticky"
  | "text"
  | "laser"
  | "eraser";

export interface WhiteboardPoint {
  x: number;
  y: number;
}

export interface WhiteboardElement {
  id: string;
  type: Exclude<WhiteboardTool, "laser" | "eraser">;
  points: WhiteboardPoint[];
  color: string;
  strokeWidth: number;
  text?: string;
  authorId: string;
  authorName: string;
  createdAt: string;
}

export interface LaserCursor {
  peerId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  updatedAt: number;
}

export interface RoomSettings {
  allowScreenShare: boolean;
  allowChat: boolean;
  allowPolls: boolean;
  lowBandwidthDefault: boolean;
}

export interface PollOption {
  id: string;
  label: string;
  voterIds: string[];
}

export interface PollItem {
  id: string;
  roomId: string;
  question: string;
  options: PollOption[];
  createdBy: string;
  isClosed: boolean;
  isAnonymous: boolean;
  createdAt: string;
}

export interface QaItem {
  id: string;
  roomId: string;
  question: string;
  authorName: string;
  upvoterIds: string[];
  isAnswered: boolean;
  createdAt: string;
}

export interface ChatMessageItem {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  kind: "message" | "system" | "code";
  content: string;
  isPinned: boolean;
  createdAt: string;
}

export interface PeerState {
  peerId: string;
  identityId: string;
  displayName: string;
  avatarColor: string;
  role: ParticipantRole;
  isSimulated: boolean;
  personaTitle?: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
  handRaised: boolean;
  handRaisedAt: number | null;
  speaking: boolean;
  lowBandwidth: boolean;
  filterPreset: FilterPreset;
  networkQuality: NetworkQuality;
  joinedAt: number;
  lastSeenAt: number;
}

export interface WaitingPeer {
  peerId: string;
  identityId: string;
  displayName: string;
  avatarColor: string;
  requestedAt: number;
}

export interface RoomSummary {
  id: string;
  code: string;
  title: string;
  description: string | null;
  hostName: string;
  status: RoomStatus;
  isLocked: boolean;
  hasPasscode: boolean;
  scheduledFor: string | null;
  durationMinutes: number;
  liveParticipantCount: number;
  actionItemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RoomDetail extends RoomSummary {
  hostUserId: string | null;
  hostGuestId: string | null;
  sharedNotes: string;
  actionItems: ActionItem[];
  whiteboardElements: WhiteboardElement[];
  settings: RoomSettings;
  chatMessages: ChatMessageItem[];
  polls: PollItem[];
  qaQuestions: QaItem[];
  activePeers: PeerState[];
  waitingPeers: WaitingPeer[];
  latestSeq: number;
}

export interface ReactionBurst {
  id: string;
  peerId: string;
  senderName: string;
  emoji: string;
  timestamp: number;
}

export interface CaptionUtterance {
  id: string;
  peerId: string;
  speakerName: string;
  speakerColor: string;
  text: string;
  isFinal: boolean;
  timestamp: number;
}

export type WebRTCSignalPayload =
  | {
      signalType: "offer";
      sdp: RTCSessionDescriptionInit;
    }
  | {
      signalType: "answer";
      sdp: RTCSessionDescriptionInit;
    }
  | {
      signalType: "ice";
      candidate: RTCIceCandidateInit;
    };

export type RealtimeEventPayload =
  | {
      type: "peers:sync";
      peers: PeerState[];
      waitingPeers: WaitingPeer[];
    }
  | {
      type: "webrtc:signal";
      fromPeerId: string;
      toPeerId: string;
      signal: WebRTCSignalPayload;
    }
  | {
      type: "chat:new";
      message: ChatMessageItem;
    }
  | {
      type: "chat:pin";
      messageId: string;
      isPinned: boolean;
    }
  | {
      type: "reaction:burst";
      reaction: ReactionBurst;
    }
  | {
      type: "caption:utterance";
      caption: CaptionUtterance;
    }
  | {
      type: "notes:update";
      sharedNotes: string;
      updatedBy: string;
      updatedAt: string;
    }
  | {
      type: "actions:update";
      actionItems: ActionItem[];
    }
  | {
      type: "poll:update";
      polls: PollItem[];
    }
  | {
      type: "qa:update";
      qaQuestions: QaItem[];
    }
  | {
      type: "whiteboard:op";
      op: "add" | "remove" | "clear" | "replace";
      element?: WhiteboardElement;
      elementId?: string;
      elements?: WhiteboardElement[];
      actorId: string;
    }
  | {
      type: "whiteboard:laser";
      cursor: LaserCursor;
    }
  | {
      type: "room:meta";
      title: string;
      isLocked: boolean;
      status: RoomStatus;
      settings: RoomSettings;
    }
  | {
      type: "moderation:command";
      targetPeerId: string | "all";
      command:
        | "mute-audio"
        | "disable-video"
        | "lower-hand"
        | "kick"
        | "admitted"
        | "rejected"
        | "spotlight"
        | "room-ended";
      byName: string;
    };

export interface SequencedRoomEvent {
  seq: number;
  roomCode: string;
  createdAt: number;
  targetPeerId?: string;
  payload: RealtimeEventPayload;
}
