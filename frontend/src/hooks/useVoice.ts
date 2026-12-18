"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { api } from "@/lib/api";
import { useRouter } from "next/navigation";

export type AdaState = "idle" | "listening" | "processing" | "speaking" | "paused" | "error";

export interface AdaMessage {
  id: string;
  role: "user" | "ada";
  text: string;
  timestamp: string;
  command?: any;
}

export interface UseVoiceOptions {
  onCommand?: (command: any) => void;
  documentContext?: {
    id?: string;
    title?: string;
    content?: string;
  };
}

const STORAGE_KEY = "anvix_ada_history";

export function useVoice({ onCommand, documentContext }: UseVoiceOptions = {}) {
  const router = useRouter();
  const [state, setState] = useState<AdaState>("idle");
  const [transcript, setTranscript] = useState("");
  const [language, setLanguage] = useState<"en" | "mr" | "hi">("en");
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [speechEnabled, setSpeechEnabled] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isWebSpeechSupported, setIsWebSpeechSupported] = useState(true);
  const [isRecordingMedia, setIsRecordingMedia] = useState(false);

  const [messages, setMessages] = useState<AdaMessage[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {}
    }
    return [
      {
        id: "ada-intro",
        role: "ada",
        text: "Hello! I am ADA, your Anvix Adaptive Digital Assistant. You can speak naturally, ask questions about your study materials, or say voice commands like 'Open study workspace'. How can I help your learning today?",
        timestamp: "Just now",
      },
    ];
  });

  const recognitionRef = useRef<any>(null);
  const synthRef = useRef<SpeechSynthesis | null>(null);
  const stateRef = useRef<AdaState>(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Sync to local storage
  useEffect(() => {
    if (typeof window !== "undefined" && messages.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-20)));
      } catch {}
    }
  }, [messages]);

  // Check browser speech capabilities
  useEffect(() => {
    if (typeof window !== "undefined") {
      synthRef.current = window.speechSynthesis || null;

      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (!SpeechRecognition) {
        setIsWebSpeechSupported(false);
      }
    }
  }, []);

  // Stop speaking
  const stopSpeaking = useCallback(() => {
    if (synthRef.current) {
      synthRef.current.cancel();
      currentUtteranceRef.current = null;
    }
    if (state === "speaking" || state === "paused") {
      setState("idle");
    }
  }, [state]);

  // Pause / Resume speech
  const pauseSpeaking = useCallback(() => {
    if (synthRef.current && synthRef.current.speaking) {
      synthRef.current.pause();
      setState("paused");
    }
  }, []);

  const resumeSpeaking = useCallback(() => {
    if (synthRef.current && synthRef.current.paused) {
      synthRef.current.resume();
      setState("speaking");
    }
  }, []);

  // Speak text via SpeechSynthesis
  const speakText = useCallback(
    (text: string, lang: "en" | "mr" | "hi") => {
      if (!speechEnabled || !synthRef.current) return;

      synthRef.current.cancel();

      // Clean text of markdown and non-verbal tokens for crisp speech
      const cleanText = text
        .replace(/[#*`_~[\]]/g, "")
        .replace(/\(.*?\)/g, "")
        .replace(/:/g, ". ")
        .trim();

      if (!cleanText) return;

      const utterance = new SpeechSynthesisUtterance(cleanText);
      currentUtteranceRef.current = utterance;

      utterance.lang = lang === "mr" ? "mr-IN" : lang === "hi" ? "hi-IN" : "en-US";
      utterance.rate = speechRate;
      utterance.pitch = 1.0;

      // Select natural voice if available
      const voices = synthRef.current.getVoices();
      if (voices.length > 0) {
        const matchingVoice = voices.find(
          (v) =>
            v.lang.toLowerCase().startsWith(utterance.lang.toLowerCase()) ||
            (lang === "en" && (v.name.includes("Google") || v.name.includes("Natural") || v.name.includes("Samantha")))
        );
        if (matchingVoice) {
          utterance.voice = matchingVoice;
        }
      }

      utterance.onstart = () => {
        setState("speaking");
      };

      utterance.onend = () => {
        setState("idle");
        currentUtteranceRef.current = null;
      };

      utterance.onerror = (e) => {
        console.warn("[ADA TTS error]", e);
        setState("idle");
        currentUtteranceRef.current = null;
      };

      synthRef.current.speak(utterance);
    },
    [speechEnabled, speechRate]
  );

  // Send query to ADA backend
  const sendQuery = useCallback(
    async (text: string) => {
      if (!text.trim()) return;

      stopSpeaking();

      const userMsg: AdaMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        text: text.trim(),
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, userMsg]);
      setState("processing");
      setErrorMessage(null);

      try {
        const payload: any = {
          message: text.trim(),
          language,
        };

        if (documentContext?.id) {
          payload.document_id = documentContext.id;
        }
        if (documentContext?.title) {
          payload.material_title = documentContext.title;
        }
        if (documentContext?.content) {
          payload.material_content = documentContext.content;
        }

        const res = await api.post<any>("/api/chat/ada", payload);
        const reply = res?.reply || "I have processed your query.";
        const command = res?.command;

        const adaMsg: AdaMessage = {
          id: `ada-${Date.now()}`,
          role: "ada",
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          command,
        };

        setMessages((prev) => [...prev, adaMsg]);

        // Handle navigation command
        if (command && command.type === "navigate" && command.target) {
          setTimeout(() => {
            router.push(command.target);
          }, 1200);
        }

        // Trigger callback for study actions (e.g. summarize, exam_questions)
        if (command && onCommand) {
          onCommand(command);
        }

        // Speak reply
        if (speechEnabled) {
          speakText(reply, language);
        } else {
          setState("idle");
        }
      } catch (err: any) {
        console.error("[ADA Error]", err);
        const fallbackText = "I encountered an error connecting to the AI brain. Please try again.";
        const adaErrorMsg: AdaMessage = {
          id: `ada-err-${Date.now()}`,
          role: "ada",
          text: fallbackText,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };
        setMessages((prev) => [...prev, adaErrorMsg]);
        setErrorMessage("Connection to ADA AI service failed. You can retry speaking or typing.");
        setState("error");
      }
    },
    [documentContext, language, onCommand, router, speakText, speechEnabled, stopSpeaking]
  );

  // Backend Whisper Audio Recording Fallback (for browsers without Web Speech API)
  const startMediaRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        setIsRecordingMedia(false);
        setState("processing");

        // Upload to /api/chat/voice Whisper endpoint
        try {
          const formData = new FormData();
          formData.append("file", audioBlob, "ada_voice_note.webm");
          const voiceRes = await api.upload<any>("/api/chat/voice", formData);
          const transcribedText = voiceRes?.text;
          if (transcribedText) {
            sendQuery(transcribedText);
          } else {
            setErrorMessage("No speech was recognized in the audio clip.");
            setState("error");
          }
        } catch (e: any) {
          console.error("[Whisper Voice Upload Error]", e);
          setErrorMessage("Cloud speech transcription failed. Please try typing.");
          setState("error");
        }
      };

      mediaRecorder.start();
      setIsRecordingMedia(true);
      setState("listening");
      setErrorMessage(null);
    } catch (err: any) {
      console.warn("[MediaRecorder error]", err);
      setErrorMessage("Microphone access was denied. Please allow microphone permissions in your browser.");
      setState("error");
    }
  }, [sendQuery]);

  const stopMediaRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  // Web Speech API Start Listening
  const startListening = useCallback(() => {
    stopSpeaking();

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    // If Web Speech API not available, use MediaRecorder + Whisper backend fallback
    if (!SpeechRecognition) {
      startMediaRecording();
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;

      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = language === "mr" ? "mr-IN" : language === "hi" ? "hi-IN" : "en-US";

      recognition.onstart = () => {
        setState("listening");
        setTranscript("");
        setErrorMessage(null);
      };

      recognition.onresult = (event: any) => {
        let currentText = "";
        for (let i = 0; i < event.results.length; i++) {
          currentText += event.results[i][0].transcript;
        }
        setTranscript(currentText);

        if (event.results[0].isFinal) {
          recognition.stop();
          sendQuery(currentText);
        }
      };

      recognition.onerror = (event: any) => {
        console.warn("[SpeechRecognition error]", event.error);
        if (event.error === "not-allowed") {
          setErrorMessage("Microphone permission was denied. Please allow microphone access in your browser settings.");
        } else if (event.error === "no-speech") {
          setErrorMessage("No speech was detected. Tap the microphone and speak your question.");
        } else if (event.error === "network") {
          // If browser network speech fails, fallback to MediaRecorder Whisper
          startMediaRecording();
          return;
        } else {
          setErrorMessage(`Speech recognition notice: ${event.error}`);
        }
        setState("error");
      };

      recognition.onend = () => {
        if (stateRef.current === "listening") {
          setState("idle");
        }
      };

      recognition.start();
    } catch (e: any) {
      console.warn("[SpeechRecognition failed, falling back to MediaRecorder]", e);
      startMediaRecording();
    }
  }, [language, sendQuery, startMediaRecording, stopSpeaking]);

  // Stop listening
  const stopListening = useCallback(() => {
    if (isRecordingMedia) {
      stopMediaRecording();
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (stateRef.current === "listening") {
      setState("idle");
    }
  }, [isRecordingMedia, stopMediaRecording]);

  // Clear conversation history
  const clearConversation = useCallback(() => {
    stopSpeaking();
    stopListening();
    const freshMessages: AdaMessage[] = [
      {
        id: `ada-fresh-${Date.now()}`,
        role: "ada",
        text: "Conversation cleared. What topic or concept would you like to explore next?",
        timestamp: "Just now",
      },
    ];
    setMessages(freshMessages);
    setState("idle");
    setTranscript("");
    setErrorMessage(null);
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
    }
  }, [stopListening, stopSpeaking]);

  return {
    state,
    transcript,
    messages,
    language,
    setLanguage,
    speechRate,
    setSpeechRate,
    speechEnabled,
    setSpeechEnabled,
    isWebSpeechSupported,
    errorMessage,
    startListening,
    stopListening,
    stopSpeaking,
    pauseSpeaking,
    resumeSpeaking,
    sendQuery,
    clearConversation,
  };
}
