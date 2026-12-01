"use client";

import React, { useEffect, useRef, useState } from "react";
import { Code2, MessageSquare, Pin, Send } from "lucide-react";
import { getInitials } from "@/lib/client-identity";
import type { ChatMessageItem } from "@/types/helameet";

interface ChatPanelProps {
  messages: ChatMessageItem[];
  currentSenderId: string;
  isHost: boolean;
  allowChat: boolean;
  onSendMessage: (content: string, kind: "message" | "code") => Promise<void>;
  onTogglePinMessage: (messageId: string, isPinned: boolean) => Promise<void>;
}

export function ChatPanel({
  messages,
  currentSenderId,
  isHost,
  allowChat,
  onSendMessage,
  onTogglePinMessage,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [codeMode, setCodeMode] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const pinnedMessage = [...messages].reverse().find((m) => m.isPinned);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !allowChat) return;
    const text = input.trim();
    const kind = codeMode ? "code" : "message";
    setInput("");
    setCodeMode(false);
    await onSendMessage(text, kind);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
          <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
          <span>Room Chat</span>
        </div>
        <span className="text-[10px] text-slate-400">
          {messages.length} message{messages.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Pinned Message Banner */}
      {pinnedMessage && (
        <div className="flex items-start justify-between gap-2 border-b border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
              <Pin className="h-2.5 w-2.5" />
              <span>Pinned by {pinnedMessage.senderName}</span>
            </div>
            <p className="mt-0.5 line-clamp-2 text-xs text-slate-200">
              {pinnedMessage.content}
            </p>
          </div>
          {isHost && (
            <button
              type="button"
              onClick={() => onTogglePinMessage(pinnedMessage.id, false)}
              className="shrink-0 text-[10px] text-slate-400 hover:text-white"
            >
              Unpin
            </button>
          )}
        </div>
      )}

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Share links, code snippets, or quick reactions with the room.
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.senderId === currentSenderId;
            return (
              <div key={msg.id} className="group flex items-start gap-2.5">
                <span
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-slate-950"
                  style={{ backgroundColor: msg.senderColor }}
                >
                  {getInitials(msg.senderName)}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-200">
                        {msg.senderName}
                        {isMe ? " (You)" : ""}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>

                    {isHost && (
                      <button
                        type="button"
                        onClick={() =>
                          onTogglePinMessage(msg.id, !msg.isPinned)
                        }
                        title={msg.isPinned ? "Unpin" : "Pin message"}
                        className="opacity-0 transition group-hover:opacity-100 text-slate-500 hover:text-emerald-300"
                      >
                        <Pin className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {msg.kind === "code" ? (
                    <pre className="mt-1 overflow-x-auto rounded-lg border border-slate-800 bg-[#070A10] p-2.5 font-mono text-[11px] text-emerald-300">
                      <code>{msg.content}</code>
                    </pre>
                  ) : (
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-300">
                      {msg.content
                        .split(/(https?:\/\/[^\s]+)/g)
                        .map((part, idx) =>
                          /^https?:\/\/[^\s]+$/.test(part) ? (
                            <a
                              key={idx}
                              href={part}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300"
                            >
                              {part}
                            </a>
                          ) : (
                            <React.Fragment key={idx}>{part}</React.Fragment>
                          )
                        )}
                    </p>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-800/80 p-3 space-y-2"
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCodeMode((v) => !v)}
            title="Toggle code snippet formatting"
            className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium transition ${
              codeMode
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            }`}
          >
            <Code2 className="h-3 w-3" />
            <span>Code snippet</span>
          </button>
        </div>

        <div className="flex items-end gap-2">
          {codeMode ? (
            <textarea
              rows={2}
              value={input}
              disabled={!allowChat}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Paste code snippet..."
              className="flex-1 resize-none rounded-xl border border-slate-800 bg-[#0A0E16] p-2.5 font-mono text-xs text-emerald-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
          ) : (
            <input
              type="text"
              value={input}
              disabled={!allowChat}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                allowChat
                  ? "Message everyone in the room..."
                  : "Chat disabled by host"
              }
              className="flex-1 rounded-xl border border-slate-800 bg-[#0A0E16] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
          )}

          <button
            type="submit"
            disabled={!input.trim() || !allowChat}
            className="rounded-xl bg-emerald-500 p-2.5 text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
            aria-label="Send message"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </div>
  );
}
