"use client";

import React, { createContext, useContext, useState, ReactNode } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastType = "success" | "warning" | "error" | "info";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  type?: ToastType;
}

interface ToastContextValue {
  toast: (item: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = ({ title, description, type = "info" }: Omit<ToastItem, "id">) => {
    const id = Math.random().toString(36).slice(2, 9);
    setToasts((prev) => [...prev, { id, title, description, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const getIcon = (type?: ToastType) => {
    switch (type) {
      case "success":
        return <CheckCircle2 className="w-4 h-4 text-[#2fb27a] shrink-0" />;
      case "warning":
        return <AlertTriangle className="w-4 h-4 text-[#ffc53d] shrink-0" />;
      case "error":
        return <AlertTriangle className="w-4 h-4 text-[#dc2626] shrink-0" />;
      default:
        return <Info className="w-4 h-4 text-[#38bdf8] shrink-0" />;
    }
  };

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {/* Toast container */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none p-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] animate-in slide-in-from-bottom-3 duration-200"
          >
            {getIcon(t.type)}
            <div className="flex-1 min-w-0 space-y-0.5">
              <p className="text-xs font-display font-bold text-[#1d1b2e] truncate">{t.title}</p>
              {t.description && (
                <p className="text-[11px] text-[#5b5670] font-medium leading-snug">{t.description}</p>
              )}
            </div>
            <button
              onClick={() => removeToast(t.id)}
              className="text-[#5b5670] hover:text-[#1d1b2e] p-0.5 rounded transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    return {
      toast: ({ title, description }: { title: string; description?: string }) => {
        console.log(`[Toast] ${title}: ${description}`);
      },
    };
  }
  return context;
}
