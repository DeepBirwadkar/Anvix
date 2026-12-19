"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import ChatBubble, { Citation } from "@/components/chat/ChatBubble";
import {
  Send,
  Trash2,
  Sparkles,
  Bot,
  Brain,
  BookOpen,
  ArrowRight,
  AlertTriangle,
  RotateCcw,
  Zap,
  HelpCircle,
  Flame,
  Check,
  Cpu,
} from "lucide-react";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  citations?: Citation[];
};

const SUGGESTED_PROMPTS = [
  {
    title: "Summarise my last session",
    desc: "Recap your latest study notes and key concepts",
    icon: Sparkles,
  },
  {
    title: "Help me study chemistry",
    desc: "Break down chemical bonding, reactions and equations",
    icon: BookOpen,
  },
  {
    title: "Quiz me on this topic",
    desc: "Generate MSBTE exam practice questions with instant scoring",
    icon: HelpCircle,
  },
  {
    title: "Explain a concept",
    desc: "Step-by-step breakdown with intuitive real-world analogies",
    icon: Brain,
  },
  {
    title: "Deadlock 4 conditions in OS",
    desc: "Mutual exclusion, hold & wait, no preemption, circular wait",
    icon: Cpu,
  },
  {
    title: "ACID properties in DBMS",
    desc: "Atomicity, Consistency, Isolation, Durability with examples",
    icon: Zap,
  },
];

const CHAT_MODES = [
  { id: "study", label: "Study Tutor", desc: "Beginner-friendly step-by-step breakdowns" },
  { id: "exam", label: "Exam Prep", desc: "MSBTE scoring points, definitions & marks rubric" },
  { id: "summary", label: "Synthesis", desc: "8-part structured summary" },
  { id: "tutor", label: "Socratic", desc: "Interactive guided questions" },
];

export default function ChatPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [mode, setMode] = useState<string>("study");
  const [provider, setProvider] = useState<string>("auto");
  const [aiStatusInfo, setAiStatusInfo] = useState<{
    online: boolean;
    label: string;
    providers: Array<{ id: string; name: string; model: string; role?: string }>;
  }>({ online: true, label: "Auto Router", providers: [] });
  const [lastAiMeta, setLastAiMeta] = useState<{
    provider?: string;
    model?: string;
    fallback_used?: boolean;
    fallback_from?: string | null;
    cache_hit?: boolean;
  } | null>(null);
  const [useRag, setUseRag] = useState<boolean>(true);

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll on new message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Adjust textarea height dynamically
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 140)}px`;
    }
  }, [input]);

  // Prefill prompt when navigated with ?topic=
  useEffect(() => {
    if (typeof window === "undefined") return;
    const topicParam = new URLSearchParams(window.location.search).get("topic");
    if (topicParam) {
      setInput(`Explain ${topicParam} step-by-step with exam highlights.`);
    }
  }, []);

  // Load AI router status & configured providers
  useEffect(() => {
    api
      .get<{
        primary_provider?: string;
        fallback_provider?: string;
        providers?: Array<{ id: string; name: string; model: string; role?: string }>;
      }>("/api/chat/ai-status")
      .then((res) => {
        const list = res?.providers || [];
        if (list.length > 0) {
          setAiStatusInfo({
            online: true,
            label: `${list[0].name} (${list[0].model})`,
            providers: list,
          });
        } else {
          setAiStatusInfo({
            online: false,
            label: "Offline (No API key)",
            providers: [],
          });
        }
      })
      .catch(() => {});
  }, []);

  // Load chat history from server on mount and when authenticated user changes
  useEffect(() => {
    if (!user?.id) {
      setMessages([]);
      setSessionId(null);
      return;
    }

    let isMounted = true;
    api
      .get<{ session_id: string | null; title: string; messages: Message[] }>(
        `/api/chat/history?user_id=${user.id}`
      )
      .then((res) => {
        if (!isMounted) return;
        if (res.session_id) {
          setSessionId(res.session_id);
        }
        if (res.messages && res.messages.length > 0) {
          setMessages(res.messages);
        } else {
          setMessages([]);
        }
      })
      .catch((err) => {
        console.warn("[Chat] History restore notice:", err);
      });

    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  const sendMessage = async (overrideText?: string) => {
    const textToSend = (overrideText ?? input).trim();
    if (!textToSend || loading) return;

    setError(null);
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: textToSend,
      timestamp: timeStr,
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!overrideText) {
      setInput("");
    }
    setLoading(true);

    try {
      const data = await api.post<{
        reply: string;
        session_id: string;
        provider?: string;
        citations?: Citation[];
        ai_meta?: {
          provider?: string;
          model?: string;
          fallback_used?: boolean;
          fallback_from?: string | null;
          cache_hit?: boolean;
        } | null;
      }>("/api/chat/message", {
        user_id: user?.id || "guest",
        message: textToSend,
        session_id: sessionId,
        provider: provider,
        use_rag: useRag,
        mode: mode,
      });

      if (data.session_id) {
        setSessionId(data.session_id);
      }
      if (data.ai_meta) {
        setLastAiMeta(data.ai_meta);
      }

      const aiMsg: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.reply || "No response received from the AI engine.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        citations: data.citations || [],
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not reach the AI backend.";
      setError(msg);
      // Restore input text so student never loses what they typed
      if (!overrideText) {
        setInput(textToSend);
      }
    } finally {
      setLoading(false);
    }
  };

  const deleteMessage = (id: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== id));
  };

  const clearAll = async () => {
    if (sessionId && user?.id) {
      try {
        await api.delete(`/api/chat/sessions/${sessionId}?user_id=${user.id}`);
      } catch (e) {
        console.warn("[Chat] Session delete notice:", e);
      }
    }
    setMessages([]);
    setError(null);
    setSessionId(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-8rem)] max-w-5xl mx-auto w-full -my-3 md:-my-4 overflow-hidden">
      {/* 1. Fixed Header Area */}
      <div className="shrink-0 pb-3 border-b-2 border-[#1d1b2e]/15 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#ffc53d] border-2 border-[#1d1b2e] flex items-center justify-center text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]">
            <Bot className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-display font-bold text-[#1d1b2e] tracking-tight">
                AI Learning Assistant
              </h1>
              <span className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border-2 ${
                aiStatusInfo.online
                  ? "bg-[#2fb27a]/20 text-[#1d1b2e] border-[#2fb27a]"
                  : "bg-red-100 text-red-800 border-red-400"
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${aiStatusInfo.online ? "bg-[#2fb27a] animate-pulse" : "bg-red-600"}`} />
                <span>{lastAiMeta?.provider ? `${lastAiMeta.provider.toUpperCase()}${lastAiMeta.fallback_used ? " (Fallback)" : ""}` : aiStatusInfo.label}</span>
              </span>
            </div>
            <p className="text-xs text-[#5b5670] hidden sm:block font-medium">
              {lastAiMeta?.fallback_used && lastAiMeta.fallback_from
                ? `Switched from ${lastAiMeta.fallback_from} → ${lastAiMeta.provider} automatically`
                : "Adaptive reasoning • Gemini + Groq Dual Router"}
            </p>
          </div>
        </div>

        {/* Toolbar: Provider + Mode Selector + RAG Toggle + Clear */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <select
              aria-label="Select AI Provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="h-9 px-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-xs font-bold text-[#1d1b2e] focus:outline-none transition-all cursor-pointer"
            >
              <option value="auto">Auto (Dual AI)</option>
              {aiStatusInfo.providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          {/* Mode Selector */}
          <div className="relative">
            <select
              aria-label="Select AI Tutor Mode"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="h-9 px-3 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-xs font-bold text-[#1d1b2e] focus:outline-none transition-all cursor-pointer"
            >
              {CHAT_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* RAG Knowledge Base Toggle */}
          <button
            type="button"
            onClick={() => setUseRag(!useRag)}
            className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] cursor-pointer ${
              useRag
                ? "bg-[#ffc53d] text-[#1d1b2e]"
                : "bg-[#fffdf7] text-[#3c3852] hover:bg-[#fff1c2]"
            }`}
            title="Ground AI answers in your uploaded MSBTE documents"
          >
            <BookOpen className="w-3.5 h-3.5 stroke-[2.2]" />
            <span className="hidden sm:inline">RAG</span>
          </button>

          {/* Clear Conversation */}
          {messages.length > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="h-9 px-3 rounded-xl text-xs font-bold text-[#1d1b2e] bg-[#fffdf7] hover:bg-red-50 hover:text-red-600 border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] hover:border-red-600 flex items-center gap-1.5 transition-all cursor-pointer"
              title="Clear all messages in this conversation"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Scrollable Conversation / Empty State Area */}
      <div className="flex-1 min-h-0 overflow-y-auto px-1 md:px-3 py-4 space-y-4">
        {messages.length === 0 ? (
          /* Redesigned Empty State */
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-6 max-w-2xl mx-auto my-auto space-y-6">
            {/* Ambient Illustration */}
            <div className="relative">
              <div className="w-16 h-16 rounded-3xl bg-[#fff1c2] border-[2.5px] border-[#1d1b2e] flex items-center justify-center text-[#1d1b2e] shadow-[0_4px_0_#1d1b2e]">
                <Brain className="w-8 h-8 stroke-[2.2]" />
              </div>
              <div className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-[#ffc53d] border-2 border-[#1d1b2e] flex items-center justify-center text-xs text-[#1d1b2e] font-black shadow-[0_1px_0_#1d1b2e]">
                <Sparkles className="w-3.5 h-3.5 stroke-[2.5]" />
              </div>
            </div>

            {/* Heading & Supporting Text */}
            <div className="space-y-1.5 max-w-md">
              <h2 className="text-xl sm:text-2xl font-display font-bold text-[#1d1b2e] tracking-tight">
                Your AI Learning Assistant
              </h2>
              <p className="text-xs sm:text-sm text-[#5b5670] leading-relaxed font-medium">
                Ask anything about your subjects, upload learning materials where supported, or get help preparing for exams.
              </p>
            </div>

            {/* Suggested Prompt Cards */}
            <div className="w-full space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5b5670] font-display text-center">
                Suggested Prompts
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left">
                {SUGGESTED_PROMPTS.map((p, idx) => {
                  const Icon = p.icon;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => sendMessage(p.title)}
                      className="p-3.5 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] hover:shadow-[0_5px_0_#1d1b2e] hover:-translate-y-0.5 hover:bg-[#fff1c2] transition-all flex items-start gap-3 group text-left cursor-pointer"
                    >
                      <div className="w-8 h-8 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] group-hover:bg-[#ffc53d] flex items-center justify-center text-[#1d1b2e] shrink-0 mt-0.5 transition-colors shadow-[0_1px_0_#1d1b2e]">
                        <Icon className="w-4 h-4 stroke-[2]" />
                      </div>
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#1d1b2e] group-hover:text-[#1d1b2e] transition-colors truncate">
                          {p.title}
                        </p>
                        <p className="text-[11px] text-[#5b5670] line-clamp-1 leading-normal font-medium">
                          {p.desc}
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#5b5670] group-hover:text-[#1d1b2e] group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Active Messages */
          <div className="space-y-4">
            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.2 }}
                >
                  <ChatBubble
                    id={m.id}
                    role={m.role}
                    content={m.content}
                    timestamp={m.timestamp}
                    citations={m.citations}
                    onDelete={() => deleteMessage(m.id)}
                  />
                </motion.div>
              ))}
            </AnimatePresence>

            {/* AI Responding Indicator */}
            {loading && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex gap-3 items-start"
              >
                <div className="w-9 h-9 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-[#1d1b2e] flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 animate-pulse stroke-[2.5]" />
                </div>
                <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#ffc53d] border border-[#1d1b2e] animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-2 h-2 rounded-full bg-[#ffc53d] border border-[#1d1b2e] animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-2 h-2 rounded-full bg-[#ffc53d] border border-[#1d1b2e] animate-bounce" style={{ animationDelay: "300ms" }} />
                  <span className="text-xs text-[#5b5670] ml-1.5 font-bold">Thinking...</span>
                </div>
              </motion.div>
            )}

            {/* Error Notification with Retry */}
            {error && (
              <div className="p-3.5 rounded-2xl bg-red-100 border-2 border-red-500 shadow-[0_2px_0_#ef4444] flex items-center justify-between text-xs font-bold text-red-900">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => sendMessage()}
                  className="flex items-center gap-1 font-bold text-red-700 hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* 3. Redesigned Message Composer */}
      <div className="shrink-0 pt-2 pb-1">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] focus-within:shadow-[0_8px_0_#1d1b2e] p-3 transition-all space-y-2 text-[#1d1b2e]"
        >
          {/* Multiline auto-expanding textarea */}
          <textarea
            ref={textareaRef}
            id="chat-input"
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading}
            placeholder="Ask your AI learning twin... (Shift+Enter for newline)"
            className="w-full px-2 py-1 bg-transparent text-xs sm:text-sm text-[#1d1b2e] font-medium placeholder:text-[#5b5670]/60 focus:outline-none resize-none leading-relaxed min-h-[40px] max-h-36"
          />

          {/* Composer Footer Actions */}
          <div className="flex items-center justify-between pt-2 border-t-2 border-[#1d1b2e]/10">
            {/* Status tags */}
            <div className="flex items-center gap-2 text-[11px] text-[#5b5670] font-bold">
              <span className="hidden sm:inline-flex items-center gap-1 text-[#1d1b2e] font-display">
                <Sparkles className="w-3 h-3 text-[#ffc53d] stroke-[2.5]" />
                <span>{CHAT_MODES.find((m) => m.id === mode)?.label}</span>
              </span>
              {useRag && (
                <span className="hidden md:inline-flex items-center gap-1 text-[#2fb27a] font-display">
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Knowledge Grounded</span>
                </span>
              )}
            </div>

            {/* Right Tools & Send Button */}
            <div className="flex items-center gap-2">
              {input.length > 0 && (
                <span className="text-[10px] font-mono text-[#5b5670] mr-1 hidden sm:inline font-bold">
                  {input.length} chars
                </span>
              )}

              <button
                id="chat-send"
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
          </div>
        </form>
      </div>
    </div>
  );
}
