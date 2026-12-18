"use client";

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useVoice, AdaState } from "@/hooks/useVoice";
import { Button, IconButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  Mic,
  MicOff,
  Square,
  Volume2,
  VolumeX,
  X,
  Send,
  RotateCcw,
  Sparkles,
  Compass,
  AlertCircle,
  Radio,
} from "lucide-react";

interface AdaAssistantModalProps {
  open: boolean;
  onClose: () => void;
  documentContext?: {
    id?: string;
    title?: string;
    content?: string;
  };
}

export default function AdaAssistantModal({
  open,
  onClose,
  documentContext,
}: AdaAssistantModalProps) {
  const [inputText, setInputText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const {
    state,
    transcript,
    messages,
    language,
    setLanguage,
    speechEnabled,
    setSpeechEnabled,
    errorMessage,
    startListening,
    stopListening,
    stopSpeaking,
    sendQuery,
    clearConversation,
  } = useVoice({
    documentContext,
    onCommand: (cmd) => {
      if (cmd.type === "navigate") {
        setTimeout(onClose, 1200);
      }
    },
  });

  // Auto-scroll messages
  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, transcript, open]);

  // Handle text submit
  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    sendQuery(inputText.trim());
    setInputText("");
  };

  const getStatusBadge = (s: AdaState) => {
    switch (s) {
      case "listening":
        return (
          <Badge variant="brand" size="sm" icon={<Radio className="w-3 h-3 animate-pulse" />}>
            LISTENING
          </Badge>
        );
      case "processing":
        return (
          <Badge variant="default" size="sm" icon={<Sparkles className="w-3 h-3 animate-spin" />}>
            THINKING
          </Badge>
        );
      case "speaking":
        return (
          <Badge variant="success" size="sm" icon={<Volume2 className="w-3 h-3 animate-bounce" />}>
            SPEAKING
          </Badge>
        );
      case "error":
        return (
          <Badge variant="danger" size="sm" icon={<AlertCircle className="w-3 h-3" />}>
            ERROR
          </Badge>
        );
      default:
        return (
          <Badge variant="neutral" size="sm">
            READY
          </Badge>
        );
    }
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-[#1d1b2e]/60 backdrop-blur-sm"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-2xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] rounded-3xl shadow-[0_10px_0_#1d1b2e] flex flex-col max-h-[88vh] overflow-hidden z-10"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-3.5 border-b-2 border-[#1d1b2e]/10 bg-[#fff1c2]">
            <div className="flex items-center gap-3">
              <div className="relative flex items-center justify-center w-8 h-8 rounded-xl bg-[#ffc53d] border-2 border-[#1d1b2e] text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]">
                <Sparkles className="w-4 h-4" />
                {state === "listening" && (
                  <span className="absolute -inset-1 rounded-xl bg-[#ffc53d]/40 animate-ping pointer-events-none" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-display font-bold text-[#1d1b2e] tracking-tight">
                    ADA Voice Assistant
                  </h2>
                  {getStatusBadge(state)}
                </div>
                <p className="text-[11px] text-[#5b5670] font-medium">
                  {documentContext?.title
                    ? `Context: ${documentContext.title}`
                    : "Anvix Adaptive Digital Assistant"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Language Selector */}
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as any)}
                className="h-8 px-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-xs font-bold text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] focus:outline-none cursor-pointer"
                title="Select language"
              >
                <option value="en">English (India)</option>
                <option value="hi">हिंदी (Hindi)</option>
                <option value="mr">मराठी (Marathi)</option>
              </select>

              {/* TTS Mute Toggle */}
              <IconButton
                variant="ghost"
                size="sm"
                icon={speechEnabled ? <Volume2 className="w-4 h-4 text-[#1d1b2e]" /> : <VolumeX className="w-4 h-4 text-[#5b5670]" />}
                onClick={() => setSpeechEnabled(!speechEnabled)}
                aria-label={speechEnabled ? "Mute voice replies" : "Unmute voice replies"}
                title={speechEnabled ? "Voice output enabled" : "Voice output muted"}
              />

              {/* Clear conversation */}
              <IconButton
                variant="ghost"
                size="sm"
                icon={<RotateCcw className="w-3.5 h-3.5 text-[#1d1b2e]" />}
                onClick={clearConversation}
                aria-label="Reset conversation"
                title="Clear conversation"
              />

              {/* Close */}
              <IconButton
                variant="ghost"
                size="sm"
                icon={<X className="w-4 h-4 text-[#1d1b2e]" />}
                onClick={onClose}
                aria-label="Close ADA Assistant"
              />
            </div>
          </div>

          {/* Voice Wave Animation Hero Banner */}
          <div className="relative py-6 px-6 bg-[#fff7e8] flex flex-col items-center justify-center border-b-2 border-[#1d1b2e]/10 overflow-hidden">
            {/* Ambient Coral / Electric glow */}
            <div className="absolute w-48 h-48 rounded-full bg-[#ffc53d]/20 blur-3xl pointer-events-none" />

            {/* Visualizer bars */}
            <div className="flex items-center justify-center gap-2 h-12 my-1">
              {[40, 70, 100, 60, 85, 45, 95, 65, 35].map((h, i) => {
                const isActive = state === "listening" || state === "speaking";
                return (
                  <motion.div
                    key={i}
                    animate={{
                      height: isActive ? [12, (h * 0.45), 16, (h * 0.4), 10] : 8,
                      backgroundColor:
                        state === "listening"
                          ? "#ffc53d"
                          : state === "speaking"
                            ? "#2fb27a"
                            : "#1d1b2e",
                    }}
                    transition={{
                      repeat: Infinity,
                      duration: 0.8 + (i % 3) * 0.2,
                      ease: "easeInOut",
                    }}
                    className="w-1.5 rounded-full border border-[#1d1b2e]"
                  />
                );
              })}
            </div>

            {/* State subtext */}
            <p className="text-xs text-[#5b5670] mt-1.5 text-center font-bold">
              {state === "listening"
                ? "Listening... Speak naturally"
                : state === "processing"
                  ? "Processing your question..."
                  : state === "speaking"
                    ? "ADA is speaking... Click Stop to interrupt"
                    : "Tap the microphone or type below to ask ADA"}
            </p>

            {/* Interim live transcript */}
            {transcript && state === "listening" && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-2.5 px-3.5 py-1.5 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-xs font-bold text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] max-w-md text-center"
              >
                &ldquo;{transcript}&rdquo;
              </motion.div>
            )}
          </div>

          {/* Conversation Messages Stream */}
          <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-3.5 min-h-[180px] max-h-[320px]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs sm:text-[13px] leading-relaxed border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] ${
                    m.role === "user"
                      ? "bg-[#ffc53d] text-[#1d1b2e]"
                      : "bg-[#fff1c2] text-[#1d1b2e]"
                  }`}
                >
                  <p className="font-medium">{m.text}</p>
                  {m.command && (
                    <div className="mt-2 pt-2 border-t-2 border-[#1d1b2e]/20 flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#1d1b2e]">
                      <Compass className="w-3 h-3" />
                      <span>Action: {m.command.description || m.command.type}</span>
                    </div>
                  )}
                </div>
                <span className="text-[10px] text-[#5b5670] font-bold mt-1 px-1">{m.timestamp}</span>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Error Banner */}
          {errorMessage && (
            <div className="mx-4 mb-2 p-2.5 rounded-xl bg-[#fee2e2] border-2 border-[#dc2626] flex items-center justify-between text-xs text-[#dc2626] font-bold shadow-[0_2px_0_#dc2626]">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <button
                onClick={() => startListening()}
                className="underline hover:opacity-80 font-bold shrink-0 ml-2"
              >
                Retry
              </button>
            </div>
          )}

          {/* Suggested Quick Commands */}
          <div className="px-4 py-2.5 border-t-2 border-[#1d1b2e]/10 bg-[#fff7e8] flex items-center gap-2 overflow-x-auto no-scrollbar">
            <span className="text-[11px] text-[#5b5670] shrink-0 font-bold">Quick Prompts:</span>
            {[
              { label: "Open study workspace", text: "Open the study workspace" },
              { label: "Explain simply", text: "Explain this topic simply" },
              { label: "Exam questions", text: "Generate exam practice questions" },
              { label: "Go to dashboard", text: "Open my dashboard" },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => sendQuery(p.text)}
                className="px-3 py-1 rounded-xl bg-[#fffdf7] hover:bg-[#fff1c2] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-[11px] font-bold text-[#1d1b2e] whitespace-nowrap transition-colors shrink-0"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Bottom Interactive Control Footer */}
          <div className="p-4 border-t-2 border-[#1d1b2e]/10 bg-[#fffdf7] flex items-center gap-3">
            {/* Primary Voice Mic Button */}
            {state === "listening" ? (
              <Button
                variant="brand"
                size="md"
                onClick={stopListening}
                icon={<MicOff className="w-4 h-4 animate-pulse text-[#1d1b2e]" />}
                className="shrink-0 font-bold"
              >
                Stop
              </Button>
            ) : state === "speaking" ? (
              <Button
                variant="destructive"
                size="md"
                onClick={stopSpeaking}
                icon={<Square className="w-4 h-4" />}
                className="shrink-0 font-bold"
              >
                Interrupt
              </Button>
            ) : (
              <Button
                variant="brand"
                size="md"
                onClick={startListening}
                disabled={false}
                icon={<Mic className="w-4 h-4 text-[#1d1b2e]" />}
                className="shrink-0 font-bold"
              >
                Speak
              </Button>
            )}

            {/* Text Input Fallback */}
            <form onSubmit={handleTextSubmit} className="flex-1 flex items-center gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Or type a question for ADA..."
                disabled={state === "processing"}
                className="flex-1 h-10 px-3.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-sm font-bold text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] placeholder:text-[#5b5670] focus:outline-none focus:ring-2 focus:ring-[#ffc53d]"
              />
              <IconButton
                type="submit"
                variant="secondary"
                size="md"
                disabled={!inputText.trim() || state === "processing"}
                icon={<Send className="w-4 h-4 text-[#1d1b2e]" />}
                aria-label="Send query to ADA"
              />
            </form>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
