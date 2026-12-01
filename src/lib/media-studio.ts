import { getInitials } from "@/lib/client-identity";
import type { FilterPreset } from "@/types/helameet";

export const CSS_FILTER_MAP: Record<FilterPreset, string> = {
  none: "none",
  warm: "sepia(0.18) saturate(1.22) contrast(1.04)",
  cool: "hue-rotate(12deg) saturate(1.1) brightness(1.03)",
  noir: "grayscale(0.92) contrast(1.18)",
  "studio-glow": "contrast(1.07) saturate(1.16) brightness(1.05)",
};

export interface SyntheticStreamHandle {
  stream: MediaStream;
  stop: () => void;
}

/**
 * Creates a genuine 24fps live video stream rendered on an HTML5 Canvas.
 * Useful when testing without a physical camera or when browser iframe policy blocks webcam access,
 * while still exercising real <video>, Picture-in-Picture, MediaRecorder, and WebRTC tracks.
 */
export function createStudioAvatarStream(options: {
  displayName: string;
  accentColor: string;
  subtitle?: string;
}): SyntheticStreamHandle {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext("2d");

  let frame = 0;
  let running = true;

  const render = () => {
    if (!running || !ctx) return;
    frame += 1;
    const t = frame * 0.04;

    // Deep obsidian studio backdrop
    const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    bg.addColorStop(0, "#0B101B");
    bg.addColorStop(0.55, "#111927");
    bg.addColorStop(1, "#0D1520");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle ambient radial glow matching user's avatar color
    const glowX = canvas.width * 0.5 + Math.cos(t * 0.6) * 45;
    const glowY = canvas.height * 0.46 + Math.sin(t * 0.8) * 28;
    const radial = ctx.createRadialGradient(
      glowX,
      glowY,
      20,
      glowX,
      glowY,
      260
    );
    radial.addColorStop(0, `${options.accentColor}44`);
    radial.addColorStop(0.5, `${options.accentColor}16`);
    radial.addColorStop(1, "transparent");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle studio grid lines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
    ctx.lineWidth = 1;
    for (let x = 60; x < canvas.width; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 60; y < canvas.height; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Animated pulse ring
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2 - 18;
    const pulseRadius = 78 + Math.sin(t * 1.7) * 8;

    ctx.beginPath();
    ctx.arc(centerX, centerY, pulseRadius + 16, 0, Math.PI * 2);
    ctx.strokeStyle = `${options.accentColor}38`;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Avatar circle
    ctx.beginPath();
    ctx.arc(centerX, centerY, 68, 0, Math.PI * 2);
    ctx.fillStyle = options.accentColor;
    ctx.fill();

    // Initials
    ctx.fillStyle = "#071018";
    ctx.font = "700 44px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(getInitials(options.displayName), centerX, centerY + 2);

    // Name & studio pill
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "600 24px system-ui, -apple-system, sans-serif";
    ctx.fillText(options.displayName, centerX, centerY + 110);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "500 15px system-ui, -apple-system, sans-serif";
    ctx.fillText(
      options.subtitle || "HelaMeet Virtual Studio Feed · 24 FPS",
      centerX,
      centerY + 140
    );

    // Top-left live studio indicator
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.beginPath();
    ctx.roundRect(24, 22, 168, 32, 16);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(42, 38, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#10B981";
    ctx.fill();

    ctx.fillStyle = "#E2E8F0";
    ctx.font = "600 12px monospace";
    ctx.textAlign = "left";
    ctx.fillText("STUDIO CAM LIVE", 56, 39);

    // Audio equalizer bars at bottom
    const barCount = 15;
    const totalW = barCount * 10;
    const startX = centerX - totalW / 2;
    for (let i = 0; i < barCount; i++) {
      const h =
        6 +
        Math.abs(Math.sin(t * 2.4 + i * 0.55)) * 18 +
        Math.abs(Math.cos(t * 1.3 + i)) * 6;
      ctx.fillStyle = `${options.accentColor}CC`;
      ctx.beginPath();
      ctx.roundRect(startX + i * 10, canvas.height - 44 - h / 2, 5, h, 3);
      ctx.fill();
    }
  };

  render();
  const interval = window.setInterval(render, 1000 / 24);
  const stream = canvas.captureStream(24);

  return {
    stream,
    stop: () => {
      running = false;
      window.clearInterval(interval);
      stream.getTracks().forEach((track) => track.stop());
    },
  };
}

/**
 * Fallback live presentation canvas stream when getDisplayMedia is blocked by sandboxed iframe policies.
 */
export function createDemoPresentationStream(
  roomTitle: string,
  presenterName: string
): SyntheticStreamHandle {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");

  let tick = 0;
  let active = true;

  const draw = () => {
    if (!active || !ctx) return;
    tick += 1;
    const t = tick * 0.05;

    ctx.fillStyle = "#0B0F17";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Header bar
    ctx.fillStyle = "#131B2B";
    ctx.fillRect(0, 0, canvas.width, 68);

    ctx.fillStyle = "#10B981";
    ctx.beginPath();
    ctx.arc(38, 34, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#F8FAFC";
    ctx.font = "700 20px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${roomTitle} — Live Architecture & Telemetry Deck`, 60, 41);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "500 15px monospace";
    ctx.textAlign = "right";
    ctx.fillText(
      `Presenting: ${presenterName} · ${new Date().toLocaleTimeString()}`,
      canvas.width - 36,
      40
    );

    // Architecture cards
    const nodes = [
      { x: 90, y: 150, title: "WebRTC Mesh Peers", metric: "SRTP / DTLS 1.3", color: "#10B981" },
      { x: 480, y: 150, title: "HelaMeet Signal Hub", metric: "SSE + Cursor Sync", color: "#14B8A6" },
      { x: 870, y: 150, title: "PostgreSQL + Drizzle", metric: "Notes · Polls · Chat", color: "#0EA5E9" },
    ];

    nodes.forEach((n, idx) => {
      ctx.fillStyle = "#141D2E";
      ctx.strokeStyle = n.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(n.x, n.y, 310, 150, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#F1F5F9";
      ctx.font = "700 21px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(n.title, n.x + 24, n.y + 52);

      ctx.fillStyle = n.color;
      ctx.font = "600 16px monospace";
      ctx.fillText(n.metric, n.x + 24, n.y + 92);

      ctx.fillStyle = "#94A3B8";
      ctx.font = "400 14px system-ui, sans-serif";
      ctx.fillText("Status: Healthy · <25ms RTT", n.x + 24, n.y + 124);

      if (idx < nodes.length - 1) {
        const startX = n.x + 310;
        const endX = nodes[idx + 1].x;
        const midY = n.y + 75;
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(startX + 8, midY);
        ctx.lineTo(endX - 8, midY);
        ctx.stroke();

        // Animated packet dot
        const prog = ((tick * 3 + idx * 35) % 100) / 100;
        const px = startX + 8 + (endX - startX - 16) * prog;
        ctx.fillStyle = "#10B981";
        ctx.beginPath();
        ctx.arc(px, midY, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Live throughput chart box
    ctx.fillStyle = "#121A29";
    ctx.strokeStyle = "#243147";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(90, 360, 1090, 290, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#E2E8F0";
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Real-Time Media & Collaboration Frame Pacing", 122, 405);

    ctx.beginPath();
    ctx.strokeStyle = "#10B981";
    ctx.lineWidth = 3;
    for (let i = 0; i <= 90; i++) {
      const px = 122 + (i / 90) * 1020;
      const py =
        535 +
        Math.sin(t + i * 0.16) * 42 +
        Math.cos(t * 0.7 + i * 0.08) * 20;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  };

  draw();
  const interval = window.setInterval(draw, 1000 / 20);
  const stream = canvas.captureStream(20);

  return {
    stream,
    stop: () => {
      active = false;
      window.clearInterval(interval);
      stream.getTracks().forEach((tr) => tr.stop());
    },
  };
}

export function attachAudioLevelMeter(
  stream: MediaStream,
  onLevel: (level: number, speaking: boolean) => void
): () => void {
  const audioTracks = stream.getAudioTracks();
  if (audioTracks.length === 0 || typeof window === "undefined") {
    onLevel(0, false);
    return () => {};
  }

  let audioCtx: AudioContext | null = null;
  let intervalId: number | null = null;

  try {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    audioCtx = new AudioContextCtor();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.65;
    source.connect(analyser);

    const data = new Uint8Array(analyser.frequencyBinCount);
    intervalId = window.setInterval(() => {
      const track = stream.getAudioTracks()[0];
      if (!track || !track.enabled) {
        onLevel(0, false);
        return;
      }
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        sum += data[i];
      }
      const avg = sum / data.length;
      const normalized = Math.min(100, Math.round((avg / 95) * 100));
      onLevel(normalized, normalized > 16);
    }, 90);
  } catch {
    onLevel(0, false);
  }

  return () => {
    if (intervalId !== null) window.clearInterval(intervalId);
    if (audioCtx && audioCtx.state !== "closed") {
      audioCtx.close().catch(() => {});
    }
  };
}
