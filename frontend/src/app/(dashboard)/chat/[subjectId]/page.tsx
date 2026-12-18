"use client";

import React, { useState, useRef, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import ChatBubble from "@/components/chat/ChatBubble";
import {
  Send,
  ArrowLeft,
  Bot,
  RotateCcw,
  BookOpen,
  AlertTriangle,
  Sparkles,
  ChevronRight,
} from "lucide-react";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

const SUBJECT_MAP: Record<string, { title: string; code: string; starters: string[] }> = {
  "operating-systems": {
    title: "Operating Systems",
    code: "22516",
    starters: [
      "Explain the 4 necessary conditions for deadlock.",
      "Compare Preemptive vs Non-Preemptive scheduling algorithms.",
      "How does virtual memory paging work with TLB?",
      "Explain Banker's Algorithm with a resource allocation example.",
    ],
  },
  "database-management": {
    title: "Database Management Systems",
    code: "22413",
    starters: [
      "Explain ACID properties with real banking transaction examples.",
      "Difference between B-Tree and B+ Tree indexing.",
      "Explain 1NF, 2NF, 3NF, and BCNF normalization.",
      "What are two-phase locking protocols in concurrency?",
    ],
  },
  "computer-networks": {
    title: "Computer Networks",
    code: "22417",
    starters: [
      "Explain the OSI 7-layer model vs TCP/IP stack.",
      "How does TCP 3-way handshake establish a reliable connection?",
      "Compare IPv4 vs IPv6 addressing structures.",
      "Explain sliding window flow control protocols.",
    ],
  },
  "data-structures": {
    title: "Data Structures Using C",
    code: "22317",
    starters: [
      "Compare AVL Tree balancing with Red-Black Trees.",
      "Explain BFS and DFS graph traversal algorithms.",
      "Write step-by-step logic for QuickSort partitioning.",
      "Explain circular queue operations using arrays.",
    ],
  },
};

export default function ChatSubjectPage() {
  const { user } = useAuth();
  const params = useParams();
  const rawSubjectId = (params?.subjectId as string) || "general";
  const subjectKey = rawSubjectId.toLowerCase().replace(/[^a-z0-9-]/g, "-");

  const subjectInfo = SUBJECT_MAP[subjectKey] || {
    title: rawSubjectId.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    code: "MSBTE",
    starters: [
      `Explain the fundamental architecture and principles of ${rawSubjectId.replace(/-/g, " ")}.`,
      "What are the most common exam questions asked in this subject?",
      "Provide a high-yield summary of key definitions and formulas.",
    ],
  };

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "initial-assistant-msg",
      role: "assistant",
      content: `Hello! I am your Anvix Subject Specialist for **${subjectInfo.title}** (MSBTE Course: ${subjectInfo.code}).\n\nAsk me to break down any syllabus topic, solve previous year numericals, or generate exam revision flashcards.`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 140)}px`;
    }
  }, [input]);

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || input).trim();
    if (!text || loading) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMessage]);
    if (!textToSend) setInput("");
    setLoading(true);
    setError(null);

    const historyPayload = messages
      .filter((m) => m.id !== "initial-assistant-msg")
      .map((m) => ({ role: m.role, content: m.content }));
    historyPayload.push({ role: "user", content: text });

    try {
      const res = await api.post<{ reply: string; session_id?: string }>("/api/chat/", {
        user_id: user?.id || "guest",
        messages: historyPayload,
        session_id: sessionId || undefined,
        mode: "study",
      });

      if (res.session_id) setSessionId(res.session_id);

      const botMessage: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: res.reply || "I encountered an empty response. Please retry.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, botMessage]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Chat service currently unreachable.";
      setError(msg);
      if (!textToSend) setInput(text);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setMessages([
      {
        id: "initial-assistant-msg",
        role: "assistant",
        content: `Conversation reset. Ready to dive deeper into **${subjectInfo.title}**!`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
    setSessionId(null);
    setError(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-8rem)] max-w-5xl mx-auto w-full -my-3 md:-my-4 overflow-hidden">
      {/* Header */}
      <div className="shrink-0 pb-3 border-b-2 border-[#1d1b2e]/15 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/chat"
            className="w-9 h-9 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-[#1d1b2e] hover:bg-[#fff1c2] flex items-center justify-center transition-all cursor-pointer"
            title="Return to general chat"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-display font-bold text-[#1d1b2e] tracking-tight">{subjectInfo.title}</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#fff1c2] text-[#1d1b2e] border-2 border-[#1d1b2e] shadow-[1px_1px_0_#1d1b2e]">
                {subjectInfo.code}
              </span>
            </div>
            <p className="text-xs text-[#5b5670] font-medium">Dedicated MSBTE Subject Specialist</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClear}
          className="h-9 px-3.5 rounded-xl border-2 border-[#1d1b2e] bg-[#fffdf7] text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] hover:bg-red-50 hover:text-red-600 hover:border-red-600 transition-all text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          title="Reset conversation"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="shrink-0 p-3 rounded-2xl bg-red-100 border-2 border-red-500 shadow-[0_2px_0_#ef4444] flex items-center justify-between text-xs font-bold text-red-900 mt-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => handleSend()} className="font-bold text-red-700 hover:underline">
            Retry
          </button>
        </div>
      )}

      {/* Messages Scroll Area */}
      <div className="flex-1 min-h-0 overflow-y-auto px-1 md:px-3 py-4 space-y-4">
        {messages.map((m) => (
          <ChatBubble
            key={m.id}
            id={m.id}
            role={m.role}
            content={m.content}
            timestamp={m.timestamp}
          />
        ))}

        {/* Suggested Subject Starters if only greeting exists */}
        {messages.length === 1 && (
          <div className="pt-2 pb-4 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#5b5670] font-display">
              Suggested {subjectInfo.title} Prompts
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {subjectInfo.starters.map((starter, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleSend(starter)}
                  className="p-3.5 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] hover:shadow-[0_5px_0_#1d1b2e] hover:-translate-y-0.5 hover:bg-[#fff1c2] transition-all flex items-center justify-between gap-2 text-left group cursor-pointer"
                >
                  <span className="text-xs font-semibold text-[#1d1b2e] group-hover:text-[#1d1b2e] transition-colors leading-relaxed">
                    {starter}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#5b5670] group-hover:text-[#1d1b2e] group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Loading Indicator */}
        {loading && (
          <div className="flex gap-3 items-start">
            <div className="w-9 h-9 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-[#1d1b2e] flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 animate-pulse stroke-[2.5]" />
            </div>
            <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#ffc53d] border border-[#1d1b2e] animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-2 h-2 rounded-full bg-[#ffc53d] border border-[#1d1b2e] animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-2 h-2 rounded-full bg-[#ffc53d] border border-[#1d1b2e] animate-bounce" style={{ animationDelay: "300ms" }} />
              <span className="text-xs text-[#5b5670] ml-1.5 font-bold">Analyzing syllabus...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Composer */}
      <div className="shrink-0 pt-2 pb-1">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] focus-within:shadow-[0_8px_0_#1d1b2e] p-3 transition-all space-y-2 text-[#1d1b2e]"
        >
          <textarea
            ref={textareaRef}
            id="subject-chat-input"
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading}
            placeholder={`Ask anything about ${subjectInfo.title}... (Shift+Enter for newline)`}
            className="w-full px-2 py-1 bg-transparent text-xs sm:text-sm text-[#1d1b2e] font-medium placeholder:text-[#5b5670]/60 focus:outline-none resize-none leading-relaxed min-h-[40px] max-h-36"
          />

          <div className="flex items-center justify-between pt-2 border-t-2 border-[#1d1b2e]/10">
            <span className="text-xs font-bold text-[#1d1b2e] flex items-center gap-1.5 font-display">
              <Sparkles className="w-3.5 h-3.5 text-[#ffc53d] stroke-[2.5]" />
              <span>MSBTE {subjectInfo.code} Specialist</span>
            </span>

            <button
              id="subject-chat-send"
              type="submit"
              disabled={!input.trim() || loading}
              className="h-10 px-5 rounded-2xl bg-[#ffc53d] hover:bg-[#ffd269] text-[#1d1b2e] font-bold text-xs flex items-center gap-1.5 transition-all border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] hover:shadow-[0_5px_0_#1d1b2e] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#1d1b2e] disabled:opacity-40 disabled:pointer-events-none cursor-pointer focus:outline-none"
            >
              {loading ? (
                <>
                  <svg className="animate-spin h-3.5 w-3.5 text-[#1d1b2e]" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <span>Send</span>
                  <Send className="w-3.5 h-3.5 stroke-[2.5]" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
