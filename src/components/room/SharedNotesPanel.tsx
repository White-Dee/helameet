"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckSquare,
  Download,
  FileText,
  Plus,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import type { ActionItem, PeerState } from "@/types/helameet";

interface SharedNotesPanelProps {
  sharedNotes: string;
  lastEditor: string | null;
  actionItems: ActionItem[];
  peers: PeerState[];
  onSaveNotes: (notes: string) => void;
  onSaveActions: (items: ActionItem[]) => void;
  onExportBrief: () => void;
}

const TEMPLATES: { label: string; content: string }[] = [
  {
    label: "Standup",
    content:
      "# Daily Standup\n\n## Shipped Yesterday\n- \n\n## Focus Today\n- \n\n## Blockers / Risks\n- None\n",
  },
  {
    label: "Design Review",
    content:
      "# Design Critique\n\n## Context & User Goal\n- \n\n## Feedback & Edge Cases\n- \n\n## Approved Next Steps\n- \n",
  },
  {
    label: "Incident Sync",
    content:
      "# Incident Triage\n\n## Impact Summary\n- \n\n## Root Cause Hypothesis\n- \n\n## Mitigation Timeline\n- \n",
  },
];

export function SharedNotesPanel({
  sharedNotes,
  lastEditor,
  actionItems,
  peers,
  onSaveNotes,
  onSaveActions,
  onExportBrief,
}: SharedNotesPanelProps) {
  const [localDraft, setLocalDraft] = useState<string | null>(null);
  const [newTaskText, setNewTaskText] = useState("");
  const [newTaskAssignee, setNewTaskAssignee] = useState("");
  const debounceRef = useRef<number | null>(null);

  const draft = localDraft ?? sharedNotes;

  useEffect(() => {
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const handleNotesChange = (val: string) => {
    setLocalDraft(val);
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      onSaveNotes(val);
      setLocalDraft(null);
    }, 450);
  };

  const applyTemplate = (content: string) => {
    const next = draft.trim() ? `${draft.trim()}\n\n${content}` : content;
    setLocalDraft(null);
    onSaveNotes(next);
  };

  const handleAddAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;
    const item: ActionItem = {
      id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: newTaskText.trim(),
      assignee: newTaskAssignee.trim() || "Team",
      completed: false,
      createdAt: new Date().toISOString(),
    };
    onSaveActions([...actionItems, item]);
    setNewTaskText("");
  };

  const toggleAction = (id: string) => {
    onSaveActions(
      actionItems.map((it) =>
        it.id === id ? { ...it, completed: !it.completed } : it
      )
    );
  };

  const deleteAction = (id: string) => {
    onSaveActions(actionItems.filter((it) => it.id !== id));
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
            <FileText className="h-3.5 w-3.5 text-emerald-400" />
            <span>Shared Meeting Pad</span>
          </div>
          <p className="text-[10px] text-slate-400">
            {lastEditor
              ? `Live synced · Edited by ${lastEditor}`
              : "Synced across everyone in this room"}
          </p>
        </div>

        <button
          type="button"
          onClick={onExportBrief}
          className="flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20"
        >
          <Download className="h-3 w-3" />
          <span>Export .md</span>
        </button>
      </div>

      {/* Template Quick Insert */}
      <div className="flex items-center gap-1.5 border-b border-slate-800/60 bg-[#0B0F17] px-4 py-2 overflow-x-auto">
        <Sparkles className="h-3 w-3 shrink-0 text-slate-400" />
        <span className="text-[10px] text-slate-500 shrink-0">Insert:</span>
        {TEMPLATES.map((tpl) => (
          <button
            key={tpl.label}
            type="button"
            onClick={() => applyTemplate(tpl.content)}
            className="shrink-0 rounded-md border border-slate-800 bg-[#121927] px-2 py-0.5 text-[10px] font-medium text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
          >
            + {tpl.label}
          </button>
        ))}
      </div>

      {/* Synced Markdown Pad */}
      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-4 space-y-4">
        <textarea
          value={draft}
          onChange={(e) => handleNotesChange(e.target.value)}
          placeholder="# Meeting Notes&#10;- Type agenda, decisions, or links here..."
          className="min-h-[190px] w-full flex-1 resize-none rounded-xl border border-slate-800/90 bg-[#0A0E16] p-3 font-mono text-xs leading-relaxed text-slate-200 placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
        />

        {/* Action Items Section */}
        <div className="space-y-2.5 border-t border-slate-800/80 pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">
              Action Items ({actionItems.filter((a) => !a.completed).length}{" "}
              open)
            </span>
          </div>

          <form onSubmit={handleAddAction} className="space-y-2">
            <input
              type="text"
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
              placeholder="Add follow-up task..."
              className="w-full rounded-lg border border-slate-800 bg-[#0A0E16] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <select
                value={newTaskAssignee}
                onChange={(e) => setNewTaskAssignee(e.target.value)}
                className="flex-1 rounded-lg border border-slate-800 bg-[#0A0E16] px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none"
              >
                <option value="">Assign owner (Team)</option>
                {peers.map((p) => (
                  <option key={p.peerId} value={p.displayName}>
                    {p.displayName}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!newTaskText.trim()}
                className="flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </div>
          </form>

          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
            {actionItems.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0B101A] px-2.5 py-2"
              >
                <button
                  type="button"
                  onClick={() => toggleAction(item.id)}
                  className="flex flex-1 items-start gap-2 text-left"
                >
                  {item.completed ? (
                    <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                  )}
                  <div className="min-w-0">
                    <p
                      className={`text-xs leading-snug ${
                        item.completed
                          ? "line-through text-slate-500"
                          : "text-slate-200"
                      }`}
                    >
                      {item.text}
                    </p>
                    <span className="text-[10px] text-teal-400">
                      @{item.assignee}
                    </span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => deleteAction(item.id)}
                  className="rounded p-1 text-slate-500 hover:text-rose-400"
                  aria-label="Delete task"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
