"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Copy,
  Download,
  Edit3,
  FileText,
  Globe,
  Hash,
  Layers,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  PenTool,
  Plus,
  Radio,
  Settings2,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Video,
} from "lucide-react";
import { useIdentity } from "@/context/IdentityContext";
import {
  apiFetch,
  downloadRoomIcs,
  extractRoomCodeFromInput,
  getInitials,
  getRoomRouteHref,
  getRoomShareUrl,
} from "@/lib/client-identity";
import type { RoomSummary } from "@/types/helameet";

const GUEST_COLORS = [
  "#10B981",
  "#14B8A6",
  "#0EA5E9",
  "#F59E0B",
  "#22C55E",
  "#F97316",
];

export function WorkspaceHome() {
  const router = useRouter();
  const {
    user,
    guest,
    effectiveIdentity,
    updateGuest,
    logout,
    openAuthModal,
  } = useIdentity();

  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [recentRooms, setRecentRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [activeTab, setActiveTab] = useState<"all" | "recent" | "schedule">(
    "all"
  );

  // Instant creation & join state
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [creatingInstant, setCreatingInstant] = useState(false);
  const [showCustomInstant, setShowCustomInstant] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customSlug, setCustomSlug] = useState("");
  const [customPasscode, setCustomPasscode] = useState("");
  const [customLocked, setCustomLocked] = useState(false);
  const [lowBandwidthDefault, setLowBandwidthDefault] = useState(false);

  // Schedule form state
  const [schedTitle, setSchedTitle] = useState("");
  const [schedDesc, setSchedDesc] = useState("");
  const [schedDateTime, setSchedDateTime] = useState(() => {
    const d = new Date(Date.now() + 60 * 60_000);
    d.setMinutes(0, 0, 0);
    const offset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - offset).toISOString().slice(0, 16);
  });
  const [schedDuration, setSchedDuration] = useState(45);
  const [schedAgenda, setSchedAgenda] = useState("");
  const [scheduling, setScheduling] = useState(false);

  // Guest inline editor popover
  const [editingGuest, setEditingGuest] = useState(false);
  const [guestNameDraft, setGuestNameDraft] = useState(guest.displayName);

  // UI feedback
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [clockLabel, setClockLabel] = useState("");

  useEffect(() => {
    const computeClock = () => {
      const now = new Date();
      return (
        now.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }) +
        " · " +
        now.toLocaleDateString([], {
          weekday: "short",
          month: "short",
          day: "numeric",
        })
      );
    };
    const initial = window.setTimeout(() => setClockLabel(computeClock()), 0);
    const timer = window.setInterval(() => setClockLabel(computeClock()), 15_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const loadRooms = useCallback(async () => {
    try {
      const data = await apiFetch<{
        rooms: RoomSummary[];
        recentRooms: RoomSummary[];
      }>(`/api/rooms?guestId=${encodeURIComponent(guest.guestId)}`);
      setRooms(data.rooms);
      setRecentRooms(data.recentRooms);
    } catch {
      // Silent retry on next poll
    } finally {
      setLoadingRooms(false);
    }
  }, [guest.guestId]);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      void loadRooms();
    }, 0);
    const poll = window.setInterval(() => {
      void loadRooms();
    }, 12_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(poll);
    };
  }, [loadRooms]);

  const handleStartInstant = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setCreatingInstant(true);
    try {
      const title =
        customTitle.trim() ||
        `${effectiveIdentity.name}'s Collaboration Room`;
      const res = await apiFetch<{ room: RoomSummary }>("/api/rooms", {
        method: "POST",
        body: JSON.stringify({
          title,
          customCode: customSlug.trim() || undefined,
          hostName: effectiveIdentity.name,
          guestId: guest.guestId,
          isLocked: customLocked,
          passcode: customPasscode.trim() || undefined,
          lowBandwidthDefault,
        }),
      });
      router.push(getRoomRouteHref(res.room.code));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not create instant room."
      );
      setCreatingInstant(false);
    }
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = extractRoomCodeFromInput(joinCodeInput);
    if (!cleaned) {
      showToast("Enter a valid room code or invite link.");
      return;
    }
    router.push(getRoomRouteHref(cleaned));
  };

  const handleScheduleRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedTitle.trim()) return;
    setScheduling(true);
    try {
      const isoDate = schedDateTime
        ? new Date(schedDateTime).toISOString()
        : null;
      const res = await apiFetch<{ room: RoomSummary }>("/api/rooms", {
        method: "POST",
        body: JSON.stringify({
          title: schedTitle.trim(),
          description: schedDesc.trim() || undefined,
          hostName: effectiveIdentity.name,
          guestId: guest.guestId,
          scheduledFor: isoDate,
          durationMinutes: schedDuration,
          initialAgenda: schedAgenda.trim() || undefined,
        }),
      });
      setSchedTitle("");
      setSchedDesc("");
      setSchedAgenda("");
      setActiveTab("all");
      await loadRooms();
      showToast(`Scheduled "${res.room.title}" (${res.room.code})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to schedule.");
    } finally {
      setScheduling(false);
    }
  };

  const handleCopyInvite = async (code: string) => {
    const url = getRoomShareUrl(code);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      showToast(`Invite link copied: ${code}`);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      showToast(`Room code: ${code}`);
    }
  };

  const displayedRooms = activeTab === "recent" ? recentRooms : rooms;

  return (
    <div className="min-h-screen bg-[#090D14] text-slate-100 flex flex-col">
      {/* Ambient top glow */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-72 opacity-40"
        style={{
          background:
            "radial-gradient(65% 100% at 50% 0%, rgba(16, 185, 129, 0.16) 0%, rgba(20, 184, 166, 0.05) 48%, transparent 100%)",
        }}
      />

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090D14]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 shadow-sm">
              <Video className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-50">
                  HelaMeet
                </span>
                <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                  Studio
                </span>
              </div>
              <p className="hidden text-[11px] text-slate-400 sm:block">
                Low-latency WebRTC rooms & live team collaboration
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {clockLabel && (
              <div className="hidden items-center gap-1.5 rounded-lg border border-slate-800/90 bg-[#101622] px-3 py-1.5 text-xs text-slate-300 md:flex">
                <Globe className="h-3.5 w-3.5 text-emerald-400" />
                <span>{clockLabel}</span>
              </div>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  href={getRoomRouteHref(user.personalRoomCode)}
                  className="hidden items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20 sm:flex"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  My Studio ({user.personalRoomCode})
                </Link>
                <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#101622] px-2.5 py-1.5">
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-slate-950"
                    style={{ backgroundColor: user.avatarColor }}
                  >
                    {getInitials(user.name)}
                  </span>
                  <span className="max-w-[120px] truncate text-xs font-medium text-slate-200">
                    {user.name}
                  </span>
                  <button
                    type="button"
                    onClick={logout}
                    title="Sign out"
                    className="ml-1 rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-rose-300"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setGuestNameDraft(guest.displayName);
                    setEditingGuest((v) => !v);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#101622] px-2.5 py-1.5 text-xs text-slate-200 transition hover:border-slate-700"
                  title="Edit instant guest identity"
                >
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-slate-950"
                    style={{ backgroundColor: guest.avatarColor }}
                  >
                    {getInitials(guest.displayName)}
                  </span>
                  <span className="max-w-[110px] truncate font-medium">
                    {guest.displayName}
                  </span>
                  <Edit3 className="h-3 w-3 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => openAuthModal("login")}
                  className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-white"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Sign In</span>
                </button>

                {editingGuest && (
                  <div className="absolute right-0 top-11 z-40 w-72 rounded-2xl border border-slate-700/90 bg-[#121927] p-4 shadow-2xl">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-200">
                        Instant Guest Profile
                      </span>
                      <span className="text-[10px] text-emerald-400">
                        No login required
                      </span>
                    </div>
                    <input
                      type="text"
                      value={guestNameDraft}
                      onChange={(e) => setGuestNameDraft(e.target.value)}
                      placeholder="Your display name"
                      className="mb-3 w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <div className="mb-3 flex items-center gap-2">
                      {GUEST_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => updateGuest({ avatarColor: c })}
                          className={`h-5 w-5 rounded-full transition ${
                            guest.avatarColor === c
                              ? "ring-2 ring-white ring-offset-2 ring-offset-[#121927]"
                              : "opacity-75 hover:opacity-100"
                          }`}
                          style={{ backgroundColor: c }}
                          aria-label={`Select color ${c}`}
                        />
                      ))}
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingGuest(false)}
                        className="rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateGuest({ displayName: guestNameDraft });
                          setEditingGuest(false);
                          showToast("Guest profile updated");
                        }}
                        className="rounded-lg bg-emerald-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Two-Column Command Deck */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-10">
        {/* Left Column: Launch & Join */}
        <section className="lg:col-span-5 flex flex-col justify-between space-y-6">
          <div className="space-y-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                WebRTC Mesh · Live Whiteboard · Shared Markdown Briefs
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl leading-[1.15]">
                Real-time video rooms built for{" "}
                <span className="text-emerald-400">active collaboration.</span>
              </h1>
              <p className="text-sm leading-relaxed text-slate-400">
                Spin up an instant room as{" "}
                <span className="font-medium text-slate-200">
                  {effectiveIdentity.name}
                </span>{" "}
                with zero setup, sketch together on a synced canvas, run live
                polls, and export clean Markdown meeting briefs.
              </p>
            </div>

            {/* Instant Room Launcher Card */}
            <div className="rounded-2xl border border-slate-800/90 bg-[#101622] p-5 shadow-xl">
              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  disabled={creatingInstant}
                  onClick={() => handleStartInstant()}
                  className="flex flex-1 items-center justify-center gap-2.5 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/15 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  {creatingInstant ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Video className="h-4 w-4" />
                  )}
                  <span>New Instant Meeting</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCustomInstant((v) => !v)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-3 text-xs font-medium transition ${
                    showCustomInstant
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                      : "border-slate-800 bg-[#0B0F17] text-slate-300 hover:border-slate-700"
                  }`}
                >
                  <Settings2 className="h-4 w-4" />
                  <span>Options</span>
                </button>
              </div>

              {showCustomInstant && (
                <form
                  onSubmit={handleStartInstant}
                  className="mt-4 space-y-3 border-t border-slate-800/80 pt-4"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-400">
                        Room Title
                      </label>
                      <input
                        type="text"
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        placeholder="e.g. Architecture Review"
                        className="w-full rounded-lg border border-slate-800 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-400">
                        Custom Slug (optional)
                      </label>
                      <input
                        type="text"
                        value={customSlug}
                        onChange={(e) => setCustomSlug(e.target.value)}
                        placeholder="hela-sprint-42"
                        className="w-full rounded-lg border border-slate-800 bg-[#0B0F17] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-400">
                        Passcode (optional)
                      </label>
                      <input
                        type="text"
                        value={customPasscode}
                        onChange={(e) => setCustomPasscode(e.target.value)}
                        placeholder="Leave blank for open link"
                        className="w-full rounded-lg border border-slate-800 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col justify-end gap-2">
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                        <input
                          type="checkbox"
                          checked={customLocked}
                          onChange={(e) => setCustomLocked(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-slate-700 accent-emerald-500"
                        />
                        <span>Enable Host Waiting Room</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                        <input
                          type="checkbox"
                          checked={lowBandwidthDefault}
                          onChange={(e) =>
                            setLowBandwidthDefault(e.target.checked)
                          }
                          className="h-3.5 w-3.5 rounded border-slate-700 accent-emerald-500"
                        />
                        <span>Low-bandwidth audio-first mode</span>
                      </label>
                    </div>
                  </div>
                </form>
              )}

              {/* Join Existing Room by Code / Link */}
              <form
                onSubmit={handleJoinByCode}
                className="mt-4 flex items-center gap-2 border-t border-slate-800/80 pt-4"
              >
                <div className="relative flex-1">
                  <Hash className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    placeholder="Enter code (hela-design-sync) or paste link"
                    className="w-full rounded-xl border border-slate-800 bg-[#0B0F17] py-2.5 pl-9 pr-3 font-mono text-xs text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!joinCodeInput.trim()}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2.5 text-xs font-semibold text-slate-100 transition hover:border-emerald-500/50 hover:bg-slate-800 disabled:opacity-40"
                >
                  <span>Join</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>

            {/* Built-in Collaboration Capabilities Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-800/70 bg-[#101622]/70 p-3.5">
                <div className="mb-1.5 flex items-center gap-2 text-emerald-400">
                  <PenTool className="h-4 w-4" />
                  <span className="text-xs font-semibold text-slate-200">
                    Synced Whiteboard
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Multi-user canvas with sticky notes, diagrams, laser pointers,
                  and PNG export.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800/70 bg-[#101622]/70 p-3.5">
                <div className="mb-1.5 flex items-center gap-2 text-teal-400">
                  <FileText className="h-4 w-4" />
                  <span className="text-xs font-semibold text-slate-200">
                    Live Notes & Tasks
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Co-edit agenda markdown, assign action items, and export a
                  complete brief.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800/70 bg-[#101622]/70 p-3.5">
                <div className="mb-1.5 flex items-center gap-2 text-sky-400">
                  <Layers className="h-4 w-4" />
                  <span className="text-xs font-semibold text-slate-200">
                    Live Polls & Q&A
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Instant room voting bars and crowd-upvoted Q&A queues for
                  townhalls.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800/70 bg-[#101622]/70 p-3.5">
                <div className="mb-1.5 flex items-center gap-2 text-amber-400">
                  <ShieldCheck className="h-4 w-4" />
                  <span className="text-xs font-semibold text-slate-200">
                    Host Controls & CC
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Waiting room lock, mute-all, live speech captions, and local
                  WebM recording.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Live Rooms, Schedule & History */}
        <section className="lg:col-span-7 flex flex-col rounded-2xl border border-slate-800/90 bg-[#101622] shadow-2xl overflow-hidden">
          {/* Card Header & Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#0D131E] px-5 py-4">
            <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#090D14] p-1">
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === "all"
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Radio className="h-3.5 w-3.5" />
                <span>Workspace Rooms</span>
                <span className="rounded-full bg-slate-800 px-1.5 py-0.2 text-[10px] text-slate-300">
                  {rooms.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("recent")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === "recent"
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>My History</span>
                {recentRooms.length > 0 && (
                  <span className="rounded-full bg-slate-800 px-1.5 py-0.2 text-[10px] text-slate-300">
                    {recentRooms.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("schedule")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === "schedule"
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Schedule</span>
              </button>
            </div>

            {!user && (
              <button
                type="button"
                onClick={() => openAuthModal("register")}
                className="text-xs text-emerald-400 hover:text-emerald-300 underline-offset-4 hover:underline"
              >
                Create account to sync across devices →
              </button>
            )}
          </div>

          {/* Tab Body */}
          <div className="flex-1 p-5">
            {activeTab === "schedule" ? (
              <form onSubmit={handleScheduleRoom} className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-100">
                    Schedule a Collaborative Session
                  </h2>
                  <p className="text-xs text-slate-400">
                    Pre-configure the room link, shared agenda markdown, and
                    downloadable calendar invite.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Session Title
                    </label>
                    <input
                      type="text"
                      required
                      value={schedTitle}
                      onChange={(e) => setSchedTitle(e.target.value)}
                      placeholder="e.g. Q4 Mobile Architecture & Demo Sync"
                      className="w-full rounded-xl border border-slate-800 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Date & Start Time
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={schedDateTime}
                      onChange={(e) => setSchedDateTime(e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-[#0B0F17] px-3.5 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Duration
                    </label>
                    <select
                      value={schedDuration}
                      onChange={(e) => setSchedDuration(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-800 bg-[#0B0F17] px-3.5 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                    >
                      <option value={15}>15 minutes (Quick Standup)</option>
                      <option value={30}>30 minutes</option>
                      <option value={45}>45 minutes</option>
                      <option value={60}>60 minutes</option>
                      <option value={90}>90 minutes (Workshop)</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Short Description (optional)
                    </label>
                    <input
                      type="text"
                      value={schedDesc}
                      onChange={(e) => setSchedDesc(e.target.value)}
                      placeholder="Context shown in the pre-join greenroom"
                      className="w-full rounded-xl border border-slate-800 bg-[#0B0F17] px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Pre-Populated Shared Notes / Agenda (Markdown)
                    </label>
                    <textarea
                      rows={4}
                      value={schedAgenda}
                      onChange={(e) => setSchedAgenda(e.target.value)}
                      placeholder={
                        "# Session Agenda\n- Goal 1\n- Live demo\n- Action items"
                      }
                      className="w-full rounded-xl border border-slate-800 bg-[#0B0F17] p-3 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("all")}
                    className="rounded-xl px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={scheduling}
                    className="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                  >
                    {scheduling ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Calendar className="h-4 w-4" />
                    )}
                    <span>Create Scheduled Room</span>
                  </button>
                </div>
              </form>
            ) : loadingRooms ? (
              <div className="flex h-64 items-center justify-center text-slate-400">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-400" />
                <span className="text-sm">Loading collaboration rooms...</span>
              </div>
            ) : displayedRooms.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 p-6 text-center">
                <MessageSquare className="mb-3 h-8 w-8 text-slate-600" />
                <p className="text-sm font-medium text-slate-300">
                  {activeTab === "recent"
                    ? "You haven't joined any rooms yet"
                    : "No rooms created yet"}
                </p>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  Start an instant room on the left or jump into a workspace
                  session to save your history automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {displayedRooms.map((room) => {
                  const isLive = room.status === "live";
                  return (
                    <div
                      key={room.id}
                      className="group rounded-xl border border-slate-800/90 bg-[#0B0F17]/90 p-4 transition hover:border-emerald-500/40 hover:bg-[#0D131F]"
                    >
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {isLive ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                {room.liveParticipantCount > 0
                                  ? `Live · ${room.liveParticipantCount} in call`
                                  : "Ready Room"}
                              </span>
                            ) : room.status === "scheduled" ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                                <Calendar className="h-3 w-3" />
                                Scheduled
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-[10px] font-medium text-slate-400">
                                Ended
                              </span>
                            )}

                            <Link
                              href={getRoomRouteHref(room.code)}
                              className="rounded-md bg-slate-900 border border-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300 transition"
                            >
                              {room.code}
                            </Link>

                            {room.isLocked && (
                              <span
                                title="Waiting room enabled"
                                className="inline-flex items-center gap-1 text-[11px] text-amber-400"
                              >
                                <Lock className="h-3 w-3" />
                              </span>
                            )}
                          </div>

                          <Link
                            href={getRoomRouteHref(room.code)}
                            className="block truncate text-base font-semibold text-slate-100 group-hover:text-emerald-300 transition"
                          >
                            {room.title}
                          </Link>

                          {room.description && (
                            <p className="line-clamp-2 text-xs text-slate-400">
                              {room.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-slate-400" />
                              Host: {room.hostName}
                            </span>
                            {room.scheduledFor && (
                              <span className="inline-flex items-center gap-1 text-slate-300">
                                <Clock className="h-3.5 w-3.5 text-amber-400" />
                                {new Date(room.scheduledFor).toLocaleString(
                                  [],
                                  {
                                    month: "short",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  }
                                )}
                              </span>
                            )}
                            {room.actionItemCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-teal-400">
                                <FileText className="h-3.5 w-3.5" />
                                {room.actionItemCount} action items
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Room Actions */}
                        <div className="flex shrink-0 items-center gap-2 pt-1 sm:pt-0">
                          <button
                            type="button"
                            onClick={() => handleCopyInvite(room.code)}
                            title="Copy room invite link"
                            className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#101622] px-2.5 py-2 text-xs text-slate-300 transition hover:border-slate-700 hover:text-white"
                          >
                            {copiedCode === room.code ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => downloadRoomIcs(room)}
                            title="Download .ics calendar invite"
                            className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#101622] px-2.5 py-2 text-xs text-slate-300 transition hover:border-slate-700 hover:text-white"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>

                          <Link
                            href={getRoomRouteHref(room.code)}
                            className="flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950"
                          >
                            <Mic className="h-3.5 w-3.5" />
                            <span>Enter Room</span>
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Subtle Toast Banner */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-[#111927]/95 px-4 py-2.5 text-xs font-medium text-emerald-200 shadow-2xl backdrop-blur-md">
          <Check className="h-4 w-4 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
