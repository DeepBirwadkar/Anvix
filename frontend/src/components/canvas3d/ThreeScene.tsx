"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { MousePointer } from "lucide-react";

export interface GraphNode {
  id: string;
  label: string;
  category: string;
  retention: number; // 0-100
  x: number;
  y: number;
  z: number;
  connections: string[];
}

interface ThreeSceneProps {
  nodes?: GraphNode[];
  onSelectNode?: (node: GraphNode | null) => void;
  selectedNodeId?: string | null;
}

const defaultNodes: GraphNode[] = [
  { id: "1", label: "Organic Chemistry", category: "Chemistry", retention: 92, x: 0, y: 0, z: 0, connections: ["2", "3"] },
  { id: "2", label: "Nucleophilic Substitution", category: "Chemistry", retention: 85, x: -3.5, y: 2, z: 1.5, connections: ["1"] },
  { id: "3", label: "Carbocation Stability", category: "Chemistry", retention: 78, x: 3.2, y: 1.8, z: -2, connections: ["1"] },
  { id: "4", label: "Cell Biology", category: "Biology", retention: 81, x: 4.5, y: -2.5, z: 1.2, connections: ["5"] },
  { id: "5", label: "ATP Synthase Motor", category: "Biology", retention: 89, x: 1.2, y: -4, z: -1.5, connections: ["4"] },
  { id: "6", label: "Computer Networks", category: "Computer Science", retention: 96, x: -4.2, y: -2, z: -3, connections: ["7"] },
  { id: "7", label: "TCP 3-Way Handshake", category: "Computer Science", retention: 94, x: -2.8, y: -4.5, z: 2, connections: ["6"] },
  { id: "8", label: "Machine Learning", category: "AI / ML", retention: 89, x: 0, y: 3.8, z: -3.5, connections: ["9"] },
  { id: "9", label: "Attention Mechanisms", category: "AI / ML", retention: 95, x: 2.5, y: 4.2, z: 2.2, connections: ["8"] },
];

export default function ThreeScene({
  nodes = defaultNodes,
  onSelectNode,
  selectedNodeId,
}: ThreeSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const onSelectNodeRef = useRef(onSelectNode);
  const nodeMeshesRef = useRef<Array<{ mesh: THREE.Mesh; material: THREE.MeshStandardMaterial; id: string }>>([]);

  useEffect(() => {
    onSelectNodeRef.current = onSelectNode;
  }, [onSelectNode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;

    // Scene, Camera, Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#1d1b2e");

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    camera.position.set(0, 0, 12);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(ambientLight);

    const pointLight = new THREE.PointLight(0xffc53d, 2.5, 50);
    pointLight.position.set(5, 5, 5);
    scene.add(pointLight);

    // Node spheres group
    const nodesGroup = new THREE.Group();
    scene.add(nodesGroup);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const sphereGeometry = new THREE.SphereGeometry(0.4, 32, 32);
    geometries.push(sphereGeometry);

    const meshes: Array<{ mesh: THREE.Mesh; material: THREE.MeshStandardMaterial; id: string }> = [];

    // Colors by category matching ANVIX palette (deterministic fallback for custom subjects)
    const categoryColors: Record<string, string> = {
      Chemistry: "#ffc53d",
      Biology: "#2fb27a",
      "Computer Science": "#38bdf8",
      "AI / ML": "#f472b6",
      "Operating Systems": "#ffc53d",
      "General Study": "#2fb27a",
      General: "#38bdf8",
    };
    const paletteFallback = ["#ffc53d", "#2fb27a", "#38bdf8", "#f472b6", "#fb923c", "#8052ff"];
    const getCategoryColor = (cat: string) => {
      if (categoryColors[cat]) return categoryColors[cat];
      let hash = 0;
      for (let i = 0; i < cat.length; i++) {
        hash = (hash * 31 + cat.charCodeAt(i)) >>> 0;
      }
      return paletteFallback[hash % paletteFallback.length];
    };

    nodes.forEach((node) => {
      const color = getCategoryColor(node.category);
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(color),
        roughness: 0.3,
        metalness: 0.2,
        emissive: new THREE.Color(color),
        emissiveIntensity: node.id === selectedNodeId ? 0.6 : 0.2,
      });
      materials.push(material);
      const mesh = new THREE.Mesh(sphereGeometry, material);
      mesh.position.set(node.x, node.y, node.z);
      mesh.userData = { id: node.id, label: node.label, nodeData: node };
      nodesGroup.add(mesh);
      meshes.push({ mesh, material, id: node.id });
    });
    nodeMeshesRef.current = meshes;
    const sphereMeshes = meshes.map((m) => m.mesh);

    // Edges (lines connecting nodes — added to nodesGroup so edges rotate with nodes)
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0x646496, transparent: true, opacity: 0.5 });
    materials.push(lineMaterial);
    nodes.forEach((node) => {
      node.connections.forEach((targetId) => {
        const target = nodes.find((n) => n.id === targetId);
        if (target) {
          const points = [
            new THREE.Vector3(node.x, node.y, node.z),
            new THREE.Vector3(target.x, target.y, target.z),
          ];
          const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
          geometries.push(lineGeo);
          const line = new THREE.Line(lineGeo, lineMaterial);
          nodesGroup.add(line);
        }
      });
    });

    // Orbiting Background Particles
    const particlesGeo = new THREE.BufferGeometry();
    geometries.push(particlesGeo);
    const particleCount = 400;
    const posArray = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount * 3; i++) {
      posArray[i] = (Math.random() - 0.5) * 25;
    }
    particlesGeo.setAttribute("position", new THREE.BufferAttribute(posArray, 3));
    const particlesMat = new THREE.PointsMaterial({
      size: 0.04,
      color: 0x8052ff,
      transparent: true,
      opacity: 0.5,
    });
    materials.push(particlesMat);
    const particleSystem = new THREE.Points(particlesGeo, particlesMat);
    scene.add(particleSystem);

    // Mouse / Pointer Orbit, Zoom & Raycasting
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let isDragging = false;
    let dragDistance = 0;
    let prevPointer = { x: 0, y: 0 };
    let targetRotX = 0;
    let targetRotY = 0;
    let targetZoom = 12;

    const handlePointerDown = (event: PointerEvent) => {
      isDragging = true;
      dragDistance = 0;
      prevPointer = { x: event.clientX, y: event.clientY };
    };

    const handlePointerMove = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      if (isDragging) {
        const dx = event.clientX - prevPointer.x;
        const dy = event.clientY - prevPointer.y;
        dragDistance += Math.hypot(dx, dy);
        targetRotY += dx * 0.008;
        targetRotX = Math.max(-1.2, Math.min(1.2, targetRotX + dy * 0.008));
        prevPointer = { x: event.clientX, y: event.clientY };
        document.body.style.cursor = "grabbing";
        return;
      }

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(sphereMeshes);
      if (intersects.length > 0) {
        setHoveredNode(intersects[0].object.userData.label);
        document.body.style.cursor = "pointer";
      } else {
        setHoveredNode(null);
        document.body.style.cursor = "grab";
      }
    };

    const handlePointerUp = () => {
      if (isDragging && dragDistance < 5) {
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(sphereMeshes);
        if (intersects.length > 0) {
          const nodeData = intersects[0].object.userData.nodeData as GraphNode;
          if (onSelectNodeRef.current) onSelectNodeRef.current(nodeData);
        }
      }
      isDragging = false;
      document.body.style.cursor = "default";
    };

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      targetZoom = Math.max(5.5, Math.min(22, targetZoom + event.deltaY * 0.01));
    };

    const domElement = renderer.domElement;
    domElement.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    domElement.addEventListener("wheel", handleWheel, { passive: false });

    // Animation Loop
    let animationFrameId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const elapsedTime = clock.getElapsedTime();

      if (!isDragging) {
        targetRotY += 0.0018;
      }
      nodesGroup.rotation.y += (targetRotY - nodesGroup.rotation.y) * 0.12;
      nodesGroup.rotation.x += (targetRotX - nodesGroup.rotation.x) * 0.12;
      camera.position.z += (targetZoom - camera.position.z) * 0.12;
      particleSystem.rotation.y = -elapsedTime * 0.02;

      renderer.render(scene, camera);
    };
    animate();

    // Handle Resize
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      domElement.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      domElement.removeEventListener("wheel", handleWheel);
      window.removeEventListener("resize", handleResize);
      document.body.style.cursor = "default";
      nodeMeshesRef.current = [];
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
      if (container.contains(domElement)) {
        container.removeChild(domElement);
      }
    };
  }, [nodes]);

  useEffect(() => {
    nodeMeshesRef.current.forEach(({ material, id }) => {
      material.emissiveIntensity = id === selectedNodeId ? 0.6 : 0.2;
    });
  }, [selectedNodeId]);

  return (
    <div className="relative w-full h-[520px] rounded-3xl bg-[#1d1b2e] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] overflow-hidden">
      <div ref={mountRef} className="w-full h-full" />
      {hoveredNode && (
        <div className="absolute top-4 left-4 px-3.5 py-1.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-[#1d1b2e] text-xs font-display font-bold shadow-[0_3px_0_#1d1b2e] pointer-events-none">
          {hoveredNode}
        </div>
      )}
      <div className="absolute bottom-4 left-4 text-[11px] font-bold text-[#1d1b2e] bg-[#fff1c2] px-3.5 py-1.5 rounded-xl border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] flex items-center gap-2">
        <MousePointer className="w-3.5 h-3.5 text-[#1d1b2e] shrink-0" />
        <span>Click nodes to inspect &bull; Drag / rotate canvas</span>
      </div>
    </div>
  );
}

