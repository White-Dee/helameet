"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Circle,
  Download,
  Eraser,
  Highlighter,
  Minus,
  Pen,
  Radio,
  RotateCcw,
  Square,
  StickyNote,
  Trash2,
  Type,
  X,
} from "lucide-react";
import type {
  LaserCursor,
  WhiteboardElement,
  WhiteboardPoint,
  WhiteboardTool,
} from "@/types/helameet";

interface CollaborativeWhiteboardProps {
  elements: WhiteboardElement[];
  laserCursors: LaserCursor[];
  actorId: string;
  actorName: string;
  actorColor: string;
  onAddElement: (el: WhiteboardElement) => void;
  onRemoveElement: (elementId: string) => void;
  onClearBoard: () => void;
  onSendLaser: (x: number, y: number) => void;
  onClose?: () => void;
}

const COLORS = [
  "#10B981",
  "#14B8A6",
  "#0EA5E9",
  "#F59E0B",
  "#F43F5E",
  "#F8FAFC",
];

const LOGICAL_W = 1100;
const LOGICAL_H = 650;

export function CollaborativeWhiteboard({
  elements,
  laserCursors,
  actorId,
  actorName,
  actorColor,
  onAddElement,
  onRemoveElement,
  onClearBoard,
  onSendLaser,
  onClose,
}: CollaborativeWhiteboardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<WhiteboardTool>("pen");
  const [color, setColor] = useState<string>("#10B981");
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [draftElement, setDraftElement] = useState<WhiteboardElement | null>(
    null
  );

  // Inline sticky/text prompt
  const [textModal, setTextModal] = useState<{
    mode: "sticky" | "text";
    point: WhiteboardPoint;
    value: string;
  } | null>(null);

  const lastLaserSentRef = useRef<number>(0);

  const getLogicalPoint = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): WhiteboardPoint => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
    return {
      x: Math.max(0, Math.min(LOGICAL_W, Math.round(x))),
      y: Math.max(0, Math.min(LOGICAL_H, Math.round(y))),
    };
  };

  const drawSingleElement = useCallback(
    (ctx: CanvasRenderingContext2D, el: WhiteboardElement) => {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (el.type === "pen" || el.type === "highlighter") {
        if (el.points.length === 0) {
          ctx.restore();
          return;
        }
        ctx.strokeStyle = el.color;
        ctx.lineWidth =
          el.type === "highlighter" ? el.strokeWidth * 4.5 : el.strokeWidth;
        ctx.globalAlpha = el.type === "highlighter" ? 0.34 : 1;

        ctx.beginPath();
        ctx.moveTo(el.points[0].x, el.points[0].y);
        for (let i = 1; i < el.points.length; i++) {
          const prev = el.points[i - 1];
          const curr = el.points[i];
          const midX = (prev.x + curr.x) / 2;
          const midY = (prev.y + curr.y) / 2;
          ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
        }
        if (el.points.length === 1) {
          ctx.lineTo(el.points[0].x + 0.5, el.points[0].y + 0.5);
        }
        ctx.stroke();
      } else if (el.type === "line" || el.type === "arrow") {
        if (el.points.length < 2) {
          ctx.restore();
          return;
        }
        const [start, end] = [el.points[0], el.points[el.points.length - 1]];
        ctx.strokeStyle = el.color;
        ctx.lineWidth = el.strokeWidth;
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();

        if (el.type === "arrow") {
          const angle = Math.atan2(end.y - start.y, end.x - start.x);
          const headLen = 13 + el.strokeWidth;
          ctx.beginPath();
          ctx.moveTo(end.x, end.y);
          ctx.lineTo(
            end.x - headLen * Math.cos(angle - Math.PI / 6),
            end.y - headLen * Math.sin(angle - Math.PI / 6)
          );
          ctx.moveTo(end.x, end.y);
          ctx.lineTo(
            end.x - headLen * Math.cos(angle + Math.PI / 6),
            end.y - headLen * Math.sin(angle + Math.PI / 6)
          );
          ctx.stroke();
        }
      } else if (el.type === "rect") {
        if (el.points.length < 2) {
          ctx.restore();
          return;
        }
        const [p1, p2] = [el.points[0], el.points[el.points.length - 1]];
        const x = Math.min(p1.x, p2.x);
        const y = Math.min(p1.y, p2.y);
        const w = Math.abs(p2.x - p1.x);
        const h = Math.abs(p2.y - p1.y);

        ctx.fillStyle = `${el.color}16`;
        ctx.strokeStyle = el.color;
        ctx.lineWidth = el.strokeWidth;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 10);
        ctx.fill();
        ctx.stroke();
      } else if (el.type === "ellipse") {
        if (el.points.length < 2) {
          ctx.restore();
          return;
        }
        const [p1, p2] = [el.points[0], el.points[el.points.length - 1]];
        const cx = (p1.x + p2.x) / 2;
        const cy = (p1.y + p2.y) / 2;
        const rx = Math.max(2, Math.abs(p2.x - p1.x) / 2);
        const ry = Math.max(2, Math.abs(p2.y - p1.y) / 2);

        ctx.fillStyle = `${el.color}16`;
        ctx.strokeStyle = el.color;
        ctx.lineWidth = el.strokeWidth;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (el.type === "sticky") {
        const pt = el.points[0] || { x: 100, y: 100 };
        const w = 190;
        const h = 115;

        ctx.shadowColor = "rgba(0,0,0,0.45)";
        ctx.shadowBlur = 14;
        ctx.fillStyle = "#182234";
        ctx.strokeStyle = el.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(pt.x, pt.y, w, h, 12);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Top accent bar
        ctx.fillStyle = el.color;
        ctx.beginPath();
        ctx.roundRect(pt.x, pt.y, w, 6, [12, 12, 0, 0]);
        ctx.fill();

        // Text wrap
        ctx.fillStyle = "#F1F5F9";
        ctx.font = "500 13px system-ui, sans-serif";
        const words = (el.text || "").split(" ");
        let line = "";
        let lineY = pt.y + 28;
        for (const word of words) {
          const test = line ? `${line} ${word}` : word;
          if (ctx.measureText(test).width > w - 24) {
            ctx.fillText(line, pt.x + 12, lineY);
            line = word;
            lineY += 18;
            if (lineY > pt.y + h - 22) break;
          } else {
            line = test;
          }
        }
        if (line && lineY <= pt.y + h - 22) {
          ctx.fillText(line, pt.x + 12, lineY);
        }

        ctx.fillStyle = "#94A3B8";
        ctx.font = "500 10px system-ui, sans-serif";
        ctx.fillText(`— ${el.authorName}`, pt.x + 12, pt.y + h - 10);
      } else if (el.type === "text") {
        const pt = el.points[0] || { x: 100, y: 100 };
        ctx.fillStyle = el.color;
        ctx.font = "600 18px system-ui, sans-serif";
        ctx.fillText(el.text || "", pt.x, pt.y);
      }

      ctx.restore();
    },
    []
  );

  // Render Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle dark architectural dot grid
    ctx.fillStyle = "#0B101A";
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    ctx.fillStyle = "rgba(148, 163, 184, 0.16)";
    for (let x = 28; x < LOGICAL_W; x += 28) {
      for (let y = 28; y < LOGICAL_H; y += 28) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    for (const el of elements) {
      drawSingleElement(ctx, el);
    }

    if (draftElement) {
      drawSingleElement(ctx, draftElement);
    }

    // Live peer laser pointers
    const now = Date.now();
    for (const cursor of laserCursors) {
      if (now - cursor.updatedAt > 3500) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cursor.x, cursor.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = cursor.color || "#F43F5E";
      ctx.shadowColor = cursor.color || "#F43F5E";
      ctx.shadowBlur = 14;
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.beginPath();
      ctx.roundRect(cursor.x + 12, cursor.y - 10, 95, 22, 6);
      ctx.fill();

      ctx.fillStyle = "#F8FAFC";
      ctx.font = "600 11px system-ui, sans-serif";
      ctx.fillText(cursor.name.slice(0, 12), cursor.x + 18, cursor.y + 5);
      ctx.restore();
    }
  }, [elements, draftElement, laserCursors, drawSingleElement]);

  const findHitElement = (pt: WhiteboardPoint): WhiteboardElement | null => {
    for (let i = elements.length - 1; i >= 0; i--) {
      const el = elements[i];
      if (el.type === "sticky") {
        const origin = el.points[0];
        if (
          origin &&
          pt.x >= origin.x &&
          pt.x <= origin.x + 190 &&
          pt.y >= origin.y &&
          pt.y <= origin.y + 115
        ) {
          return el;
        }
      }
      for (const p of el.points) {
        if (Math.hypot(pt.x - p.x, pt.y - p.y) < 26) {
          return el;
        }
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getLogicalPoint(e);

    if (tool === "laser") {
      onSendLaser(pt.x, pt.y);
      return;
    }

    if (tool === "eraser") {
      const hit = findHitElement(pt);
      if (hit) onRemoveElement(hit.id);
      return;
    }

    if (tool === "sticky" || tool === "text") {
      setTextModal({ mode: tool, point: pt, value: "" });
      return;
    }

    const id = `wb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setDraftElement({
      id,
      type: tool,
      points: [pt],
      color,
      strokeWidth,
      authorId: actorId,
      authorName: actorName,
      createdAt: new Date().toISOString(),
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getLogicalPoint(e);

    if (tool === "laser") {
      const now = Date.now();
      if (now - lastLaserSentRef.current > 75) {
        lastLaserSentRef.current = now;
        onSendLaser(pt.x, pt.y);
      }
      return;
    }

    if (!draftElement) return;

    if (draftElement.type === "pen" || draftElement.type === "highlighter") {
      setDraftElement((prev) =>
        prev ? { ...prev, points: [...prev.points, pt] } : null
      );
    } else {
      setDraftElement((prev) =>
        prev ? { ...prev, points: [prev.points[0], pt] } : null
      );
    }
  };

  const handlePointerUp = () => {
    if (!draftElement) return;
    onAddElement(draftElement);
    setDraftElement(null);
  };

  const handleUndoMyLast = () => {
    for (let i = elements.length - 1; i >= 0; i--) {
      if (elements[i].authorId === actorId) {
        onRemoveElement(elements[i].id);
        return;
      }
    }
    if (elements.length > 0) {
      onRemoveElement(elements[elements.length - 1].id);
    }
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `helameet-whiteboard-${Date.now()}.png`;
    a.click();
  };

  const submitTextModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textModal || !textModal.value.trim()) {
      setTextModal(null);
      return;
    }
    onAddElement({
      id: `wb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type: textModal.mode,
      points: [textModal.point],
      color: textModal.mode === "sticky" ? color : color,
      strokeWidth,
      text: textModal.value.trim(),
      authorId: actorId,
      authorName: actorName,
      createdAt: new Date().toISOString(),
    });
    setTextModal(null);
  };

  const toolItems: {
    id: WhiteboardTool;
    label: string;
    icon: React.ReactNode;
  }[] = [
    { id: "pen", label: "Pen", icon: <Pen className="h-3.5 w-3.5" /> },
    {
      id: "highlighter",
      label: "Highlight",
      icon: <Highlighter className="h-3.5 w-3.5" />,
    },
    { id: "line", label: "Line", icon: <Minus className="h-3.5 w-3.5" /> },
    {
      id: "arrow",
      label: "Arrow",
      icon: <ArrowUpRight className="h-3.5 w-3.5" />,
    },
    {
      id: "rect",
      label: "Rectangle",
      icon: <Square className="h-3.5 w-3.5" />,
    },
    {
      id: "ellipse",
      label: "Ellipse",
      icon: <Circle className="h-3.5 w-3.5" />,
    },
    {
      id: "sticky",
      label: "Sticky Note",
      icon: <StickyNote className="h-3.5 w-3.5" />,
    },
    { id: "text", label: "Text", icon: <Type className="h-3.5 w-3.5" /> },
    {
      id: "laser",
      label: "Laser Pointer",
      icon: <Radio className="h-3.5 w-3.5" />,
    },
    { id: "eraser", label: "Eraser", icon: <Eraser className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0B101A]">
      {/* Whiteboard Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-[#101725] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {toolItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTool(item.id)}
              title={item.label}
              className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                tool === item.id
                  ? "bg-emerald-500 text-slate-950 shadow-sm"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              {item.icon}
              <span className="hidden xl:inline">{item.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {/* Palette */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B101A] px-2 py-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`h-4 w-4 rounded-full transition ${
                  color === c
                    ? "ring-2 ring-white ring-offset-1 ring-offset-[#0B101A]"
                    : "opacity-75 hover:opacity-100"
                }`}
                style={{ backgroundColor: c }}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>

          {/* Stroke Width */}
          <select
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
            aria-label="Stroke width"
            className="rounded-lg border border-slate-800 bg-[#0B101A] px-2 py-1 text-xs text-slate-200 focus:outline-none"
          >
            <option value={2}>Thin</option>
            <option value={3}>Medium</option>
            <option value={5}>Bold</option>
          </select>

          <button
            type="button"
            onClick={handleUndoMyLast}
            title="Undo"
            className="rounded-lg border border-slate-800 bg-[#0B101A] p-1.5 text-slate-300 hover:border-slate-700 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onClearBoard}
            title="Clear whiteboard"
            className="rounded-lg border border-slate-800 bg-[#0B101A] p-1.5 text-rose-400 hover:border-rose-500/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleExportPng}
            title="Export whiteboard as PNG"
            className="flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">PNG</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close whiteboard"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Drawing Surface */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#080C14] p-2">
        <canvas
          ref={canvasRef}
          width={LOGICAL_W}
          height={LOGICAL_H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ touchAction: "none" }}
          className="max-h-full max-w-full w-full h-full object-contain rounded-xl border border-slate-800/60 cursor-crosshair"
        />

        {/* Sticky / Text Input Overlay */}
        {textModal && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
            <form
              onSubmit={submitTextModal}
              className="w-full max-w-xs rounded-2xl border border-slate-700 bg-[#121927] p-4 shadow-2xl space-y-3"
            >
              <h4 className="text-xs font-semibold text-slate-200">
                {textModal.mode === "sticky"
                  ? "Add Sticky Note to Canvas"
                  : "Add Text Label"}
              </h4>
              <input
                type="text"
                autoFocus
                maxLength={120}
                value={textModal.value}
                onChange={(e) =>
                  setTextModal({ ...textModal, value: e.target.value })
                }
                placeholder={
                  textModal.mode === "sticky"
                    ? "e.g. Ship TURN relay optimization"
                    : "Label text..."
                }
                className="w-full rounded-xl border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTextModal(null)}
                  className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Place on Board
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="pointer-events-none absolute bottom-4 left-4 rounded-lg border border-slate-800/80 bg-slate-950/75 px-2.5 py-1 text-[11px] text-slate-400 backdrop-blur-md">
          Synced live · {elements.length} element{elements.length === 1 ? "" : "s"}{" "}
          · Active color{" "}
          <span
            className="inline-block h-2 w-2 rounded-full align-middle"
            style={{ backgroundColor: actorColor || color }}
          />
        </div>
      </div>
    </div>
  );
}
