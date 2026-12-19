"use client";
import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import UpgradeModal from "@/components/ui/UpgradeModal";
import { Button, IconButton, ButtonGroup, buttonVariants } from "@/components/ui/Button";
import AdaAssistantModal from "@/components/ada/AdaAssistantModal";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import {
  UploadCloud,
  Video,
  Globe,
  BookOpen,
  MessageSquare,
  AlertCircle,
  X,
  FileText,
  Lightbulb,
  HelpCircle,
  PenTool,
  Target,
  Search,
  Copy,
  Zap,
  Check,
  Minimize2,
  Maximize2,
  Loader2,
  RefreshCw,
  Send,
  Trash2,
  Mic,
  Layers,
  Download,
} from "lucide-react";

interface DocItem {
  id: string;
  filename: string;
  extension: string;
  size_kb: number;
  subject?: string;
  upload_date: string;
  chunk_count: number;
  total_words: number;
  preview: string;
  status?: string;
  download_url?: string;
}

interface ProviderItem {
  id: string;
  name: string;
  model: string;
  fast?: boolean;
  default?: boolean;
}

interface QuestionItem {
  id: string;
  marks?: number;
  topic?: string;
  difficulty?: string;
  question: string;
  answer: string;
  source_context?: string;
}

interface MCQItem {
  id: string;
  topic?: string;
  difficulty?: string;
  question: string;
  options: string[];
  correct_answer: string;
  explanation: string;
}

interface VivaItem {
  id: string;
  topic?: string;
  question: string;
  answer: string;
}

interface QuestionGenResult {
  document?: string;
  disclaimer?: string;
  two_mark?: QuestionItem[];
  four_mark?: QuestionItem[];
  six_mark?: QuestionItem[];
  mcqs?: MCQItem[];
  viva?: VivaItem[];
  raw_text?: string;
}


/** Safely extract a human-readable message from any API error shape. */
function extractErrorMessage(err: unknown): string {
  if (!err) return "Something went wrong. Please try again.";
  if (typeof err === "string") return err;
  if (err instanceof Error) {
    const msg = err.message;
    // Try to parse FastAPI detail from JSON string like '{"detail":"...", ...}'
    try {
      const parsed = JSON.parse(msg);
      if (typeof parsed === "string") return parsed;
      if (parsed?.detail) {
        if (typeof parsed.detail === "string") return parsed.detail;
        if (parsed.detail?.error) return String(parsed.detail.error);
        return JSON.stringify(parsed.detail);
      }
      if (parsed?.error) return String(parsed.error);
      if (parsed?.message) return String(parsed.message);
    } catch {
      // msg is a plain string
    }
    return msg || "Something went wrong.";
  }
  if (typeof err === "object") {
    const e = err as Record<string, unknown>;
    if (e.detail) {
      if (typeof e.detail === "string") return e.detail;
      if (typeof e.detail === "object" && e.detail !== null) {
        const d = e.detail as Record<string, unknown>;
        if (d.error) return String(d.error);
        return JSON.stringify(d);
      }
    }
    if (e.error && typeof e.error === "string") return e.error;
    if (e.message && typeof e.message === "string") return e.message;
  }
  return "Something went wrong. Please try again.";
}

export default function StudyWorkspacePage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<"upload" | "youtube" | "library" | "chat">("upload");
  const [activeAction, setActiveAction] = useState<string>("summarize");
  const [provider, setProvider] = useState<string>("auto");
  const [aiMode, setAiMode] = useState<string>("study");

  const [availableProviders, setAvailableProviders] = useState<ProviderItem[]>([]);
  const [lastAiMeta, setLastAiMeta] = useState<{
    provider?: string;
    model?: string;
    task_type?: string;
    fallback_used?: boolean;
    fallback_from?: string | null;
    cache_hit?: boolean;
    latency_ms?: number;
  } | null>(null);
  const [lastRetryAction, setLastRetryAction] = useState<(() => void) | null>(null);
  const [library, setLibrary] = useState<DocItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);

  // Upload state
  const [dragging, setDragging] = useState(false);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  // YouTube / Universal URL state
  const [ytUrl, setYtUrl] = useState("");
  const [targetLanguage, setTargetLanguage] = useState("English");
  const [ytTranscript, setYtTranscript] = useState("");
  const [showManualTranscript, setShowManualTranscript] = useState(false);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytResult, setYtResult] = useState<any>(null);

  // Action execution state
  const [executing, setExecuting] = useState(false);
  const [execStatus, setExecStatus] = useState<string>("");
  const [summaryResult, setSummaryResult] = useState<string | null>(null);
  const [summaryLength, setSummaryLength] = useState<string>("balanced");
  const [questionResult, setQuestionResult] = useState<QuestionGenResult | null>(null);
  const [questionFilter, setQuestionFilter] = useState<string>("all");
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);

  // Document Chat RAG state
  const [chatQuery, setChatQuery] = useState("");
  const [chatMessages, setChatMessages] = useState<Array<{ role: string; content: string; citations?: string[] }>>([]);
  const [chatLoading, setChatLoading] = useState(false);

  // Upgrade Modal state
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<{ feature?: string; message?: string }>({});

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [adaOpen, setAdaOpen] = useState(false);

  // Load configured providers and document library on mount
  const refreshLibrary = (preserveSelection?: string) => {
    if (!user?.id) {
      setLibrary([]);
      setSelectedDocId(null);
      return;
    }
    api.get<{ count: number; documents: DocItem[] }>(`/api/docs/library?user_id=${user.id}`)
      .then((res) => {
        const docs = res.documents || [];
        setLibrary(docs);
        // Only auto-select first doc if nothing is currently selected
        // and no explicit selection to preserve was passed
        setSelectedDocId((current) => {
          if (preserveSelection) return preserveSelection;
          if (current && docs.some((d) => d.id === current)) return current;
          if (docs.length > 0) return docs[0].id;
          return null;
        });
      })
      .catch(() => { });
  };

  useEffect(() => {
    api.get<{ providers: ProviderItem[] }>("/api/chat/providers")
      .then((res) => {
        if (res.providers && res.providers.length > 0) {
          setAvailableProviders(res.providers);
        }
      })
      .catch(() => { });
  }, []);

  // When user switches or logs in/out, reset user-specific state and reload library
  useEffect(() => {
    setSelectedDocId(null);
    setChatMessages([]);
    setSummaryResult(null);
    setQuestionResult(null);
    setAnalysisResult(null);
    setYtResult(null);

    let initialDocId: string | undefined;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const docParam = params.get("docId") || params.get("doc_id");
      const topicParam = params.get("topic");
      if (docParam) {
        initialDocId = docParam;
        setActiveTab("library");
      } else if (topicParam) {
        setActiveTab("chat");
        setChatQuery(`Explain ${topicParam} with key concepts and exam points.`);
      }
    }

    if (user?.id) {
      refreshLibrary(initialDocId);
    } else {
      setLibrary([]);
    }
  }, [user?.id]);

  // Handle Drag & Drop / File Upload
  const handleFileUpload = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setUploadLoading(true);
    setErrorMsg(null);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadStatus(`Uploading & extracting ${file.name}...`);

      const formData = new FormData();
      formData.append("file", file);
      if (user?.id) {
        formData.append("user_id", user.id);
      }
      formData.append("subject", "General Study");

      try {
        const res = await api.upload<{ success: boolean; document: DocItem; message: string }>(
          "/api/docs/upload",
          formData
        );
        setSelectedDocId(res.document.id);
        setUploadStatus(`Processed: ${res.document.filename}`);
      } catch (err: unknown) {
        if ((err instanceof Error) && (err.message.includes("UPGRADE_REQUIRED") || err.message.includes("USAGE_LIMIT_REACHED") || err.message.includes("403"))) {
          setUpgradeReason({
            feature: "Document Upload Quota",
            message: "You have exceeded your monthly upload limit or file size allowance on the Free plan.",
          });
          setUpgradeModalOpen(true);
        } else {
          setErrorMsg(extractErrorMessage(err));
        }
        break;
      }
    }

    setUploadLoading(false);
    refreshLibrary();
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files);
    }
  }, [handleFileUpload]);

  const handleDownloadDoc = async (doc: DocItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (doc.download_url) {
      window.open(doc.download_url, "_blank");
      return;
    }
    try {
      const blob = await api.download(`/api/docs/${doc.id}/download`);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setErrorMsg("Failed to download document from storage.");
    }
  };

  // Handle YouTube Analysis
  // Handle YouTube Analysis — complete pipeline fix
  const handleYouTubeAnalyze = async () => {
    if (!ytUrl.trim() || ytLoading) return;
    setYtLoading(true);
    setErrorMsg(null);
    setYtResult(null);

    try {
      const res = await api.post<any>("/api/docs/youtube", {
        url: ytUrl.trim(),
        provider: provider,
        user_id: user?.id || "",
        transcript_text: ytTranscript.trim() || undefined,
        target_language: targetLanguage,
      });
      setYtResult(res);
      if (res?.ai_meta) setLastAiMeta(res.ai_meta);
      setLastRetryAction(null);

      // Register in library while keeping the rich translated output visible on this tab
      if (res?.doc_id) {
        setSelectedDocId(res.doc_id);
        refreshLibrary(res.doc_id);
      }
    } catch (err: unknown) {
      const msg = extractErrorMessage(err);
      if (
        msg.includes("YOUTUBE_IP_BLOCKED") ||
        msg.includes("TRANSCRIPT_UNAVAILABLE") ||
        msg.includes("API_TIMEOUT") ||
        msg.includes("API_KEY_MISSING") ||
        msg.includes("YOUTUBE_TIMEOUT") ||
        msg.includes("NO_TRANSCRIPT_FOUND") ||
        msg.includes("TRANSCRIPTS_DISABLED") ||
        msg.includes("WEB_FETCH") ||
        /blocking requests from your ip|cloud provider|paste the text below|timed out|failed to fetch|cannot reach|paste the page text/i.test(msg)
      ) {
        setShowManualTranscript(true);
      }
      if (msg.includes("UPGRADE_REQUIRED") || msg.includes("USAGE_LIMIT_REACHED")) {
        setUpgradeReason({
          feature: "YouTube Lecture Analysis",
          message: "You have used your 3 free YouTube video analyses this month. Upgrade to Pro for 50 monthly video analyses.",
        });
        setUpgradeModalOpen(true);
      } else {
        setErrorMsg(msg);
        setLastRetryAction(() => () => handleYouTubeAnalyze());
      }
    } finally {
      setYtLoading(false);
    }
  };


  // Run Document Intelligence Actions
  const runSummarize = async (lenPref = summaryLength) => {
    if (!selectedDocId) {
      setErrorMsg("Please select or upload a document first.");
      return;
    }
    setExecuting(true);
    setExecStatus("Distilling academic content into 8-part synthesis…");
    setErrorMsg(null);

    try {
      const res = await api.post<{ summary: string; ai_meta?: typeof lastAiMeta }>("/api/docs/summarize", {
        doc_id: selectedDocId,
        length: lenPref,
        provider: provider,
        user_id: user?.id || "",
      });
      setSummaryResult(res.summary);
      if (res.ai_meta) setLastAiMeta(res.ai_meta);
      setLastRetryAction(null);
      setActiveAction("summarize");
    } catch (err: unknown) {
      if ((err instanceof Error) && (err.message.includes("UPGRADE_REQUIRED") || err.message.includes("USAGE_LIMIT_REACHED") || err.message.includes("403"))) {
        setUpgradeReason({
          feature: "Summary Generation",
          message: "You have reached your Free AI credit limit. Upgrade to Pro to continue generating summaries.",
        });
        setUpgradeModalOpen(true);
      } else {
        setErrorMsg(extractErrorMessage(err));
        setLastRetryAction(() => () => runSummarize(lenPref));
      }
    } finally {
      setExecuting(false);
    }
  };

  const runQuestions = async () => {
    if (!selectedDocId) {
      setErrorMsg("Please select or upload a document first.");
      return;
    }
    setExecuting(true);
    setExecStatus("Synthesizing 2, 4, 6-mark, MCQ, and Viva questions…");
    setErrorMsg(null);

    try {
      const res = await api.post<QuestionGenResult & { ai_meta?: typeof lastAiMeta }>("/api/docs/questions", {
        doc_id: selectedDocId,
        provider: provider,
        user_id: user?.id || "",
      });
      setQuestionResult(res);
      if (res.ai_meta) setLastAiMeta(res.ai_meta);
      setLastRetryAction(null);
      setActiveAction("questions");
    } catch (err: unknown) {
      if ((err instanceof Error) && (err.message.includes("UPGRADE_REQUIRED") || err.message.includes("USAGE_LIMIT_REACHED") || err.message.includes("403"))) {
        setUpgradeReason({
          feature: "Question Generation",
          message: "You have reached your monthly question quota. Upgrade to Pro to generate unlimited exam sets.",
        });
        setUpgradeModalOpen(true);
      } else {
        setErrorMsg(extractErrorMessage(err));
        setLastRetryAction(() => () => runQuestions());
      }
    } finally {
      setExecuting(false);
    }
  };

  const runAnalysis = async (actionType: string) => {
    if (!selectedDocId) {
      setErrorMsg("Please select or upload a document first.");
      return;
    }
    setExecuting(true);
    setExecStatus(`Running ${actionType.replace("_", " ")}…`);
    setErrorMsg(null);

    try {
      const res = await api.post<{ result?: string; topics?: any[]; ai_meta?: typeof lastAiMeta }>("/api/docs/analyze", {
        doc_id: selectedDocId,
        action: actionType,
        provider: provider,
        user_id: user?.id || "",
      });
      setAnalysisResult(res.result ? res.result : JSON.stringify(res.topics, null, 2));
      if (res.ai_meta) setLastAiMeta(res.ai_meta);
      setLastRetryAction(null);
      setActiveAction(actionType);
    } catch (err: unknown) {
      if ((err instanceof Error) && (err.message.includes("UPGRADE_REQUIRED") || err.message.includes("USAGE_LIMIT_REACHED") || err.message.includes("403"))) {
        setUpgradeReason({
          feature: actionType === "deep" ? "Deep Academic Analysis" : "AI Learning Assistant",
          message: "This advanced feature requires an Anvix Pro subscription.",
        });
        setUpgradeModalOpen(true);
      } else {
        setErrorMsg(extractErrorMessage(err));
        setLastRetryAction(() => () => runAnalysis(actionType));
      }
    } finally {
      setExecuting(false);
    }
  };

  // Document Chat RAG
  const sendDocChat = async () => {
    if (!chatQuery.trim() || chatLoading) return;
    const q = chatQuery.trim();
    setChatQuery("");
    setChatLoading(true);
    setErrorMsg(null);

    setChatMessages((prev) => [...prev, { role: "user", content: q }]);

    try {
      const res = await api.post<{ reply: string; citations?: string[]; source_document?: string }>(
        "/api/docs/chat",
        {
          doc_id: selectedDocId,
          query: q,
          provider: provider,
          mode: aiMode,
          user_id: user?.id || "",
        }
      );
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", content: res.reply, citations: res.citations }
      ]);
    } catch (err: unknown) {
      if ((err instanceof Error) && (err.message.includes("UPGRADE_REQUIRED") || err.message.includes("USAGE_LIMIT_REACHED") || err.message.includes("403"))) {
        setUpgradeReason({
          feature: "Document Chat & RAG",
          message: "You have used your 25 monthly RAG queries. Upgrade to Pro for 1,000 queries.",
        });
        setUpgradeModalOpen(true);
      } else {
        setChatMessages((prev) => [
          ...prev,
          { role: "assistant", content: `Error: ${extractErrorMessage(err)}` }
        ]);
      }
    } finally {
      setChatLoading(false);
    }
  };

  const selectedDoc = library.find((d) => d.id === selectedDocId);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Top Controls Header - fully responsive */}
      <div className="flex flex-col gap-4 p-6 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] sm:flex-row sm:items-start sm:justify-between shadow-[0_6px_0_#1d1b2e]">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl sm:text-2xl font-display font-bold text-[#1d1b2e] tracking-tight">
              AI Study Workspace
            </h1>
            <Badge variant="brand" size="sm">Workspace Pro</Badge>
          </div>
          <p className="text-[#5b5670] text-xs sm:text-sm font-medium">
            Upload notes, paste YouTube links, synthesize summaries, and prepare for exams.
          </p>
        </div>

        {/* Model & Mode selectors - wrap cleanly on small screens */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Provider selector */}
          <div className="flex items-center gap-2 h-10 px-3.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-xs">
            <span className="text-[#5b5670] text-[11px] font-bold uppercase tracking-wider">AI Model:</span>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="bg-transparent text-[#1d1b2e] font-bold focus:outline-none cursor-pointer"
            >
              <option value="auto" className="bg-[#fffdf7] text-[#1d1b2e]">Auto (Optimal)</option>
              {availableProviders.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#fffdf7] text-[#1d1b2e]">
                  {p.name}
                </option>
              ))}
              {availableProviders.length === 0 && (
                <option value="groq" className="bg-[#fffdf7] text-[#1d1b2e]">Groq LLaMA 3</option>
              )}
            </select>
          </div>

          {/* Mode selector */}
          <div className="flex items-center gap-2 h-10 px-3.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-xs">
            <span className="text-[#5b5670] text-[11px] font-bold uppercase tracking-wider">Mode:</span>
            <select
              value={aiMode}
              onChange={(e) => setAiMode(e.target.value)}
              className="bg-transparent text-[#1d1b2e] font-bold focus:outline-none cursor-pointer"
            >
              <option value="study" className="bg-[#fffdf7] text-[#1d1b2e]">Study Mode</option>
              <option value="exam" className="bg-[#fffdf7] text-[#1d1b2e]">Exam Mode</option>
              <option value="summary" className="bg-[#fffdf7] text-[#1d1b2e]">Summary Mode</option>
              <option value="deep" className="bg-[#fffdf7] text-[#1d1b2e]">Deep Analysis</option>
              <option value="revision" className="bg-[#fffdf7] text-[#1d1b2e]">Revision Coach</option>
              <option value="tutor" className="bg-[#fffdf7] text-[#1d1b2e]">Socratic Tutor</option>
            </select>
          </div>
        </div>
      </div>

      {lastAiMeta && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-xs">
          <div className="flex flex-wrap items-center gap-2 font-bold text-[#1d1b2e]">
            <span className="w-2 h-2 rounded-full bg-[#2fb27a]" />
            <span>
              AI Provider: <span className="uppercase">{lastAiMeta.provider || "auto"}</span>
              {lastAiMeta.model ? ` (${lastAiMeta.model})` : ""}
            </span>
            {lastAiMeta.fallback_used && (
              <span className="px-2 py-0.5 rounded-lg bg-[#fff1c2] border border-[#1d1b2e] text-[11px]">
                Fallback used{lastAiMeta.fallback_from ? `: ${lastAiMeta.fallback_from} → ${lastAiMeta.provider}` : ""}
              </span>
            )}
            {lastAiMeta.cache_hit && (
              <span className="px-2 py-0.5 rounded-lg bg-[#dcfce7] border border-[#2fb27a] text-[11px]">
                Cached response
              </span>
            )}
          </div>
          {typeof lastAiMeta.latency_ms === "number" && (
            <span className="text-[11px] font-mono text-[#5b5670]">{lastAiMeta.latency_ms}ms</span>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#fee2e2] border-2 border-[#dc2626] text-[#dc2626] text-xs flex items-center justify-between gap-3 shadow-[0_3px_0_#dc2626]">
          <div className="flex items-center gap-2.5 font-bold">
            <AlertCircle className="w-4 h-4 text-[#dc2626] shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {lastRetryAction && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => lastRetryAction()}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Retry
              </Button>
            )}
            <IconButton
              variant="ghost"
              size="sm"
              icon={<X className="w-4 h-4 text-[#dc2626]" />}
              onClick={() => { setErrorMsg(null); setLastRetryAction(null); }}
              aria-label="Dismiss error"
            />
          </div>
        </div>
      )}

      {/* Main Workspace Tabs */}
      <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] overflow-x-auto no-scrollbar shadow-[0_3px_0_#1d1b2e]">
        {[
          { id: "upload", label: "Upload Material", icon: UploadCloud },
          { id: "youtube", label: "Paste Any URL", icon: Globe },
          { id: "library", label: `Library (${library.length})`, icon: BookOpen },
          { id: "chat", label: "Document Chat (RAG)", icon: MessageSquare },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 h-10 px-4 rounded-xl text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap select-none ${active
                ? "bg-[#ffc53d] text-[#1d1b2e] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]"
                : "text-[#5b5670] hover:text-[#1d1b2e] hover:bg-[#fff7e8]"
                }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#1d1b2e]" : "text-[#5b5670]"}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT: FILE UPLOAD & DRAG DROP */}
      {activeTab === "upload" && (
        <div className="space-y-4">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`relative flex flex-col items-center justify-center p-8 md:p-12 rounded-3xl border-[2.5px] border-dashed transition-all text-center ${dragging
              ? "border-[#ffc53d] bg-[#fff1c2]/50 scale-[1.01]"
              : "border-[#1d1b2e] hover:bg-[#fff1c2]/20 bg-[#fffdf7] shadow-[0_6px_0_#1d1b2e]"
              }`}
          >
            {uploadLoading ? (
              <div className="flex flex-col items-center gap-3">
                <span className="w-8 h-8 border-3 border-[#1d1b2e]/30 border-t-[#1d1b2e] rounded-full animate-spin" />
                <p className="font-display font-bold text-base text-[#1d1b2e]">{uploadStatus || "Processing document..."}</p>
                <p className="text-xs text-[#5b5670] font-medium">Detecting file type, extracting text passages, and generating chunks</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] flex items-center justify-center text-[#1d1b2e] shadow-[0_3px_0_#1d1b2e]">
                  <UploadCloud className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-[#1d1b2e]">
                    Drop your study material here
                  </h3>
                  <p className="text-[#5b5670] text-xs mt-1 font-medium">
                    Supports PDF • DOC/DOCX • PPT/PPTX • XLSX • TXT • CSV • Images (OCR)
                  </p>
                </div>

                <label className="inline-block mt-2">
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.docx,.doc,.pptx,.ppt,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) handleFileUpload(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  <span className={buttonVariants({ variant: "brand", size: "md", className: "cursor-pointer" })}>
                    <UploadCloud className="w-4 h-4 mr-2" />
                    Choose Files
                  </span>
                </label>
              </div>
            )}
          </div>

          {/* Quick Active Document Selector */}
          {library.length > 0 && (
            <div className="p-4 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_4px_0_#1d1b2e]">
              <div className="flex items-center gap-2.5">
                <span className="text-xs text-[#5b5670] uppercase font-bold">Active Material:</span>
                <select
                  value={selectedDocId || ""}
                  onChange={(e) => setSelectedDocId(e.target.value)}
                  className="h-9 bg-[#fff1c2] px-3.5 rounded-xl border-2 border-[#1d1b2e] text-[#1d1b2e] font-bold text-xs focus:outline-none cursor-pointer shadow-[0_2px_0_#1d1b2e]"
                >
                  {library.map((doc) => (
                    <option key={doc.id} value={doc.id} className="bg-[#fffdf7] text-[#1d1b2e]">
                      {doc.filename} ({doc.size_kb} KB, {doc.chunk_count} chunks)
                    </option>
                  ))}
                </select>
              </div>

              {selectedDoc && (
                <div className="flex items-center gap-2 text-xs text-[#5b5670] font-bold">
                  <span>{selectedDoc.total_words.toLocaleString()} words</span>
                  <span>•</span>
                  <span>{selectedDoc.chunk_count} passages</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: UNIVERSAL WEB & YOUTUBE URL INPUT */}
      {activeTab === "youtube" && (
        <div className="p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] space-y-6 shadow-[0_6px_0_#1d1b2e]">
          <div className="max-w-2xl space-y-1.5">
            <h2 className="text-lg font-display font-bold text-[#1d1b2e] flex items-center gap-2">
              <Globe className="w-5 h-5 text-[#ffc53d]" />
              Paste Any URL (Webpage, Article, PDF or YouTube)
            </h2>
            <p className="text-[#5b5670] text-xs leading-relaxed font-medium">
              Paste any website, Wikipedia, docs, PDF, or YouTube link — ANVIX extracts the full content, translates it into your language, and generates detailed notes, key concepts, and Q&amp;A.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 max-w-3xl">
            <input
              type="text"
              value={ytUrl}
              onChange={(e) => setYtUrl(e.target.value)}
              placeholder="https://en.wikipedia.org/..., article URL, PDF URL, or YouTube link"
              className="flex-1 h-11 px-4 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-[#1d1b2e] placeholder:text-[#5b5670] text-sm focus:outline-none shadow-[0_2px_0_#1d1b2e] font-medium"
            />
            <select
              value={targetLanguage}
              onChange={(e) => setTargetLanguage(e.target.value)}
              aria-label="Output Language"
              className="h-11 px-3 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-[#1d1b2e] text-xs font-bold focus:outline-none shadow-[0_2px_0_#1d1b2e] cursor-pointer"
            >
              <option value="English">Translate → English</option>
              <option value="Hindi">Translate → Hindi</option>
              <option value="Marathi">Translate → Marathi</option>
              <option value="Spanish">Translate → Spanish</option>
              <option value="French">Translate → French</option>
              <option value="German">Translate → German</option>
              <option value="Original">Original Language</option>
            </select>
            <Button
              variant="brand"
              size="md"
              onClick={handleYouTubeAnalyze}
              disabled={!ytUrl.trim() || ytLoading}
              loading={ytLoading}
              loadingText="Extracting & Translating..."
              icon={<Globe className="w-4 h-4" />}
            >
              Analyze &amp; Translate
            </Button>
          </div>

          <div className="max-w-3xl space-y-2">
            <button
              type="button"
              onClick={() => setShowManualTranscript((v) => !v)}
              className="text-xs font-bold text-[#1d1b2e] underline decoration-[#ffc53d] decoration-2 underline-offset-4 cursor-pointer"
            >
              {showManualTranscript ? "Hide manual text/transcript box" : "Site blocked or JS-only? Paste page text or transcript manually"}
            </button>
            {showManualTranscript && (
              <div className="space-y-1.5">
                <p className="text-[11px] text-[#5b5670] font-medium">
                  If a site requires login or YouTube blocks cloud fetch without a Gemini key, paste the text/transcript here and click <strong>Analyze &amp; Translate</strong>.
                </p>
                <textarea
                  rows={5}
                  value={ytTranscript}
                  onChange={(e) => setYtTranscript(e.target.value)}
                  placeholder="Paste webpage text or YouTube transcript here..."
                  className="w-full p-3.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-[#1d1b2e] placeholder:text-[#5b5670] text-xs leading-relaxed focus:outline-none shadow-[0_2px_0_#1d1b2e] font-medium resize-y"
                />
              </div>
            )}
          </div>

          {/* URL Analysis & Translation Output */}
          {ytResult && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-6 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#1d1b2e] pb-3">
                <div>
                  <h3 className="text-base font-display font-bold text-[#1d1b2e]">{ytResult.title}</h3>
                  {ytResult.source_url && (
                    <p className="text-[11px] text-[#5b5670] font-mono truncate max-w-md">{ytResult.source_url}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={ytResult.transcript_extracted ? "success" : "brand"} size="sm">
                    {ytResult.source_type === "web"
                      ? `WEB TRANSLATED (${String(ytResult.translated_to || "EN").toUpperCase()})`
                      : ytResult.transcript_extracted
                        ? `TRANSCRIPT VERIFIED (${String(ytResult.translated_to || "EN").toUpperCase()})`
                        : "GEMINI VIDEO URL (NO RAW TRANSCRIPT)"}
                  </Badge>
                  {ytResult.doc_id && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setActiveTab("library")}
                    >
                      Open in Library →
                    </Button>
                  )}
                </div>
              </div>

              {/* Mandatory Disclaimer */}
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#fff1c2] text-xs text-[#1d1b2e] border-2 border-[#1d1b2e] font-medium">
                <Lightbulb className="w-4 h-4 text-[#ffc53d] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#1d1b2e]">Source &amp; Language: </span>
                  {ytResult.detected_language ? `Detected ${ytResult.detected_language}. ` : ""}
                  {ytResult.disclaimer}
                </div>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#5b5670]">Overview</h4>
                <p className="text-xs sm:text-sm text-[#3c3852] leading-relaxed font-medium">{ytResult.overview}</p>
              </div>

              {ytResult.key_concepts?.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#5b5670]">Key Concepts</h4>
                  <div className="flex flex-wrap gap-2">
                    {ytResult.key_concepts.map((kc: unknown, i: number) => {
                      const label =
                        typeof kc === "string"
                          ? kc
                          : typeof kc === "object" && kc !== null
                            ? String(
                              (kc as Record<string, unknown>).concept ??
                              (kc as Record<string, unknown>).name ??
                              (kc as Record<string, unknown>).title ??
                              JSON.stringify(kc)
                            )
                            : String(kc);
                      return (
                        <span key={i} className="px-3 py-1 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-[#1d1b2e] text-xs font-bold shadow-[0_2px_0_#1d1b2e]">
                          {label}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {ytResult.timestamp_notes?.length > 0 && (
                <div className="space-y-2 pt-2 border-t-2 border-[#1d1b2e]">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#5b5670]">Detailed Information Breakdown</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {ytResult.timestamp_notes.map((item: { point?: string; detail?: string }, idx: number) => (
                      <div key={idx} className="p-3 rounded-xl bg-[#fff7e8] border border-[#1d1b2e]/30 space-y-1">
                        <div className="text-xs font-bold text-[#1d1b2e]">{item?.point || `Section ${idx + 1}`}</div>
                        <p className="text-xs text-[#3c3852] leading-relaxed">{item?.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {ytResult.study_summary && (
                <div className="space-y-1.5 pt-2 border-t-2 border-[#1d1b2e]">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#5b5670]">Complete Translated Summary &amp; Notes</h4>
                  <div className="p-4 rounded-xl bg-[#fff1c2] text-xs font-mono text-[#1d1b2e] whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto border-2 border-[#1d1b2e]">
                    {ytResult.study_summary}
                  </div>
                </div>
              )}

              {ytResult.important_questions?.length > 0 && (
                <div className="space-y-2 pt-2 border-t-2 border-[#1d1b2e]">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#5b5670]">Important Questions &amp; Answers</h4>
                  <div className="space-y-2">
                    {ytResult.important_questions.map((qa: { question?: string; answer?: string }, idx: number) => (
                      <div key={idx} className="p-3 rounded-xl bg-[#fff7e8] border border-[#1d1b2e]/30 space-y-1">
                        <div className="text-xs font-bold text-[#1d1b2e]">Q{idx + 1}: {qa?.question}</div>
                        <p className="text-xs text-[#3c3852] leading-relaxed">{qa?.answer}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {ytResult.revision_anchors?.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t-2 border-[#1d1b2e]">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#5b5670]">Quick Revision Anchors</h4>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-[#3c3852] font-medium">
                    {ytResult.revision_anchors.map((anchor: string, idx: number) => (
                      <li key={idx}>{anchor}</li>
                    ))}
                  </ul>
                </div>
              )}
            </motion.div>
          )}
        </div>
      )}

      {/* TAB CONTENT: MY LIBRARY */}
      {activeTab === "library" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#5b5670]">
              Uploaded Study Materials ({library.length})
            </h2>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => refreshLibrary()}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Refresh Library
            </Button>
          </div>

          {library.length === 0 ? (
            <div className="p-12 text-center rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e]">
              <p className="text-[#5b5670] text-sm font-medium">No materials uploaded yet. Switch to the Upload tab to add notes or textbooks.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {library.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => setSelectedDocId(doc.id)}
                  className={`p-5 rounded-2xl border-2 border-[#1d1b2e] transition-all cursor-pointer flex flex-col justify-between group ${selectedDocId === doc.id
                    ? "bg-[#fff1c2] shadow-[0_6px_0_#1d1b2e] translate-y-[-2px]"
                    : "bg-[#fffdf7] shadow-[0_4px_0_#1d1b2e] hover:shadow-[0_6px_0_#1d1b2e] hover:translate-y-[-2px]"
                    }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-9 h-9 rounded-xl bg-[#ffc53d] border-2 border-[#1d1b2e] flex items-center justify-center text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]">
                        <FileText className="w-4 h-4" />
                      </div>
                      <Badge variant="neutral" size="sm">
                        {doc.extension}
                      </Badge>
                    </div>

                    <h3 className="font-display font-bold text-sm text-[#1d1b2e] truncate">
                      {doc.filename}
                    </h3>
                    <p className="text-xs text-[#5b5670] line-clamp-2 font-medium">
                      {doc.preview || "Ready for analysis."}
                    </p>
                  </div>

                  <div className="pt-4 mt-4 border-t-2 border-[#1d1b2e]/10 flex items-center justify-between text-xs text-[#5b5670] font-medium">
                    <div className="flex flex-col">
                      <span>{doc.size_kb} KB • {doc.chunk_count} passages</span>
                      {doc.upload_date && (
                        <span className="text-[10px] text-[#5b5670] mt-0.5">
                          {new Date(doc.upload_date).toLocaleDateString([], { month: "short", day: "numeric" })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <IconButton
                        variant="ghost"
                        size="sm"
                        onClick={(e) => handleDownloadDoc(doc, e)}
                        icon={<Download className="w-3.5 h-3.5 text-[#1d1b2e]" />}
                        aria-label="Download document"
                        title="Download file from Supabase Storage"
                      />
                      <IconButton
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          api.delete(`/api/docs/${doc.id}`).then(() => refreshLibrary()).catch(() => { });
                        }}
                        icon={<Trash2 className="w-3.5 h-3.5 text-[#5b5670] hover:text-red-500" />}
                        aria-label="Delete document"
                        title="Delete document"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: DOCUMENT CHAT (RAG) */}
      {activeTab === "chat" && (
        <div className="p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] flex flex-col h-[560px] shadow-[0_6px_0_#1d1b2e]">
          <div className="border-b-2 border-[#1d1b2e] pb-3 mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-lg font-display font-bold text-[#1d1b2e]">
                Grounded Document Chat
              </h2>
              <p className="text-xs text-[#5b5670] font-medium">
                Answers are grounded strictly in {selectedDoc?.filename || "your study material"}. No fabricated citations.
              </p>
            </div>
            {chatMessages.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setChatMessages([])}
                icon={<Trash2 className="w-3.5 h-3.5" />}
              >
                Clear
              </Button>
            )}
          </div>

          {/* Messages scroll */}
          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            {chatMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#5b5670] text-xs">
                <div className="w-12 h-12 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] flex items-center justify-center text-[#1d1b2e] mb-2 shadow-[0_3px_0_#1d1b2e]">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <p className="text-[#1d1b2e] font-display font-bold text-base">Ask anything about your study material</p>
                <p className="text-[#5b5670] text-xs mt-1 max-w-sm font-medium">
                  Queries search indexed passages and return answers with verified section citations.
                </p>
              </div>
            ) : (
              chatMessages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[85%] px-4 py-3 rounded-2xl text-xs sm:text-sm leading-relaxed border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] ${msg.role === "user"
                      ? "bg-[#ffc53d] text-[#1d1b2e] font-bold"
                      : "bg-[#fffdf7] text-[#1d1b2e]"
                      }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t-2 border-[#1d1b2e]/15 text-[11px] text-[#5b5670] space-y-0.5">
                        <span className="font-bold text-[#2fb27a]">Verified Sources:</span>
                        {msg.citations.map((c, idx) => (
                          <div key={idx} className="font-medium">• {c}</div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {chatLoading && (
              <div className="flex items-center gap-2 text-xs text-[#5b5670] font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-[#ffc53d] animate-ping" />
                <span>Searching passages & synthesizing grounded answer...</span>
              </div>
            )}
          </div>

          {/* Chat Input */}
          <form
            onSubmit={(e) => { e.preventDefault(); sendDocChat(); }}
            className="pt-4 border-t-2 border-[#1d1b2e] flex gap-2.5 items-center"
          >
            <input
              type="text"
              value={chatQuery}
              onChange={(e) => setChatQuery(e.target.value)}
              placeholder="Ask a question about this material..."
              className="flex-1 h-11 px-4 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-[#1d1b2e] placeholder:text-[#5b5670] text-sm focus:outline-none shadow-[0_2px_0_#1d1b2e] font-medium"
            />
            <Button
              type="submit"
              variant="brand"
              size="md"
              disabled={!chatQuery.trim() || chatLoading}
              loading={chatLoading}
              icon={<Send className="w-4 h-4" />}
            >
              Ask
            </Button>
          </form>
        </div>
      )}

      {/* QUICK ACTION BUTTONS BAR */}
      <div className="p-6 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] space-y-4 shadow-[0_6px_0_#1d1b2e]">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-[#5b5670]">
              Analyze Selected Material: <span className="text-[#1d1b2e] font-bold">{selectedDoc?.filename || "No doc selected"}</span>
            </span>
            <Button
              variant="brand"
              size="sm"
              onClick={() => setAdaOpen(true)}
              icon={<Mic className="w-3.5 h-3.5 text-[#1d1b2e]" />}
              id="study-ask-ada-btn"
              title="Speak with ADA Voice Assistant about this material"
            >
              Ask ADA Voice
            </Button>
          </div>
          {executing && (
            <span className="text-xs text-[#1d1b2e] font-bold animate-pulse flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {execStatus}
            </span>
          )}
        </div>

        <ButtonGroup gap="sm" className="w-full flex-wrap">
          <Button
            variant={summaryResult ? "brand" : "secondary"}
            size="sm"
            onClick={() => runSummarize()}
            disabled={executing || !selectedDocId}
            loading={executing && activeAction === "summarize"}
            icon={<FileText className="w-3.5 h-3.5" />}
          >
            8-Part Summary
          </Button>

          <Button
            variant={questionResult ? "brand" : "secondary"}
            size="sm"
            onClick={() => runQuestions()}
            disabled={executing || !selectedDocId}
            loading={executing && activeAction === "questions"}
            icon={<HelpCircle className="w-3.5 h-3.5" />}
          >
            Exam Questions
          </Button>

          <Button
            variant={activeAction === "explain_simply" && analysisResult ? "brand" : "secondary"}
            size="sm"
            onClick={() => runAnalysis("explain_simply")}
            disabled={executing || !selectedDocId}
            loading={executing && activeAction === "explain_simply"}
            icon={<Lightbulb className="w-3.5 h-3.5" />}
          >
            Explain Simply
          </Button>

          <Button
            variant={activeAction === "study_notes" && analysisResult ? "brand" : "secondary"}
            size="sm"
            onClick={() => runAnalysis("study_notes")}
            disabled={executing || !selectedDocId}
            loading={executing && activeAction === "study_notes"}
            icon={<PenTool className="w-3.5 h-3.5" />}
          >
            Study Notes
          </Button>

          <Button
            variant={activeAction === "topics" && analysisResult ? "brand" : "secondary"}
            size="sm"
            onClick={() => runAnalysis("topics")}
            disabled={executing || !selectedDocId}
            loading={executing && activeAction === "topics"}
            icon={<Target className="w-3.5 h-3.5" />}
          >
            Core Topics
          </Button>

          <Button
            variant={activeAction === "deep" && analysisResult ? "brand" : "secondary"}
            size="sm"
            onClick={() => runAnalysis("deep")}
            disabled={executing || !selectedDocId}
            loading={executing && activeAction === "deep"}
            icon={<Search className="w-3.5 h-3.5" />}
          >
            Deep Analysis
          </Button>
        </ButtonGroup>
      </div>

      {/* ACTION RESULT PRESENTATION: 8-PART SUMMARY */}
      {activeAction === "summarize" && summaryResult && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] space-y-5 shadow-[0_6px_0_#1d1b2e]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#1d1b2e] pb-4">
            <div>
              <h3 className="text-lg font-display font-bold text-[#1d1b2e]">
                Standard 8-Part Synthesis Summary
              </h3>
              <p className="text-xs text-[#5b5670] font-medium">Overview • Concepts • Definitions • Formulas • Examples • Quick Revision • Exam Points</p>
            </div>

            {/* Controls: Copy, Shorten, Expand */}
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(summaryResult);
                  alert("Summary copied to clipboard!");
                }}
                icon={<Copy className="w-3.5 h-3.5" />}
              >
                Copy
              </Button>

              <ButtonGroup gap="sm">
                <Button
                  variant={summaryLength === "short" ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => { setSummaryLength("short"); runSummarize("short"); }}
                  icon={<Minimize2 className="w-3.5 h-3.5" />}
                >
                  Shorten
                </Button>
                <Button
                  variant={summaryLength === "detailed" ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => { setSummaryLength("detailed"); runSummarize("detailed"); }}
                  icon={<Maximize2 className="w-3.5 h-3.5" />}
                >
                  Expand
                </Button>
              </ButtonGroup>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] max-h-[500px] overflow-y-auto shadow-[0_2px_0_#1d1b2e]">
            <pre className="text-xs sm:text-sm font-sans text-[#1d1b2e] whitespace-pre-wrap leading-relaxed font-medium">
              {summaryResult}
            </pre>
          </div>
        </motion.div>
      )}

      {/* ACTION RESULT PRESENTATION: IMPORTANT QUESTIONS */}
      {activeAction === "questions" && questionResult && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] space-y-6 shadow-[0_6px_0_#1d1b2e]"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[#1d1b2e] pb-4">
            <div>
              <h3 className="text-lg font-display font-bold text-[#1d1b2e]">
                Exam-Oriented Practice Questions
              </h3>
              <p className="text-xs text-[#5b5670] font-medium">
                {questionResult.disclaimer || "Important / High-priority based on the uploaded material."}
              </p>
            </div>

            {/* Filter buttons */}
            <div className="flex flex-wrap gap-1.5">
              {["all", "2-mark", "4-mark", "6-mark", "mcqs", "viva"].map((f) => (
                <Button
                  key={f}
                  variant={questionFilter === f ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => setQuestionFilter(f)}
                >
                  {f === "all" ? "All Questions" : f}
                </Button>
              ))}
            </div>
          </div>

          {/* Questions list */}
          <div className="space-y-4 max-h-[550px] overflow-y-auto pr-1">
            {/* 2-Mark */}
            {(questionFilter === "all" || questionFilter === "2-mark") &&
              questionResult.two_mark?.map((q, i) => (
                <div key={i} className="p-4 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <Badge variant="success" size="sm">2 MARKS</Badge>
                    <span className="text-[#5b5670] font-bold">{q.topic || "Core Topic"} • {q.difficulty || "Easy"}</span>
                  </div>
                  <p className="text-sm font-display font-bold text-[#1d1b2e]">{q.question}</p>
                  <p className="text-xs sm:text-sm text-[#3c3852] leading-relaxed"><strong className="text-[#1d1b2e]">Model Answer:</strong> {q.answer}</p>
                </div>
              ))}

            {/* 4-Mark */}
            {(questionFilter === "all" || questionFilter === "4-mark") &&
              questionResult.four_mark?.map((q, i) => (
                <div key={i} className="p-4 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <Badge variant="brand" size="sm">4 MARKS</Badge>
                    <span className="text-[#5b5670] font-bold">{q.topic || "Core Topic"} • {q.difficulty || "Medium"}</span>
                  </div>
                  <p className="text-sm font-display font-bold text-[#1d1b2e]">{q.question}</p>
                  <p className="text-xs sm:text-sm text-[#3c3852] leading-relaxed"><strong className="text-[#1d1b2e]">Model Answer:</strong> {q.answer}</p>
                </div>
              ))}

            {/* 6-Mark */}
            {(questionFilter === "all" || questionFilter === "6-mark") &&
              questionResult.six_mark?.map((q, i) => (
                <div key={i} className="p-4 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <Badge variant="warning" size="sm">6 MARKS</Badge>
                    <span className="text-[#5b5670] font-bold">{q.topic || "Major Topic"} • {q.difficulty || "Hard"}</span>
                  </div>
                  <p className="text-sm font-display font-bold text-[#1d1b2e]">{q.question}</p>
                  <p className="text-xs sm:text-sm text-[#3c3852] leading-relaxed"><strong className="text-[#1d1b2e]">Model Answer:</strong> {q.answer}</p>
                </div>
              ))}

            {/* MCQs */}
            {(questionFilter === "all" || questionFilter === "mcqs") &&
              questionResult.mcqs?.map((m, i) => (
                <div key={i} className="p-4 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <Badge variant="neutral" size="sm">MCQ</Badge>
                    <span className="text-[#5b5670] font-bold">{m.topic || "Concept"}</span>
                  </div>
                  <p className="text-sm font-display font-bold text-[#1d1b2e]">{m.question}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {m.options?.map((opt, oIdx) => (
                      <div
                        key={oIdx}
                        className={`flex items-center justify-between p-2.5 rounded-xl border-2 border-[#1d1b2e] text-xs font-bold ${opt === m.correct_answer
                          ? "bg-[#2fb27a]/20 text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]"
                          : "bg-[#fff1c2] text-[#1d1b2e]"
                          }`}
                      >
                        <span>{opt}</span>
                        {opt === m.correct_answer && <Check className="w-4 h-4 text-[#2fb27a] shrink-0 ml-1.5" />}
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-[#5b5670] pt-1"><strong className="text-[#1d1b2e]">Explanation:</strong> {m.explanation}</p>
                </div>
              ))}

            {/* Viva */}
            {(questionFilter === "all" || questionFilter === "viva") &&
              questionResult.viva?.map((v, i) => (
                <div key={i} className="p-4 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <Badge variant="brand" size="sm">VIVA VOCE</Badge>
                    <span className="text-[#5b5670] font-bold">{v.topic || "Conceptual"}</span>
                  </div>
                  <p className="text-sm font-display font-bold text-[#1d1b2e]">&ldquo;{v.question}&rdquo;</p>
                  <p className="text-xs sm:text-sm text-[#3c3852] leading-relaxed"><strong className="text-[#1d1b2e]">Expected Verbal Answer:</strong> {v.answer}</p>
                </div>
              ))}
          </div>
        </motion.div>
      )}

      {/* ACTION RESULT PRESENTATION: GENERAL ANALYSIS */}
      {activeAction !== "summarize" && activeAction !== "questions" && analysisResult && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] space-y-4 shadow-[0_6px_0_#1d1b2e]"
        >
          <div className="flex items-center justify-between border-b-2 border-[#1d1b2e] pb-3">
            <h3 className="text-base sm:text-lg font-display font-bold text-[#1d1b2e] capitalize">
              {activeAction.replace("_", " ")}
            </h3>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(analysisResult);
                alert("Copied to clipboard!");
              }}
              icon={<Copy className="w-3.5 h-3.5" />}
            >
              Copy
            </Button>
          </div>

          <div className="p-5 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] max-h-[500px] overflow-y-auto shadow-[0_2px_0_#1d1b2e]">
            <pre className="text-xs sm:text-sm font-sans text-[#1d1b2e] whitespace-pre-wrap leading-relaxed font-medium">
              {analysisResult}
            </pre>
          </div>
        </motion.div>
      )}

      {/* Upgrade Gating Modal */}
      <UpgradeModal
        isOpen={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        featureName={upgradeReason.feature}
        limitMessage={upgradeReason.message}
      />
      {/* ADA Voice Assistant Modal */}
      <AdaAssistantModal
        open={adaOpen}
        onClose={() => setAdaOpen(false)}
        documentContext={
          selectedDoc
            ? {
              id: selectedDoc.id,
              title: selectedDoc.filename,
              content: selectedDoc.preview || selectedDoc.filename,
            }
            : undefined
        }
      />
    </div>
  );
}
