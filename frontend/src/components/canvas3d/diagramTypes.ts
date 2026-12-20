export type ToolType =
  | "select"
  | "pen"
  | "highlighter"
  | "line"
  | "rect"
  | "circle"
  | "arrow"
  | "text"
  | "hand"
  | "doubt"
  | "eraser";

export type GridMode = "none" | "dots" | "grid";
export type ReviewMode = "hint" | "check" | "explain" | "ocr";
export type DepthMode = "new" | "normal" | "revision";
export type TemplateType = "blank" | "axes" | "flowchart" | "derivative";

export interface DiagramNodeSpec {
  id: string;
  type: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface DiagramEdgeSpec {
  id: string;
  source: string;
  target: string;
  label?: string;
  color?: string;
  style?: "solid" | "dashed";
}

export interface DiagramGroupSpec {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
}

export interface LessonStep {
  step_number: number;
  title: string;
  formula?: string;
  explanation: string;
}

export interface VisualLesson {
  diagram_type?: string;
  detected_topic?: string;
  title?: string;
  spoken_explanation?: string;
  steps?: LessonStep[];
  groups?: DiagramGroupSpec[];
  nodes?: DiagramNodeSpec[];
  edges?: DiagramEdgeSpec[];
}

export type BoardElement =
  | {
      id: string;
      kind: "shape";
      shapeType: "rect" | "circle" | "diamond" | "database" | "pill" | "group";
      x: number;
      y: number;
      width: number;
      height: number;
      color: string;
      strokeWidth: number;
      label?: string;
      nodeId?: string;
    }
  | {
      id: string;
      kind: "connector";
      connectorType: "line" | "arrow";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      strokeWidth: number;
      label?: string;
      dashed?: boolean;
      sourceId?: string;
      targetId?: string;
    }
  | {
      id: string;
      kind: "text";
      x: number;
      y: number;
      text: string;
      fontSize: number;
      color: string;
    }
  | {
      id: string;
      kind: "stroke";
      strokeType: "pen" | "highlighter";
      points: Array<{ x: number; y: number }>;
      color: string;
      strokeWidth: number;
    };

export interface ViewportState {
  panX: number;
  panY: number;
  zoom: number;
}

export function getElementBounds(el: BoardElement): { x: number; y: number; w: number; h: number } {
  if (el.kind === "shape") {
    return { x: el.x, y: el.y, w: Math.max(20, el.width), h: Math.max(20, el.height) };
  }
  if (el.kind === "connector") {
    const minX = Math.min(el.x1, el.x2);
    const minY = Math.min(el.y1, el.y2);
    return {
      x: minX,
      y: minY,
      w: Math.max(16, Math.abs(el.x2 - el.x1)),
      h: Math.max(16, Math.abs(el.y2 - el.y1)),
    };
  }
  if (el.kind === "text") {
    const estW = Math.max(40, el.text.length * (el.fontSize * 0.58));
    return { x: el.x, y: el.y, w: estW, h: el.fontSize * 1.4 };
  }
  if (el.points.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of el.points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  return { x: minX, y: minY, w: Math.max(10, maxX - minX), h: Math.max(10, maxY - minY) };
}

export function computeFitViewport(
  elements: BoardElement[],
  canvasW: number,
  canvasH: number,
  padding = 36
): ViewportState {
  if (elements.length === 0 || canvasW <= 0 || canvasH <= 0) {
    return { panX: 0, panY: 0, zoom: 1 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of elements) {
    const b = getElementBounds(el);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.w > maxX) maxX = b.x + b.w;
    if (b.y + b.h > maxY) maxY = b.y + b.h;
  }
  const contentW = Math.max(120, maxX - minX);
  const contentH = Math.max(80, maxY - minY);
  const zoom = Math.max(
    0.45,
    Math.min(1.25, (canvasW - padding * 2) / contentW, (canvasH - padding * 2) / contentH)
  );
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return {
    zoom,
    panX: canvasW / 2 - cx * zoom,
    panY: canvasH / 2 - cy * zoom,
  };
}

export function computeConnectorAnchors(
  src: { x: number; y: number; width: number; height: number },
  dst: { x: number; y: number; width: number; height: number }
): { x1: number; y1: number; x2: number; y2: number } {
  const sx = src.x + src.width / 2;
  const sy = src.y + src.height / 2;
  const dx = dst.x + dst.width / 2;
  const dy = dst.y + dst.height / 2;
  if (Math.abs(dx - sx) >= Math.abs(dy - sy)) {
    return {
      x1: dx >= sx ? src.x + src.width : src.x,
      y1: sy,
      x2: dx >= sx ? dst.x : dst.x + dst.width,
      y2: dy,
    };
  }
  return {
    x1: sx,
    y1: dy >= sy ? src.y + src.height : src.y,
    x2: dx,
    y2: dy >= sy ? dst.y : dst.y + dst.height,
  };
}

function mapShapeType(nodeType: string): "rect" | "circle" | "diamond" | "database" | "pill" {
  const t = (nodeType || "").toLowerCase();
  if (t === "circle") return "circle";
  if (t === "diamond") return "diamond";
  if (t === "database" || t === "storage") return "database";
  if (t === "pill" || t === "start" || t === "end" || t === "rounded") return "pill";
  return "rect";
}

export function diagramLessonToElements(
  lesson: VisualLesson,
  offsetX = 0,
  offsetY = 0
): BoardElement[] {
  const result: BoardElement[] = [];
  const uidPrefix = `ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  if (lesson.title) {
    result.push({
      id: `${uidPrefix}_title`,
      kind: "text",
      x: 36 + offsetX,
      y: 22 + offsetY,
      text: lesson.title,
      fontSize: 18,
      color: "#1d1b2e",
    });
  }

  for (let i = 0; i < (lesson.groups || []).length; i++) {
    const g = lesson.groups![i];
    result.push({
      id: `${uidPrefix}_grp_${i}`,
      kind: "shape",
      shapeType: "group",
      x: g.x + offsetX,
      y: g.y + offsetY,
      width: g.width,
      height: g.height,
      color: g.color || "#7B5CF0",
      strokeWidth: 2,
      label: g.label,
    });
  }

  const nodeShapeById = new Map<string, Extract<BoardElement, { kind: "shape" }>>();
  for (let i = 0; i < (lesson.nodes || []).length; i++) {
    const n = lesson.nodes![i];
    const shapeEl: Extract<BoardElement, { kind: "shape" }> = {
      id: `${uidPrefix}_node_${n.id}_${i}`,
      kind: "shape",
      shapeType: mapShapeType(n.type),
      x: Number(n.x ?? 80) + offsetX,
      y: Number(n.y ?? 100) + offsetY,
      width: Math.max(120, Number(n.width || 175)),
      height: Math.max(52, Number(n.height || 68)),
      color: n.color || "#7B5CF0",
      strokeWidth: 2.5,
      label: n.label,
      nodeId: n.id,
    };
    nodeShapeById.set(n.id, shapeEl);
    result.push(shapeEl);
  }

  for (let i = 0; i < (lesson.edges || []).length; i++) {
    const e = lesson.edges![i];
    const src = nodeShapeById.get(e.source);
    const dst = nodeShapeById.get(e.target);
    if (!src || !dst) continue;
    const anchors = computeConnectorAnchors(src, dst);
    result.push({
      id: `${uidPrefix}_edge_${i}`,
      kind: "connector",
      connectorType: "arrow",
      x1: anchors.x1,
      y1: anchors.y1,
      x2: anchors.x2,
      y2: anchors.y2,
      color: e.color || "#1d1b2e",
      strokeWidth: 2.2,
      label: e.label || "",
      dashed: e.style === "dashed",
      sourceId: src.id,
      targetId: dst.id,
    });
  }

  return result;
}
