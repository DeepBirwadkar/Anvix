"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import {
  MousePointer2,
  Hand,
  ZoomIn,
  ZoomOut,
  Focus,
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
import {
  BoardElement,
  DepthMode,
  GridMode,
  ReviewMode,
  TemplateType,
  ToolType,
  ViewportState,
  VisualLesson,
  computeConnectorAnchors,
  computeFitViewport,
  diagramLessonToElements,
  getElementBounds,
} from "./diagramTypes";
import {
  buildTemplateElements,
  drawScene,
  exportSceneToPngDataUrl,
  hitTestElement,
  hitTestResizeHandle,
  screenToWorld,
  worldToScreen,
} from "./canvasRenderer";

const COLORS = [
  { name: "Deep Midnight Ink", value: "#1d1b2e" },
  { name: "Golden Yellow", value: "#ffc53d" },
  { name: "Mint Green", value: "#2fb27a" },
  { name: "Crimson Red", value: "#dc2626" },
  { name: "Royal Purple", value: "#7B5CF0" },
  { name: "Sky Blue", value: "#38bdf8" },
];

const EXAMPLE_PROMPTS = [
  "Create an AI model system diagram",
  "Explain how machine learning works using a flowchart",
  "Create a mind map of operating systems",
  "Draw a website architecture diagram",
  "Create a database management system diagram",
];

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
  created_at: string;
}

interface AIMeta {
  provider?: string;
  model?: string;
  cached?: boolean;
  fallback_used?: boolean;
}

type DragInteraction =
  | { kind: "none" }
  | { kind: "pan"; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
  | {
      kind: "move";
      elementId: string;
      startWorldX: number;
      startWorldY: number;
      snapshot: BoardElement[];
      latestElements?: BoardElement[];
      moved: boolean;
    }
  | {
      kind: "resize";
      elementId: string;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      startWorldX: number;
      startWorldY: number;
      latestElements?: BoardElement[];
      resized: boolean;
    }
  | { kind: "erase"; erasedAny: boolean; latestElements?: BoardElement[] }
  | { kind: "draw"; startWorldX: number; startWorldY: number }
  | { kind: "doubt"; startWorldX: number; startWorldY: number };

interface TextEditorState {
  mode: "new" | "edit";
  elementId?: string;
  worldX: number;
  worldY: number;
  screenX: number;
  screenY: number;
  value: string;
}

function getClientPoint(
  e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
): { clientX: number; clientY: number } | null {
  if ("touches" in e) {
    const t = e.touches[0] || e.changedTouches[0];
    if (!t) return null;
    return { clientX: t.clientX, clientY: t.clientY };
  }
  return { clientX: e.clientX, clientY: e.clientY };
}

function syncConnectedEdges(list: BoardElement[], changedShapeId: string): BoardElement[] {
  const shape = list.find((el) => el.id === changedShapeId && el.kind === "shape");
  if (!shape || shape.kind !== "shape") return list;

  return list.map((el) => {
    if (el.kind !== "connector") return el;
    if (el.sourceId !== changedShapeId && el.targetId !== changedShapeId) return el;
    const src =
      el.sourceId === changedShapeId
        ? shape
        : list.find((item) => item.id === el.sourceId && item.kind === "shape");
    const dst =
      el.targetId === changedShapeId
        ? shape
        : list.find((item) => item.id === el.targetId && item.kind === "shape");
    if (!src || src.kind !== "shape" || !dst || dst.kind !== "shape") return el;
    const anchors = computeConnectorAnchors(src, dst);
    return { ...el, ...anchors };
  });
}

export default function Whiteboard() {
  const { user } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const interactionRef = useRef<DragInteraction>({ kind: "none" });
  const spaceHeldRef = useRef(false);

  // Vector Board State
  const [elements, setElements] = useState<BoardElement[]>([]);
  const [history, setHistory] = useState<BoardElement[][]>([[]]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [viewport, setViewport] = useState<ViewportState>({ panX: 0, panY: 0, zoom: 1 });
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 960, h: 460 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftElement, setDraftElement] = useState<BoardElement | null>(null);
  const [doubtBox, setDoubtBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [legacyBgImage, setLegacyBgImage] = useState<HTMLImageElement | null>(null);

  // Tool & Style State
  const [tool, setTool] = useState<ToolType>("select");
  const [color, setColor] = useState(COLORS[0].value);
  const [lineWidth, setLineWidth] = useState(3);
  const [gridMode, setGridMode] = useState<GridMode>("dots");
  const [isExpanded, setIsExpanded] = useState(false);
  const [isSpacePan, setIsSpacePan] = useState(false);

  // Inline Text Input (new or edit node label)
  const [textEditor, setTextEditor] = useState<TextEditorState | null>(null);

  // Pedagogical / Voice State
  const [depthMode, setDepthMode] = useState<DepthMode>("normal");
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [stuckNudge, setStuckNudge] = useState(false);
  const editCountSinceReviewRef = useRef(0);
  const lastActivityRef = useRef(0);

  // AI Teach on Board State
  const [teachPrompt, setTeachPrompt] = useState("");
  const [teachLoading, setTeachLoading] = useState(false);
  const [teachStage, setTeachStage] = useState<"idle" | "understanding" | "creating">("idle");
  const [teachError, setTeachError] = useState<string | null>(null);
  const [teachSuccessMeta, setTeachSuccessMeta] = useState<{
    nodes: number;
    edges: number;
    provider?: string;
    model?: string;
    cached?: boolean;
  } | null>(null);
  const [pendingOverwritePrompt, setPendingOverwritePrompt] = useState<string | null>(null);
  const [activeLesson, setActiveLesson] = useState<VisualLesson | null>(null);

  // AI Socratic Review Drawer State
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewMode, setReviewMode] = useState<ReviewMode>("hint");
  const [reviewLoading, setReviewLoading] = useState(false);
  const [userPrompt, setUserPrompt] = useState("");
  const [reviewResult, setReviewResult] = useState<AIReviewResult | null>(null);
  const [reviewThread, setReviewThread] = useState<ReviewTurn[]>([]);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Persistence State
  const [saveTitle, setSaveTitle] = useState("");
  const [savingLoading, setSavingLoading] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [memorySavedMsg, setMemorySavedMsg] = useState<string | null>(null);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [savedSessions, setSavedSessions] = useState<SavedSession[]>([]);

  const speakNarration = useCallback(
    (text?: string) => {
      if (!voiceEnabled || !text || typeof window === "undefined") return;
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.0;
      window.speechSynthesis.speak(utter);
    },
    [voiceEnabled]
  );

  // Push new committed element snapshot into undo history
  const commitElements = useCallback(
    (next: BoardElement[]) => {
      setElements(next);
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const updated = [...sliced, next];
        if (updated.length > 35) updated.shift();
        setHistoryIndex(updated.length - 1);
        return updated;
      });
      editCountSinceReviewRef.current += 1;
      lastActivityRef.current = Date.now();
    },
    [historyIndex]
  );

  const fitToElements = useCallback(
    (targetElements: BoardElement[] = elements) => {
      if (targetElements.length === 0) {
        setViewport({ panX: 0, panY: 0, zoom: 1 });
        return;
      }
      const w = canvasSize.w || 960;
      const h = canvasSize.h || 460;
      setViewport(computeFitViewport(targetElements, w, h, 36));
    },
    [canvasSize.h, canvasSize.w, elements]
  );

  const adjustZoom = useCallback(
    (delta: number) => {
      setViewport((prev) => {
        const nextZoom = Math.max(0.35, Math.min(2.5, Number((prev.zoom + delta).toFixed(2))));
        const cx = canvasSize.w / 2;
        const cy = canvasSize.h / 2;
        const worldCenterX = (cx - prev.panX) / prev.zoom;
        const worldCenterY = (cy - prev.panY) / prev.zoom;
        return {
          zoom: nextZoom,
          panX: cx - worldCenterX * nextZoom,
          panY: cy - worldCenterY * nextZoom,
        };
      });
    },
    [canvasSize.h, canvasSize.w]
  );

  // Sync canvas dimensions on resize/expand
  useEffect(() => {
    const syncSize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        const dpr = Math.min(window.devicePixelRatio || 2, 2);
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        setCanvasSize({ w, h });
      }
    };

    syncSize();
    window.addEventListener("resize", syncSize);
    return () => window.removeEventListener("resize", syncSize);
  }, [isExpanded]);

  // Render scene cleanly whenever elements, viewport, grid, selection, or draft change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = canvasSize.w > 0 ? canvas.width / canvasSize.w : 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawScene(ctx, canvasSize.w, canvasSize.h, gridMode, elements, viewport, {
      selectedId,
      draftElement,
      doubtBox,
      legacyBgImage,
    });
  }, [canvasSize, doubtBox, draftElement, elements, gridMode, legacyBgImage, selectedId, viewport]);

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    const nextIdx = historyIndex - 1;
    setHistoryIndex(nextIdx);
    setElements(history[nextIdx] || []);
    setSelectedId(null);
  }, [history, historyIndex]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    setElements(history[nextIdx] || []);
    setSelectedId(null);
  }, [history, historyIndex]);

  const deleteSelectedElement = useCallback(() => {
    if (!selectedId) return;
    const filtered = elements.filter(
      (el) =>
        el.id !== selectedId &&
        !(el.kind === "connector" && (el.sourceId === selectedId || el.targetId === selectedId))
    );
    setSelectedId(null);
    commitElements(filtered);
  }, [commitElements, elements, selectedId]);

  // Keyboard shortcuts (Ctrl+Z, Ctrl+Y, Delete, Space Pan, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      if (e.code === "Space" && !inInput) {
        e.preventDefault();
        spaceHeldRef.current = true;
        setIsSpacePan(true);
        return;
      }

      if (e.key === "Escape") {
        setTextEditor(null);
        setSelectedId(null);
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && !inInput && selectedId) {
        e.preventDefault();
        deleteSelectedElement();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !inInput) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !inInput) {
        e.preventDefault();
        handleRedo();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        spaceHeldRef.current = false;
        setIsSpacePan(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [deleteSelectedElement, handleRedo, handleUndo, selectedId]);

  // Idle / stuck help nudge (Agathon-style Socratic support)
  useEffect(() => {
    const timer = setInterval(() => {
      if (
        editCountSinceReviewRef.current >= 2 &&
        lastActivityRef.current > 0 &&
        Date.now() - lastActivityRef.current > 35000 &&
        !reviewLoading &&
        !showReviewModal &&
        !teachLoading
      ) {
        setStuckNudge(true);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [reviewLoading, showReviewModal, teachLoading]);

  // AI Socratic Review / OCR Handler
  const handleAIReview = useCallback(
    async (
      modeOverride?: ReviewMode,
      opts?: { croppedBase64?: string; regionHint?: string }
    ) => {
      const activeMode = modeOverride || reviewMode;
      const imageBase64 = exportSceneToPngDataUrl(elements, legacyBgImage);
      if (!imageBase64) return;

      setReviewLoading(true);
      setReviewError(null);
      setStuckNudge(false);
      editCountSinceReviewRef.current = 0;

      try {
        const asked = userPrompt.trim() || undefined;
        const res = await api.post<{ success: boolean; result: AIReviewResult }>(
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
          speakNarration(res.result.pedagogical_feedback || res.result.socratic_question);
        } else {
          throw new Error("No review feedback returned.");
        }
      } catch (err: unknown) {
        setReviewError(err instanceof Error ? err.message : "Failed to analyze whiteboard.");
      } finally {
        setReviewLoading(false);
      }
    },
    [depthMode, elements, legacyBgImage, reviewMode, speakNarration, user?.id, userPrompt]
  );

  // Execute Teach on Board API call and render structured vector elements
  const executeTeach = useCallback(
    async (prompt: string, mergeMode: "replace" | "append") => {
      const cleanPrompt = prompt.trim();
      if (!cleanPrompt || teachLoading) return;

      setPendingOverwritePrompt(null);
      setTeachLoading(true);
      setTeachStage("understanding");
      setTeachError(null);
      setTeachSuccessMeta(null);
      setStuckNudge(false);

      const stageTimer = setTimeout(() => {
        setTeachStage("creating");
      }, 850);

      try {
        const res = await api.post<{
          success: boolean;
          ai_meta?: AIMeta;
          lesson: VisualLesson;
        }>("/api/whiteboard/teach", {
          prompt: cleanPrompt,
          depth: depthMode,
          provider: "auto",
          user_id: user?.id,
        });

        clearTimeout(stageTimer);
        setTeachStage("creating");

        if (!res?.lesson) {
          throw new Error("AI did not return a structured diagram payload.");
        }

        let offsetX = 0;
        const offsetY = 0;
        if (mergeMode === "append" && elements.length > 0) {
          let maxX = 0;
          for (const el of elements) {
            const b = getElementBounds(el);
            if (b.x + b.w > maxX) maxX = b.x + b.w;
          }
          offsetX = maxX + 100;
        }

        const generated = diagramLessonToElements(res.lesson, offsetX, offsetY);
        if (generated.length === 0) {
          throw new Error("AI returned a response without renderable diagram elements. Please retry.");
        }

        const nextElements =
          mergeMode === "append" ? [...elements, ...generated] : generated;

        if (mergeMode === "replace") {
          setLegacyBgImage(null);
        }

        setActiveLesson(res.lesson);
        setSelectedId(null);
        commitElements(nextElements);

        // Fit generated elements cleanly into view
        const w = canvasSize.w || 960;
        const h = canvasSize.h || 460;
        setViewport(computeFitViewport(nextElements, w, h, 36));

        const shapeCount = generated.filter(
          (g) => g.kind === "shape" && g.shapeType !== "group"
        ).length;
        const edgeCount = generated.filter((g) => g.kind === "connector").length;
        setTeachSuccessMeta({
          nodes: shapeCount,
          edges: edgeCount,
          provider: res.ai_meta?.provider,
          model: res.ai_meta?.model,
          cached: res.ai_meta?.cached,
        });

        speakNarration(res.lesson.spoken_explanation);
      } catch (err: unknown) {
        clearTimeout(stageTimer);
        setTeachError(
          err instanceof Error
            ? err.message
            : "Could not generate diagram on the board. Please retry."
        );
      } finally {
        setTeachLoading(false);
        setTeachStage("idle");
      }
    },
    [canvasSize.h, canvasSize.w, commitElements, depthMode, elements, speakNarration, teachLoading, user?.id]
  );

  const handleTeachOnBoard = (promptOverride?: string) => {
    const promptToUse = (promptOverride ?? teachPrompt).trim();
    if (!promptToUse || teachLoading) return;
    if (promptOverride) setTeachPrompt(promptOverride);

    if (elements.length > 0 || legacyBgImage) {
      setPendingOverwritePrompt(promptToUse);
      return;
    }
    void executeTeach(promptToUse, "replace");
  };

  // Pin Socratic hint as an editable vector sticky note
  const stampTutorNoteOnBoard = (noteText: string) => {
    const trimmed = (noteText || "").trim();
    if (!trimmed) return;
    const sticky: BoardElement = {
      id: `note_${Date.now()}`,
      kind: "shape",
      shapeType: "rect",
      x: 40,
      y: 40,
      width: 280,
      height: 82,
      color: "#ffc53d",
      strokeWidth: 2.5,
      label: `Tutor Hint: ${trimmed.slice(0, 90)}`,
    };
    const next = [...elements, sticky];
    commitElements(next);
    setSelectedId(sticky.id);
    setTool("select");
  };

  // Save Concept to Memory Bank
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
      setTeachError("Failed to save note to Memory Bank.");
    }
  };

  // Apply Vector Template
  const applyTemplate = (tpl: TemplateType) => {
    setTextEditor(null);
    setSelectedId(null);
    setLegacyBgImage(null);
    setTeachError(null);
    setTeachSuccessMeta(null);
    const next = buildTemplateElements(tpl);
    commitElements(next);
    fitToElements(next);
  };

  // Commit inline text editor (new text OR editing shape/text label)
  const commitTextEditor = () => {
    if (!textEditor) return;
    const value = textEditor.value.trim();
    if (!value) {
      setTextEditor(null);
      return;
    }

    if (textEditor.mode === "edit" && textEditor.elementId) {
      const updated = elements.map((el) => {
        if (el.id !== textEditor.elementId) return el;
        if (el.kind === "shape") return { ...el, label: value };
        if (el.kind === "text") return { ...el, text: value };
        if (el.kind === "connector") return { ...el, label: value };
        return el;
      });
      commitElements(updated);
      setTextEditor(null);
      return;
    }

    const textEl: BoardElement = {
      id: `txt_${Date.now()}`,
      kind: "text",
      x: textEditor.worldX,
      y: textEditor.worldY,
      text: value,
      fontSize: Math.max(14, 12 + lineWidth * 1.4),
      color,
    };
    const next = [...elements, textEl];
    commitElements(next);
    setSelectedId(textEl.id);
    setTextEditor(null);
  };

  // Double-click element to edit label/text
  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const pt = screenToWorld(e.clientX, e.clientY, rect, viewport);
    const hit = hitTestElement(pt.x, pt.y, elements, viewport.zoom);
    if (!hit) return;

    if (hit.kind === "shape" || hit.kind === "text" || hit.kind === "connector") {
      const initial =
        hit.kind === "shape"
          ? hit.label || ""
          : hit.kind === "text"
            ? hit.text
            : hit.label || "";
      const screen = worldToScreen(
        hit.kind === "connector" ? (hit.x1 + hit.x2) / 2 : hit.x,
        hit.kind === "connector" ? (hit.y1 + hit.y2) / 2 : hit.y,
        viewport
      );
      setSelectedId(hit.id);
      setTextEditor({
        mode: "edit",
        elementId: hit.id,
        worldX: pt.x,
        worldY: pt.y,
        screenX: screen.x,
        screenY: screen.y,
        value: initial,
      });
    }
  };

  // Pointer Down
  const handlePointerDown = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (textEditor) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const client = getClientPoint(e);
    if (!client) return;

    const rect = canvas.getBoundingClientRect();
    const world = screenToWorld(client.clientX, client.clientY, rect, viewport);
    setStuckNudge(false);

    // Pan mode (Hand tool, Space held, or Middle click)
    const isMiddleMouse = "button" in e && e.button === 1;
    if (tool === "hand" || spaceHeldRef.current || isMiddleMouse) {
      interactionRef.current = {
        kind: "pan",
        startClientX: client.clientX,
        startClientY: client.clientY,
        origPanX: viewport.panX,
        origPanY: viewport.panY,
      };
      return;
    }

    if (tool === "text") {
      setTextEditor({
        mode: "new",
        worldX: world.x,
        worldY: world.y,
        screenX: client.clientX - rect.left,
        screenY: client.clientY - rect.top,
        value: "",
      });
      return;
    }

    if (tool === "select") {
      if (selectedId) {
        const currentSelected = elements.find((el) => el.id === selectedId);
        if (
          currentSelected &&
          currentSelected.kind === "shape" &&
          hitTestResizeHandle(world.x, world.y, currentSelected, viewport.zoom)
        ) {
          interactionRef.current = {
            kind: "resize",
            elementId: currentSelected.id,
            origX: currentSelected.x,
            origY: currentSelected.y,
            origW: currentSelected.width,
            origH: currentSelected.height,
            startWorldX: world.x,
            startWorldY: world.y,
            resized: false,
          };
          return;
        }
      }

      const hit = hitTestElement(world.x, world.y, elements, viewport.zoom);
      if (hit) {
        setSelectedId(hit.id);
        interactionRef.current = {
          kind: "move",
          elementId: hit.id,
          startWorldX: world.x,
          startWorldY: world.y,
          snapshot: elements,
          moved: false,
        };
      } else {
        setSelectedId(null);
        interactionRef.current = { kind: "none" };
      }
      return;
    }

    if (tool === "eraser") {
      const hit = hitTestElement(world.x, world.y, elements, viewport.zoom);
      let erased = false;
      let nextList = elements;
      if (hit) {
        erased = true;
        nextList = elements.filter(
          (el) =>
            el.id !== hit.id &&
            !(el.kind === "connector" && (el.sourceId === hit.id || el.targetId === hit.id))
        );
        setElements(nextList);
        if (selectedId === hit.id) setSelectedId(null);
      }
      interactionRef.current = { kind: "erase", erasedAny: erased, latestElements: nextList };
      return;
    }

    if (tool === "doubt") {
      interactionRef.current = {
        kind: "doubt",
        startWorldX: world.x,
        startWorldY: world.y,
      };
      setDoubtBox({ x: world.x, y: world.y, w: 0, h: 0 });
      return;
    }

    // Drawing tools: pen, highlighter, line, rect, circle, arrow
    const id = `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    interactionRef.current = { kind: "draw", startWorldX: world.x, startWorldY: world.y };

    if (tool === "pen" || tool === "highlighter") {
      setDraftElement({
        id,
        kind: "stroke",
        strokeType: tool,
        points: [{ x: world.x, y: world.y }],
        color,
        strokeWidth: lineWidth,
      });
    } else if (tool === "line" || tool === "arrow") {
      setDraftElement({
        id,
        kind: "connector",
        connectorType: tool,
        x1: world.x,
        y1: world.y,
        x2: world.x,
        y2: world.y,
        color,
        strokeWidth: lineWidth,
      });
    } else if (tool === "rect" || tool === "circle") {
      setDraftElement({
        id,
        kind: "shape",
        shapeType: tool,
        x: world.x,
        y: world.y,
        width: 24,
        height: 24,
        color,
        strokeWidth: lineWidth,
      });
    }
  };

  // Pointer Move
  const handlePointerMove = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const mode = interactionRef.current;
    if (mode.kind === "none") return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const client = getClientPoint(e);
    if (!client) return;

    if (mode.kind === "pan") {
      const dx = client.clientX - mode.startClientX;
      const dy = client.clientY - mode.startClientY;
      setViewport((prev) => ({
        ...prev,
        panX: mode.origPanX + dx,
        panY: mode.origPanY + dy,
      }));
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const world = screenToWorld(client.clientX, client.clientY, rect, viewport);

    if (mode.kind === "move") {
      const dx = world.x - mode.startWorldX;
      const dy = world.y - mode.startWorldY;
      if (Math.hypot(dx, dy) > 1.5) mode.moved = true;

      let next = mode.snapshot.map((el) => {
        if (el.id !== mode.elementId) return el;
        if (el.kind === "shape") {
          return { ...el, x: el.x + dx, y: el.y + dy };
        }
        if (el.kind === "text") {
          return { ...el, x: el.x + dx, y: el.y + dy };
        }
        if (el.kind === "connector") {
          return {
            ...el,
            x1: el.x1 + dx,
            y1: el.y1 + dy,
            x2: el.x2 + dx,
            y2: el.y2 + dy,
          };
        }
        if (el.kind === "stroke") {
          return {
            ...el,
            points: el.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })),
          };
        }
        return el;
      });
      next = syncConnectedEdges(next, mode.elementId);
      mode.latestElements = next;
      setElements(next);
      return;
    }

    if (mode.kind === "resize") {
      const dx = world.x - mode.startWorldX;
      const dy = world.y - mode.startWorldY;
      if (Math.hypot(dx, dy) > 1.5) mode.resized = true;
      const nextW = Math.max(80, mode.origW + dx);
      const nextH = Math.max(44, mode.origH + dy);
      setElements((prev) => {
        const updated = prev.map((el) =>
          el.id === mode.elementId && el.kind === "shape"
            ? { ...el, width: nextW, height: nextH }
            : el
        );
        const synced = syncConnectedEdges(updated, mode.elementId);
        mode.latestElements = synced;
        return synced;
      });
      return;
    }

    if (mode.kind === "erase") {
      const currentList = mode.latestElements || elements;
      const hit = hitTestElement(world.x, world.y, currentList, viewport.zoom);
      if (hit) {
        mode.erasedAny = true;
        const filtered = currentList.filter(
          (el) =>
            el.id !== hit.id &&
            !(el.kind === "connector" && (el.sourceId === hit.id || el.targetId === hit.id))
        );
        mode.latestElements = filtered;
        setElements(filtered);
      }
      return;
    }

    if (mode.kind === "doubt") {
      const x = Math.min(mode.startWorldX, world.x);
      const y = Math.min(mode.startWorldY, world.y);
      const w = Math.abs(world.x - mode.startWorldX);
      const h = Math.abs(world.y - mode.startWorldY);
      setDoubtBox({ x, y, w, h });
      return;
    }

    if (mode.kind === "draw" && draftElement) {
      if (draftElement.kind === "stroke") {
        setDraftElement({
          ...draftElement,
          points: [...draftElement.points, { x: world.x, y: world.y }],
        });
      } else if (draftElement.kind === "connector") {
        setDraftElement({
          ...draftElement,
          x2: world.x,
          y2: world.y,
        });
      } else if (draftElement.kind === "shape") {
        setDraftElement({
          ...draftElement,
          x: Math.min(mode.startWorldX, world.x),
          y: Math.min(mode.startWorldY, world.y),
          width: Math.max(24, Math.abs(world.x - mode.startWorldX)),
          height: Math.max(24, Math.abs(world.y - mode.startWorldY)),
        });
      }
    }
  };

  // Pointer Up
  const handlePointerUp = () => {
    const mode = interactionRef.current;
    interactionRef.current = { kind: "none" };

    if (mode.kind === "move" && mode.moved) {
      commitElements(mode.latestElements || elements);
      return;
    }

    if (mode.kind === "resize" && mode.resized) {
      commitElements(mode.latestElements || elements);
      return;
    }

    if (mode.kind === "erase" && mode.erasedAny) {
      commitElements(mode.latestElements || elements);
      return;
    }

    if (mode.kind === "doubt") {
      const box = doubtBox;
      setDoubtBox(null);
      if (box && box.w > 18 && box.h > 18 && canvasRef.current) {
        const cropCanvas = document.createElement("canvas");
        cropCanvas.width = 480;
        cropCanvas.height = 320;
        const cctx = cropCanvas.getContext("2d");
        if (cctx) {
          const pad = 12;
          const fitScale = Math.min(480 / (box.w + pad * 2), 320 / (box.h + pad * 2));
          const vp: ViewportState = {
            zoom: fitScale,
            panX: 240 - (box.x + box.w / 2) * fitScale,
            panY: 160 - (box.y + box.h / 2) * fitScale,
          };
          drawScene(cctx, 480, 320, "none", elements, vp, { legacyBgImage });
          const croppedBase64 = cropCanvas.toDataURL("image/png");
          setShowReviewModal(true);
          void handleAIReview("hint", {
            croppedBase64,
            regionHint: `Spotlight region (${Math.round(box.x)}, ${Math.round(box.y)})`,
          });
        }
      }
      return;
    }

    if (mode.kind === "draw" && draftElement) {
      let toCommit: BoardElement | null = draftElement;
      if (draftElement.kind === "stroke" && draftElement.points.length < 2) {
        toCommit = null;
      } else if (draftElement.kind === "connector") {
        const dist = Math.hypot(draftElement.x2 - draftElement.x1, draftElement.y2 - draftElement.y1);
        if (dist < 8) toCommit = null;
      } else if (draftElement.kind === "shape") {
        if (draftElement.width < 28 && draftElement.height < 28) {
          toCommit = { ...draftElement, width: 140, height: 64 };
        }
      }
      setDraftElement(null);
      if (toCommit) {
        const next = [...elements, toCommit];
        commitElements(next);
        if (toCommit.kind === "shape") {
          setSelectedId(toCommit.id);
        }
      }
    }
  };

  // Ctrl/Meta + Wheel zoom centered around pointer
  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;

    setViewport((prev) => {
      const nextZoom = Math.max(0.35, Math.min(2.5, Number((prev.zoom * factor).toFixed(2))));
      const wx = (sx - prev.panX) / prev.zoom;
      const wy = (sy - prev.panY) / prev.zoom;
      return {
        zoom: nextZoom,
        panX: sx - wx * nextZoom,
        panY: sy - wy * nextZoom,
      };
    });
  };

  const clearCanvas = () => {
    setTextEditor(null);
    setSelectedId(null);
    setLegacyBgImage(null);
    setActiveLesson(null);
    setTeachError(null);
    setTeachSuccessMeta(null);
    setPendingOverwritePrompt(null);
    commitElements([]);
    setViewport({ panX: 0, panY: 0, zoom: 1 });
  };

  const handleDownload = () => {
    const dataUrl = exportSceneToPngDataUrl(elements, legacyBgImage);
    if (!dataUrl) return;
    const link = document.createElement("a");
    link.download = `anvix-whiteboard-${Date.now()}.png`;
    link.href = dataUrl;
    link.click();
  };

  // Save Board Session (Vector JSON v2 format)
  const handleSaveBoard = async () => {
    setSavingLoading(true);
    setSaveSuccessMsg(null);
    try {
      const payload = JSON.stringify({
        version: 2,
        elements,
        viewport,
      });
      await api.post("/api/whiteboard/save", {
        title:
          saveTitle.trim() ||
          activeLesson?.title ||
          `Whiteboard - ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
        canvas_data: payload,
        user_id: user?.id,
        topic: activeLesson?.detected_topic || reviewResult?.detected_topic || "Diagram / Notes",
      });
      setSaveSuccessMsg("Board saved successfully!");
      setSaveTitle("");
      setTimeout(() => setSaveSuccessMsg(null), 3000);
    } catch {
      setTeachError("Failed to save board session. Please verify you are signed in.");
    } finally {
      setSavingLoading(false);
    }
  };

  const fetchSavedBoards = async () => {
    setShowSavedModal(true);
    try {
      const res = await api.get<{ sessions: SavedSession[] }>(
        `/api/whiteboard/list?user_id=${user?.id || ""}`
      );
      if (res?.sessions) setSavedSessions(res.sessions);
    } catch {
      setSavedSessions([]);
    }
  };

  const loadSavedBoard = async (sessionId: string) => {
    try {
      const res = await api.get<{ canvas_data: string }>(
        `/api/whiteboard/${sessionId}?user_id=${user?.id || ""}`
      );
      if (!res?.canvas_data) return;

      if (res.canvas_data.trim().startsWith("{")) {
        const parsed = JSON.parse(res.canvas_data);
        const loadedElements: BoardElement[] = Array.isArray(parsed.elements) ? parsed.elements : [];
        setLegacyBgImage(null);
        setSelectedId(null);
        commitElements(loadedElements);
        fitToElements(loadedElements);
        setShowSavedModal(false);
        return;
      }

      // Backward compatibility for legacy PNG saved boards
      const img = new Image();
      img.onload = () => {
        setLegacyBgImage(img);
        commitElements([]);
        setViewport({ panX: 0, panY: 0, zoom: 1 });
        setShowSavedModal(false);
      };
      img.src = res.canvas_data;
    } catch {
      setTeachError("Failed to load whiteboard session.");
    }
  };

  const deleteSavedBoard = async (sessionId: string) => {
    try {
      await api.delete(`/api/whiteboard/${sessionId}?user_id=${user?.id || ""}`);
      setSavedSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch {
      setTeachError("Could not delete session.");
    }
  };

  const toolItems: Array<{ id: ToolType; label: string; icon: React.ReactNode; title?: string }> = [
    {
      id: "select",
      label: "Select",
      icon: <MousePointer2 className="w-3.5 h-3.5" />,
      title: "Select, drag, resize, or double-click text to edit",
    },
    { id: "pen", label: "Pen", icon: <Pen className="w-3.5 h-3.5" /> },
    { id: "highlighter", label: "Highlight", icon: <Highlighter className="w-3.5 h-3.5" /> },
    { id: "line", label: "Line", icon: <Minus className="w-3.5 h-3.5" /> },
    { id: "rect", label: "Box", icon: <Square className="w-3.5 h-3.5" /> },
    { id: "circle", label: "Circle", icon: <Circle className="w-3.5 h-3.5" /> },
    { id: "arrow", label: "Arrow", icon: <ArrowUpRight className="w-3.5 h-3.5" /> },
    { id: "text", label: "Text", icon: <Type className="w-3.5 h-3.5" /> },
    {
      id: "hand",
      label: "Pan",
      icon: <Hand className="w-3.5 h-3.5" />,
      title: "Pan canvas (or hold Space + drag)",
    },
    {
      id: "doubt",
      label: "Ask Doubt",
      icon: <ScanSearch className="w-3.5 h-3.5" />,
      title: "Drag a box over any step to ask the AI specifically about that spot",
    },
    { id: "eraser", label: "Eraser", icon: <Eraser className="w-3.5 h-3.5" /> },
  ];

  const canvasCursor =
    tool === "hand" || isSpacePan
      ? "cursor-grab"
      : tool === "select"
        ? "cursor-default"
        : tool === "text"
          ? "cursor-text"
          : tool === "doubt"
            ? "cursor-zoom-in"
            : "cursor-crosshair";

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
                Editable Vector AI
              </span>
            </h3>
            <p className="text-[11px] text-[#5b5670] font-medium">
              Generate editable diagrams with AI, drag &amp; edit any block, or verify steps with Vision OCR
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
              if (!reviewResult) void handleAIReview();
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

      {/* "Teach on Board" AI Diagram Prompt Bar */}
      <div className="space-y-2">
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-[#fff7e8] p-2.5 rounded-2xl border-2 border-[#1d1b2e]">
          <Wand2 className="w-4 h-4 text-[#7B5CF0] shrink-0 ml-1" />
          <input
            type="text"
            value={teachPrompt}
            onChange={(e) => setTeachPrompt(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleTeachOnBoard()}
            placeholder="Describe a diagram to draw (e.g. Create an AI model system diagram, DBMS architecture, ML flowchart)..."
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-[#fffdf7] border border-[#1d1b2e]/30 text-xs text-[#1d1b2e] font-medium focus:outline-none focus:border-[#1d1b2e]"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleTeachOnBoard()}
            loading={teachLoading}
            icon={<Wand2 className="w-3.5 h-3.5" />}
          >
            {teachLoading ? "Generating..." : "Teach on Board"}
          </Button>
        </div>

        {/* Two-Stage AI Progress Status */}
        {teachLoading && (
          <div className="px-3.5 py-2 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-xs font-bold text-[#1d1b2e] flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#7B5CF0] shrink-0" />
            <span>
              {teachStage === "understanding"
                ? "Understanding your prompt..."
                : "Creating structured diagram on canvas..."}
            </span>
          </div>
        )}

        {/* Visible Inline Error Banner + Retry */}
        {teachError && !teachLoading && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#fee2e2] border-2 border-[#dc2626] text-xs text-[#dc2626] font-bold flex flex-wrap items-center justify-between gap-2 shadow-[0_2px_0_#dc2626]">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{teachError}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {teachPrompt.trim() && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void executeTeach(teachPrompt, elements.length > 0 ? "replace" : "replace")}
                  icon={<RefreshCw className="w-3 h-3" />}
                >
                  Retry
                </Button>
              )}
              <button
                type="button"
                onClick={() => setTeachError(null)}
                className="p-1 text-[#dc2626] hover:opacity-75"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Non-Destructive Overwrite Guard when Canvas Already Has Drawings */}
        {pendingOverwritePrompt && !teachLoading && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-xs flex flex-wrap items-center justify-between gap-2 shadow-[0_2px_0_#1d1b2e]">
            <span className="font-bold text-[#1d1b2e]">
              Your board already has elements. Replace existing canvas or add diagram next to it?
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="brand"
                onClick={() => void executeTeach(pendingOverwritePrompt, "replace")}
              >
                Replace Canvas
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void executeTeach(pendingOverwritePrompt, "append")}
              >
                Add Next to Existing
              </Button>
              <button
                type="button"
                onClick={() => setPendingOverwritePrompt(null)}
                className="px-2 py-1 font-bold text-[#5b5670] hover:text-[#1d1b2e]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* AI Diagram Success Confirmation */}
        {teachSuccessMeta && !teachLoading && !teachError && (
          <div className="px-3.5 py-2 rounded-xl bg-[#2fb27a]/15 border-2 border-[#2fb27a] text-xs text-[#1d1b2e] font-bold flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#2fb27a] shrink-0" />
              Diagram generated: {teachSuccessMeta.nodes} shapes, {teachSuccessMeta.edges} connections
              {teachSuccessMeta.provider
                ? ` via ${teachSuccessMeta.provider}${teachSuccessMeta.model ? ` (${teachSuccessMeta.model})` : ""}`
                : ""}
              {teachSuccessMeta.cached ? " • cached" : ""}
              . Drag, resize, or double-click any element to edit.
            </span>
            <Button size="sm" variant="secondary" onClick={() => fitToElements()}>
              Fit Canvas
            </Button>
          </div>
        )}
      </div>

      {/* Responsive Balanced Two-Row Drawing Toolbar */}
      <div className="space-y-2.5 bg-[#fff1c2] p-3 rounded-2xl border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-xs min-w-0">
        {/* Row 1: Drawing & Editing Tools */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {toolItems.map((item) => (
            <Button
              key={item.id}
              variant={tool === item.id ? "brand" : "secondary"}
              size="sm"
              onClick={() => {
                setTool(item.id);
                setTextEditor(null);
              }}
              title={item.title}
              icon={item.icon}
            >
              <span className="hidden sm:inline">{item.label}</span>
            </Button>
          ))}
        </div>

        <div className="h-[1.5px] bg-[#1d1b2e]/15" />

        {/* Row 2: Colors & Stroke (left) + Zoom, Templates, Grid & Canvas Actions (right) */}
        <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5">
              {COLORS.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => {
                    setColor(c.value);
                    if (selectedId) {
                      const recolored = elements.map((el) =>
                        el.id === selectedId && "color" in el ? { ...el, color: c.value } : el
                      );
                      commitElements(recolored);
                    } else if (tool === "eraser" || tool === "doubt" || tool === "hand") {
                      setTool("pen");
                    }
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

            {/* Zoom Controls */}
            <div className="flex items-center gap-1 bg-[#fffdf7] px-1.5 py-0.5 rounded-lg border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]">
              <button
                type="button"
                onClick={() => adjustZoom(-0.15)}
                className="p-1 text-[#1d1b2e] hover:bg-[#fff1c2] rounded"
                aria-label="Zoom out"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport({ panX: 0, panY: 0, zoom: 1 })}
                className="px-1.5 text-[11px] font-mono font-bold text-[#1d1b2e]"
                title="Reset Zoom to 100%"
              >
                {Math.round(viewport.zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => adjustZoom(0.15)}
                className="p-1 text-[#1d1b2e] hover:bg-[#fff1c2] rounded"
                aria-label="Zoom in"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => fitToElements()}
                className="p-1 text-[#7B5CF0] hover:bg-[#fff1c2] rounded flex items-center gap-0.5 text-[11px] font-bold"
                aria-label="Fit diagram to canvas"
                title="Fit Diagram to View"
              >
                <Focus className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Fit</span>
              </button>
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
              <option value="flowchart">Flowchart Starter</option>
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
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
            />

            <IconButton
              variant="secondary"
              size="sm"
              onClick={handleRedo}
              disabled={historyIndex >= history.length - 1}
              icon={<Redo className="w-3.5 h-3.5" />}
              aria-label="Redo"
              title="Redo (Ctrl+Y)"
            />

            {selectedId && (
              <IconButton
                variant="secondary"
                size="sm"
                onClick={deleteSelectedElement}
                icon={<X className="w-3.5 h-3.5 text-[#dc2626]" />}
                aria-label="Delete selected element"
                title="Delete Selected (Del)"
              />
            )}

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
              title="Download Fitted PNG"
            />
          </div>
        </div>
      </div>

      {tool === "doubt" && (
        <div className="px-3.5 py-2 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-xs font-bold text-[#1d1b2e] flex items-center justify-between gap-2">
          <span>Doubt Spotlight Active: Drag a rectangle over the exact step you are confused about.</span>
          <button
            type="button"
            onClick={() => setTool("select")}
            className="text-[11px] underline text-[#5b5670] hover:text-[#1d1b2e]"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Interactive Vector Drawing Canvas */}
      <div
        ref={canvasWrapperRef}
        className={`relative w-full rounded-2xl overflow-hidden border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] bg-[#fffdf7] ${canvasCursor}`}
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
          onDoubleClick={handleDoubleClick}
          onTouchStart={handlePointerDown}
          onTouchMove={handlePointerMove}
          onTouchEnd={handlePointerUp}
          onWheel={handleWheel}
          className={`w-full block touch-none ${isExpanded ? "h-[560px]" : "h-[460px]"}`}
        />

        {/* Empty-State Starter Example Prompts Overlay */}
        {elements.length === 0 && !legacyBgImage && !teachLoading && !textEditor && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
            <div className="pointer-events-auto max-w-xl rounded-2xl bg-[#fffdf7]/92 backdrop-blur-sm border-2 border-[#1d1b2e] p-4 shadow-[0_4px_0_#1d1b2e] space-y-2.5">
              <div className="text-xs font-display font-bold text-[#1d1b2e]">
                Start drawing or generate an interactive diagram with AI
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {EXAMPLE_PROMPTS.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => handleTeachOnBoard(example)}
                    className="px-2.5 py-1.5 rounded-xl bg-[#fff1c2] hover:bg-[#ffc53d] border border-[#1d1b2e] text-[11px] font-bold text-[#1d1b2e] transition-colors cursor-pointer"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Inline Floating Text Input (New Text or Double-Click Edit) */}
        {textEditor && (
          <div
            style={{
              left: Math.max(8, Math.min(canvasSize.w - 250, textEditor.screenX)),
              top: Math.max(8, Math.min(canvasSize.h - 48, textEditor.screenY - 14)),
            }}
            className="absolute z-20 flex items-center gap-1 bg-[#fffdf7] p-1 rounded-xl border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e]"
          >
            <input
              type="text"
              autoFocus
              value={textEditor.value}
              onChange={(e) =>
                setTextEditor((prev) => (prev ? { ...prev, value: e.target.value } : null))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") commitTextEditor();
                if (e.key === "Escape") setTextEditor(null);
              }}
              placeholder={textEditor.mode === "edit" ? "Edit label & Enter..." : "Type label & Enter..."}
              className="px-2 py-1 text-xs font-bold text-[#1d1b2e] bg-transparent focus:outline-none w-48"
            />
            <Button size="sm" variant="brand" onClick={commitTextEditor}>
              {textEditor.mode === "edit" ? "Update" : "Add"}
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
                void handleAIReview("hint");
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

      {/* Active Visual Lesson Steps Panel */}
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
          Double-click to edit &bull; Space+Drag to pan &bull; Ctrl+Z Undo &bull; Del Remove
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

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              placeholder="Ask a follow-up or describe what you drew on the board..."
              value={userPrompt}
              onChange={(e) => setUserPrompt(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void handleAIReview()}
              className="flex-1 min-w-0 px-4 py-2 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-xs text-[#1d1b2e] font-medium focus:outline-none shadow-[0_2px_0_#1d1b2e]"
            />
            <Button
              variant="brand"
              size="sm"
              onClick={() => void handleAIReview()}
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
                Scanning canvas with Vision AI &amp; synthesizing Socratic feedback...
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
                    <Button variant="secondary" size="sm" onClick={() => void loadSavedBoard(s.id)}>
                      Load
                    </Button>
                    <IconButton
                      variant="ghost"
                      size="sm"
                      onClick={() => void deleteSavedBoard(s.id)}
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
