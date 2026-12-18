"use client";
import React from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { X, Zap, Check } from "lucide-react";
import { Button, IconButton, buttonVariants } from "./Button";
import { Badge } from "./Badge";

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  featureName?: string;
  limitMessage?: string;
}

export default function UpgradeModal({
  isOpen,
  onClose,
  featureName,
  limitMessage,
}: UpgradeModalProps) {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1d1b2e]/60 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          className="relative w-full max-w-lg rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] p-6 md:p-8 shadow-[0_10px_0_#1d1b2e] overflow-hidden text-[#1d1b2e]"
        >
          {/* Close button */}
          <div className="absolute top-5 right-5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] hover:bg-[#fff1c2] active:translate-y-0.5 flex items-center justify-center text-[#1d1b2e] transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Badge */}
          <div className="mb-4">
            <Badge variant="brand" icon={<Zap className="w-3.5 h-3.5" />}>
              Anvix Pro Upgrade
            </Badge>
          </div>

          <h3 className="text-2xl font-display font-bold text-[#1d1b2e] mb-2">
            {featureName ? `Unlock ${featureName}` : "Upgrade to Anvix Pro"}
          </h3>

          <p className="text-sm text-[#5b5670] mb-6 leading-relaxed">
            {limitMessage ||
              "You have reached the Free plan limits. Level up to Anvix Pro for comprehensive multi-document analysis, deep exam preparation, and adaptive learning."}
          </p>

          {/* Features list */}
          <div className="space-y-2.5 mb-7 bg-[#fff1c2] rounded-2xl p-4 border-2 border-[#1d1b2e]">
            {[
              "5,000 monthly AI credits & high daily limits",
              "Multi-file comparative analysis & deep reasoning",
              "Comprehensive 2, 4, 6-mark questions, MCQs & Viva prep",
              "YouTube video lecture synthesis & handwritten OCR",
              "Full document RAG chat with exact source citations",
              "Advanced Learning Twin memory tracking & exam readiness",
            ].map((item, idx) => (
              <div key={idx} className="flex items-center gap-2.5 text-xs sm:text-sm text-[#1d1b2e] font-semibold">
                <Check className="w-4 h-4 text-[#2fb27a] shrink-0 stroke-[3]" />
                <span>{item}</span>
              </div>
            ))}
          </div>

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <Link
              href="/pricing"
              onClick={onClose}
              id="upgrade-modal-cta"
              className={buttonVariants({ variant: "brand", size: "lg", fullWidth: true, className: "sm:flex-1" })}
            >
              View Pro Plans (from ₹499/mo)
            </Link>
            <Button
              variant="secondary"
              size="lg"
              onClick={onClose}
              className="w-full sm:w-auto"
            >
              Maybe Later
            </Button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
