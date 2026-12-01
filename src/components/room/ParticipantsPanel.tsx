"use client";

import React, { useState } from "react";
import {
  Check,
  Crown,
  Hand,
  Lock,
  Mic,
  MicOff,
  Pin,
  Search,
  Sparkles,
  Unlock,
  UserMinus,
  UserPlus,
  Users,
  Video,
  VideoOff,
  VolumeX,
  X,
} from "lucide-react";
import { getInitials } from "@/lib/client-identity";
import type { PeerState, WaitingPeer } from "@/types/helameet";

interface ParticipantsPanelProps {
  peers: PeerState[];
  waitingPeers: WaitingPeer[];
  localPeerId: string;
  pinnedPeerId: string | null;
  isHost: boolean;
  isLocked: boolean;
  onTogglePin: (peerId: string) => void;
  onToggleLockRoom: () => void;
  onMuteAll: () => void;
  onMutePeer: (peerId: string) => void;
  onLowerHand: (peerId: string) => void;
  onKickPeer: (peerId: string) => void;
  onAdmitWaiting: (peerId: string) => void;
  onRejectWaiting: (peerId: string) => void;
  onAddDemoPeer: () => void;
}

export function ParticipantsPanel({
  peers,
  waitingPeers,
  localPeerId,
  pinnedPeerId,
  isHost,
  isLocked,
  onTogglePin,
  onToggleLockRoom,
  onMuteAll,
  onMutePeer,
  onLowerHand,
  onKickPeer,
  onAdmitWaiting,
  onRejectWaiting,
  onAddDemoPeer,
}: ParticipantsPanelProps) {
  const [query, setQuery] = useState("");

  const raisedHands = peers
    .filter((p) => p.handRaised)
    .sort((a, b) => (a.handRaisedAt ?? 0) - (b.handRaisedAt ?? 0));

  const filtered = peers.filter((p) =>
    p.displayName.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
          <Users className="h-3.5 w-3.5 text-emerald-400" />
          <span>People ({peers.length})</span>
        </div>

        <button
          type="button"
          onClick={onAddDemoPeer}
          title="Spawn a realistic simulated teammate to test multi-stream layouts & polls"
          className="flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20"
        >
          <UserPlus className="h-3 w-3" />
          <span>+ Demo Peer</span>
        </button>
      </div>

      {/* Host Moderation Quick Bar */}
      {isHost && (
        <div className="flex items-center gap-2 border-b border-slate-800/70 bg-[#0A0E16] px-4 py-2.5">
          <button
            type="button"
            onClick={onToggleLockRoom}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-medium transition ${
              isLocked
                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                : "border-slate-800 bg-[#111826] text-slate-300 hover:border-slate-700"
            }`}
          >
            {isLocked ? (
              <>
                <Lock className="h-3 w-3" />
                <span>Room Locked</span>
              </>
            ) : (
              <>
                <Unlock className="h-3 w-3" />
                <span>Lock Room</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onMuteAll}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-[#111826] py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
          >
            <VolumeX className="h-3 w-3 text-amber-400" />
            <span>Mute Others</span>
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Waiting Room Knock Queue */}
        {waitingPeers.length > 0 && (
          <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-200">
              <span>Waiting Room ({waitingPeers.length})</span>
            </div>
            {waitingPeers.map((wp) => (
              <div
                key={wp.peerId}
                className="flex items-center justify-between gap-2 rounded-lg bg-[#0D1320] px-2.5 py-2"
              >
                <span className="truncate text-xs font-medium text-slate-200">
                  {wp.displayName}
                </span>
                {isHost && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onAdmitWaiting(wp.peerId)}
                      className="rounded-md bg-emerald-500 p-1 text-slate-950 hover:bg-emerald-400"
                      title="Admit"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRejectWaiting(wp.peerId)}
                      className="rounded-md bg-slate-800 p-1 text-rose-400 hover:bg-slate-700"
                      title="Decline"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Speaker Queue (Raised Hands) */}
        {raisedHands.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-[#121824] p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
              <Hand className="h-3.5 w-3.5" />
              <span>Speaker Queue ({raisedHands.length})</span>
            </div>
            {raisedHands.map((p, idx) => (
              <div
                key={p.peerId}
                className="flex items-center justify-between text-xs text-slate-200"
              >
                <span>
                  #{idx + 1} {p.displayName}
                </span>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => onLowerHand(p.peerId)}
                    className="text-[10px] text-amber-400 hover:underline"
                  >
                    Lower
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Search */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter participants..."
            className="w-full rounded-xl border border-slate-800 bg-[#0A0E16] py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {/* Roster */}
        <div className="space-y-2">
          {filtered.map((peer) => {
            const isMe = peer.peerId === localPeerId;
            const pinned = pinnedPeerId === peer.peerId;
            return (
              <div
                key={peer.peerId}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#0B101A] px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-slate-950"
                    style={{ backgroundColor: peer.avatarColor }}
                  >
                    {getInitials(peer.displayName)}
                  </span>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-medium text-slate-100">
                        {peer.displayName}
                        {isMe ? " (You)" : ""}
                      </span>
                      {peer.role === "host" && (
                        <Crown className="h-3 w-3 shrink-0 text-amber-400" />
                      )}
                      {peer.isSimulated && (
                        <Sparkles className="h-3 w-3 shrink-0 text-emerald-400" />
                      )}
                    </div>
                    <p className="truncate text-[10px] text-slate-500">
                      {peer.personaTitle ||
                        (peer.role === "host" ? "Room Host" : "Collaborator")}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onTogglePin(peer.peerId)}
                    title={pinned ? "Unpin" : "Pin to stage"}
                    className={`rounded p-1 ${
                      pinned
                        ? "text-teal-400"
                        : "text-slate-500 hover:text-slate-200"
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>

                  {peer.audioEnabled ? (
                    <button
                      type="button"
                      disabled={!isHost || isMe}
                      onClick={() => isHost && !isMe && onMutePeer(peer.peerId)}
                      title={isHost && !isMe ? "Mute participant" : "Mic on"}
                      className="rounded p-1 text-emerald-400 disabled:cursor-default"
                    >
                      <Mic className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <span className="p-1 text-rose-400">
                      <MicOff className="h-3.5 w-3.5" />
                    </span>
                  )}

                  {peer.videoEnabled ? (
                    <span className="p-1 text-slate-300">
                      <Video className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    <span className="p-1 text-slate-600">
                      <VideoOff className="h-3.5 w-3.5" />
                    </span>
                  )}

                  {isHost && !isMe && (
                    <button
                      type="button"
                      onClick={() => onKickPeer(peer.peerId)}
                      title="Remove from call"
                      className="rounded p-1 text-slate-500 hover:text-rose-400"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
