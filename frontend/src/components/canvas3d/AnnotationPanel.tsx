"use client";
import { IconButton } from '@/components/ui/Button';
import { motion } from "framer-motion";
import { GraphNode } from "./ThreeScene";
import { X, MessageSquare, BarChart3 } from "lucide-react";

interface AnnotationPanelProps {
  node: GraphNode | null;
  onClose: () => void;
}

export default function AnnotationPanel({ node, onClose }: AnnotationPanelProps) {
  if (!node) return null;

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-5 space-y-4 shadow-[0_6px_0_#1d1b2e]"
    >
      <div className="flex items-start justify-between">
        <div>
          <span className="px-2.5 py-1 rounded-xl text-[10px] uppercase font-bold tracking-wider bg-[#ffc53d] text-[#1d1b2e] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]">
            {node.category}
          </span>
          <h3 className="font-display font-bold text-lg text-[#1d1b2e] mt-2">{node.label}</h3>
        </div>
        <IconButton
          variant="ghost"
          size="sm"
          onClick={onClose}
          icon={<X className="w-4 h-4 text-[#1d1b2e]" />}
          aria-label="Close panel"
          title="Close"
        />
      </div>

      <div className="space-y-2 bg-[#fff1c2] p-3 rounded-2xl border-2 border-[#1d1b2e]">
        <div className="flex justify-between text-xs">
          <span className="text-[#3c3852] font-bold">Retention Strength</span>
          <span className="text-[#1d1b2e] font-display font-bold">{node.retention}%</span>
        </div>
        <div className="h-3 w-full bg-[#fffdf7] rounded-full overflow-hidden border border-[#1d1b2e]">
          <div
            className="h-full bg-[#2fb27a] rounded-full"
            style={{ width: `${node.retention}%` }}
          />
        </div>
      </div>

      <div className="p-3 rounded-2xl bg-[#fff7e8] border-2 border-[#1d1b2e]">
        <p className="text-xs text-[#5b5670] font-bold mb-1">Spatial Coordinates</p>
        <p className="text-xs font-mono font-bold text-[#1d1b2e]">
          X: {node.x} | Y: {node.y} | Z: {node.z}
        </p>
      </div>

      <div className="pt-2 flex gap-2">
        <a
          href={`/chat?topic=${encodeURIComponent(node.label)}`}
          className="flex-1 py-2.5 px-3 bg-[#ffc53d] hover:bg-[#e6b137] text-[#1d1b2e] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] rounded-xl text-xs font-display font-bold text-center transition-all flex items-center justify-center gap-1.5"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Ask AI Twin</span>
        </a>
        <a
          href={`/evaluate?topic=${encodeURIComponent(node.label)}`}
          className="py-2.5 px-3 bg-[#fffdf7] hover:bg-[#fff1c2] text-[#1d1b2e] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] rounded-xl text-xs font-display font-bold text-center transition-all flex items-center justify-center gap-1.5"
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Quiz</span>
        </a>
      </div>
    </motion.div>
  );
}

