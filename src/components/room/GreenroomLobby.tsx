"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Sparkles,
  Users,
  Video,
  VideoOff,
  Wifi,
} from "lucide-react";
import { getInitials } from "@/lib/client-identity";
import { CSS_FILTER_MAP } from "@/lib/media-studio";
import type { FilterPreset, RoomDetail } from "@/types/helameet";

interface GreenroomLobbyProps {
  room: RoomDetail;
  displayName: string;
  avatarColor: string;
  onChangeDisplayName: (name: string) => void;
  localStream: MediaStream | null;
  audioEnabled: boolean;
  videoEnabled: boolean;
  usingStudioCam: boolean;
  lowBandwidth: boolean;
  filterPreset: FilterPreset;
  micLevel: number;
  mediaHint: string | null;
  passcode: string;
  onChangePasscode: (val: string) => void;
  joinError: string | null;
  joining: boolean;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onToggleStudioCam: () => void;
  onToggleLowBandwidth: () => void;
  onChangeFilter: (preset: FilterPreset) => void;
  onJoinCall: (e: React.FormEvent) => void;
}

const FILTER_OPTIONS: { id: FilterPreset; label: string }[] = [
  { id: "none", label: "Natural" },
  { id: "studio-glow", label: "Studio" },
  { id: "warm", label: "Warm" },
  { id: "cool", label: "Cool" },
  { id: "noir", label: "Mono" },
];

export function GreenroomLobby({
  room,
  displayName,
  avatarColor,
  onChangeDisplayName,
  localStream,
  audioEnabled,
  videoEnabled,
  usingStudioCam,
  lowBandwidth,
  filterPreset,
  micLevel,
  mediaHint,
  passcode,
  onChangePasscode,
  joinError,
  joining,
  onToggleAudio,
  onToggleVideo,
  onToggleStudioCam,
  onToggleLowBandwidth,
  onChangeFilter,
  onJoinCall,
}: GreenroomLobbyProps) {
  const previewRef = useRef<HTMLVideoElement | null>(null);

  const showVideo = Boolean(
    localStream &&
      videoEnabled &&
      !lowBandwidth &&
      localStream.getVideoTracks().length > 0
  );

  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    if (localStream && showVideo) {
      el.srcObject = localStream;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [localStream, showVideo]);

  return (
    <div className="min-h-screen bg-[#090D14] text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-800/80 bg-[#090D14]/90 px-4 py-3.5 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 transition hover:text-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to HelaMeet Workspace</span>
          </Link>

          <span className="rounded-lg border border-slate-800 bg-[#101622] px-2.5 py-1 font-mono text-xs text-emerald-300">
            {room.code}
          </span>
        </div>
      </header>

      {/* Main Split Greenroom */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-8 px-4 py-8 sm:px-8 lg:grid-cols-12">
        {/* Left: Live Media Check */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-800 bg-[#0E1522] shadow-2xl">
            <video
              ref={previewRef}
              autoPlay
              playsInline
              muted
              style={{
                filter: CSS_FILTER_MAP[filterPreset],
                transform: usingStudioCam ? undefined : "scaleX(-1)",
              }}
              className={`h-full w-full object-cover ${
                showVideo ? "opacity-100" : "opacity-0 pointer-events-none absolute inset-0"
              }`}
            />

            {!showVideo && (
              <div
                className="flex h-full w-full flex-col items-center justify-center p-6 text-center"
                style={{
                  background: `radial-gradient(circle at 50% 42%, ${avatarColor}26 0%, #0C121E 70%)`,
                }}
              >
                <div
                  className="flex h-20 w-20 items-center justify-center rounded-full text-2xl font-bold text-slate-950 shadow-xl"
                  style={{ backgroundColor: avatarColor }}
                >
                  {getInitials(displayName || "Guest")}
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-100">
                  {displayName || "Guest"}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-400">
                  {lowBandwidth
                    ? "Low-bandwidth audio-first mode enabled"
                    : mediaHint || "Camera is turned off — ready for audio or Studio Cam"}
                </p>
              </div>
            )}

            {/* Mic Level Pill */}
            <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/75 px-3 py-1.5 backdrop-blur-md">
              {audioEnabled ? (
                <Mic className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <MicOff className="h-3.5 w-3.5 text-rose-400" />
              )}
              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-100"
                  style={{ width: `${audioEnabled ? Math.max(6, micLevel) : 0}%` }}
                />
              </div>
            </div>

            {/* Bottom Floating Preview Controls */}
            <div className="absolute inset-x-0 bottom-4 flex flex-wrap items-center justify-center gap-2.5 px-4">
              <button
                type="button"
                onClick={onToggleAudio}
                className={`flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition backdrop-blur-md ${
                  audioEnabled
                    ? "border border-white/15 bg-slate-900/85 text-slate-100 hover:bg-slate-800"
                    : "bg-rose-500 text-white hover:bg-rose-400"
                }`}
              >
                {audioEnabled ? (
                  <>
                    <Mic className="h-4 w-4 text-emerald-400" />
                    <span>Mic On</span>
                  </>
                ) : (
                  <>
                    <MicOff className="h-4 w-4" />
                    <span>Muted</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onToggleVideo}
                className={`flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition backdrop-blur-md ${
                  videoEnabled && !lowBandwidth
                    ? "border border-white/15 bg-slate-900/85 text-slate-100 hover:bg-slate-800"
                    : "bg-rose-500 text-white hover:bg-rose-400"
                }`}
              >
                {videoEnabled && !lowBandwidth ? (
                  <>
                    <Video className="h-4 w-4 text-emerald-400" />
                    <span>Cam On</span>
                  </>
                ) : (
                  <>
                    <VideoOff className="h-4 w-4" />
                    <span>Cam Off</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onToggleStudioCam}
                title="Stream a crisp 24fps animated studio feed if you don't have a physical camera"
                className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition backdrop-blur-md ${
                  usingStudioCam
                    ? "border-emerald-400/60 bg-emerald-500/25 text-emerald-200"
                    : "border-white/15 bg-slate-900/85 text-slate-200 hover:border-emerald-500/40"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                <span>{usingStudioCam ? "Studio Cam Active" : "Studio Avatar Cam"}</span>
              </button>
            </div>
          </div>

          {/* Filter & Data Saver Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#101622] px-4 py-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="text-[11px] text-slate-400 mr-1">Look:</span>
              {FILTER_OPTIONS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onChangeFilter(f.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    filterPreset === f.id
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleLowBandwidth}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                lowBandwidth
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                  : "border-slate-800 text-slate-400 hover:text-slate-200"
              }`}
            >
              <Wifi className="h-3 w-3" />
              <span>Data Saver</span>
            </button>
          </div>
        </div>

        {/* Right: Room Info & Join Form */}
        <div className="lg:col-span-5">
          <form
            onSubmit={onJoinCall}
            className="rounded-2xl border border-slate-800/90 bg-[#101622] p-6 shadow-2xl space-y-5"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  <Users className="h-3 w-3" />
                  {room.activePeers.length > 0
                    ? `${room.activePeers.length} in room right now`
                    : "Ready to start"}
                </span>

                {room.isLocked && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                    <Lock className="h-3 w-3" />
                    Waiting room active
                  </span>
                )}
              </div>

              <h1 className="text-2xl font-bold text-slate-50 leading-tight">
                {room.title}
              </h1>

              {room.description && (
                <p className="text-xs leading-relaxed text-slate-400">
                  {room.description}
                </p>
              )}

              <p className="text-[11px] text-slate-500">
                Hosted by{" "}
                <span className="text-slate-300 font-medium">
                  {room.hostName}
                </span>
              </p>
            </div>

            {room.activePeers.length > 0 && (
              <div className="rounded-xl border border-slate-800/80 bg-[#0B0F17] p-3">
                <p className="mb-2 text-[11px] font-medium text-slate-400">
                  Currently inside:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {room.activePeers.slice(0, 6).map((p) => (
                    <span
                      key={p.peerId}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-[#121927] px-2.5 py-1 text-xs text-slate-200"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: p.avatarColor }}
                      />
                      {p.displayName}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Your Display Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => onChangeDisplayName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full rounded-xl border border-slate-800 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {room.hasPasscode && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Room Passcode
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" />
                    <input
                      type="password"
                      required
                      value={passcode}
                      onChange={(e) => onChangePasscode(e.target.value)}
                      placeholder="Enter passcode to join"
                      className="w-full rounded-xl border border-slate-800 bg-[#0B0F17] py-2.5 pl-9 pr-3 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {joinError && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {joinError}
              </div>
            )}

            <button
              type="submit"
              disabled={joining || !displayName.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {joining ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <span>
                    {room.isLocked ? "Request to Join Room" : "Join Room Now"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
