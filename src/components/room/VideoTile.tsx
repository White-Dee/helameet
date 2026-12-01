"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Crown,
  Hand,
  Mic,
  MicOff,
  MonitorUp,
  PictureInPicture2,
  Pin,
  PinOff,
  Signal,
  UserMinus,
  VolumeX,
  Wifi,
} from "lucide-react";
import { getInitials } from "@/lib/client-identity";
import {
  createStudioAvatarStream,
  CSS_FILTER_MAP,
} from "@/lib/media-studio";
import type { PeerState } from "@/types/helameet";

interface VideoTileProps {
  peer: PeerState;
  stream: MediaStream | null;
  isLocal: boolean;
  isPinned: boolean;
  isHostViewer: boolean;
  handOrder?: number;
  compact?: boolean;
  mirrorVideo?: boolean;
  onTogglePin: (peerId: string) => void;
  onHostMute?: (peerId: string) => void;
  onHostLowerHand?: (peerId: string) => void;
  onHostKick?: (peerId: string) => void;
}

export function VideoTile({
  peer,
  stream,
  isLocal,
  isPinned,
  isHostViewer,
  handOrder,
  compact = false,
  mirrorVideo = false,
  onTogglePin,
  onHostMute,
  onHostLowerHand,
  onHostKick,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [simStream, setSimStream] = useState<MediaStream | null>(null);

  // Give simulated demo teammates a live 24fps studio feed when their video is enabled
  useEffect(() => {
    if (!peer.isSimulated || !peer.videoEnabled || peer.lowBandwidth) {
      return;
    }
    const handle = createStudioAvatarStream({
      displayName: peer.displayName,
      accentColor: peer.avatarColor,
      subtitle: peer.personaTitle || "Remote Collaborator · HD",
    });
    const attachTimer = window.setTimeout(() => {
      setSimStream(handle.stream);
    }, 0);
    return () => {
      window.clearTimeout(attachTimer);
      handle.stop();
      setSimStream(null);
    };
  }, [
    peer.isSimulated,
    peer.videoEnabled,
    peer.lowBandwidth,
    peer.displayName,
    peer.avatarColor,
    peer.personaTitle,
  ]);

  const effectiveStream =
    stream ??
    (peer.isSimulated && peer.videoEnabled && !peer.lowBandwidth
      ? simStream
      : null);
  const hasActiveVideo = Boolean(
    effectiveStream &&
      peer.videoEnabled &&
      !peer.lowBandwidth &&
      effectiveStream.getVideoTracks().length > 0
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (effectiveStream) {
      if (el.srcObject !== effectiveStream) {
        el.srcObject = effectiveStream;
      }
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [effectiveStream, hasActiveVideo]);

  const handlePiP = async () => {
    const el = videoRef.current;
    if (!el || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement === el) {
        await document.exitPictureInPicture();
      } else {
        await el.requestPictureInPicture();
      }
    } catch {
      // Ignore unsupported PiP
    }
  };

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border bg-[#0E1420] transition-all duration-200 ${
        peer.speaking && peer.audioEnabled
          ? "border-emerald-400 ring-2 ring-emerald-400/40 shadow-lg shadow-emerald-500/10"
          : isPinned
            ? "border-teal-500/60"
            : "border-slate-800/90 hover:border-slate-700"
      } ${compact ? "aspect-video min-h-[120px]" : "h-full min-h-[190px] w-full"}`}
    >
      {/* Video Element (kept mounted for remote audio playback too) */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal || peer.isSimulated}
        style={{
          filter: CSS_FILTER_MAP[peer.filterPreset] || "none",
          transform: mirrorVideo ? "scaleX(-1)" : undefined,
        }}
        className={`h-full w-full object-cover transition-opacity duration-200 ${
          hasActiveVideo ? "opacity-100" : "pointer-events-none opacity-0 absolute inset-0"
        }`}
      />

      {/* Calm Studio Avatar Fallback when Camera is Off or Low-Bandwidth Mode */}
      {!hasActiveVideo && (
        <div
          className="flex h-full w-full flex-col items-center justify-center p-4"
          style={{
            background: `radial-gradient(circle at 50% 42%, ${peer.avatarColor}1F 0%, #0D131F 68%)`,
          }}
        >
          <div className="relative">
            {peer.speaking && peer.audioEnabled && (
              <span
                className="absolute -inset-2.5 rounded-full animate-ping opacity-35"
                style={{ backgroundColor: peer.avatarColor }}
              />
            )}
            <div
              className={`relative flex items-center justify-center rounded-full font-bold text-slate-950 shadow-xl ${
                compact ? "h-12 w-12 text-base" : "h-20 w-20 text-2xl"
              }`}
              style={{ backgroundColor: peer.avatarColor }}
            >
              {getInitials(peer.displayName)}
            </div>
          </div>

          {!compact && (
            <div className="mt-3 text-center">
              <p className="text-sm font-semibold text-slate-100">
                {peer.displayName}
                {isLocal ? " (You)" : ""}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {peer.lowBandwidth
                  ? "Audio-Only · Data Saver Active"
                  : peer.personaTitle || "Camera off"}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Top Left Badges: Raised Hand / Screen Share / Pin */}
      <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
        {peer.handRaised && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 shadow-md">
            <Hand className="h-3 w-3" />
            <span>Hand{handOrder ? ` #${handOrder}` : ""}</span>
          </span>
        )}

        {peer.screenSharing && (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-semibold text-emerald-200 backdrop-blur-md">
            <MonitorUp className="h-3 w-3" />
            <span>Presenting</span>
          </span>
        )}

        {isPinned && (
          <span className="inline-flex items-center gap-1 rounded-full border border-teal-400/40 bg-slate-950/75 px-2 py-0.5 text-[10px] font-medium text-teal-300 backdrop-blur-md">
            <Pin className="h-2.5 w-2.5" />
            <span>Pinned</span>
          </span>
        )}
      </div>

      {/* Hover Quick Actions Top Right */}
      <div className="absolute right-3 top-3 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
        <button
          type="button"
          onClick={() => onTogglePin(peer.peerId)}
          title={isPinned ? "Unpin from stage" : "Pin to stage"}
          className="rounded-lg border border-slate-700/80 bg-slate-950/80 p-1.5 text-slate-200 backdrop-blur-md transition hover:border-emerald-500/50 hover:text-emerald-300"
        >
          {isPinned ? (
            <PinOff className="h-3.5 w-3.5" />
          ) : (
            <Pin className="h-3.5 w-3.5" />
          )}
        </button>

        {hasActiveVideo && (
          <button
            type="button"
            onClick={handlePiP}
            title="Picture-in-Picture"
            className="rounded-lg border border-slate-700/80 bg-slate-950/80 p-1.5 text-slate-200 backdrop-blur-md transition hover:border-emerald-500/50 hover:text-emerald-300"
          >
            <PictureInPicture2 className="h-3.5 w-3.5" />
          </button>
        )}

        {isHostViewer && !isLocal && peer.audioEnabled && onHostMute && (
          <button
            type="button"
            onClick={() => onHostMute(peer.peerId)}
            title="Mute participant"
            className="rounded-lg border border-slate-700/80 bg-slate-950/80 p-1.5 text-amber-300 backdrop-blur-md transition hover:border-amber-500/50"
          >
            <VolumeX className="h-3.5 w-3.5" />
          </button>
        )}

        {isHostViewer && !isLocal && peer.handRaised && onHostLowerHand && (
          <button
            type="button"
            onClick={() => onHostLowerHand(peer.peerId)}
            title="Lower hand"
            className="rounded-lg border border-slate-700/80 bg-slate-950/80 p-1.5 text-amber-300 backdrop-blur-md transition hover:border-amber-500/50"
          >
            <Hand className="h-3.5 w-3.5" />
          </button>
        )}

        {isHostViewer && !isLocal && onHostKick && (
          <button
            type="button"
            onClick={() => onHostKick(peer.peerId)}
            title="Remove from room"
            className="rounded-lg border border-slate-700/80 bg-slate-950/80 p-1.5 text-rose-400 backdrop-blur-md transition hover:border-rose-500/60"
          >
            <UserMinus className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Bottom Name & Telemetry Bar */}
      <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex max-w-[80%] items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/75 px-2.5 py-1 text-xs backdrop-blur-md">
          {peer.role === "host" && (
            <Crown
              className="h-3.5 w-3.5 shrink-0 text-amber-400"
              aria-label="Host"
            />
          )}
          <span className="truncate font-medium text-slate-100">
            {peer.displayName}
            {isLocal ? " (You)" : ""}
          </span>
          {peer.isSimulated && (
            <span className="rounded bg-slate-800 px-1 py-0.2 text-[9px] uppercase tracking-wider text-slate-400">
              Demo
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/75 px-2 py-1 backdrop-blur-md">
          {peer.lowBandwidth ? (
            <Wifi
              className="h-3.5 w-3.5 text-amber-400"
              aria-label="Low bandwidth"
            />
          ) : (
            <Signal
              className="h-3.5 w-3.5 text-emerald-400"
              aria-label="Connection healthy"
            />
          )}
          {peer.audioEnabled ? (
            <Mic
              className={`h-3.5 w-3.5 ${
                peer.speaking ? "text-emerald-400" : "text-slate-200"
              }`}
            />
          ) : (
            <MicOff className="h-3.5 w-3.5 text-rose-400" />
          )}
        </div>
      </div>
    </div>
  );
}
