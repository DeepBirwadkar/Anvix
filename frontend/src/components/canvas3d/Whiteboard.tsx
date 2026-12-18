"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import {
  Pen,
  Highlighter,
  Minus,
  Square,
  Circle,
  ArrowUpRight,
  Type,
  Eraser,
  ScanSearch,
  Trash2,
  Download,
  Undo,
  Redo,
  Sparkles,
  Save,
  FolderOpen,
  Grid,
  Maximize2,
  Minimize2,
  Brain,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  X,
  Loader2,
  RefreshCw,
  StickyNote,
  Volume2,
  VolumeX,
  Wand2,
  BookmarkPlus,
} from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";

const COLORS = [
  { name: "Deep Midnight Ink", value: "#1d1b2e" },
  { name: "Golden Yellow", value: "#ffc53d" },
  { name: "Mint Green", value: "#2fb27a" },
  { name: "Crimson Red", value: "#dc2626" },
  { name: "Royal Purple", value: "#7B5CF0" },
  { name: "Sky Blue", value: "#38bdf8" },
];

type ToolType =
  | "pen"
  | "highlighter"
  | "line"
  | "rect"
  | "circle"
  | "arrow"
  | "text"
  | "doubt"
  | "eraser";
type GridMode = "none" | "dots" | "grid";
type ReviewMode = "hint" | "check" | "explain" | "ocr";
type DepthMode = "new" | "normal" | "revision";
type TemplateType = "blank" | "axes" | "flowchart" | "derivative";

interface DrawCommand {
  type: "text" | "rect" | "circle" | "line" | "arrow" | "curve";
  x?: number;
  y?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  w?: number;
  h?: number;
  cx?: number;
  cy?: number;
  r?: number;
  text?: string;
  align?: "left" | "center" | "right";
  color?: string;
  points?: number[][];
}

interface LessonStep {
  step_number: number;
  title: string;
  formula?: string;
  explanation: string;
}

interface VisualLesson {
  detected_topic?: string;
  title?: string;
  spoken_explanation?: string;
  steps?: LessonStep[];
  draw_commands?: DrawCommand[];
}

interface AIReviewResult {
  detected_topic?: string;
  status?: string;
  pedagogical_feedback?: string;
  socratic_question?: string;
  next_recommended_step?: string;
}

interface ReviewTurn {
  id: string;
  mode: ReviewMode;
  question?: string;
  regionHint?: string;
  result: AIReviewResult;
}

interface SavedSession {
  id: string;
  title: string;
  topic?: string;
  thumbnail_url?: string;
  created_at: string;
}

export default function Whiteboard() {
  const { user } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokeSnapshotRef = useRef<ImageData | null>(null);
  const startPointRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const endPointRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hasInitializedRef = useRef(false);
  const lastActivityRef = useRef<number>(Date.now());
  const strokeCountSinceReviewRef = useRef<number>(0);

  // Drawing state
  const [isDrawing, setIsDrawing] = useState(false);
  const [tool, setTool] = useState<ToolType>("pen");
  const [color, setColor] = useState("#1d1b2e");
  const [lineWidth, setLineWidth] = useState(3);
  const [gridMode, setGridMode] = useState<GridMode>("dots");
  const [history, setHistory] = useState<ImageData[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [isExpanded, setIsExpanded] = useState(false);
  const [stuckNudge, setStuckNudge] = useState(false);

  // Floating Text Tool state
  const [textInputPos, setTextInputPos] = useState<{ x: number; y: number } | null>(null);
  const [textValue, setTextValue] = useState("");

  // Visual AI Board Lesson & Narration state (ChatTutor + HeyTutor synthesis)
  const [teachPrompt, setTeachPrompt] = useState("");
  const [teachLoading, setTeachLoading] = useState(false);
  const [activeLesson, setActiveLesson] = useState<VisualLesson | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [depthMode, setDepthMode] = useState<DepthMode>("normal");

  // AI Tutor Review & Doubt Region state (Agathon + ai-math-tutor synthesis)
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewMode, setReviewMode] = useState<ReviewMode>("hint");
  const [userPrompt, setUserPrompt] = useState("");
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewResult, setReviewResult] = useState<AIReviewResult | null>(null);
  const [reviewThread, setReviewThread] = useState<ReviewTurn[]>([]);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [memorySavedMsg, setMemorySavedMsg] = useState<string | null>(null);

  // Saved Sessions state
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [savedSessions, setSavedSessions] = useState<SavedSession[]>([]);
  const [saveTitle, setSaveTitle] = useState("");
  const [savingLoading, setSavingLoading] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  const speakNarration = useCallback(
    (text?: string) => {
      if (!voiceEnabled || !text || typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.02;
        window.speechSynthesis.speak(utter);
      } catch {}
    },
    [voiceEnabled]
  );

  // Idle / stuck detection nudge (Agathon-style non-blocking check)
  useEffect(() => {
    const timer = setInterval(() => {
      if (
        strokeCountSinceReviewRef.current >= 2 &&
        Date.now() - lastActivityRef.current > 25000 &&
        !showReviewModal &&
        !reviewLoading &&
        !teachLoading
      ) {
        setStuckNudge(true);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [showReviewModal, reviewLoading, teachLoading]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Helper to draw background grid pattern
  const renderBackground = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number, mode: GridMode) => {
      ctx.fillStyle = "#fffdf7";
      ctx.fillRect(0, 0, width, height);

      if (mode === "dots") {
        ctx.fillStyle = "rgba(29, 27, 46, 0.16)";
        const gap = 20;
        for (let x = gap; x < width; x += gap) {
          for (let y = gap; y < height; y += gap) {
            ctx.beginPath();
            ctx.arc(x, y, 1.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (mode === "grid") {
        ctx.strokeStyle = "rgba(29, 27, 46, 0.12)";
        ctx.lineWidth = 1;
        const gap = 24;
        for (let x = 0; x < width; x += gap) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
          ctx.stroke();
        }
        for (let y = 0; y < height; y += gap) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }
      }
    },
    []
  );

  // Initialize or resize Canvas while preserving existing strokes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let snapshotCanvas: HTMLCanvasElement | null = null;
    if (hasInitializedRef.current && canvas.width > 0 && canvas.height > 0) {
      snapshotCanvas = document.createElement("canvas");
      snapshotCanvas.width = canvas.width;
      snapshotCanvas.height = canvas.height;
      const snapCtx = snapshotCanvas.getContext("2d");
      snapCtx?.drawImage(canvas, 0, 0);
    }

    const rect = canvas.getBoundingClientRect();
    const dpr = 2;
    canvas.width = (rect.width || 720) * dpr;
    canvas.height = (isExpanded ? 540 : 420) * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);

    const displayW = canvas.width / dpr;
    const displayH = canvas.height / dpr;
    renderBackground(ctx, displayW, displayH, gridMode);

    if (snapshotCanvas) {
      ctx.drawImage(snapshotCanvas, 0, 0, displayW, displayH);
      const updated = ctx.getImageData(0, 0, canvas.width, canvas.height);
      setHistory((prev) => (prev.length > 0 ? [...prev.slice(-29), updated] : [updated]));
      setHistoryIndex((prev) => (prev >= 0 ? Math.min(prev + 1, 29) : 0));
    } else {
      const blank = ctx.getImageData(0, 0, canvas.width, canvas.height);
      setHistory([blank]);
      setHistoryIndex(0);
      hasInitializedRef.current = true;
    }
  }, [isExpanded, gridMode, renderBackground]);

  const saveState = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setHistory((prev) => {
      const next = [...prev.slice(0, historyIndex + 1), data].slice(-30);
      setHistoryIndex(next.length - 1);
      return next;
    });
  }, [historyIndex]);

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const newIdx = historyIndex - 1;
    ctx.putImageData(history[newIdx], 0, 0);
    setHistoryIndex(newIdx);
  }, [history, historyIndex]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const newIdx = historyIndex + 1;
    ctx.putImageData(history[newIdx], 0, 0);
    setHistoryIndex(newIdx);
  }, [history, historyIndex]);

  // Keyboard shortcuts for Undo / Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo]);

  const getCoordinates = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();

    if ("touches" in e) {
      const touch = e.touches[0] || e.changedTouches[0];
      return {
        x: touch.clientX - rect.left,
        y: touch.clientY - rect.top,
      };
    }
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const drawShape = (
    ctx: CanvasRenderingContext2D,
    shapeTool: ToolType,
    start: { x: number; y: number },
    end: { x: number; y: number }
  ) => {
    ctx.save();
    ctx.strokeStyle = shapeTool === "doubt" ? "#d97706" : color;
    ctx.lineWidth = shapeTool === "doubt" ? 2.5 : lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (shapeTool === "doubt") {
      ctx.setLineDash([6, 4]);
    }
    ctx.beginPath();

    if (shapeTool === "line") {
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
    } else if (shapeTool === "rect" || shapeTool === "doubt") {
      ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
      if (shapeTool === "doubt") {
        ctx.fillStyle = "rgba(255, 197, 61, 0.12)";
        ctx.fillRect(start.x, start.y, end.x - start.x, end.y - start.y);
      }
    } else if (shapeTool === "circle") {
      const rx = Math.abs(end.x - start.x) / 2;
      const ry = Math.abs(end.y - start.y) / 2;
      const cx = (start.x + end.x) / 2;
      const cy = (start.y + end.y) / 2;
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (shapeTool === "arrow") {
      const headLen = Math.max(10, lineWidth * 3.5);
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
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
    ctx.restore();
  };

  const commitTextToCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas || !textInputPos || !textValue.trim()) {
      setTextInputPos(null);
      setTextValue("");
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.fillStyle = color;
    const fontSize = Math.max(15, lineWidth * 4 + 8);
    ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
    ctx.textBaseline = "top";
    ctx.fillText(textValue.trim(), textInputPos.x, textInputPos.y);
    ctx.restore();

    setTextInputPos(null);
    setTextValue("");
    lastActivityRef.current = Date.now();
    strokeCountSinceReviewRef.current += 1;
    setStuckNudge(false);
    saveState();
  };

  // AI Review Handler (supports full board, OCR, or cropped Doubt Box region)
  const handleAIReview = useCallback(
    async (
      modeOverride?: ReviewMode,
      opts?: { croppedBase64?: string; regionHint?: string }
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const activeMode = modeOverride || reviewMode;
      const imageBase64 = canvas.toDataURL("image/png");
      setReviewLoading(true);
      setReviewError(null);
      setStuckNudge(false);
      strokeCountSinceReviewRef.current = 0;

      try {
        const asked = userPrompt.trim() || undefined;
        const res = await api.post<{ success: boolean; result: AIReviewResult; warning?: string }>(
          "/api/whiteboard/review",
          {
            image_base64: imageBase64,
            cropped_image_base64: opts?.croppedBase64,
            region_hint: opts?.regionHint,
            mode: activeMode,
            depth: depthMode,
            user_question: asked,
            user_id: user?.id,
          }
        );

        if (res?.result) {
          setReviewResult(res.result);
          setReviewThread((prev) => [
            ...prev,
            {
              id: `turn-${Date.now()}`,
              mode: activeMode,
              question: asked,
              regionHint: opts?.regionHint,
              result: res.result,
            },
          ]);
          setUserPrompt("");
          speakNarration(
            res.result.pedagogical_feedback || res.result.socratic_question
          );
        } else {
          throw new Error("No review feedback returned.");
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to analyze whiteboard.";
        setReviewError(msg);
      } finally {
        setReviewLoading(false);
      }
    },
    [depthMode, reviewMode, speakNarration, user?.id, userPrompt]
  );

  const startDrawing = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const coords = getCoordinates(e);
    lastActivityRef.current = Date.now();
    setStuckNudge(false);

    if (tool === "text") {
      setTextInputPos(coords);
      setTextValue("");
      return;
    }

    startPointRef.current = coords;
    endPointRef.current = coords;

    if (
      tool === "line" ||
      tool === "rect" ||
      tool === "circle" ||
      tool === "arrow" ||
      tool === "doubt"
    ) {
      strokeSnapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    } else {
      ctx.beginPath();
      ctx.moveTo(coords.x, coords.y);
    }
    setIsDrawing(true);
  };

  const draw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const coords = getCoordinates(e);
    endPointRef.current = coords;

    if (
      tool === "line" ||
      tool === "rect" ||
      tool === "circle" ||
      tool === "arrow" ||
      tool === "doubt"
    ) {
      if (strokeSnapshotRef.current) {
        ctx.putImageData(strokeSnapshotRef.current, 0, 0);
      }
      drawShape(ctx, tool, startPointRef.current, coords);
      return;
    }

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (tool === "eraser") {
      ctx.strokeStyle = "#fffdf7";
      ctx.lineWidth = lineWidth * 4;
    } else if (tool === "highlighter") {
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = color === "#1d1b2e" ? "#ffc53d" : color;
      ctx.lineWidth = lineWidth * 4.5;
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
    }

    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();
    ctx.restore();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);

    const canvas = canvasRef.current;
    if (tool === "doubt" && canvas) {
      // Crop the circled/highlighted region and launch Socratic Doubt Review on that exact area
      const ctx = canvas.getContext("2d");
      const snap = strokeSnapshotRef.current;
      const sx = Math.min(startPointRef.current.x, endPointRef.current.x);
      const sy = Math.min(startPointRef.current.y, endPointRef.current.y);
      const sw = Math.abs(endPointRef.current.x - startPointRef.current.x);
      const sh = Math.abs(endPointRef.current.y - startPointRef.current.y);

      if (snap && ctx) {
        // Restore clean canvas without persistent dashed selection overlay
        ctx.putImageData(snap, 0, 0);
      }
      strokeSnapshotRef.current = null;

      if (sw >= 24 && sh >= 24) {
        const dpr = 2;
        const cropCanvas = document.createElement("canvas");
        cropCanvas.width = Math.round(sw * dpr);
        cropCanvas.height = Math.round(sh * dpr);
        const cropCtx = cropCanvas.getContext("2d");
        cropCtx?.drawImage(
          canvas,
          sx * dpr,
          sy * dpr,
          sw * dpr,
          sh * dpr,
          0,
          0,
          cropCanvas.width,
          cropCanvas.height
        );
        const croppedBase64 = cropCanvas.toDataURL("image/png");
        setTool("pen");
        setShowReviewModal(true);
        setReviewMode("hint");
        handleAIReview("hint", {
          croppedBase64,
          regionHint: `Circled area at (${Math.round(sx)}, ${Math.round(sy)}) ${Math.round(sw)}x${Math.round(sh)}px`,
        });
      }
      return;
    }

    strokeSnapshotRef.current = null;
    lastActivityRef.current = Date.now();
    strokeCountSinceReviewRef.current += 1;
    saveState();
  };

  // Render normalized (0..100) AI visual commands step-by-step onto canvas
  const renderAICommandsAnimated = useCallback(
    async (commands: DrawCommand[]) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = 2;
      const displayW = canvas.width / dpr;
      const displayH = canvas.height / dpr;
      renderBackground(ctx, displayW, displayH, gridMode);

      const px = (v: number) => (v / 100) * displayW;
      const py = (v: number) => (v / 100) * displayH;

      for (const cmd of commands) {
        ctx.save();
        const strokeCol = cmd.color || "#1d1b2e";
        ctx.strokeStyle = strokeCol;
        ctx.fillStyle = strokeCol;
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        if (cmd.type === "rect" && cmd.x !== undefined && cmd.y !== undefined) {
          const rw = px(cmd.w ?? 20);
          const rh = py(cmd.h ?? 15);
          ctx.fillStyle =
            strokeCol === "#ffc53d" ? "rgba(255,197,61,0.25)" : "rgba(255,253,247,0.9)";
          ctx.beginPath();
          ctx.roundRect(px(cmd.x), py(cmd.y), rw, rh, 8);
          ctx.fill();
          ctx.stroke();
        } else if (cmd.type === "circle" && cmd.cx !== undefined && cmd.cy !== undefined) {
          ctx.beginPath();
          ctx.arc(px(cmd.cx), py(cmd.cy), Math.max(4, px(cmd.r ?? 5)), 0, Math.PI * 2);
          ctx.stroke();
        } else if (
          cmd.type === "line" &&
          cmd.x1 !== undefined &&
          cmd.y1 !== undefined &&
          cmd.x2 !== undefined &&
          cmd.y2 !== undefined
        ) {
          ctx.beginPath();
          ctx.moveTo(px(cmd.x1), py(cmd.y1));
          ctx.lineTo(px(cmd.x2), py(cmd.y2));
          ctx.stroke();
        } else if (
          cmd.type === "arrow" &&
          cmd.x1 !== undefined &&
          cmd.y1 !== undefined &&
          cmd.x2 !== undefined &&
          cmd.y2 !== undefined
        ) {
          const x1 = px(cmd.x1);
          const y1 = py(cmd.y1);
          const x2 = px(cmd.x2);
          const y2 = py(cmd.y2);
          const angle = Math.atan2(y2 - y1, x2 - x1);
          const head = 10;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
          ctx.stroke();
        } else if (cmd.type === "curve" && Array.isArray(cmd.points) && cmd.points.length > 1) {
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(px(cmd.points[0][0]), py(cmd.points[0][1]));
          for (let i = 1; i < cmd.points.length; i++) {
            ctx.lineTo(px(cmd.points[i][0]), py(cmd.points[i][1]));
          }
          ctx.stroke();
        } else if (cmd.type === "text" && cmd.text && cmd.x !== undefined && cmd.y !== undefined) {
          ctx.font = "700 13px Inter, system-ui, sans-serif";
          ctx.textBaseline = "middle";
          ctx.textAlign = cmd.align || "left";
          ctx.fillText(cmd.text, px(cmd.x), py(cmd.y));
        }

        ctx.restore();
        await new Promise((r) => setTimeout(r, 110));
      }

      saveState();
    },
    [gridMode, renderBackground, saveState]
  );

  // Teach on Board Handler (ChatTutor + HeyTutor visual lesson mode)
  const handleTeachOnBoard = async () => {
    const prompt = teachPrompt.trim();
    if (!prompt || teachLoading) return;

    setTeachLoading(true);
    setReviewError(null);
    setStuckNudge(false);

    try {
      const res = await api.post<{ success: boolean; lesson: VisualLesson }>(
        "/api/whiteboard/teach",
        {
          prompt,
          depth: depthMode,
          user_id: user?.id,
        }
      );
      if (res?.lesson) {
        setActiveLesson(res.lesson);
        speakNarration(res.lesson.spoken_explanation);
        if (res.lesson.draw_commands && res.lesson.draw_commands.length > 0) {
          await renderAICommandsAnimated(res.lesson.draw_commands);
        }
      }
    } catch (err: unknown) {
      setReviewError(err instanceof Error ? err.message : "Could not generate visual board lesson.");
    } finally {
      setTeachLoading(false);
    }
  };

  // Save lesson/feedback to OpenTutor-style Memory Bank
  const handleSaveToMemory = async (topicTitle: string, noteContent: string) => {
    try {
      await api.post("/api/memory/add", {
        user_id: user?.id,
        topic: topicTitle || "Whiteboard Concept",
        content: noteContent,
        tags: ["whiteboard", depthMode],
      });
      setMemorySavedMsg("Saved concept to Learning Twin Memory Bank!");
      setTimeout(() => setMemorySavedMsg(null), 3500);
    } catch {
      setReviewError("Failed to save note to Memory Bank.");
    }
  };

  const applyTemplate = (tpl: TemplateType) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    setTextInputPos(null);
    const displayW = canvas.width / 2;
    const displayH = canvas.height / 2;
    renderBackground(ctx, displayW, displayH, gridMode);

    ctx.save();
    ctx.strokeStyle = "#1d1b2e";
    ctx.fillStyle = "#1d1b2e";
    ctx.lineWidth = 2;
    ctx.font = "700 13px monospace";

    if (tpl === "axes") {
      const cx = displayW / 2;
      const cy = displayH / 2;
      ctx.beginPath();
      ctx.moveTo(40, cy);
      ctx.lineTo(displayW - 40, cy);
      ctx.moveTo(cx, 30);
      ctx.lineTo(cx, displayH - 30);
      ctx.stroke();
      ctx.fillText("x", displayW - 34, cy - 8);
      ctx.fillText("y", cx + 8, 36);
      ctx.fillText("(0,0)", cx + 6, cy + 16);
    } else if (tpl === "flowchart") {
      const cx = displayW / 2;
      ctx.strokeRect(cx - 80, 40, 160, 48);
      ctx.fillText("Input / State", cx - 50, 68);
      ctx.beginPath();
      ctx.moveTo(cx, 88);
      ctx.lineTo(cx, 130);
      ctx.stroke();
      ctx.strokeRect(cx - 95, 130, 190, 56);
      ctx.fillText("Process / Step ?", cx - 64, 162);
    } else if (tpl === "derivative") {
      ctx.font = "700 16px Inter, sans-serif";
      ctx.fillText("Problem Workspace:", 36, 42);
      ctx.font = "600 15px monospace";
      ctx.fillStyle = "#5b5670";
      ctx.fillText("Given:  ", 36, 84);
      ctx.fillText("Step 1: ", 36, 136);
      ctx.fillText("Step 2: ", 36, 188);
      ctx.beginPath();
      ctx.moveTo(36, 102);
      ctx.lineTo(displayW - 48, 102);
      ctx.strokeStyle = "rgba(29,27,46,0.18)";
      ctx.stroke();
    }

    ctx.restore();
    saveState();
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    setTextInputPos(null);
    setStuckNudge(false);
    strokeCountSinceReviewRef.current = 0;
    const displayW = canvas.width / 2;
    const displayH = canvas.height / 2;
    renderBackground(ctx, displayW, displayH, gridMode);
    saveState();
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `anvix-whiteboard-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  // Stamp AI Tutor feedback note directly onto canvas (ChatTutor visual-feedback loop)
  const stampTutorNoteOnBoard = (note: string) => {
    const canvas = canvasRef.current;
    if (!canvas || !note.trim()) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const displayW = canvas.width / 2;
    const boxW = Math.min(280, Math.max(200, displayW - 32));
    const boxX = displayW - boxW - 16;
    const boxY = 16;

    ctx.save();
    ctx.font = "600 12px Inter, system-ui, sans-serif";
    const words = note.trim().split(/\s+/);
    const lines: string[] = [];
    let currentLine = "";
    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width > boxW - 24) {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = candidate;
      }
      if (lines.length >= 4) break;
    }
    if (currentLine && lines.length < 4) lines.push(currentLine);

    const boxH = 38 + lines.length * 16;
    ctx.fillStyle = "#fff1c2";
    ctx.strokeStyle = "#1d1b2e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#1d1b2e";
    ctx.font = "700 11px monospace";
    ctx.fillText("ANVIX TUTOR HINT", boxX + 12, boxY + 20);

    ctx.font = "600 12px Inter, system-ui, sans-serif";
    lines.forEach((line, idx) => {
      ctx.fillText(line, boxX + 12, boxY + 38 + idx * 16);
    });
    ctx.restore();
    saveState();
  };

  // Save Whiteboard Session
  const handleSaveBoard = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dataUrl = canvas.toDataURL("image/png");
    setSavingLoading(true);
    setSaveSuccessMsg(null);

    try {
      await api.post("/api/whiteboard/save", {
        title:
          saveTitle.trim() ||
          `Whiteboard - ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
        canvas_data: dataUrl,
        user_id: user?.id,
        topic: activeLesson?.detected_topic || reviewResult?.detected_topic || "Math / Diagram",
      });
      setSaveSuccessMsg("Board saved successfully!");
      setSaveTitle("");
      setTimeout(() => setSaveSuccessMsg(null), 3000);
    } catch {
      setReviewError("Failed to save board session. Please verify you are signed in.");
    } finally {
      setSavingLoading(false);
    }
  };

  // Fetch Saved Boards
  const fetchSavedBoards = async () => {
    setShowSavedModal(true);
    try {
      const res = await api.get<{ sessions: SavedSession[] }>(
        `/api/whiteboard/list?user_id=${user?.id || ""}`
      );
      if (res?.sessions) {
        setSavedSessions(res.sessions);
      }
    } catch {
      setSavedSessions([]);
    }
  };

  // Load Saved Board to Canvas
  const loadSavedBoard = async (sessionId: string) => {
    try {
      const res = await api.get<{ canvas_data: string }>(
        `/api/whiteboard/${sessionId}?user_id=${user?.id || ""}`
      );
      if (!res?.canvas_data) return;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width / 2, canvas.height / 2);
        saveState();
        setShowSavedModal(false);
      };
      img.src = res.canvas_data;
    } catch {
      setReviewError("Failed to load whiteboard session.");
    }
  };

  // Delete Saved Board
  const deleteSavedBoard = async (sessionId: string) => {
    try {
      await api.delete(`/api/whiteboard/${sessionId}?user_id=${user?.id || ""}`);
      setSavedSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch {
      setReviewError("Could not delete session.");
    }
  };

  const toolItems: Array<{ id: ToolType; label: string; icon: React.ReactNode; title?: string }> = [
    { id: "pen", label: "Pen", icon: <Pen className="w-3.5 h-3.5" /> },
    { id: "highlighter", label: "Highlight", icon: <Highlighter className="w-3.5 h-3.5" /> },
    { id: "line", label: "Line", icon: <Minus className="w-3.5 h-3.5" /> },
    { id: "rect", label: "Box", icon: <Square className="w-3.5 h-3.5" /> },
    { id: "circle", label: "Circle", icon: <Circle className="w-3.5 h-3.5" /> },
    { id: "arrow", label: "Arrow", icon: <ArrowUpRight className="w-3.5 h-3.5" /> },
    { id: "text", label: "Text", icon: <Type className="w-3.5 h-3.5" /> },
    {
      id: "doubt",
      label: "Ask Doubt",
      icon: <ScanSearch className="w-3.5 h-3.5" />,
      title: "Drag a box over any step to ask the AI specifically about that spot",
    },
    { id: "eraser", label: "Eraser", icon: <Eraser className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className={`min-w-0 overflow-hidden rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-4 sm:p-5 space-y-4 shadow-[0_6px_0_#1d1b2e] transition-all ${
        isExpanded ? "col-span-full" : ""
      }`}
    >
      {/* Top Header / Mode Switchers */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-[#1d1b2e]/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] flex items-center justify-center text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] shrink-0">
            <Brain className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm text-[#1d1b2e] flex flex-wrap items-center gap-1.5">
              <span>Interactive AI Whiteboard Tutor</span>
              <span className="text-[10px] px-2 py-0.5 rounded-lg bg-[#ffc53d] text-[#1d1b2e] border border-[#1d1b2e] font-mono font-bold">
                Draws + Socratic Vision
              </span>
            </h3>
            <p className="text-[11px] text-[#5b5670] font-medium">
              Ask AI to draw a lesson, circle doubts on your work, or verify steps with Vision OCR
            </p>
          </div>
        </div>

        {/* Depth, Voice Toggle, Review & Persistence Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Tutor depth level"
            value={depthMode}
            onChange={(e) => setDepthMode(e.target.value as DepthMode)}
            className="px-2.5 py-1.5 rounded-xl border-2 border-[#1d1b2e] bg-[#fff1c2] text-[#1d1b2e] text-xs font-bold shadow-[0_2px_0_#1d1b2e] cursor-pointer"
          >
            <option value="new">Depth: New Topic</option>
            <option value="normal">Depth: Normal</option>
            <option value="revision">Depth: Exam Revision</option>
          </select>

          <IconButton
            variant={voiceEnabled ? "brand" : "secondary"}
            size="sm"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                window.speechSynthesis.cancel();
              }
            }}
            icon={voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            aria-label="Toggle voice tutor read-aloud"
            title={voiceEnabled ? "Voice Tutor: ON" : "Voice Tutor: OFF"}
          />

          <Button
            variant="brand"
            size="sm"
            onClick={() => {
              setShowReviewModal(true);
              if (!reviewResult) handleAIReview();
            }}
            icon={<Sparkles className="w-3.5 h-3.5" />}
          >
            Review with AI
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={fetchSavedBoards}
            icon={<FolderOpen className="w-3.5 h-3.5" />}
            title="Saved Sessions"
          >
            Saved
          </Button>

          <IconButton
            variant="secondary"
            size="sm"
            onClick={() => setIsExpanded(!isExpanded)}
            icon={isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            aria-label={isExpanded ? "Collapse" : "Expand"}
            title={isExpanded ? "Collapse Canvas" : "Expand Full View"}
          />
        </div>
      </div>

      {/* ChatTutor / HeyTutor "Teach on Board" Prompt Bar */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-[#fff7e8] p-2.5 rounded-2xl border-2 border-[#1d1b2e]">
        <Wand2 className="w-4 h-4 text-[#7B5CF0] shrink-0 ml-1" />
        <input
          type="text"
          value={teachPrompt}
          onChange={(e) => setTeachPrompt(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleTeachOnBoard()}
          placeholder="Ask AI to draw & teach on the board (e.g. Plot quadratic parabola, CPU scheduling, Ohm's Law)..."
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-[#fffdf7] border border-[#1d1b2e]/30 text-xs text-[#1d1b2e] font-medium focus:outline-none focus:border-[#1d1b2e]"
        />
        <Button
          variant="secondary"
          size="sm"
          onClick={handleTeachOnBoard}
          loading={teachLoading}
          icon={<Wand2 className="w-3.5 h-3.5" />}
        >
          Teach on Board
        </Button>
      </div>

      {/* Responsive Balanced Two-Row Drawing Toolbar */}
      <div className="space-y-2.5 bg-[#fff1c2] p-3 rounded-2xl border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-xs min-w-0">
        {/* Row 1: Drawing & Doubt Tools */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {toolItems.map((item) => (
            <Button
              key={item.id}
              variant={tool === item.id ? "brand" : "secondary"}
              size="sm"
              onClick={() => {
                setTool(item.id);
                setTextInputPos(null);
              }}
              title={item.title}
              icon={item.icon}
            >
              <span className="hidden sm:inline">{item.label}</span>
            </Button>
          ))}
        </div>

        <div className="h-[1.5px] bg-[#1d1b2e]/15" />

        {/* Row 2: Colors & Stroke (left) + Templates, Grid & Canvas Actions (right) */}
        <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5">
              {COLORS.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => {
                    setColor(c.value);
                    if (tool === "eraser" || tool === "doubt") setTool("pen");
                  }}
                  className={`w-6 h-6 rounded-full border-2 transition-transform shrink-0 ${
                    color === c.value && tool !== "eraser" && tool !== "doubt"
                      ? "scale-115 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]"
                      : "border-black/20 hover:scale-110"
                  }`}
                  style={{ backgroundColor: c.value }}
                  title={c.name}
                  aria-label={c.name}
                />
              ))}
            </div>

            <div className="h-5 w-[2px] bg-[#1d1b2e]/20 hidden sm:block" />

            <div className="flex items-center gap-2 text-[#1d1b2e] font-bold shrink-0">
              <span className="text-[11px] font-mono w-7">{lineWidth}px</span>
              <input
                type="range"
                min={1}
                max={10}
                value={lineWidth}
                onChange={(e) => setLineWidth(Number(e.target.value))}
                className="w-20 accent-[#1d1b2e] cursor-pointer"
                aria-label="Stroke width"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Canvas starter template"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  applyTemplate(e.target.value as TemplateType);
                  e.target.value = "";
                }
              }}
              className="h-8 px-2.5 rounded-lg border-[2px] border-[#1d1b2e] bg-[#fffdf7] text-[#1d1b2e] text-[11px] font-bold shadow-[0_2px_0_#1d1b2e] cursor-pointer"
            >
              <option value="" disabled>
                Templates
              </option>
              <option value="axes">X/Y Graph Axes</option>
              <option value="flowchart">Flowchart Box</option>
              <option value="derivative">Step Sheet</option>
              <option value="blank">Blank Grid</option>
            </select>

            <button
              type="button"
              onClick={() => {
                const nextMode: GridMode =
                  gridMode === "none" ? "dots" : gridMode === "dots" ? "grid" : "none";
                setGridMode(nextMode);
              }}
              className="h-8 flex items-center gap-1 px-2.5 rounded-lg border-[2px] border-[#1d1b2e] bg-[#fffdf7] hover:bg-[#fff7e8] text-[#1d1b2e] text-[11px] font-bold transition-all shadow-[0_2px_0_#1d1b2e]"
              title="Cycle Grid: Dots / Graph / Plain"
            >
              <Grid className="w-3.5 h-3.5 text-[#1d1b2e]" />
              <span className="capitalize">{gridMode}</span>
            </button>

            <IconButton
              variant="secondary"
              size="sm"
              onClick={handleUndo}
              disabled={historyIndex <= 0}
              icon={<Undo className="w-3.5 h-3.5" />}
              aria-label="Undo stroke"
              title="Undo (Ctrl+Z)"
            />

            <IconButton
              variant="secondary"
              size="sm"
              onClick={handleRedo}
              disabled={historyIndex >= history.length - 1}
              icon={<Redo className="w-3.5 h-3.5" />}
              aria-label="Redo stroke"
              title="Redo (Ctrl+Y)"
            />

            <IconButton
              variant="secondary"
              size="sm"
              onClick={clearCanvas}
              icon={<Trash2 className="w-3.5 h-3.5 text-[#dc2626]" />}
              aria-label="Clear canvas"
              title="Clear Canvas"
            />

            <IconButton
              variant="secondary"
              size="sm"
              onClick={handleDownload}
              icon={<Download className="w-3.5 h-3.5 text-[#1d1b2e]" />}
              aria-label="Download PNG"
              title="Download PNG"
            />
          </div>
        </div>
      </div>

      {tool === "doubt" && (
        <div className="px-3.5 py-2 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-xs font-bold text-[#1d1b2e] flex items-center justify-between gap-2">
          <span>Doubt Spotlight Active: Drag a rectangle over the exact step you are confused about.</span>
          <button
            type="button"
            onClick={() => setTool("pen")}
            className="text-[11px] underline text-[#5b5670] hover:text-[#1d1b2e]"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Drawing Canvas */}
      <div
        className={`relative w-full rounded-2xl overflow-hidden border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] bg-[#fffdf7] ${
          tool === "text" ? "cursor-text" : tool === "doubt" ? "cursor-zoom-in" : "cursor-crosshair"
        }`}
      >
        <canvas
          ref={canvasRef}
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
          className={`w-full block touch-none ${isExpanded ? "h-[540px]" : "h-[420px]"}`}
        />

        {/* Inline Floating Text Input */}
        {textInputPos && (
          <div
            style={{
              left: Math.max(8, textInputPos.x),
              top: Math.max(8, textInputPos.y - 14),
            }}
            className="absolute z-20 flex items-center gap-1 bg-[#fffdf7] p-1 rounded-xl border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e]"
          >
            <input
              type="text"
              autoFocus
              value={textValue}
              onChange={(e) => setTextValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitTextToCanvas();
                if (e.key === "Escape") {
                  setTextInputPos(null);
                  setTextValue("");
                }
              }}
              placeholder="Type math/label & Enter..."
              className="px-2 py-1 text-xs font-bold text-[#1d1b2e] bg-transparent focus:outline-none w-44"
            />
            <Button size="sm" variant="brand" onClick={commitTextToCanvas}>
              Add
            </Button>
          </div>
        )}
      </div>

      {/* Gentle Agathon-style Idle / Stuck Help Nudge */}
      {stuckNudge && (
        <div className="px-3.5 py-2.5 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[#1d1b2e]">
            Paused mid-step? Get a Socratic nudge or highlight any step with Ask Doubt.
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="brand"
              onClick={() => {
                setShowReviewModal(true);
                handleAIReview("hint");
              }}
            >
              Get Hint
            </Button>
            <button
              type="button"
              onClick={() => setStuckNudge(false)}
              className="text-[#5b5670] hover:text-[#1d1b2e] font-bold"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {memorySavedMsg && (
        <div className="px-3.5 py-2 rounded-xl bg-[#2fb27a]/15 border-2 border-[#2fb27a] text-[#1d1b2e] text-xs font-bold">
          {memorySavedMsg}
        </div>
      )}

      {/* Active Visual Lesson Steps Panel (when Teach on Board ran) */}
      {activeLesson && (
        <div className="p-4 rounded-2xl bg-[#fff7e8] border-2 border-[#1d1b2e] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-display font-bold text-sm text-[#1d1b2e]">
                {activeLesson.title || activeLesson.detected_topic}
              </h4>
              {activeLesson.spoken_explanation && (
                <p className="text-xs text-[#3c3852] mt-0.5 font-medium">
                  {activeLesson.spoken_explanation}
                </p>
              )}
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                handleSaveToMemory(
                  activeLesson.detected_topic || activeLesson.title || "Whiteboard Lesson",
                  [
                    activeLesson.spoken_explanation,
                    ...(activeLesson.steps || []).map(
                      (s) => `${s.step_number}. ${s.title} (${s.formula || ""}): ${s.explanation}`
                    ),
                  ]
                    .filter(Boolean)
                    .join("\n")
                )
              }
              icon={<BookmarkPlus className="w-3.5 h-3.5" />}
            >
              Save Concept to Memory
            </Button>
          </div>

          {activeLesson.steps && activeLesson.steps.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {activeLesson.steps.map((step) => (
                <div
                  key={step.step_number}
                  className="p-3 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-xs space-y-1 shadow-[0_2px_0_#1d1b2e]"
                >
                  <div className="font-bold text-[#1d1b2e]">
                    Step {step.step_number}: {step.title}
                  </div>
                  {step.formula && (
                    <div className="font-mono text-[11px] bg-[#fff1c2] px-2 py-0.5 rounded border border-[#1d1b2e]/30 text-[#1d1b2e]">
                      {step.formula}
                    </div>
                  )}
                  <p className="text-[#5b5670] font-medium">{step.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bottom Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#5b5670]">
        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
          <input
            type="text"
            placeholder="Name this board..."
            value={saveTitle}
            onChange={(e) => setSaveTitle(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-xs text-[#1d1b2e] font-medium focus:outline-none shadow-[0_2px_0_#1d1b2e] min-w-0 w-full sm:w-52"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={handleSaveBoard}
            loading={savingLoading}
            icon={<Save className="w-3.5 h-3.5 text-[#1d1b2e]" />}
          >
            Save Session
          </Button>
          {saveSuccessMsg && <span className="text-[#2fb27a] font-bold">{saveSuccessMsg}</span>}
        </div>

        <span className="font-mono text-[10px] text-[#5b5670] font-bold">
          High-DPI 2x &bull; Ctrl+Z Undo &bull; Vision Socratic Loop Active
        </span>
      </div>

      {/* ─── AI Socratic Review & OCR Drawer ─── */}
      {showReviewModal && (
        <div className="p-5 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] space-y-3.5 shadow-[0_6px_0_#1d1b2e] animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#ffc53d]" />
              <h4 className="font-display font-bold text-base text-[#1d1b2e]">
                Socratic AI Tutor Review
              </h4>
              {reviewResult?.detected_topic && (
                <Badge variant="brand" className="text-[10px] font-mono">
                  {reviewResult.detected_topic}
                </Badge>
              )}
            </div>
            <IconButton
              variant="ghost"
              size="sm"
              icon={<X className="w-3.5 h-3.5" />}
              onClick={() => setShowReviewModal(false)}
              aria-label="Close review"
            />
          </div>

          {/* 4-Mode Selector (Hint, Verify, Explain, OCR) */}
          <div className="flex items-center gap-2 flex-wrap">
            {(
              [
                { id: "hint", label: "Socratic Hint" },
                { id: "check", label: "Verify Steps" },
                { id: "explain", label: "Explain Concept" },
                { id: "ocr", label: "OCR Read Board" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setReviewMode(m.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${
                  reviewMode === m.id
                    ? m.id === "check"
                      ? "bg-[#2fb27a]/20 border-[#2fb27a] text-[#1d1b2e] shadow-[0_2px_0_#2fb27a]"
                      : "bg-[#ffc53d] border-[#1d1b2e] text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]"
                    : "bg-[#fff1c2] border-[#1d1b2e] text-[#1d1b2e]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Context Input */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              placeholder="Ask a follow-up or describe what you drew on the board..."
              value={userPrompt}
              onChange={(e) => setUserPrompt(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAIReview()}
              className="flex-1 min-w-0 px-4 py-2 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-xs text-[#1d1b2e] font-medium focus:outline-none shadow-[0_2px_0_#1d1b2e]"
            />
            <Button
              variant="brand"
              size="sm"
              onClick={() => handleAIReview()}
              loading={reviewLoading}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Analyze Board
            </Button>
          </div>

          {reviewLoading && (
            <div className="p-6 text-center space-y-2 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e]">
              <Loader2 className="w-6 h-6 animate-spin text-[#1d1b2e] mx-auto" />
              <p className="text-xs text-[#5b5670] font-bold">
                Scanning canvas with Groq Vision &amp; synthesizing Socratic feedback...
              </p>
            </div>
          )}

          {reviewError && (
            <div className="p-3.5 rounded-2xl bg-[#fee2e2] border-2 border-[#dc2626] text-xs text-[#dc2626] font-bold flex items-center gap-2 shadow-[0_2px_0_#dc2626]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{reviewError}</span>
            </div>
          )}

          {reviewThread.length > 0 && !reviewLoading && (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {reviewThread
                .slice()
                .reverse()
                .map((turn) => (
                  <div
                    key={turn.id}
                    className="space-y-3 p-4 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#1d1b2e] flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-[#2fb27a]" />
                        {turn.result.status || "Analyzed"} ({turn.mode})
                      </span>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            stampTutorNoteOnBoard(
                              turn.result.next_recommended_step ||
                                turn.result.socratic_question ||
                                turn.result.pedagogical_feedback ||
                                ""
                            )
                          }
                          icon={<StickyNote className="w-3.5 h-3.5" />}
                        >
                          Pin Hint
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            handleSaveToMemory(
                              turn.result.detected_topic || "Whiteboard Notes",
                              turn.result.pedagogical_feedback || ""
                            )
                          }
                          icon={<BookmarkPlus className="w-3.5 h-3.5" />}
                        >
                          Save to Memory
                        </Button>
                      </div>
                    </div>

                    {turn.regionHint && (
                      <p className="text-[11px] font-mono font-bold text-[#7B5CF0]">
                        Focus: {turn.regionHint}
                      </p>
                    )}

                    {turn.question && (
                      <p className="text-[11px] font-bold text-[#5b5670] italic">
                        You asked: &ldquo;{turn.question}&rdquo;
                      </p>
                    )}

                    <p className="text-[#3c3852] leading-relaxed whitespace-pre-line font-medium">
                      {turn.result.pedagogical_feedback}
                    </p>

                    {turn.result.socratic_question && (
                      <div className="p-3.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] space-y-1 shadow-[0_2px_0_#1d1b2e]">
                        <span className="text-[10px] font-mono text-[#5b5670] uppercase font-bold tracking-wider">
                          Socratic Question:
                        </span>
                        <p className="text-[#1d1b2e] font-display font-bold italic">
                          &ldquo;{turn.result.socratic_question}&rdquo;
                        </p>
                      </div>
                    )}

                    {turn.result.next_recommended_step && (
                      <div className="text-[11px] text-[#5b5670] flex items-start gap-1.5 pt-1 font-medium">
                        <HelpCircle className="w-4 h-4 text-[#2fb27a] shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-[#1d1b2e]">Recommended Next Step:</strong>{" "}
                          {turn.result.next_recommended_step}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* ─── Saved Sessions Modal ─── */}
      {showSavedModal && (
        <div className="p-5 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] space-y-3 shadow-[0_6px_0_#1d1b2e] animate-in fade-in">
          <div className="flex items-center justify-between">
            <h4 className="font-display font-bold text-base text-[#1d1b2e] flex items-center gap-1.5">
              <FolderOpen className="w-4 h-4 text-[#ffc53d]" />
              <span>Your Saved Whiteboard Sessions</span>
            </h4>
            <IconButton
              variant="ghost"
              size="sm"
              icon={<X className="w-3.5 h-3.5" />}
              onClick={() => setShowSavedModal(false)}
              aria-label="Close saved sessions"
            />
          </div>

          <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
            {savedSessions.length > 0 ? (
              savedSessions.map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] flex items-center justify-between gap-3 shadow-[0_2px_0_#1d1b2e]"
                >
                  <div>
                    <h5 className="text-xs font-display font-bold text-[#1d1b2e]">{s.title}</h5>
                    <p className="text-[10px] text-[#5b5670] font-mono font-bold">
                      {s.topic || "Drawing"} &bull; {new Date(s.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button variant="secondary" size="sm" onClick={() => loadSavedBoard(s.id)}>
                      Load
                    </Button>
                    <IconButton
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteSavedBoard(s.id)}
                      icon={<Trash2 className="w-3.5 h-3.5 text-[#5b5670] hover:text-[#dc2626]" />}
                      aria-label="Delete saved session"
                    />
                  </div>
                </div>
              ))
            ) : (
              <div className="p-6 text-center text-[#5b5670] text-xs space-y-1">
                <FolderOpen className="w-6 h-6 text-[#5b5670] mx-auto" />
                <p className="font-bold text-[#1d1b2e]">No saved whiteboards found.</p>
                <p className="text-[11px] font-medium">
                  Draw on the canvas and click &quot;Save Session&quot; to store boards.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
