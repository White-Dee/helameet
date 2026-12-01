"use client";

import React, { useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  ChevronUp,
  HelpCircle,
  Lock,
  Plus,
  Send,
} from "lucide-react";
import type { PollItem, QaItem } from "@/types/helameet";

interface PollsAndQaPanelProps {
  polls: PollItem[];
  qaQuestions: QaItem[];
  voterId: string;
  isHost: boolean;
  onCreatePoll: (question: string, options: string[]) => Promise<void>;
  onVotePoll: (pollId: string, optionId: string) => Promise<void>;
  onClosePoll: (pollId: string) => Promise<void>;
  onAskQuestion: (question: string) => Promise<void>;
  onUpvoteQuestion: (qaId: string) => Promise<void>;
  onResolveQuestion: (qaId: string, resolved: boolean) => Promise<void>;
}

export function PollsAndQaPanel({
  polls,
  qaQuestions,
  voterId,
  isHost,
  onCreatePoll,
  onVotePoll,
  onClosePoll,
  onAskQuestion,
  onUpvoteQuestion,
  onResolveQuestion,
}: PollsAndQaPanelProps) {
  const [subTab, setSubTab] = useState<"polls" | "qa">("polls");
  const [creating, setCreating] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOpts, setPollOpts] = useState<string[]>(["Yes, ship it", "Needs one more pass", "Let's discuss"]);
  const [qaInput, setQaInput] = useState("");

  const handleSubmitPoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pollOpts.map((o) => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || cleaned.length < 2) return;
    await onCreatePoll(pollQuestion.trim(), cleaned);
    setPollQuestion("");
    setPollOpts(["", ""]);
    setCreating(false);
  };

  const handleSubmitQa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaInput.trim()) return;
    const q = qaInput.trim();
    setQaInput("");
    await onAskQuestion(q);
  };

  const sortedQa = [...qaQuestions].sort((a, b) => {
    if (a.isAnswered !== b.isAnswered) return a.isAnswered ? 1 : -1;
    return b.upvoterIds.length - a.upvoterIds.length;
  });

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Sub-navigation */}
      <div className="border-b border-slate-800/80 px-4 py-3">
        <div className="grid grid-cols-2 rounded-xl border border-slate-800 bg-[#0A0E16] p-1">
          <button
            type="button"
            onClick={() => setSubTab("polls")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
              subTab === "polls"
                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Polls ({polls.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab("qa")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
              subTab === "qa"
                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Q&A ({qaQuestions.length})</span>
          </button>
        </div>
      </div>

      {subTab === "polls" ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!creating ? (
            <button
              type="button"
              onClick={() => {
                setPollOpts(["Approve & Ship", "Iterate Further", "Defer to Next Sprint"]);
                setCreating(true);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-emerald-500/40 bg-emerald-500/10 py-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Launch Live Poll</span>
            </button>
          ) : (
            <form
              onSubmit={handleSubmitPoll}
              className="space-y-2.5 rounded-xl border border-slate-800 bg-[#0A0E16] p-3.5"
            >
              <p className="text-xs font-semibold text-slate-200">
                New Live Poll
              </p>
              <input
                type="text"
                required
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Ask the room a question..."
                className="w-full rounded-lg border border-slate-800 bg-[#101725] px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
              <div className="space-y-1.5">
                {pollOpts.map((opt, idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...pollOpts];
                      next[idx] = e.target.value;
                      setPollOpts(next);
                    }}
                    placeholder={`Option ${idx + 1}`}
                    className="w-full rounded-lg border border-slate-800 bg-[#101725] px-2.5 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                  />
                ))}
              </div>
              {pollOpts.length < 5 && (
                <button
                  type="button"
                  onClick={() => setPollOpts([...pollOpts, ""])}
                  className="text-[11px] text-emerald-400 hover:underline"
                >
                  + Add option
                </button>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Publish Poll
                </button>
              </div>
            </form>
          )}

          {polls.map((poll) => {
            const totalVotes = poll.options.reduce(
              (acc, o) => acc + o.voterIds.length,
              0
            );
            return (
              <div
                key={poll.id}
                className="rounded-xl border border-slate-800/90 bg-[#0B101A] p-3.5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-100 leading-snug">
                      {poll.question}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      By {poll.createdBy} · {totalVotes} vote
                      {totalVotes === 1 ? "" : "s"}
                    </p>
                  </div>
                  {poll.isClosed ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">
                      <Lock className="h-2.5 w-2.5" />
                      Closed
                    </span>
                  ) : (
                    isHost && (
                      <button
                        type="button"
                        onClick={() => onClosePoll(poll.id)}
                        className="rounded-md border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:border-slate-600"
                      >
                        Close
                      </button>
                    )
                  )}
                </div>

                <div className="space-y-2">
                  {poll.options.map((opt) => {
                    const count = opt.voterIds.length;
                    const pct =
                      totalVotes > 0
                        ? Math.round((count / totalVotes) * 100)
                        : 0;
                    const voted = opt.voterIds.includes(voterId);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={poll.isClosed}
                        onClick={() => onVotePoll(poll.id, opt.id)}
                        className={`relative w-full overflow-hidden rounded-lg border px-3 py-2 text-left transition ${
                          voted
                            ? "border-emerald-500/60 bg-emerald-500/10"
                            : "border-slate-800 bg-[#101725] hover:border-slate-700"
                        } disabled:cursor-default`}
                      >
                        <div
                          className="pointer-events-none absolute inset-y-0 left-0 bg-emerald-500/15 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-200">
                            {opt.label}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-emerald-300">
                            {pct}% ({count})
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-1 flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            {sortedQa.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No Q&A questions yet. Ask one below and let participants upvote!
              </p>
            ) : (
              sortedQa.map((qa) => {
                const upvoted = qa.upvoterIds.includes(voterId);
                return (
                  <div
                    key={qa.id}
                    className={`rounded-xl border p-3 ${
                      qa.isAnswered
                        ? "border-slate-800/60 bg-[#0A0E16]/60 opacity-70"
                        : "border-slate-800 bg-[#0B101A]"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => onUpvoteQuestion(qa.id)}
                        className={`flex flex-col items-center rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                          upvoted
                            ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                            : "border-slate-800 bg-[#101725] text-slate-300 hover:border-slate-700"
                        }`}
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                        <span>{qa.upvoterIds.length}</span>
                      </button>

                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-slate-100 leading-relaxed">
                          {qa.question}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
                          <span>Asked by {qa.authorName}</span>
                          {isHost && (
                            <button
                              type="button"
                              onClick={() =>
                                onResolveQuestion(qa.id, !qa.isAnswered)
                              }
                              className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>
                                {qa.isAnswered ? "Reopen" : "Mark answered"}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleSubmitQa}
            className="flex items-center gap-2 border-t border-slate-800/80 p-3"
          >
            <input
              type="text"
              value={qaInput}
              onChange={(e) => setQaInput(e.target.value)}
              placeholder="Submit a question for Q&A..."
              className="flex-1 rounded-xl border border-slate-800 bg-[#0A0E16] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!qaInput.trim()}
              className="rounded-xl bg-emerald-500 p-2 text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
              aria-label="Ask question"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
