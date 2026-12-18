"use client";
import { Button, IconButton, ButtonGroup, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { api } from "@/lib/api";
import {
  Theater,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Send,
  Zap,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from "lucide-react";

interface ScenarioData {
  id: string;
  title: string;
  description: string;
  difficulty: "Easy" | "Medium" | "Hard";
  status: "pending" | "running" | "done";
  result?: string | null;
  score_data?: {
    total_score: number;
    grade: string;
    recommendation: string;
  } | null;
}

const DIFFICULTY_STYLES = {
  Easy: "text-[#1d1b2e] bg-[#2fb27a]/20",
  Medium: "text-[#1d1b2e] bg-[#ffc53d]",
  Hard: "text-[#dc2626] bg-[#fee2e2]",
};

export default function ScenarioSessionPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const [scenario, setScenario] = useState<ScenarioData | null>(null);
  const [studentResponse, setStudentResponse] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    api.get<ScenarioData>(`/api/scenario/${id}`)
      .then((data) => {
        setScenario(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load scenario details.");
        setLoading(false);
      });
  }, [id]);

  const handleSubmitResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentResponse.trim()) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await api.post<{
        status: string;
        result: string;
        score_data: { total_score: number; grade: string; recommendation: string };
      }>(`/api/scenario/${id}/run`, {
        student_response: studentResponse.trim(),
      });

      setScenario((prev) =>
        prev
          ? {
              ...prev,
              status: "done",
              result: res.result,
              score_data: res.score_data,
            }
          : null
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Simulation execution failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 pb-12 animate-pulse">
        <div className="h-8 w-48 bg-[#fff1c2] rounded-xl" />
        <div className="h-64 bg-[#fffdf7] border-2 border-[#1d1b2e] rounded-3xl" />
      </div>
    );
  }

  if (!scenario) {
    return (
      <div className="max-w-4xl mx-auto py-12 text-center space-y-4 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e]">
        <Theater className="w-10 h-10 text-[#5b5670] mx-auto" />
        <p className="font-display font-bold text-lg text-[#1d1b2e]">Scenario Not Found</p>
        <p className="text-xs text-[#5b5670] font-medium">The requested simulation session does not exist or has expired.</p>
        <Link
          href="/scenario"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#ffc53d] border-2 border-[#1d1b2e] text-[#1d1b2e] text-xs font-bold shadow-[0_2px_0_#1d1b2e]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Scenarios</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Back button & header */}
      <div className="flex items-center justify-between">
        <Link
          href="/scenario"
          className="inline-flex items-center gap-1.5 text-xs text-[#5b5670] hover:text-[#1d1b2e] font-bold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Simulator Directory</span>
        </Link>

        <span
          className={`px-3 py-1 rounded-xl text-[11px] font-mono font-bold border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] ${
            DIFFICULTY_STYLES[scenario.difficulty] || DIFFICULTY_STYLES.Medium
          }`}
        >
          {scenario.difficulty} Simulation
        </span>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-[#fee2e2] border-2 border-[#dc2626] flex items-center gap-2 text-[#dc2626] text-xs font-bold shadow-[0_3px_0_#dc2626]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Scenario Briefing Card */}
      <div className="p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] space-y-4">
        <div className="flex items-center gap-2.5 text-[#1d1b2e]">
          <Theater className="w-5 h-5 text-[#ffc53d]" />
          <span className="text-[11px] font-bold uppercase tracking-wider font-mono">
            Engineering Simulation Briefing
          </span>
        </div>

        <h1 className="text-2xl font-display font-bold text-[#1d1b2e]">
          {scenario.title}
        </h1>

        <p className="text-[#3c3852] text-sm leading-relaxed font-medium">
          {scenario.description || "Analyze this technical scenario and execute your troubleshooting response."}
        </p>
      </div>

      {/* Active Submission or Result Card */}
      {scenario.status === "done" && scenario.result ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] space-y-5"
        >
          <div className="flex items-center justify-between pb-3 border-b-2 border-[#1d1b2e]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#2fb27a]" />
              <h3 className="font-display font-bold text-base text-[#1d1b2e]">Simulation Completed &amp; Evaluated</h3>
            </div>

            {scenario.score_data && (
              <div className="flex items-center gap-2 font-mono">
                <span className="px-3 py-1 rounded-xl text-xs font-bold bg-[#2fb27a]/20 text-[#1d1b2e] border-2 border-[#2fb27a] shadow-[0_2px_0_#2fb27a]">
                  Grade: {scenario.score_data.grade} ({scenario.score_data.total_score}/100)
                </span>
              </div>
            )}
          </div>

          {/* Feedback Body */}
          <div className="p-5 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] space-y-3 shadow-[0_2px_0_#1d1b2e]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5b5670] font-mono">
              Evaluator Analysis &amp; Next Challenge
            </span>
            <div className="text-xs sm:text-sm text-[#1d1b2e] leading-relaxed whitespace-pre-line space-y-2 font-medium">
              {scenario.result}
            </div>
          </div>

          {scenario.score_data?.recommendation && (
            <div className="p-4 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] flex items-start gap-3 text-xs text-[#1d1b2e]">
              <TrendingUp className="w-4 h-4 text-[#ffc53d] shrink-0 mt-0.5" />
              <div>
                <strong className="block text-[11px] uppercase tracking-wider text-[#1d1b2e] font-mono font-bold">
                  Adaptive Recommendation
                </strong>
                <p className="text-[#3c3852] mt-0.5 font-medium">{scenario.score_data.recommendation}</p>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setScenario((prev) => (prev ? { ...prev, status: "pending", result: null } : null));
                setStudentResponse("");
              }}
              icon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Retry Scenario
            </Button>
            <Link
              href="/scenario"
              className="px-4 py-2 rounded-xl bg-[#ffc53d] hover:bg-[#e6b136] text-[#1d1b2e] border-2 border-[#1d1b2e] text-xs font-bold shadow-[0_2px_0_#1d1b2e] transition-all"
            >
              Explore More Scenarios
            </Link>
          </div>
        </motion.div>
      ) : (
        <form
          onSubmit={handleSubmitResponse}
          className="p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b-2 border-[#1d1b2e]">
            <h3 className="font-display font-bold text-base text-[#1d1b2e]">Your Technical Decision / Solution</h3>
            <span className="text-[11px] text-[#5b5670] font-mono font-bold">Engineered for MSBTE Applied Labs</span>
          </div>

          <p className="text-[#5b5670] text-xs font-medium">
            Detail your exact sequence of actions, commands, diagnostic checks, or algorithmic steps to address this situation.
          </p>

          <textarea
            required
            rows={7}
            value={studentResponse}
            onChange={(e) => setStudentResponse(e.target.value)}
            placeholder="Step 1: Check resource allocation state...
Step 2: Execute safety algorithm to determine if allocation leaves system in a safe state...
Step 3: Mitigate deadlock by preemption or terminating process..."
            className="w-full px-4 py-3 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-xs sm:text-sm text-[#1d1b2e] placeholder:text-[#5b5670] focus:outline-none shadow-[0_2px_0_#1d1b2e] resize-y leading-relaxed font-mono font-medium"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <span className="text-[11px] text-[#5b5670] font-medium">
              Responses are evaluated for technical correctness, safety, and sequence.
            </span>
            <Button
              type="submit"
              variant="brand"
              size="md"
              disabled={submitting || !studentResponse.trim()}
              loading={submitting}
              loadingText="AI Evaluating Decision..."
              icon={<Sparkles className="w-4 h-4" />}
            >
              Submit Diagnostic Decision
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
