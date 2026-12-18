"use client";

import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Progress } from "@/components/ui/Progress";
import {
  Target,
  Sparkles,
  BookOpen,
  HelpCircle,
  FileText,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Check,
  X,
  Layers,
  ChevronDown,
  Copy,
  Clock,
  ArrowRight,
  TrendingUp,
  Brain,
  ShieldCheck,
  ListOrdered,
  Lightbulb,
} from "lucide-react";

interface AnswerEvalResponse {
  id: string;
  topic: string;
  question: string;
  student_answer: string;
  logic_score: number;
  precision: number;
  recall: number;
  missing_concepts: string[];
  key_strengths?: string[];
  feedback: string;
  rubric: {
    logic_reasoning: number;
    completeness: number;
    accuracy: number;
  };
}

interface EvalHistoryResponse {
  history: AnswerEvalResponse[];
  count: number;
}

// Sample presets for MSBTE Diploma subjects
const QUESTION_PRESETS = [
  {
    id: "os-deadlock",
    subject: "Operating Systems",
    topic: "Operating Systems - Deadlock & Banker's Algorithm",
    question: "Explain the four necessary conditions for deadlock occurrence and describe how Banker's Algorithm ensures avoidance.",
    reference: "Necessary conditions: Mutual exclusion, hold and wait, no preemption, circular wait. Banker's Algorithm tests for safe state by simulating resource allocation with available, max, and allocation matrices.",
    sampleAnswer: "Deadlock occurs when four conditions hold simultaneously: mutual exclusion where resources are non-shareable, hold and wait where a process holds resources while requesting more, no preemption where resources cannot be forcibly taken, and circular wait where a closed chain of processes exists. Banker's algorithm avoids deadlock by simulating resource allocation and only granting requests if the resulting system state remains safe.",
  },
  {
    id: "dbms-acid",
    subject: "Database Management",
    topic: "DBMS - ACID Properties & Transaction Isolation",
    question: "Explain the ACID properties in database management systems and why isolation levels are critical in concurrent transactions.",
    reference: "ACID properties: Atomicity (all or nothing), Consistency (preserves database integrity), Isolation (concurrency control without interference), Durability (committed changes persist). Isolation prevents dirty reads, non-repeatable reads, and phantom reads.",
    sampleAnswer: "ACID properties ensure reliable database transactions: Atomicity guarantees an all-or-nothing execution, Consistency ensures the database transitions between valid states, Isolation prevents concurrent transactions from interfering, and Durability ensures committed data survives system failure. Concurrency control manages isolation to prevent dirty and phantom reads.",
  },
  {
    id: "cn-tcp",
    subject: "Computer Networks",
    topic: "Computer Networks - TCP 3-Way Handshake",
    question: "Describe the TCP 3-way handshake process for establishing a reliable connection, including SYN, SYN-ACK, and ACK packet sequences.",
    reference: "TCP 3-way handshake: 1. Client sends SYN with initial sequence number (ISN). 2. Server responds with SYN-ACK acknowledging client ISN. 3. Client sends ACK packet. Connection moves to ESTABLISHED state for reliable full-duplex data transfer.",
    sampleAnswer: "The TCP 3-way handshake establishes a reliable connection: first, the client sends a SYN packet with an initial sequence number. Next, the server replies with a SYN-ACK packet acknowledging the client's sequence number. Finally, the client returns an ACK packet, placing both endpoints in the ESTABLISHED state for bidirectional transmission.",
  },
  {
    id: "ds-bst",
    subject: "Data Structures",
    topic: "Data Structures - Binary Search Tree (BST) Properties",
    question: "Explain the fundamental properties of a Binary Search Tree (BST) and state the time complexity for search, insertion, and deletion operations.",
    reference: "Binary Search Tree properties: Node left subtree contains keys smaller than node key; right subtree contains keys greater. Average time complexity for search, insert, and delete is O(log n); worst case is O(n) when tree degenerates into a linked list.",
    sampleAnswer: "A Binary Search Tree is a hierarchical structure where every left subtree node has a value strictly less than the root, and right subtree nodes have values greater. The average time complexity for search, insertion, and deletion is O(log n). If the tree becomes skewed or unbalanced, worst-case performance degrades to O(n).",
  },
];

export default function EvaluatePage() {
  const { user } = useAuth();

  // Form state
  const [topic, setTopic] = useState("Operating Systems - Deadlock & Banker's Algorithm");
  const [question, setQuestion] = useState(
    "Explain the four necessary conditions for deadlock occurrence and describe how Banker's Algorithm ensures avoidance."
  );
  const [studentAnswer, setStudentAnswer] = useState("");
  const [referenceMaterial, setReferenceMaterial] = useState(
    "Necessary conditions: Mutual exclusion, hold and wait, no preemption, circular wait. Banker's Algorithm tests for safe state by simulating resource allocation with available, max, and allocation matrices."
  );
  const [showReference, setShowReference] = useState(false);

  // Status & loading
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<AnswerEvalResponse | null>(null);
  const [history, setHistory] = useState<AnswerEvalResponse[]>([]);
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const [showReviewAnswer, setShowReviewAnswer] = useState(false);

  // Compute live word count and validation metrics
  const wordCount = useMemo(() => {
    const trimmed = studentAnswer.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [studentAnswer]);

  const charCount = studentAnswer.length;

  // Prefill evaluation topic when navigated with ?topic=
  useEffect(() => {
    if (typeof window === "undefined") return;
    const topicParam = new URLSearchParams(window.location.search).get("topic");
    if (!topicParam) return;
    const match = QUESTION_PRESETS.find((p) =>
      p.topic.toLowerCase().includes(topicParam.toLowerCase()) ||
      p.subject.toLowerCase().includes(topicParam.toLowerCase())
    );
    if (match) {
      setTopic(match.topic);
      setQuestion(match.question);
      setReferenceMaterial(match.reference);
    } else {
      setTopic(topicParam);
      setQuestion(`Explain the core concepts, working principles, and exam-key points of ${topicParam}.`);
      setReferenceMaterial("");
    }
  }, []);

  // Fetch past evaluation sessions
  useEffect(() => {
    const targetId = user?.id || "";
    api
      .get<EvalHistoryResponse>(`/api/evaluate/history${targetId ? `?user_id=${targetId}` : ""}`)
      .then((res) => {
        if (res?.history) {
          setHistory(res.history.slice().reverse());
        } else {
          setHistory([]);
        }
      })
      .catch(() => {
        setHistory([]);
      });
  }, [user?.id]);

  // Preset loader
  const handleLoadPreset = (presetId: string) => {
    const preset = QUESTION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setTopic(preset.topic);
    setQuestion(preset.question);
    setReferenceMaterial(preset.reference);
    setStudentAnswer("");
    setError(null);
    setShowReviewAnswer(false);
  };

  // Sample answer loader for quick testing
  const handleLoadSampleAnswer = () => {
    const matched = QUESTION_PRESETS.find((p) => p.topic === topic || topic.includes(p.subject));
    if (matched) {
      setStudentAnswer(matched.sampleAnswer);
    } else {
      setStudentAnswer(QUESTION_PRESETS[0].sampleAnswer);
    }
    setError(null);
  };

  // Form submission handler
  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = topic.trim();
    const cleanQuestion = question.trim();
    const cleanAnswer = studentAnswer.trim();

    if (!cleanTopic) {
      setError("Please specify the subject topic or unit.");
      return;
    }
    if (!cleanQuestion) {
      setError("Please specify the question being answered.");
      return;
    }
    if (!cleanAnswer) {
      setError("Please write or paste your written answer.");
      return;
    }
    if (wordCount < 5) {
      setError("Your answer is too brief for semantic evaluation (minimum 5-10 words required).");
      return;
    }

    setLoading(true);
    setError(null);
    setShowReviewAnswer(false);

    try {
      const res = await api.post<AnswerEvalResponse>("/api/evaluate/answer", {
        user_id: user?.id || "guest",
        topic: cleanTopic,
        question: cleanQuestion,
        student_answer: cleanAnswer,
        reference_material: referenceMaterial.trim() || undefined,
      });

      setLatestResult(res);
      setHistory((prev) => [res, ...prev]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Evaluation failed. Please verify backend status.");
    } finally {
      setLoading(false);
    }
  };

  // Copy feedback to clipboard
  const handleCopyFeedback = () => {
    if (!latestResult) return;
    const textToCopy = `Anvix Logic Evaluation Report
Topic: ${latestResult.topic}
Score: ${latestResult.logic_score}/100
Precision: ${Math.round(latestResult.precision * 100)}% | Recall: ${Math.round(latestResult.recall * 100)}%

Feedback:
${latestResult.feedback}

Missing Concepts:
${latestResult.missing_concepts.length > 0 ? latestResult.missing_concepts.join(", ") : "None"}
`;
    navigator.clipboard.writeText(textToCopy);
    setCopiedFeedback(true);
    setTimeout(() => setCopiedFeedback(false), 2500);
  };

  // Score styling helpers
  const getScoreTheme = (score: number) => {
    if (score >= 80) {
      return {
        badge: "bg-[#2fb27a]/20 text-[#1d1b2e] border-2 border-[#2fb27a] font-bold shadow-[1px_1px_0_#1d1b2e]",
        label: "High Logic Alignment",
        color: "text-[#2fb27a]",
        progress: "green" as const,
      };
    }
    if (score >= 60) {
      return {
        badge: "bg-[#ffc53d]/30 text-[#1d1b2e] border-2 border-[#ffc53d] font-bold shadow-[1px_1px_0_#1d1b2e]",
        label: "Moderate Alignment",
        color: "text-[#1d1b2e]",
        progress: "amber" as const,
      };
    }
    return {
      badge: "bg-red-100 text-red-700 border-2 border-red-500 font-bold shadow-[1px_1px_0_#ef4444]",
      label: "Needs Revision",
      color: "text-red-600",
      progress: "coral" as const,
    };
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16">
      {/* 1. Page Heading Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-3 border-b-2 border-[#1d1b2e]/15">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#2fb27a] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#2fb27a]" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-[#5b5670] font-display">
              MSBTE K-SCHEME SUBJECTIVE EVALUATION
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-display font-bold text-[#1d1b2e] tracking-tight">
            Answer &amp; Logic Evaluator
          </h1>
          <p className="text-xs md:text-sm text-[#5b5670] mt-1 max-w-2xl leading-normal font-medium">
            Evaluate your answers, identify missing concepts and improve your exam readiness with tactile rubric feedback.
          </p>
        </div>

        {/* Quick presets picker */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-[#5b5670] font-bold flex items-center gap-1.5 hidden sm:inline-flex">
            <Lightbulb className="w-3.5 h-3.5 text-[#ffc53d] stroke-[2.5]" />
            <span>Example:</span>
          </span>
          <div className="relative">
            <select
              aria-label="Load Exam Question Preset"
              onChange={(e) => handleLoadPreset(e.target.value)}
              defaultValue=""
              className="bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-xs font-bold text-[#1d1b2e] rounded-xl px-3 py-2 outline-none focus:shadow-[0_4px_0_#1d1b2e] transition-all cursor-pointer"
            >
              <option value="" disabled>
                Select Exam Preset...
              </option>
              {QUESTION_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.subject}: {p.topic.split(" - ")[1]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Global Form Validation Error Banner */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-3.5 rounded-2xl bg-red-100 border-2 border-red-500 shadow-[0_2px_0_#ef4444] flex items-center justify-between text-red-900 text-xs font-bold"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-700 hover:text-red-900 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}

      {/* 2. Main Two-Column Evaluation Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Answer Input Form (58% width on desktop) */}
        <div className="lg:col-span-7 space-y-4">
          <form
            onSubmit={handleEvaluate}
            className="rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] p-5 md:p-6 shadow-[0_6px_0_#1d1b2e] space-y-4 text-[#1d1b2e]"
          >
            {/* Form Header */}
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#1d1b2e]/15">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#ffc53d] border-2 border-[#1d1b2e] shadow-[0_1px_0_#1d1b2e] flex items-center justify-center text-[#1d1b2e]">
                  <Target className="w-4 h-4 stroke-[2.5]" />
                </div>
                <h2 className="text-base md:text-lg font-display font-bold text-[#1d1b2e]">
                  Submit Written Response
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-display font-bold px-2.5 py-0.5 rounded-full bg-[#fff1c2] text-[#1d1b2e] border-2 border-[#1d1b2e] shadow-[1px_1px_0_#1d1b2e]">
                  AI Rubric Active
                </span>
              </div>
            </div>

            {/* Field 1: Topic / Unit */}
            <div>
              <label
                htmlFor="eval-topic"
                className="block text-xs font-bold text-[#1d1b2e] mb-1.5 flex items-center justify-between"
              >
                <span className="flex items-center gap-1.5 font-display">
                  <BookOpen className="w-3.5 h-3.5 text-[#1d1b2e] stroke-[2.5]" />
                  <span>Topic / Unit</span>
                </span>
                <span className="text-[10px] font-medium text-[#5b5670]">e.g. MSBTE Sem 5 / Course Code</span>
              </label>
              <input
                id="eval-topic"
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Operating Systems - Deadlock & Banker's Algorithm"
                className="w-full h-11 px-3.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] focus:shadow-[0_4px_0_#1d1b2e] text-xs md:text-sm text-[#1d1b2e] font-semibold placeholder:text-[#5b5670]/60 focus:outline-none transition-all"
              />
            </div>

            {/* Field 2: Question Prompt (Expandable Multiline - NOT cut off!) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="eval-question" className="text-xs font-bold text-[#1d1b2e] flex items-center gap-1.5 font-display">
                  <HelpCircle className="w-3.5 h-3.5 text-[#1d1b2e] stroke-[2.5]" />
                  <span>Question Prompt</span>
                </label>
                <span className="text-[10px] text-[#5b5670] font-medium">Full question is visible</span>
              </div>
              <textarea
                id="eval-question"
                required
                rows={3}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Type or paste the complete subjective exam question..."
                className="w-full p-3.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] focus:shadow-[0_4px_0_#1d1b2e] text-xs md:text-sm text-[#1d1b2e] font-semibold placeholder:text-[#5b5670]/60 focus:outline-none transition-all resize-y leading-relaxed"
              />
            </div>

            {/* Field 3: Your Written Answer */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="eval-answer" className="text-xs font-bold text-[#1d1b2e] flex items-center gap-1.5 font-display">
                  <FileText className="w-3.5 h-3.5 text-[#ffc53d] stroke-[2.5]" />
                  <span>Your Written Answer</span>
                </label>

                {/* Word & Character Counter */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-lg border-2 border-[#1d1b2e] bg-[#fff1c2] text-[#1d1b2e] shadow-[1px_1px_0_#1d1b2e]">
                    {wordCount} words &bull; {charCount} chars
                  </span>
                </div>
              </div>

              <textarea
                id="eval-answer"
                required
                rows={7}
                value={studentAnswer}
                onChange={(e) => setStudentAnswer(e.target.value)}
                placeholder="Type or paste your descriptive answer here. Explain principles, steps, mechanisms, or causal relationships for complete rubric grading..."
                className="w-full p-3.5 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] focus:shadow-[0_4px_0_#1d1b2e] text-xs md:text-sm text-[#1d1b2e] font-medium placeholder:text-[#5b5670]/60 focus:outline-none transition-all resize-y leading-relaxed"
              />

              {/* Quick actions bar below answer */}
              <div className="flex items-center justify-between mt-2 text-[11px] text-[#5b5670]">
                <span>
                  {wordCount < 10 ? (
                    <span className="text-[#1d1b2e] font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#ffc53d] stroke-[2.5]" />
                      <span>Recommended: 20–200 words for complete semantic evaluation</span>
                    </span>
                  ) : (
                    <span className="text-[#2fb27a] font-bold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Ready for AI evaluation</span>
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleLoadSampleAnswer}
                    className="font-bold text-[#1d1b2e] hover:underline cursor-pointer"
                  >
                    Load Sample Answer
                  </button>
                  {studentAnswer && (
                    <button
                      type="button"
                      onClick={() => setStudentAnswer("")}
                      className="text-red-600 font-bold hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Field 4: Model Answer / Key Reference Points (Collapsible) */}
            <div className="border-2 border-[#1d1b2e] rounded-2xl overflow-hidden bg-[#fff1c2]/30 shadow-[0_2px_0_#1d1b2e]">
              <button
                type="button"
                onClick={() => setShowReference(!showReference)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#fff1c2]/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-[#1d1b2e] stroke-[2.5]" />
                  <span className="text-xs font-bold text-[#1d1b2e] font-display">
                    Model Answer / Key Reference Points (Optional)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono font-bold text-[#5b5670]">
                    {showReference ? "Hide Ground Truth" : "Expand Ground Truth"}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#1d1b2e] transition-transform duration-200 ${
                      showReference ? "rotate-180" : ""
                    }`}
                  />
                </div>
              </button>

              <AnimatePresence>
                {showReference && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="p-3.5 pt-0 border-t-2 border-[#1d1b2e]/15 space-y-2"
                  >
                    <p className="text-[11px] text-[#5b5670] leading-normal font-medium">
                      Keywords or definitions used by the AI engine as ground truth to calculate precision and recall.
                      If left empty, standard engineering concepts will be matched.
                    </p>
                    <textarea
                      rows={3}
                      value={referenceMaterial}
                      onChange={(e) => setReferenceMaterial(e.target.value)}
                      placeholder="e.g. Mutual exclusion, hold and wait, no preemption, circular wait..."
                      className="w-full p-3 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-xs text-[#1d1b2e] font-medium placeholder:text-[#5b5670]/60 focus:outline-none transition-all resize-y"
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <button
                id="evaluate-submit-btn"
                type="submit"
                disabled={loading || wordCount < 5}
                className="w-full h-12 rounded-2xl bg-[#ffc53d] hover:bg-[#ffd269] text-[#1d1b2e] font-display font-bold text-base transition-all border-2 border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] hover:shadow-[0_6px_0_#1d1b2e] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0_#1d1b2e] flex items-center justify-center gap-2.5 disabled:opacity-50 disabled:pointer-events-none cursor-pointer focus:outline-none"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-[#1d1b2e]" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                    <span>Evaluating Answer with AI Rubric...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 stroke-[2.5]" />
                    <span>Evaluate My Answer</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Evaluation Results Panel (42% width on desktop) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] p-5 md:p-6 shadow-[0_6px_0_#1d1b2e] min-h-[500px] flex flex-col justify-between text-[#1d1b2e]">
            {/* State A: Loading State */}
            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-5 my-auto">
                <div className="relative w-16 h-16 flex items-center justify-center">
                  <div className="w-16 h-16 rounded-3xl bg-[#fff1c2] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] flex items-center justify-center text-[#1d1b2e]">
                    <Brain className="w-8 h-8 animate-pulse stroke-[2.2]" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg font-display font-bold text-[#1d1b2e]">Evaluating Your Answer</h3>
                  <p className="text-xs text-[#5b5670] max-w-xs leading-relaxed font-medium">
                    Analyzing semantic concepts against MSBTE K-Scheme rubric and technical reference points...
                  </p>
                </div>

                {/* Loading Steps */}
                <div className="w-full max-w-xs space-y-2 pt-2">
                  <div className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] font-bold text-[#1d1b2e]">
                    <span>Lexical &amp; Terminology Parsing</span>
                    <CheckCircle2 className="w-4 h-4 text-[#2fb27a]" />
                  </div>
                  <div className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-[#ffc53d] border-2 border-[#1d1b2e] font-bold text-[#1d1b2e]">
                    <span>Semantic Concept Alignment</span>
                    <span className="w-2 h-2 rounded-full bg-[#1d1b2e] animate-ping" />
                  </div>
                  <div className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] font-bold text-[#5b5670]">
                    <span>Rubric Breakdown &amp; Metrics</span>
                    <Clock className="w-4 h-4" />
                  </div>
                </div>
              </div>
            ) : latestResult ? (
              /* State B: Results State */
              <div className="space-y-5">
                {/* Result Header */}
                <div className="flex items-start justify-between pb-3 border-b-2 border-[#1d1b2e]/15 gap-3">
                  <div className="truncate">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#5b5670] font-display">
                      Evaluation Complete
                    </span>
                    <h3 className="text-base font-display font-bold text-[#1d1b2e] truncate mt-0.5">
                      {latestResult.topic}
                    </h3>
                  </div>
                  <div className="shrink-0">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold font-mono border-2 ${
                        getScoreTheme(latestResult.logic_score).badge
                      }`}
                    >
                      {latestResult.logic_score}% Logic Score
                    </span>
                  </div>
                </div>

                {/* Score & Alignment Banner */}
                <div className="p-4 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs uppercase font-bold text-[#5b5670] font-display">Overall Score</span>
                      <div className="flex items-baseline gap-1.5 mt-0.5">
                        <span className={`text-4xl font-display font-black ${getScoreTheme(latestResult.logic_score).color}`}>
                          {latestResult.logic_score}
                        </span>
                        <span className="text-sm text-[#5b5670] font-bold font-mono">/ 100</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs uppercase font-bold text-[#5b5670] font-display">Examiner Status</span>
                      <p className={`text-sm font-display font-bold mt-0.5 ${getScoreTheme(latestResult.logic_score).color}`}>
                        {getScoreTheme(latestResult.logic_score).label}
                      </p>
                    </div>
                  </div>

                  {/* Rubric Breakdown (3 Pillars) */}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t-2 border-[#1d1b2e]/15 text-center">
                    <div className="p-2 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_1px_0_#1d1b2e]">
                      <span className="text-[10px] text-[#5b5670] block uppercase font-bold font-display">Reasoning</span>
                      <span className="text-xs font-bold font-mono text-[#1d1b2e]">
                        {latestResult.rubric?.logic_reasoning ?? 0}/40
                      </span>
                    </div>
                    <div className="p-2 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_1px_0_#1d1b2e]">
                      <span className="text-[10px] text-[#5b5670] block uppercase font-bold font-display">Coverage</span>
                      <span className="text-xs font-bold font-mono text-[#1d1b2e]">
                        {latestResult.rubric?.completeness ?? 0}/30
                      </span>
                    </div>
                    <div className="p-2 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_1px_0_#1d1b2e]">
                      <span className="text-[10px] text-[#5b5670] block uppercase font-bold font-display">Accuracy</span>
                      <span className="text-xs font-bold font-mono text-[#1d1b2e]">
                        {latestResult.rubric?.accuracy ?? 0}/30
                      </span>
                    </div>
                  </div>
                </div>

                {/* Real Metrics: Precision & Recall */}
                <div className="space-y-3 p-4 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#1d1b2e] flex items-center gap-1.5 font-display">
                      <TrendingUp className="w-3.5 h-3.5 text-[#ffc53d] stroke-[2.5]" />
                      <span>Semantic Precision</span>
                    </span>
                    <span className="font-mono font-bold text-[#1d1b2e]">
                      {Math.round((latestResult.precision || 0) * 100)}%
                    </span>
                  </div>
                  <Progress
                    value={Math.round((latestResult.precision || 0) * 100)}
                    variant="purple"
                    thickness="sm"
                  />
                  <p className="text-[11px] text-[#5b5670] font-medium">
                    Proportion of concepts in your answer that accurately align with the topic.
                  </p>

                  <div className="pt-2 border-t-2 border-[#1d1b2e]/10">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-bold text-[#1d1b2e] flex items-center gap-1.5 font-display">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#2fb27a] stroke-[2.5]" />
                        <span>Syllabus Recall</span>
                      </span>
                      <span className="font-mono font-bold text-[#1d1b2e]">
                        {Math.round((latestResult.recall || 0) * 100)}%
                      </span>
                    </div>
                    <Progress
                      value={Math.round((latestResult.recall || 0) * 100)}
                      variant="teal"
                      thickness="sm"
                    />
                    <p className="text-[11px] text-[#5b5670] mt-1 font-medium">
                      Proportion of essential reference points captured in your response.
                    </p>
                  </div>
                </div>

                {/* Examiner Feedback */}
                <div className="p-4 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#5b5670] font-display flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#ffc53d] stroke-[2.5]" />
                      <span>Examiner Feedback</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyFeedback}
                      className="text-xs font-bold text-[#5b5670] hover:text-[#1d1b2e] transition-colors flex items-center gap-1 cursor-pointer"
                      title="Copy full feedback"
                    >
                      {copiedFeedback ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#2fb27a]" />
                          <span className="text-[#2fb27a]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs sm:text-sm text-[#1d1b2e] leading-relaxed font-medium">
                    {latestResult.feedback}
                  </p>
                </div>

                {/* Missing Concepts */}
                {latestResult.missing_concepts && latestResult.missing_concepts.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#1d1b2e] flex items-center gap-1.5 font-display">
                        <AlertTriangle className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                        <span>Missing Concepts ({latestResult.missing_concepts.length})</span>
                      </span>
                      <span className="text-[10px] text-red-600 font-bold font-mono">Include in revision</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {latestResult.missing_concepts.map((concept, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-xl bg-red-100 border-2 border-red-400 text-red-800 text-xs font-bold flex items-center gap-1 shadow-[1px_1px_0_#ef4444]"
                        >
                          <X className="w-3.5 h-3.5 shrink-0 stroke-[3]" />
                          <span>{concept}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-[#2fb27a]/20 border-2 border-[#2fb27a] text-xs text-[#1d1b2e] font-bold flex items-center gap-2 shadow-[0_2px_0_#2fb27a]">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-[#2fb27a]" />
                    <span>All core reference concepts were successfully covered!</span>
                  </div>
                )}

                {/* Identified Strengths */}
                {latestResult.key_strengths && latestResult.key_strengths.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-[#1d1b2e] flex items-center gap-1.5 font-display">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#2fb27a] stroke-[2.5]" />
                      <span>Identified Strengths</span>
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {latestResult.key_strengths.map((str, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-xl bg-[#2fb27a]/20 border-2 border-[#2fb27a] text-[#1d1b2e] text-xs font-bold shadow-[1px_1px_0_#2fb27a]"
                        >
                          {str}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Student Actions Bar */}
                <div className="pt-2 border-t-2 border-[#1d1b2e]/15 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setShowReviewAnswer(!showReviewAnswer)}
                    className="text-xs font-bold text-[#5b5670] hover:text-[#1d1b2e] transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{showReviewAnswer ? "Hide My Answer" : "Review Submitted Answer"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStudentAnswer("");
                      setLatestResult(null);
                    }}
                    className="text-xs font-bold text-red-600 hover:text-red-700 transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Start New Evaluation</span>
                  </button>
                </div>

                {/* Expandable Review of Submitted Answer */}
                {showReviewAnswer && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="p-3.5 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] space-y-1.5 text-xs text-[#1d1b2e]"
                  >
                    <span className="text-xs font-display font-bold text-[#1d1b2e] block uppercase">
                      Submitted Student Response:
                    </span>
                    <p className="leading-relaxed whitespace-pre-wrap font-medium">{latestResult.student_answer}</p>
                  </motion.div>
                )}
              </div>
            ) : (
              /* State C: Empty State ("Your Evaluation Awaits") */
              <div className="py-8 px-2 flex flex-col items-center justify-center text-center space-y-5 my-auto">
                <div className="relative w-16 h-16 flex items-center justify-center">
                  <div className="w-16 h-16 rounded-3xl bg-[#fff1c2] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] flex items-center justify-center text-[#1d1b2e]">
                    <Target className="w-8 h-8 stroke-[2.2]" />
                  </div>
                </div>

                <div className="space-y-1.5 max-w-sm">
                  <h3 className="text-lg font-display font-bold text-[#1d1b2e]">Your Evaluation Awaits</h3>
                  <p className="text-xs text-[#5b5670] leading-relaxed font-medium">
                    Submit your written answer to receive feedback on concept coverage, accuracy and areas to improve.
                  </p>
                </div>

                {/* Rubric Criteria Preview */}
                <div className="w-full space-y-2 text-left pt-2">
                  <div className="p-3 rounded-2xl bg-[#fff1c2]/50 border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] flex items-start gap-3">
                    <span className="w-6 h-6 rounded-lg bg-[#ffc53d] border border-[#1d1b2e] text-[#1d1b2e] text-xs font-bold font-mono flex items-center justify-center shrink-0">
                      40%
                    </span>
                    <div>
                      <p className="text-xs font-display font-bold text-[#1d1b2e]">Reasoning &amp; Logic Flow</p>
                      <p className="text-[11px] text-[#5b5670] font-medium">Step-by-step causality, definitions and structural explanation.</p>
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-[#fff1c2]/50 border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] flex items-start gap-3">
                    <span className="w-6 h-6 rounded-lg bg-[#2fb27a] border border-[#1d1b2e] text-[#fffdf7] text-xs font-bold font-mono flex items-center justify-center shrink-0">
                      30%
                    </span>
                    <div>
                      <p className="text-xs font-display font-bold text-[#1d1b2e]">Concept Coverage &amp; Recall</p>
                      <p className="text-[11px] text-[#5b5670] font-medium">Essential syllabus keywords, core properties and constraints.</p>
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-[#fff1c2]/50 border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] flex items-start gap-3">
                    <span className="w-6 h-6 rounded-lg bg-[#ffc53d] border border-[#1d1b2e] text-[#1d1b2e] text-xs font-bold font-mono flex items-center justify-center shrink-0">
                      30%
                    </span>
                    <div>
                      <p className="text-xs font-display font-bold text-[#1d1b2e]">Technical Accuracy</p>
                      <p className="text-[11px] text-[#5b5670] font-medium">Precision of engineering terminology without misconceptions.</p>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-[#5b5670] font-medium italic">
                  Tip: Select an example preset at the top or paste your answer on the left to begin.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Session Evaluation History Section */}
      {history.length > 0 && (
        <div className="p-5 md:p-6 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] space-y-4 text-[#1d1b2e]">
          <div className="flex items-center justify-between pb-3 border-b-2 border-[#1d1b2e]/15">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#1d1b2e]" />
              <h3 className="text-base font-display font-bold text-[#1d1b2e]">Evaluation Session History</h3>
            </div>
            <span className="text-xs font-bold text-[#5b5670] font-mono">{history.length} Sessions Logged</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {history.map((h, i) => (
              <div
                key={h.id || i}
                onClick={() => {
                  setLatestResult(h);
                  setTopic(h.topic);
                  setQuestion(h.question);
                  setStudentAnswer(h.student_answer);
                }}
                className="p-4 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] hover:shadow-[0_5px_0_#1d1b2e] hover:-translate-y-0.5 hover:bg-[#fff1c2] transition-all cursor-pointer space-y-2 group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1d1b2e] truncate font-display">
                    {h.topic}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border-2 shrink-0 ${
                      getScoreTheme(h.logic_score).badge
                    }`}
                  >
                    {h.logic_score}%
                  </span>
                </div>

                <p className="text-xs text-[#5b5670] line-clamp-2 leading-relaxed font-medium">
                  {h.question}
                </p>

                <div className="flex items-center justify-between text-xs text-[#5b5670] font-bold pt-2 border-t border-[#1d1b2e]/15">
                  <span className="font-mono">Precision: {Math.round(h.precision * 100)}%</span>
                  <span className="flex items-center gap-1 text-[#1d1b2e] group-hover:translate-x-0.5 transition-transform">
                    <span>Load</span>
                    <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
