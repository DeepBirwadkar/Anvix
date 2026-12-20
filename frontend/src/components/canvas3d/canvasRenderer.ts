import {
  BoardElement,
  GridMode,
  TemplateType,
  ViewportState,
  computeFitViewport,
  getElementBounds,
} from "./diagramTypes";

function normalizeHex(hex: string): string {
  const clean = (hex || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean;
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    return (
      "#" +
      clean[1] +
      clean[1] +
      clean[2] +
      clean[2] +
      clean[3] +
      clean[3]
    );
  }
  return "#1d1b2e";
}

export function hexToRgba(hex: string, alpha: number): string {
  const norm = normalizeHex(hex);
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function ensureReadableTextColor(color: string): string {
  const norm = normalizeHex(color);
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance > 0.72 ? "#1d1b2e" : norm;
}

export function screenToWorld(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  viewport: ViewportState
): { x: number; y: number } {
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  return {
    x: (sx - viewport.panX) / viewport.zoom,
    y: (sy - viewport.panY) / viewport.zoom,
  };
}

export function worldToScreen(
  wx: number,
  wy: number,
  viewport: ViewportState
): { x: number; y: number } {
  return {
    x: wx * viewport.zoom + viewport.panX,
    y: wy * viewport.zoom + viewport.panY,
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const paragraphs = (text || "").split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  if (lines.length <= maxLines) return lines;
  const trimmed = lines.slice(0, maxLines);
  trimmed[maxLines - 1] = trimmed[maxLines - 1].replace(/\s+\S*$/, "") + "…";
  return trimmed;
}

function drawGridBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  gridMode: GridMode,
  viewport: ViewportState
) {
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, width, height);

  if (gridMode === "none") return;

  const spacing = Math.max(12, 24 * viewport.zoom);
  const offsetX = ((viewport.panX % spacing) + spacing) % spacing;
  const offsetY = ((viewport.panY % spacing) + spacing) % spacing;

  if (gridMode === "dots") {
    ctx.fillStyle = "rgba(29, 27, 46, 0.14)";
    for (let x = offsetX; x < width; x += spacing) {
      for (let y = offsetY; y < height; y += spacing) {
        ctx.beginPath();
        ctx.arc(x, y, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  ctx.strokeStyle = "rgba(29, 27, 46, 0.08)";
  ctx.lineWidth = 1;
  for (let x = offsetX; x < width; x += spacing) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = offsetY; y < height; y += spacing) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  headLen = 11
) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - headLen * Math.cos(angle - Math.PI / 6),
    y2 - headLen * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x2 - headLen * Math.cos(angle + Math.PI / 6),
    y2 - headLen * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
}

function drawShapeElement(
  ctx: CanvasRenderingContext2D,
  el: Extract<BoardElement, { kind: "shape" }>
) {
  const x = el.x;
  const y = el.y;
  const w = Math.max(24, el.width);
  const h = Math.max(24, el.height);
  const strokeColor = ensureReadableTextColor(el.color);

  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = el.strokeWidth || 2.5;

  if (el.shapeType === "group") {
    ctx.fillStyle = hexToRgba(strokeColor, 0.06);
    ctx.setLineDash([7, 5]);
    drawRoundedRectPath(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    if (el.label) {
      ctx.font = "700 11px Inter, system-ui, sans-serif";
      const padX = 8;
      const pillW = Math.min(w - 16, ctx.measureText(el.label).width + padX * 2);
      ctx.fillStyle = "#fffdf7";
      drawRoundedRectPath(ctx, x + 12, y - 10, pillW, 20, 8);
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = strokeColor;
      ctx.textBaseline = "middle";
      ctx.fillText(el.label, x + 12 + padX, y);
    }
    ctx.restore();
    return;
  }

  // Node shapes always use light readable fills so dark ink text pops clearly
  const tintAlpha = el.color === "#ffc53d" ? 0.24 : 0.12;
  ctx.fillStyle = el.color === "#1d1b2e" ? "#fffdf7" : hexToRgba(strokeColor, tintAlpha);

  if (el.shapeType === "circle") {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (el.shapeType === "diamond") {
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w / 2, y + h);
    ctx.lineTo(x, y + h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (el.shapeType === "database") {
    const ry = Math.min(12, h * 0.2);
    ctx.beginPath();
    ctx.moveTo(x, y + ry);
    ctx.lineTo(x, y + h - ry);
    ctx.ellipse(x + w / 2, y + h - ry, w / 2, ry, 0, Math.PI, 0, true);
    ctx.lineTo(x + w, y + ry);
    ctx.ellipse(x + w / 2, y + ry, w / 2, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + ry, w / 2, ry, 0, 0, Math.PI);
    ctx.stroke();
  } else if (el.shapeType === "pill") {
    drawRoundedRectPath(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.stroke();
  } else {
    drawRoundedRectPath(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();
  }

  if (el.label) {
    ctx.fillStyle = "#1d1b2e";
    const fontSize = w < 140 ? 12 : 13;
    ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const maxTextWidth = el.shapeType === "diamond" ? w * 0.62 : w - 20;
    const lines = wrapLines(ctx, el.label, Math.max(40, maxTextWidth), 4);
    const lineHeight = fontSize + 4;
    const totalH = lines.length * lineHeight;
    const startY =
      y +
      (el.shapeType === "database" ? h * 0.56 : h / 2) -
      totalH / 2 +
      lineHeight / 2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, x + w / 2, startY + idx * lineHeight);
    });
  }

  ctx.restore();
}

function drawConnectorElement(
  ctx: CanvasRenderingContext2D,
  el: Extract<BoardElement, { kind: "connector" }>
) {
  const strokeColor = ensureReadableTextColor(el.color);
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = el.strokeWidth || 2.2;
  ctx.lineCap = "round";
  if (el.dashed) ctx.setLineDash([6, 4]);

  ctx.beginPath();
  ctx.moveTo(el.x1, el.y1);
  ctx.lineTo(el.x2, el.y2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (el.connectorType === "arrow") {
    drawArrowHead(ctx, el.x1, el.y1, el.x2, el.y2, 11);
  }

  if (el.label) {
    const mx = (el.x1 + el.x2) / 2;
    const my = (el.y1 + el.y2) / 2;
    ctx.font = "700 11px Inter, system-ui, sans-serif";
    const tw = ctx.measureText(el.label).width;
    const pillW = tw + 12;
    const pillH = 18;
    ctx.fillStyle = "#fffdf7";
    drawRoundedRectPath(ctx, mx - pillW / 2, my - pillH / 2, pillW, pillH, 6);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(strokeColor, 0.35);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#1d1b2e";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(el.label, mx, my);
  }

  ctx.restore();
}

function drawTextElement(
  ctx: CanvasRenderingContext2D,
  el: Extract<BoardElement, { kind: "text" }>
) {
  ctx.save();
  ctx.fillStyle = ensureReadableTextColor(el.color);
  ctx.font = `700 ${el.fontSize || 15}px Inter, system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const lines = (el.text || "").split("\n");
  const lh = (el.fontSize || 15) * 1.3;
  lines.forEach((line, idx) => {
    ctx.fillText(line, el.x, el.y + idx * lh);
  });
  ctx.restore();
}

function drawStrokeElement(
  ctx: CanvasRenderingContext2D,
  el: Extract<BoardElement, { kind: "stroke" }>
) {
  if (el.points.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (el.strokeType === "highlighter") {
    ctx.strokeStyle = el.color;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = (el.strokeWidth || 3) * 3.2;
  } else {
    ctx.strokeStyle = ensureReadableTextColor(el.color);
    ctx.lineWidth = el.strokeWidth || 3;
  }

  ctx.beginPath();
  ctx.moveTo(el.points[0].x, el.points[0].y);
  for (let i = 1; i < el.points.length; i++) {
    ctx.lineTo(el.points[i].x, el.points[i].y);
  }
  ctx.stroke();
  ctx.restore();
}

export interface DrawSceneOptions {
  selectedId?: string | null;
  draftElement?: BoardElement | null;
  doubtBox?: { x: number; y: number; w: number; h: number } | null;
  legacyBgImage?: HTMLImageElement | null;
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  gridMode: GridMode,
  elements: BoardElement[],
  viewport: ViewportState,
  options: DrawSceneOptions = {}
) {
  drawGridBackground(ctx, width, height, gridMode, viewport);

  ctx.save();
  ctx.translate(viewport.panX, viewport.panY);
  ctx.scale(viewport.zoom, viewport.zoom);

  if (options.legacyBgImage) {
    ctx.drawImage(options.legacyBgImage, 0, 0, width, height);
  }

  const ordered = [
    ...elements.filter((el) => el.kind === "shape" && el.shapeType === "group"),
    ...elements.filter((el) => !(el.kind === "shape" && el.shapeType === "group")),
  ];

  for (const el of ordered) {
    if (el.kind === "shape") drawShapeElement(ctx, el);
    else if (el.kind === "connector") drawConnectorElement(ctx, el);
    else if (el.kind === "text") drawTextElement(ctx, el);
    else if (el.kind === "stroke") drawStrokeElement(ctx, el);
  }

  if (options.draftElement) {
    const d = options.draftElement;
    if (d.kind === "shape") drawShapeElement(ctx, d);
    else if (d.kind === "connector") drawConnectorElement(ctx, d);
    else if (d.kind === "stroke") drawStrokeElement(ctx, d);
  }

  if (options.selectedId) {
    const selected = elements.find((el) => el.id === options.selectedId);
    if (selected) {
      const b = getElementBounds(selected);
      const pad = 6;
      ctx.save();
      ctx.strokeStyle = "#7B5CF0";
      ctx.lineWidth = 1.8 / viewport.zoom;
      ctx.setLineDash([5 / viewport.zoom, 4 / viewport.zoom]);
      ctx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
      ctx.setLineDash([]);

      if (selected.kind === "shape") {
        const hs = 9 / viewport.zoom;
        ctx.fillStyle = "#ffc53d";
        ctx.strokeStyle = "#1d1b2e";
        ctx.lineWidth = 1.5 / viewport.zoom;
        ctx.fillRect(b.x + b.w + pad - hs / 2, b.y + b.h + pad - hs / 2, hs, hs);
        ctx.strokeRect(b.x + b.w + pad - hs / 2, b.y + b.h + pad - hs / 2, hs, hs);
      }
      ctx.restore();
    }
  }

  if (options.doubtBox) {
    const { x, y, w, h } = options.doubtBox;
    ctx.save();
    ctx.strokeStyle = "#dc2626";
    ctx.fillStyle = "rgba(220, 38, 38, 0.10)";
    ctx.lineWidth = 2 / viewport.zoom;
    ctx.setLineDash([6 / viewport.zoom, 4 / viewport.zoom]);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  ctx.restore();
}

function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function hitTestResizeHandle(
  wx: number,
  wy: number,
  el: BoardElement,
  zoom: number
): boolean {
  if (el.kind !== "shape") return false;
  const b = getElementBounds(el);
  const pad = 6;
  const hx = b.x + b.w + pad;
  const hy = b.y + b.h + pad;
  const tol = 11 / Math.max(0.4, zoom);
  return Math.abs(wx - hx) <= tol && Math.abs(wy - hy) <= tol;
}

export function hitTestElement(
  wx: number,
  wy: number,
  elements: BoardElement[],
  zoom: number
): BoardElement | null {
  const tol = 10 / Math.max(0.4, zoom);

  // Check foreground elements first, then groups last
  const foreground = elements.filter((e) => !(e.kind === "shape" && e.shapeType === "group"));
  const groups = elements.filter((e) => e.kind === "shape" && e.shapeType === "group");
  const candidates = [...foreground.reverse(), ...groups.reverse()];

  for (const el of candidates) {
    if (el.kind === "shape") {
      if (wx >= el.x && wx <= el.x + el.width && wy >= el.y && wy <= el.y + el.height) {
        return el;
      }
    } else if (el.kind === "text") {
      const b = getElementBounds(el);
      if (wx >= b.x - 4 && wx <= b.x + b.w + 4 && wy >= b.y - 4 && wy <= b.y + b.h + 4) {
        return el;
      }
    } else if (el.kind === "connector") {
      if (pointToSegmentDist(wx, wy, el.x1, el.y1, el.x2, el.y2) <= tol) {
        return el;
      }
    } else if (el.kind === "stroke") {
      for (let i = 1; i < el.points.length; i++) {
        if (
          pointToSegmentDist(
            wx,
            wy,
            el.points[i - 1].x,
            el.points[i - 1].y,
            el.points[i].x,
            el.points[i].y
          ) <= tol
        ) {
          return el;
        }
      }
    }
  }
  return null;
}

export function buildTemplateElements(tpl: TemplateType): BoardElement[] {
  const uid = `tpl_${Date.now()}`;
  if (tpl === "blank") return [];

  if (tpl === "axes") {
    return [
      {
        id: `${uid}_xaxis`,
        kind: "connector",
        connectorType: "arrow",
        x1: 120,
        y1: 280,
        x2: 760,
        y2: 280,
        color: "#1d1b2e",
        strokeWidth: 2.5,
      },
      {
        id: `${uid}_yaxis`,
        kind: "connector",
        connectorType: "arrow",
        x1: 440,
        y1: 500,
        x2: 440,
        y2: 60,
        color: "#1d1b2e",
        strokeWidth: 2.5,
      },
      {
        id: `${uid}_xlabel`,
        kind: "text",
        x: 745,
        y: 292,
        text: "x",
        fontSize: 16,
        color: "#1d1b2e",
      },
      {
        id: `${uid}_ylabel`,
        kind: "text",
        x: 454,
        y: 56,
        text: "y",
        fontSize: 16,
        color: "#1d1b2e",
      },
      {
        id: `${uid}_origin`,
        kind: "text",
        x: 416,
        y: 290,
        text: "(0,0)",
        fontSize: 12,
        color: "#5b5670",
      },
    ];
  }

  if (tpl === "flowchart") {
    return [
      {
        id: `${uid}_n1`,
        kind: "shape",
        shapeType: "rect",
        x: 80,
        y: 190,
        width: 190,
        height: 76,
        color: "#7B5CF0",
        strokeWidth: 2.5,
        label: "Step 1: Input",
      },
      {
        id: `${uid}_n2`,
        kind: "shape",
        shapeType: "rect",
        x: 340,
        y: 190,
        width: 190,
        height: 76,
        color: "#ffc53d",
        strokeWidth: 2.5,
        label: "Step 2: Process",
      },
      {
        id: `${uid}_n3`,
        kind: "shape",
        shapeType: "rect",
        x: 600,
        y: 190,
        width: 190,
        height: 76,
        color: "#2fb27a",
        strokeWidth: 2.5,
        label: "Step 3: Output",
      },
      {
        id: `${uid}_e1`,
        kind: "connector",
        connectorType: "arrow",
        x1: 270,
        y1: 228,
        x2: 340,
        y2: 228,
        color: "#1d1b2e",
        strokeWidth: 2.5,
        sourceId: `${uid}_n1`,
        targetId: `${uid}_n2`,
      },
      {
        id: `${uid}_e2`,
        kind: "connector",
        connectorType: "arrow",
        x1: 530,
        y1: 228,
        x2: 600,
        y2: 228,
        color: "#1d1b2e",
        strokeWidth: 2.5,
        sourceId: `${uid}_n2`,
        targetId: `${uid}_n3`,
      },
    ];
  }

  return [
    {
      id: `${uid}_title`,
      kind: "text",
      x: 70,
      y: 44,
      text: "Given:",
      fontSize: 16,
      color: "#7B5CF0",
    },
    {
      id: `${uid}_step1`,
      kind: "text",
      x: 70,
      y: 120,
      text: "Step 1:",
      fontSize: 15,
      color: "#1d1b2e",
    },
    {
      id: `${uid}_step2`,
      kind: "text",
      x: 70,
      y: 220,
      text: "Step 2:",
      fontSize: 15,
      color: "#1d1b2e",
    },
    {
      id: `${uid}_final`,
      kind: "text",
      x: 70,
      y: 330,
      text: "Final Answer:",
      fontSize: 16,
      color: "#2fb27a",
    },
  ];
}

export function exportSceneToPngDataUrl(
  elements: BoardElement[],
  legacyBgImage?: HTMLImageElement | null,
  exportWidth = 1280,
  exportHeight = 760
): string {
  const offscreen = document.createElement("canvas");
  offscreen.width = exportWidth;
  offscreen.height = exportHeight;
  const ctx = offscreen.getContext("2d");
  if (!ctx) return "";
  const vp =
    elements.length > 0
      ? computeFitViewport(elements, exportWidth, exportHeight, 44)
      : { panX: 0, panY: 0, zoom: 1 };
  drawScene(ctx, exportWidth, exportHeight, "none", elements, vp, {
    legacyBgImage,
  });
  return offscreen.toDataURL("image/png");
}
