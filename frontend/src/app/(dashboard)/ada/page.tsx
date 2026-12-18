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
  Send,
  RotateCcw,
  Sparkles,
  Compass,
  Radio,
  AlertCircle,
  Pause,
  Play,
  Settings2,
} from "lucide-react";

export default function AdaVoicePage() {
  const [inputText, setInputText] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const {
    state,
    transcript,
    messages,
    language,
    setLanguage,
    speechRate,
    setSpeechRate,
    speechEnabled,
    setSpeechEnabled,
    errorMessage,
    startListening,
    stopListening,
    stopSpeaking,
    pauseSpeaking,
    resumeSpeaking,
    sendQuery,
    clearConversation,
  } = useVoice();

  // Auto-scroll on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, transcript]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    sendQuery(inputText.trim());
    setInputText("");
  };

  const getStatusBadge = (s: AdaState) => {
    switch (s) {
      case "listening":
        return (
          <Badge variant="brand" size="md" icon={<Radio className="w-3.5 h-3.5 animate-pulse" />}>
            LISTENING
          </Badge>
        );
      case "processing":
        return (
          <Badge variant="default" size="md" icon={<Sparkles className="w-3.5 h-3.5 animate-spin" />}>
            THINKING
          </Badge>
        );
      case "speaking":
        return (
          <Badge variant="success" size="md" icon={<Volume2 className="w-3.5 h-3.5 animate-bounce" />}>
            SPEAKING
          </Badge>
        );
      case "paused":
        return (
          <Badge variant="warning" size="md" icon={<Pause className="w-3.5 h-3.5" />}>
            PAUSED
          </Badge>
        );
      case "error":
        return (
          <Badge variant="danger" size="md" icon={<AlertCircle className="w-3.5 h-3.5" />}>
            ERROR
          </Badge>
        );
      default:
        return (
          <Badge variant="neutral" size="md">
            STANDBY
          </Badge>
        );
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Top Cockpit Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e]">
        <div className="flex items-center gap-3.5">
          <div className="relative flex items-center justify-center w-12 h-12 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] shrink-0">
            <Sparkles className="w-6 h-6" />
            {state === "listening" && (
              <span className="absolute -inset-1 rounded-2xl bg-[#ffc53d]/40 animate-ping pointer-events-none" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-display font-bold text-[#1d1b2e] tracking-tight">
                ADA Voice Cockpit
              </h1>
              {getStatusBadge(state)}
            </div>
            <p className="text-xs sm:text-sm text-[#5b5670] font-medium mt-0.5">
              Adaptive Digital Assistant &bull; Hands-free voice learning twin
            </p>
          </div>
        </div>

        {/* Header Controls */}
        <div className="flex items-center gap-2">
          {/* Language Selector */}
          <div className="flex items-center p-1 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] gap-1 shadow-[0_2px_0_#1d1b2e]">
            {[
              { id: "en", label: "English" },
              { id: "hi", label: "हिंदी" },
              { id: "mr", label: "मराठी" },
            ].map((lang) => (
              <button
                key={lang.id}
                type="button"
                onClick={() => setLanguage(lang.id as any)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  language === lang.id
                    ? "bg-[#ffc53d] text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] border-2 border-[#1d1b2e]"
                    : "text-[#3c3852] hover:text-[#1d1b2e]"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>

          {/* Settings Toggle */}
          <IconButton
            variant={showSettings ? "primary" : "secondary"}
            size="md"
            icon={<Settings2 className="w-4 h-4 text-[#1d1b2e]" />}
            onClick={() => setShowSettings(!showSettings)}
            aria-label="Voice settings"
            title="Voice Settings"
          />

          {/* Reset */}
          <IconButton
            variant="secondary"
            size="md"
            icon={<RotateCcw className="w-4 h-4 text-[#1d1b2e]" />}
            onClick={clearConversation}
            aria-label="Clear conversation"
            title="Clear Conversation"
          />
        </div>
      </div>

      {/* Expandable Voice Settings Drawer */}
      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-5 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-4">
                <span className="text-[#1d1b2e] font-bold">Text-to-Speech Output:</span>
                <Button
                  variant={speechEnabled ? "brand" : "secondary"}
                  size="sm"
                  onClick={() => setSpeechEnabled(!speechEnabled)}
                  icon={speechEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                >
                  {speechEnabled ? "Voice Enabled" : "Voice Muted"}
                </Button>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[#1d1b2e] font-bold">Speech Rate:</span>
                {[0.8, 1.0, 1.2, 1.5].map((rate) => (
                  <button
                    key={rate}
                    onClick={() => setSpeechRate(rate)}
                    className={`px-3 py-1 rounded-xl text-xs font-mono font-bold border-2 border-[#1d1b2e] transition-all ${
                      speechRate === rate
                        ? "bg-[#ffc53d] text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]"
                        : "bg-[#fffdf7] text-[#1d1b2e] hover:bg-[#fff7e8]"
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Centerpiece Audio Visualizer Orb */}
      <div className="relative p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] flex flex-col items-center justify-center min-h-[220px] overflow-hidden">
        {/* Ambient neon radial wash */}
        <div
          className={`absolute w-72 h-72 rounded-full blur-3xl pointer-events-none transition-all duration-700 ${
            state === "listening"
              ? "bg-[#ffc53d]/30 scale-125"
              : state === "speaking"
              ? "bg-[#2fb27a]/25 scale-110"
              : "bg-[#fff1c2] scale-100"
          }`}
        />

        {/* Visualizer bars */}
        <div className="flex items-center justify-center gap-2.5 h-16 my-2 z-10">
          {[35, 65, 95, 50, 100, 75, 40, 85, 60, 90, 45, 70, 30].map((h, i) => {
            const isActive = state === "listening" || state === "speaking";
            return (
              <motion.div
                key={i}
                animate={{
                  height: isActive ? [12, (h * 0.55), 16, (h * 0.48), 10] : 10,
                  backgroundColor:
                    state === "listening"
                      ? "#ffc53d"
                      : state === "speaking"
                      ? "#2fb27a"
                      : "#1d1b2e",
                }}
                transition={{
                  repeat: Infinity,
                  duration: 0.75 + (i % 4) * 0.15,
                  ease: "easeInOut",
                }}
                className="w-2 rounded-full border border-[#1d1b2e]"
              />
            );
          })}
        </div>

        {/* Live speech transcription readout */}
        {transcript && state === "listening" ? (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-3 px-5 py-2.5 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-sm text-[#1d1b2e] font-bold max-w-lg text-center shadow-[0_3px_0_#1d1b2e] z-10"
          >
            &ldquo;{transcript}&rdquo;
          </motion.div>
        ) : (
          <p className="text-xs sm:text-sm text-[#5b5670] mt-3 font-bold text-center z-10">
            {state === "listening"
              ? "Listening to your voice... Speak naturally"
              : state === "processing"
              ? "Synthesizing answer from your AI Learning Twin..."
              : state === "speaking"
              ? "ADA is speaking your response aloud..."
              : state === "paused"
              ? "Speech paused. Tap resume or microphone to speak."
              : "Press the microphone button below or speak naturally"}
          </p>
        )}

        {/* Primary Voice Action Buttons */}
        <div className="flex items-center gap-3 mt-6 z-10">
          {state === "listening" ? (
            <Button
              variant="brand"
              size="lg"
              onClick={stopListening}
              icon={<MicOff className="w-5 h-5 animate-pulse text-[#1d1b2e]" />}
              className="px-6 font-bold"
            >
              Finish Speaking
            </Button>
          ) : state === "speaking" ? (
            <div className="flex items-center gap-2">
              <Button
                variant="destructive"
                size="lg"
                onClick={stopSpeaking}
                icon={<Square className="w-4 h-4" />}
                className="font-bold"
              >
                Interrupt
              </Button>
              <IconButton
                variant="secondary"
                size="lg"
                icon={<Pause className="w-4 h-4 text-[#1d1b2e]" />}
                onClick={pauseSpeaking}
                aria-label="Pause speech"
                title="Pause speech"
              />
            </div>
          ) : state === "paused" ? (
            <div className="flex items-center gap-2">
              <Button
                variant="brand"
                size="lg"
                onClick={resumeSpeaking}
                icon={<Play className="w-4 h-4 text-[#1d1b2e]" />}
                className="font-bold"
              >
                Resume
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={startListening}
                icon={<Mic className="w-4 h-4 text-[#1d1b2e]" />}
                className="font-bold"
              >
                New Voice Query
              </Button>
            </div>
          ) : (
            <Button
              variant="brand"
              size="lg"
              onClick={startListening}
              icon={<Mic className="w-5 h-5 text-[#1d1b2e]" />}
              className="px-8 font-bold text-base"
            >
              Start Speaking
            </Button>
          )}
        </div>
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="p-4 rounded-2xl bg-[#fee2e2] border-2 border-[#dc2626] shadow-[0_3px_0_#dc2626] flex items-center justify-between text-xs sm:text-sm text-[#dc2626] font-bold">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => startListening()}
            className="text-[#dc2626] border-2 border-[#dc2626] hover:bg-[#fca5a5]"
          >
            Retry Mic
          </Button>
        </div>
      )}

      {/* Quick Voice Command Prompts */}
      <div className="p-5 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] space-y-3">
        <div className="flex items-center justify-between text-xs text-[#5b5670] font-bold">
          <span>Supported Voice Commands</span>
          <span>Click or speak any command aloud</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { label: "Summarize Document", query: "Summarize this document" },
            { label: "Exam Questions", query: "Generate exam practice questions" },
            { label: "Explain Simply", query: "Explain Newton's third law simply" },
            { label: "Go to Study Workspace", query: "Open the study workspace" },
            { label: "Go to Learning Twin", query: "Go to my Learning Twin" },
            { label: "Open Scenario Simulator", query: "Open scenarios" },
            { label: "Open OCR Scanner", query: "Open OCR notes" },
          ].map((cmd) => (
            <button
              key={cmd.label}
              type="button"
              onClick={() => sendQuery(cmd.query)}
              className="px-3.5 py-2 rounded-xl bg-[#fff1c2] hover:bg-[#ffc53d] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-xs font-bold text-[#1d1b2e] transition-all flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#1d1b2e]" />
              <span>{cmd.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Live Conversation Transcript Feed */}
      <div className="p-6 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] space-y-4">
        <div className="flex items-center justify-between border-b-2 border-[#1d1b2e]/10 pb-3">
          <h2 className="text-base font-display font-bold text-[#1d1b2e]">
            Live Conversation Transcript
          </h2>
          <span className="text-xs text-[#5b5670] font-bold">
            {messages.length} exchanges
          </span>
        </div>

        <div className="space-y-3.5 max-h-[360px] overflow-y-auto pr-1">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${
                m.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] ${
                  m.role === "user"
                    ? "bg-[#ffc53d] text-[#1d1b2e]"
                    : "bg-[#fff1c2] text-[#1d1b2e]"
                }`}
              >
                <div className="flex items-center justify-between gap-4 mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#1d1b2e]/80">
                    {m.role === "user" ? "You (Voice/Text)" : "ADA Assistant"}
                  </span>
                  <span className="text-[10px] text-[#5b5670] font-bold">{m.timestamp}</span>
                </div>
                <p className="font-medium">{m.text}</p>
                {m.command && (
                  <div className="mt-2.5 pt-2 border-t-2 border-[#1d1b2e]/20 flex items-center gap-2 text-xs font-mono font-bold text-[#1d1b2e]">
                    <Compass className="w-3.5 h-3.5 shrink-0" />
                    <span>Triggered Action: {m.command.description || m.command.type}</span>
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Fallback Text Input Bar */}
      <div className="p-5 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e]">
        <form onSubmit={handleSubmit} className="flex items-center gap-3">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type your question if you prefer not to speak..."
            disabled={state === "processing"}
            className="flex-1 h-11 px-4 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-sm font-bold text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] placeholder:text-[#5b5670] focus:outline-none focus:ring-2 focus:ring-[#ffc53d]"
          />
          <Button
            type="submit"
            variant="brand"
            size="lg"
            disabled={!inputText.trim() || state === "processing"}
            loading={state === "processing"}
            icon={<Send className="w-4 h-4 text-[#1d1b2e]" />}
            className="font-bold"
          >
            Send
          </Button>
        </form>
      </div>
    </div>
  );
}
