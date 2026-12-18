"use client";
import { Button, IconButton, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Trash2 } from "lucide-react";
import { useState, useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { FileText, AlertCircle } from "lucide-react";

type ScanResult = {
  id: string;
  filename: string;
  extractedText: string;
  createdAt: Date;
  fromServer?: boolean;
};

export default function OcrPage() {
  const { user } = useAuth();
  const [results, setResults] = useState<ScanResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saveResults = useCallback((newResults: ScanResult[]) => {
    setResults(newResults);
    try {
      localStorage.setItem("anvix_ocr_results", JSON.stringify(newResults));
    } catch {
      // ignore storage error
    }
  }, []);

  // Load past scans from backend (with localStorage fallback) on mount / user change
  useEffect(() => {
    let active = true;
    const loadScans = async () => {
      let localScans: ScanResult[] = [];
      try {
        const stored = localStorage.getItem("anvix_ocr_results");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            localScans = parsed.map((r: { id: string; filename: string; extractedText: string; createdAt: string; fromServer?: boolean }) => ({
              ...r,
              createdAt: new Date(r.createdAt),
            }));
          }
        }
      } catch {}

      if (user?.id) {
        try {
          const res = await api.get<{ scans?: Array<{ id: string; filename?: string; extracted_text?: string; created_at?: string }> }>(
            `/api/ocr/scans?user_id=${user.id}`
          );
          if (active && Array.isArray(res?.scans)) {
            const serverScans: ScanResult[] = res.scans.map((s) => ({
              id: s.id,
              filename: s.filename || "Scanned Document",
              extractedText: s.extracted_text || "",
              createdAt: new Date(s.created_at || Date.now()),
              fromServer: true,
            }));
            saveResults(serverScans);
            return;
          }
        } catch {
          // Fall back to localScans below
        }
      }
      if (active) setResults(localScans);
    };
    loadScans();
    return () => {
      active = false;
    };
  }, [user?.id, saveResults]);

  const processFile = useCallback(async (file: File) => {
    if (!file) return;
    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const data = await api.upload<{
        id?: string;
        scan_id?: string;
        extracted_text?: string;
        text?: string;
        filename: string;
        method?: string;
        ai_enhanced?: boolean;
      }>("/api/ocr/scan", formData);
      const scanId = data.scan_id || data.id;
      const newResult: ScanResult = {
        id: scanId || crypto.randomUUID(),
        filename: data.filename || file.name,
        extractedText: data.extracted_text ?? data.text ?? JSON.stringify(data),
        createdAt: new Date(),
        fromServer: Boolean(scanId),
      };
      setResults((prev) => {
        const next = [newResult, ...prev.filter((item) => item.id !== newResult.id)];
        try {
          localStorage.setItem("anvix_ocr_results", JSON.stringify(next));
        } catch {}
        return next;
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not reach the backend. Make sure the server is running on port 8000."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const processFileRef = useRef(processFile);
  useEffect(() => {
    processFileRef.current = processFile;
  }, [processFile]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = "";
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFileRef.current(file);
  }, []);

  const deleteResult = async (id: string) => {
    const target = results.find((r) => r.id === id);
    saveResults(results.filter((r) => r.id !== id));
    if (target?.fromServer) {
      api.delete(`/api/ocr/scans/${id}`).catch(() => {});
    }
  };

  const clearAllResults = async () => {
    const serverIds = results.filter((r) => r.fromServer).map((r) => r.id);
    saveResults([]);
    for (const id of serverIds) {
      api.delete(`/api/ocr/scans/${id}`).catch(() => {});
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1d1b2e]">OCR — Document Scanner</h1>
        <p className="text-[#5b5670] text-xs mt-0.5 font-medium">Upload a PDF or image to extract handwritten notes and text</p>
      </div>

      {/* Drop zone */}
      <label
        htmlFor="ocr-file-input"
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center w-full h-56 rounded-3xl border-[2.5px] border-dashed cursor-pointer transition-all ${
          dragging
            ? "border-[#ffc53d] bg-[#fff1c2]/50 scale-[1.01]"
            : "border-[#1d1b2e] hover:bg-[#fff1c2]/20 bg-[#fffdf7] shadow-[0_6px_0_#1d1b2e]"
        }`}
      >
        {loading ? (
          <div className="flex flex-col items-center gap-3">
            <span className="w-8 h-8 border-3 border-[#1d1b2e]/30 border-t-[#1d1b2e] rounded-full animate-spin" />
            <p className="text-[#5b5670] text-sm font-bold">Scanning document…</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5 text-center px-4">
            <div className="w-14 h-14 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] flex items-center justify-center text-[#1d1b2e] shadow-[0_3px_0_#1d1b2e]">
              <FileText className="w-7 h-7" />
            </div>
            <p className="font-display font-bold text-base text-[#1d1b2e]">
              {dragging ? "Drop it here!" : "Drop a file or click to upload"}
            </p>
            <p className="text-[#5b5670] text-xs font-medium">Supports PDF, PNG, JPG, JPEG, WEBP</p>
          </div>
        )}
        <input
          id="ocr-file-input"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp"
          className="hidden"
          onChange={handleFileChange}
          disabled={loading}
        />
      </label>

      {error && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#fee2e2] border-2 border-[#dc2626] text-[#dc2626] text-xs font-bold shadow-[0_3px_0_#dc2626]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Results */}
      {results.length === 0 && !loading ? (
        <div className="text-center py-12 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e]">
          <p className="text-[#5b5670] text-sm font-medium">No documents scanned yet. Upload one above to get started.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-xs text-[#5b5670] uppercase tracking-wider">
              Scan Results ({results.length})
            </h2>
            {results.length > 1 && (
              <Button variant="ghost" size="sm" onClick={clearAllResults} icon={<Trash2 className="w-3.5 h-3.5" />} className="text-[#5b5670] hover:text-[#dc2626]">Clear All</Button>
            )}
          </div>
          <AnimatePresence>
            {results.map((r) => (
              <motion.div
                key={r.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.25 }}
                className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 shadow-[0_6px_0_#1d1b2e]"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#ffc53d] border-2 border-[#1d1b2e] flex items-center justify-center text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-display font-bold text-sm text-[#1d1b2e]">{r.filename}</p>
                      <p className="text-[#5b5670] text-xs font-medium">{r.createdAt.toLocaleString()}</p>
                    </div>
                  </div>
                  <IconButton variant="ghost" size="sm" icon={<Trash2 className="w-3.5 h-3.5" />} onClick={() => deleteResult(r.id)} aria-label="Delete scan" className="text-[#5b5670] hover:text-[#dc2626]" />
                </div>
                <div className="bg-[#fff1c2] border-2 border-[#1d1b2e] rounded-2xl p-4 max-h-48 overflow-y-auto">
                  <pre className="text-[#1d1b2e] text-xs font-mono whitespace-pre-wrap leading-relaxed font-medium">
                    {r.extractedText}
                  </pre>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
