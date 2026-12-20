"""
Validated Structured Diagram Schema, Normalization & Auto-Layout Engine for ANVIX Whiteboard.
Converts AI-generated diagram specifications (nodes, edges, groups) into validated, non-overlapping,
editable canvas coordinates and backward-compatible draw_commands. Never executes AI-generated code.
"""
import json
import math
import re
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

LOGICAL_WIDTH = 1000.0
LOGICAL_HEIGHT = 620.0

SAFE_PALETTE = {
    "#1d1b2e",
    "#7B5CF0",
    "#2fb27a",
    "#ffc53d",
    "#d97706",
    "#dc2626",
    "#0284c7",
    "#38bdf8",
    "#0f766e",
}

NodeShapeType = Literal[
    "box",
    "rounded",
    "diamond",
    "circle",
    "database",
    "pill",
    "text",
    "process",
    "start",
    "end",
    "service",
    "storage",
    "model",
]

DiagramKind = Literal[
    "flowchart",
    "mindmap",
    "architecture",
    "technical",
    "concept_map",
    "process",
    "database",
    "ai_system",
]


class DiagramStep(BaseModel):
    step_number: int = 1
    title: str = "Step"
    formula: Optional[str] = None
    explanation: str = ""


class DiagramGroup(BaseModel):
    id: str
    label: str
    x: float = 40.0
    y: float = 70.0
    width: float = 420.0
    height: float = 240.0
    color: str = "#7B5CF0"


class DiagramNode(BaseModel):
    id: str
    type: str = "box"
    label: str
    x: Optional[float] = None
    y: Optional[float] = None
    width: float = 175.0
    height: float = 68.0
    color: str = "#7B5CF0"


class DiagramEdge(BaseModel):
    id: str = ""
    source: str
    target: str
    label: str = ""
    color: str = "#1d1b2e"
    style: Literal["solid", "dashed"] = "solid"


class ValidatedWhiteboardLesson(BaseModel):
    detected_topic: str = "Visual Diagram"
    title: str = "AI Whiteboard Diagram"
    diagram_type: str = "architecture"
    spoken_explanation: str = ""
    steps: List[DiagramStep] = Field(default_factory=list)
    groups: List[DiagramGroup] = Field(default_factory=list)
    nodes: List[DiagramNode] = Field(default_factory=list)
    edges: List[DiagramEdge] = Field(default_factory=list)
    draw_commands: List[Dict[str, Any]] = Field(default_factory=list)


def _sanitize_color(raw: Optional[str], fallback: str = "#7B5CF0") -> str:
    col = (raw or "").strip()
    if not re.match(r"^#[0-9a-fA-F]{6}$", col):
        return fallback
    # Prevent white/near-white ink on cream card backgrounds
    r, g, b = int(col[1:3], 16), int(col[3:5], 16), int(col[5:7], 16)
    luminance = (0.299 * r + 0.587 * g + 0.114 * b)
    if luminance > 225:
        return "#1d1b2e"
    return col


def _normalize_node_type(raw_type: Optional[str]) -> str:
    t = (raw_type or "box").strip().lower()
    mapping = {
        "rect": "box",
        "rectangle": "box",
        "component": "box",
        "module": "box",
        "agent": "box",
        "model": "model",
        "ai": "model",
        "neural": "model",
        "start": "pill",
        "end": "pill",
        "terminal": "pill",
        "input": "rounded",
        "output": "rounded",
        "process": "rounded",
        "service": "box",
        "decision": "diamond",
        "condition": "diamond",
        "branch": "diamond",
        "db": "database",
        "database": "database",
        "storage": "database",
        "store": "database",
        "circle": "circle",
        "hub": "circle",
        "center": "circle",
        "concept": "rounded",
        "text": "text",
        "label": "text",
    }
    return mapping.get(t, "box")


def _needs_layout(nodes: List[DiagramNode]) -> bool:
    if not nodes:
        return False
    # Check if coordinates are missing, still in 0..100 small box percentages, or overlapping
    missing = any(n.x is None or n.y is None for n in nodes)
    if missing:
        return True
    max_x = max(float(n.x or 0) for n in nodes)
    max_y = max(float(n.y or 0) for n in nodes)
    if max_x <= 100 and max_y <= 100 and len(nodes) >= 2:
        # AI used 0..100 space — scale cleanly instead of full re-layout unless overlapping
        return False

    for i in range(len(nodes)):
        a = nodes[i]
        for j in range(i + 1, len(nodes)):
            b = nodes[j]
            ax1, ay1 = float(a.x or 0), float(a.y or 0)
            bx1, by1 = float(b.x or 0), float(b.y or 0)
            if (
                abs(ax1 - bx1) < min(a.width, b.width) * 0.72
                and abs(ay1 - by1) < min(a.height, b.height) * 0.72
            ):
                return True
    return False


def _auto_layout_nodes(
    nodes: List[DiagramNode],
    edges: List[DiagramEdge],
    diagram_type: str,
) -> None:
    n = len(nodes)
    if n == 0:
        return

    if diagram_type == "mindmap" and n >= 3:
        cx, cy = LOGICAL_WIDTH / 2.0, LOGICAL_HEIGHT / 2.0
        root = nodes[0]
        root.width = max(170.0, min(220.0, len(root.label) * 9.5 + 36))
        root.height = 72.0
        root.x = cx - root.width / 2.0
        root.y = cy - root.height / 2.0
        leaves = nodes[1:]
        radius_x = 310.0
        radius_y = 205.0
        for idx, node in enumerate(leaves):
            angle = (2.0 * math.pi * idx) / len(leaves) - math.pi / 2.0
            node.width = max(145.0, min(195.0, len(node.label) * 8.5 + 32))
            node.height = 60.0
            node.x = max(24.0, min(LOGICAL_WIDTH - node.width - 24.0, cx + math.cos(angle) * radius_x - node.width / 2.0))
            node.y = max(72.0, min(LOGICAL_HEIGHT - node.height - 24.0, cy + math.sin(angle) * radius_y - node.height / 2.0))
        return

    # Layered topological / grid layout for flowcharts, architecture, DB, AI systems
    in_deg: Dict[str, int] = {nd.id: 0 for nd in nodes}
    adj: Dict[str, List[str]] = {nd.id: [] for nd in nodes}
    for e in edges:
        if e.source in adj and e.target in in_deg and e.source != e.target:
            adj[e.source].append(e.target)
            in_deg[e.target] += 1

    layer_of: Dict[str, int] = {}
    queue = [nd.id for nd in nodes if in_deg[nd.id] == 0]
    if not queue:
        queue = [nodes[0].id]
    for q in queue:
        layer_of[q] = 0

    visited = set()
    idx_q = 0
    while idx_q < len(queue):
        cur = queue[idx_q]
        idx_q += 1
        if cur in visited:
            continue
        visited.add(cur)
        for nxt in adj.get(cur, []):
            layer_of[nxt] = max(layer_of.get(nxt, 0), layer_of[cur] + 1)
            if nxt not in visited:
                queue.append(nxt)

    for idx, nd in enumerate(nodes):
        if nd.id not in layer_of:
            layer_of[nd.id] = idx // 3

    layers: Dict[int, List[DiagramNode]] = {}
    for nd in nodes:
        lv = layer_of[nd.id]
        layers.setdefault(lv, []).append(nd)

    num_layers = max(1, len(layers))
    use_horizontal = diagram_type in ("architecture", "ai_system", "process", "technical") and num_layers <= 5

    if use_horizontal:
        usable_w = LOGICAL_WIDTH - 80.0
        col_step = usable_w / max(1, num_layers)
        for li, lv in enumerate(sorted(layers.keys())):
            col_nodes = layers[lv]
            usable_h = LOGICAL_HEIGHT - 120.0
            row_step = usable_h / max(1, len(col_nodes))
            for ri, nd in enumerate(col_nodes):
                nd.width = max(145.0, min(200.0, col_step - 42.0))
                nd.height = max(58.0, min(86.0, row_step - 26.0))
                nd.x = 44.0 + li * col_step + max(0.0, (col_step - nd.width) / 2.0 - 12.0)
                nd.y = 86.0 + ri * row_step + max(0.0, (row_step - nd.height) / 2.0)
    else:
        usable_h = LOGICAL_HEIGHT - 110.0
        row_step = usable_h / max(1, num_layers)
        for li, lv in enumerate(sorted(layers.keys())):
            row_nodes = layers[lv]
            usable_w = LOGICAL_WIDTH - 80.0
            col_step = usable_w / max(1, len(row_nodes))
            for ci, nd in enumerate(row_nodes):
                nd.width = max(150.0, min(215.0, col_step - 32.0))
                nd.height = max(56.0, min(82.0, row_step - 28.0))
                nd.x = 40.0 + ci * col_step + max(0.0, (col_step - nd.width) / 2.0)
                nd.y = 84.0 + li * row_step + max(0.0, (row_step - nd.height) / 2.0)


def _node_anchor_point(src: DiagramNode, dst: DiagramNode) -> tuple[float, float, float, float]:
    sx = float(src.x or 0) + src.width / 2.0
    sy = float(src.y or 0) + src.height / 2.0
    dx = float(dst.x or 0) + dst.width / 2.0
    dy = float(dst.y or 0) + dst.height / 2.0
    adx, ady = abs(dx - sx), abs(dy - sy)
    if adx >= ady:
        x1 = (float(src.x or 0) + src.width) if dx >= sx else float(src.x or 0)
        y1 = sy
        x2 = float(dst.x or 0) if dx >= sx else (float(dst.x or 0) + dst.width)
        y2 = dy
    else:
        x1 = sx
        y1 = (float(src.y or 0) + src.height) if dy >= sy else float(src.y or 0)
        x2 = dx
        y2 = float(dst.y or 0) if dy >= sy else (float(dst.y or 0) + dst.height)
    return x1, y1, x2, y2


def _build_draw_commands_from_graph(
    title: str,
    groups: List[DiagramGroup],
    nodes: List[DiagramNode],
    edges: List[DiagramEdge],
) -> List[Dict[str, Any]]:
    """Builds 0..100 normalized draw_commands deterministically from validated graph nodes & edges."""
    cmds: List[Dict[str, Any]] = [
        {"type": "text", "x": 4, "y": 5.5, "text": title[:64], "align": "left", "color": "#1d1b2e"}
    ]
    px_pct = lambda v: round((v / LOGICAL_WIDTH) * 100.0, 2)
    py_pct = lambda v: round((v / LOGICAL_HEIGHT) * 100.0, 2)

    for g in groups:
        cmds.append({
            "type": "rect",
            "x": px_pct(g.x),
            "y": py_pct(g.y),
            "w": px_pct(g.width),
            "h": py_pct(g.height),
            "color": g.color,
        })
        cmds.append({
            "type": "text",
            "x": px_pct(g.x + 12),
            "y": py_pct(g.y + 16),
            "text": g.label[:36],
            "align": "left",
            "color": g.color,
        })

    node_map = {n.id: n for n in nodes}
    for n in nodes:
        nx, ny = float(n.x or 0), float(n.y or 0)
        if n.type == "circle":
            r = min(n.width, n.height) / 2.0
            cmds.append({"type": "circle", "cx": px_pct(nx + n.width / 2.0), "cy": py_pct(ny + n.height / 2.0), "r": px_pct(r), "color": n.color})
        else:
            cmds.append({"type": "rect", "x": px_pct(nx), "y": py_pct(ny), "w": px_pct(n.width), "h": px_pct(n.height), "color": n.color})
        cmds.append({
            "type": "text",
            "x": px_pct(nx + n.width / 2.0),
            "y": py_pct(ny + n.height / 2.0),
            "text": n.label[:38],
            "align": "center",
            "color": "#1d1b2e",
        })

    for e in edges:
        src = node_map.get(e.source)
        dst = node_map.get(e.target)
        if not src or not dst:
            continue
        x1, y1, x2, y2 = _node_anchor_point(src, dst)
        cmds.append({
            "type": "arrow",
            "x1": px_pct(x1),
            "y1": py_pct(y1),
            "x2": px_pct(x2),
            "y2": py_pct(y2),
            "color": e.color,
        })
        if e.label:
            cmds.append({
                "type": "text",
                "x": px_pct((x1 + x2) / 2.0),
                "y": py_pct((y1 + y2) / 2.0 - 10.0),
                "text": e.label[:24],
                "align": "center",
                "color": "#5b5670",
            })
    return cmds


def _convert_legacy_draw_commands_to_graph(lesson: Dict[str, Any]) -> None:
    """If an AI output only provided draw_commands, lift rects/circles/arrows into validated nodes & edges."""
    cmds = lesson.get("draw_commands")
    if not isinstance(cmds, list):
        return
    nodes: List[Dict[str, Any]] = []
    texts: List[Dict[str, Any]] = []
    edges: List[Dict[str, Any]] = []
    for idx, c in enumerate(cmds):
        if not isinstance(c, dict):
            continue
        ctype = (c.get("type") or "").lower()
        if ctype in ("rect", "circle"):
            w = float(c.get("w") or c.get("width") or ((c.get("r") or 6) * 2))
            h = float(c.get("h") or c.get("height") or ((c.get("r") or 6) * 2))
            x = float(c["cx"] - w / 2) if ctype == "circle" and "cx" in c else float(c.get("x") or 10)
            y = float(c["cy"] - h / 2) if ctype == "circle" and "cy" in c else float(c.get("y") or 15)
            nodes.append({
                "id": f"n{len(nodes) + 1}",
                "type": "circle" if ctype == "circle" else "box",
                "label": str(c.get("label") or c.get("text") or f"Node {len(nodes) + 1}"),
                "x": x * 10.0 if x <= 100 else x,
                "y": y * 6.2 if y <= 100 else y,
                "width": max(130.0, w * 10.0 if w <= 100 else w),
                "height": max(56.0, h * 6.2 if h <= 100 else h),
                "color": _sanitize_color(c.get("color")),
            })
        elif ctype == "text" and c.get("text"):
            tx = float(c.get("x") or 10)
            ty = float(c.get("y") or 10)
            texts.append({"x": tx * 10.0 if tx <= 100 else tx, "y": ty * 6.2 if ty <= 100 else ty, "text": str(c["text"])})

    for t in texts:
        best_node = None
        best_dist = 1e9
        for nd in nodes:
            cx = nd["x"] + nd["width"] / 2.0
            cy = nd["y"] + nd["height"] / 2.0
            d = math.hypot(t["x"] - cx, t["y"] - cy)
            if d < max(nd["width"], nd["height"]) * 0.7 and d < best_dist:
                best_dist = d
                best_node = nd
        if best_node is not None:
            best_node["label"] = t["text"]

    if nodes:
        for i in range(len(nodes) - 1):
            edges.append({"id": f"e{i + 1}", "source": nodes[i]["id"], "target": nodes[i + 1]["id"], "label": "", "color": "#1d1b2e"})
        lesson["nodes"] = nodes
        lesson["edges"] = edges


def parse_and_validate_diagram_json(raw: str, fallback_topic: str) -> Dict[str, Any]:
    """
    Safely extracts, repairs, validates, and lays out AI-generated structured whiteboard JSON.
    Raises ValueError if output cannot produce at least 2 valid diagram nodes.
    Never executes AI-generated code.
    """
    cleaned = (raw or "").strip()
    if "```json" in cleaned:
        cleaned = cleaned.split("```json", 1)[1].split("```", 1)[0].strip()
    elif "```" in cleaned:
        cleaned = cleaned.split("```", 1)[1].split("```", 1)[0].strip()

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        cleaned = cleaned[start : end + 1]

    raw_obj = json.loads(cleaned)
    if not isinstance(raw_obj, dict):
        raise ValueError("AI output was not a JSON object.")

    if not raw_obj.get("nodes") and raw_obj.get("draw_commands"):
        _convert_legacy_draw_commands_to_graph(raw_obj)

    raw_nodes = raw_obj.get("nodes")
    if not isinstance(raw_nodes, list) or len(raw_nodes) < 2:
        raise ValueError("AI output did not include at least 2 structured diagram nodes.")

    diagram_type = str(raw_obj.get("diagram_type") or "architecture").strip().lower()
    palette_cycle = ["#7B5CF0", "#2fb27a", "#ffc53d", "#38bdf8", "#dc2626", "#1d1b2e"]

    validated_nodes: List[DiagramNode] = []
    seen_ids = set()
    for idx, item in enumerate(raw_nodes[:18]):
        if not isinstance(item, dict):
            continue
        nid = str(item.get("id") or f"node_{idx + 1}").strip()
        if nid in seen_ids:
            nid = f"{nid}_{idx + 1}"
        seen_ids.add(nid)

        label = str(item.get("label") or item.get("title") or item.get("text") or f"Node {idx + 1}").strip()
        w = item.get("width") if item.get("width") is not None else item.get("w")
        h = item.get("height") if item.get("height") is not None else item.get("h")
        x_val = item.get("x")
        y_val = item.get("y")

        # Scale 0..100 coordinates into 1000x620 logical space when AI supplies percentages
        parsed_x = float(x_val) if isinstance(x_val, (int, float)) else None
        parsed_y = float(y_val) if isinstance(y_val, (int, float)) else None
        parsed_w = float(w) if isinstance(w, (int, float)) else 175.0
        parsed_h = float(h) if isinstance(h, (int, float)) else 68.0
        if parsed_x is not None and parsed_y is not None and parsed_x <= 100 and parsed_y <= 100 and parsed_w <= 100:
            parsed_x *= LOGICAL_WIDTH / 100.0
            parsed_y *= LOGICAL_HEIGHT / 100.0
            parsed_w = max(135.0, parsed_w * (LOGICAL_WIDTH / 100.0))
            parsed_h = max(56.0, parsed_h * (LOGICAL_HEIGHT / 100.0))

        validated_nodes.append(
            DiagramNode(
                id=nid,
                type=_normalize_node_type(item.get("type")),
                label=label[:64],
                x=parsed_x,
                y=parsed_y,
                width=max(120.0, min(260.0, parsed_w)),
                height=max(50.0, min(140.0, parsed_h)),
                color=_sanitize_color(item.get("color"), palette_cycle[idx % len(palette_cycle)]),
            )
        )

    if len(validated_nodes) < 2:
        raise ValueError("Diagram must contain at least 2 valid nodes.")

    valid_ids = {n.id for n in validated_nodes}
    validated_edges: List[DiagramEdge] = []
    for idx, edge in enumerate(raw_obj.get("edges") or []):
        if not isinstance(edge, dict):
            continue
        src = str(edge.get("source") or edge.get("from") or "").strip()
        dst = str(edge.get("target") or edge.get("to") or "").strip()
        if src in valid_ids and dst in valid_ids and src != dst:
            validated_edges.append(
                DiagramEdge(
                    id=str(edge.get("id") or f"edge_{idx + 1}"),
                    source=src,
                    target=dst,
                    label=str(edge.get("label") or "")[:36],
                    color=_sanitize_color(edge.get("color"), "#1d1b2e"),
                    style="dashed" if str(edge.get("style", "")).lower() == "dashed" else "solid",
                )
            )

    if _needs_layout(validated_nodes):
        _auto_layout_nodes(validated_nodes, validated_edges, diagram_type)
    else:
        # Clamp strictly into visible logical frame
        for n in validated_nodes:
            n.x = max(24.0, min(LOGICAL_WIDTH - n.width - 24.0, float(n.x or 40.0)))
            n.y = max(72.0, min(LOGICAL_HEIGHT - n.height - 24.0, float(n.y or 90.0)))

    validated_groups: List[DiagramGroup] = []
    for idx, grp in enumerate(raw_obj.get("groups") or []):
        if not isinstance(grp, dict):
            continue
        gx = float(grp.get("x") or 40.0)
        gy = float(grp.get("y") or 70.0)
        gw = float(grp.get("width") or grp.get("w") or 360.0)
        gh = float(grp.get("height") or grp.get("h") or 220.0)
        if gx <= 100 and gy <= 100 and gw <= 100:
            gx *= LOGICAL_WIDTH / 100.0
            gy *= LOGICAL_HEIGHT / 100.0
            gw *= LOGICAL_WIDTH / 100.0
            gh *= LOGICAL_HEIGHT / 100.0
        validated_groups.append(
            DiagramGroup(
                id=str(grp.get("id") or f"grp_{idx + 1}"),
                label=str(grp.get("label") or "Group")[:48],
                x=max(16.0, min(LOGICAL_WIDTH - 120.0, gx)),
                y=max(56.0, min(LOGICAL_HEIGHT - 100.0, gy)),
                width=max(140.0, min(LOGICAL_WIDTH - 32.0, gw)),
                height=max(100.0, min(LOGICAL_HEIGHT - 72.0, gh)),
                color=_sanitize_color(grp.get("color"), "#7B5CF0"),
            )
        )

    validated_steps: List[DiagramStep] = []
    for idx, st in enumerate(raw_obj.get("steps") or []):
        if not isinstance(st, dict):
            continue
        validated_steps.append(
            DiagramStep(
                step_number=int(st.get("step_number") or (idx + 1)),
                title=str(st.get("title") or f"Step {idx + 1}")[:80],
                formula=str(st["formula"])[:100] if st.get("formula") else None,
                explanation=str(st.get("explanation") or "")[:240],
            )
        )

    title = str(raw_obj.get("title") or fallback_topic[:56]).strip()
    detected_topic = str(raw_obj.get("detected_topic") or title).strip()
    spoken = str(raw_obj.get("spoken_explanation") or f"Visual diagram explaining {detected_topic}.").strip()

    draw_cmds = _build_draw_commands_from_graph(title, validated_groups, validated_nodes, validated_edges)
    lesson = ValidatedWhiteboardLesson(
        detected_topic=detected_topic,
        title=title,
        diagram_type=diagram_type,
        spoken_explanation=spoken,
        steps=validated_steps[:5],
        groups=validated_groups,
        nodes=validated_nodes,
        edges=validated_edges,
        draw_commands=draw_cmds,
    )
    return lesson.model_dump()
