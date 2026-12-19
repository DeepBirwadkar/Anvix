"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Tabs } from "@/components/ui/Tabs";
import RetentionRing from "@/components/memory/RetentionRing";
import TopicHeatmap, { HeatmapTopic } from "@/components/memory/TopicHeatmap";
import {
  Zap,
  Flame,
  Brain,
  Users,
  Settings,
  Check,
  FileUp,
  MessageSquare,
  ArrowRight,
  BookOpen,
  KeyRound,
  Eye,
  EyeOff,
  PlugZap,
  Trash2,
  AlertCircle,
} from "lucide-react";

interface UserApiKeySummary {
  preferred_provider: string;
  groq_configured: boolean;
  groq_preview: string;
  groq_model: string;
  openai_configured: boolean;
  openai_preview: string;
  openai_model: string;
  xai_configured: boolean;
  xai_preview: string;
  xai_model: string;
  gemini_configured?: boolean;
  gemini_preview?: string;
  gemini_model?: string;
  custom_configured: boolean;
  custom_preview: string;
  custom_base_url: string;
  custom_model: string;
  using_custom_keys: boolean;
  updated_at?: string;
}

const teamMembers = [
  { name: "Birwadkar Deep D.", rollNo: "2509", enrollment: "24111000401", role: "Lead Architect & AI Systems" },
  { name: "Kudu Harshali J.", rollNo: "2531", enrollment: "24111000426", role: "Frontend UI/UX & Canvas" },
  { name: "Pawar Ritik S.", rollNo: "2547", enrollment: "24111000443", role: "Backend RAG & Memory Engines" },
  { name: "Yadav Ambuj S.", rollNo: "2563", enrollment: "24111000460", role: "OCR & Evaluation Engine" },
];

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState<"cognitive" | "team" | "settings" | "api-keys">("cognitive");
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [institution, setInstitution] = useState("MSBTE K-Scheme");
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const [heatmapTopics, setHeatmapTopics] = useState<HeatmapTopic[]>([]);
  const [stats, setStats] = useState({
    docsCount: 0,
    simulationsCount: 0,
    dueRevisions: 0,
    masteryScore: 0,
    streakDays: 0,
    hasData: false,
    loading: true,
  });

  // BYOK User API Keys state
  const [apiSummary, setApiSummary] = useState<UserApiKeySummary | null>(null);
  const [preferredProvider, setPreferredProvider] = useState("auto");
  const [groqKeyInput, setGroqKeyInput] = useState("");
  const [groqModelInput, setGroqModelInput] = useState("llama-3.3-70b-versatile");
  const [openaiKeyInput, setOpenaiKeyInput] = useState("");
  const [openaiModelInput, setOpenaiModelInput] = useState("gpt-4o-mini");
  const [xaiKeyInput, setXaiKeyInput] = useState("");
  const [xaiModelInput, setXaiModelInput] = useState("grok-beta");
  const [geminiKeyInput, setGeminiKeyInput] = useState("");
  const [geminiModelInput, setGeminiModelInput] = useState("gemini-3.5-flash-lite");
  const [customBaseUrl, setCustomBaseUrl] = useState("");
  const [customKeyInput, setCustomKeyInput] = useState("");
  const [customModelInput, setCustomModelInput] = useState("");
  const [showKeys, setShowKeys] = useState(false);
  const [apiSaving, setApiSaving] = useState(false);
  const [apiTesting, setApiTesting] = useState(false);
  const [apiNotice, setApiNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (tabParam === "api-keys" || tabParam === "settings" || tabParam === "team" || tabParam === "cognitive") {
      setActiveTab(tabParam);
    }
  }, []);

  const loadApiKeysSummary = React.useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await api.get<UserApiKeySummary>("/api/user/api-keys");
      if (res) {
        setApiSummary(res);
        setPreferredProvider(res.preferred_provider || "auto");
        setGroqModelInput(res.groq_model || "llama-3.3-70b-versatile");
        setOpenaiModelInput(res.openai_model || "gpt-4o-mini");
        setXaiModelInput(res.xai_model || "grok-beta");
        setGeminiModelInput(res.gemini_model || "gemini-3.5-flash-lite");
        setCustomBaseUrl(res.custom_base_url || "");
        setCustomModelInput(res.custom_model || "");
      }
    } catch {}
  }, [user?.id]);

  useEffect(() => {
    loadApiKeysSummary();
  }, [loadApiKeysSummary]);

  // Sync user details from AuthContext
  useEffect(() => {
    if (user) {
      setUserName(user.name || (user.email ? user.email.split("@")[0] : "Learner"));
      setUserEmail(user.email || "");
      if (user.institution) setInstitution(user.institution);
    }
  }, [user]);

  // Fetch real statistics for the authenticated user
  useEffect(() => {
    if (!user?.id) return;
    setStats((prev) => ({ ...prev, loading: true }));

    Promise.all([
      api.get<{ count?: number; documents?: any[] }>(`/api/docs/library?user_id=${user.id}`).catch(() => ({ count: 0, documents: [] })),
      api.get<any>(`/api/memory/overview?user_id=${user.id}`).catch(() => null),
      api.get<any>(`/api/user/profile`).catch(() => null),
    ]).then(([docsRes, memoryRes, profileRes]) => {
      const docsCount = docsRes?.count ?? (docsRes?.documents ? docsRes.documents.length : 0);
      const hasData = Boolean(memoryRes?.has_data || docsCount > 0);
      const masteryScore = memoryRes?.exam_readiness?.score_pct || 0;
      const dueCount = memoryRes?.learning_progress?.revision_due_count || 0;
      const completedSessions = memoryRes?.learning_progress?.completed_sessions || 0;
      const streakDays =
        profileRes?.study_streak_days ??
        memoryRes?.user?.study_streak_days ??
        (completedSessions > 0 ? 1 : 0);
      const topics = Array.isArray(memoryRes?.topics_breakdown)
        ? memoryRes.topics_breakdown.map((t: any) => ({
            name: t.name || "Topic",
            score: typeof t.mastery === "number" ? t.mastery : 0,
          }))
        : [];
      setHeatmapTopics(topics);

      setStats({
        docsCount,
        simulationsCount: completedSessions,
        dueRevisions: dueCount,
        masteryScore,
        streakDays,
        hasData,
        loading: false,
      });
    });
  }, [user?.id]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setSaving(true);
    try {
      const res = await api.post<{ success?: boolean; user?: any }>("/api/user/update", {
        user_id: user.id,
        name: userName.trim(),
        institution: institution.trim(),
      });
      if (res && res.success !== false) {
        const savedUser = {
          ...user,
          ...(res.user || {}),
          name: userName.trim(),
          institution: institution.trim(),
        };
        localStorage.setItem("anvix_user", JSON.stringify(savedUser));
        window.dispatchEvent(new Event("anvix:auth_changed"));
        await refreshUser();

        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 3000);
      }
    } catch (err) {
      console.error("Failed to update profile", err);
    } finally {
      setSaving(false);
    }
  };

  const displayName = userName || (user?.email ? user.email.split("@")[0] : "Learner");

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* User Header banner */}
      <div className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 flex flex-col sm:flex-row items-center justify-between gap-6 relative overflow-hidden shadow-[0_6px_0_#1d1b2e]">
        <div className="flex items-center gap-4 relative z-10">
          <div className="w-16 h-16 rounded-2xl bg-[#ffc53d] border-2 border-[#1d1b2e] flex items-center justify-center text-[#1d1b2e] shadow-[0_3px_0_#1d1b2e]">
            <Zap className="w-8 h-8" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#1d1b2e]">{displayName}</h1>
            <p className="text-[#5b5670] text-xs mt-0.5 font-medium">{userEmail || "Student Account"} • {institution}</p>
            <div className="flex items-center gap-2.5 mt-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xl text-[10px] font-bold bg-[#2fb27a]/20 text-[#1d1b2e] border-2 border-[#2fb27a]">
                <Zap className="w-3 h-3 text-[#2fb27a]" />
                <span>Active Learner Twin</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[#5b5670] text-xs font-medium">
                <span>Streak: <strong className="text-[#1d1b2e] font-mono font-bold">{stats.streakDays} {stats.streakDays === 1 ? "Day" : "Days"}</strong></span>
                <Flame className="w-3.5 h-3.5 text-[#ffc53d]" />
              </span>
            </div>
          </div>
        </div>

        <RetentionRing retention={stats.masteryScore} label="Overall Mastery" size={88} />
      </div>

      {/* Tabs */}
      <Tabs
        tabs={[
          { id: "cognitive", label: "Cognitive Twin Profile", icon: <Brain className="w-4 h-4" /> },
          { id: "api-keys", label: "My API Keys (BYOK)", icon: <KeyRound className="w-4 h-4" /> },
          { id: "team", label: "Team & Academic Project", icon: <Users className="w-4 h-4" /> },
          { id: "settings", label: "Account Settings", icon: <Settings className="w-4 h-4" /> },
        ]}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as any)}
        variant="segment"
        size="md"
      />

      {/* Tab 1: Cognitive Twin Profile */}
      {activeTab === "cognitive" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 text-center space-y-1 shadow-[0_4px_0_#1d1b2e]">
              <span className="text-[#5b5670] text-xs uppercase tracking-wider font-bold">Total Documents</span>
              <p className="font-display text-3xl font-bold text-[#1d1b2e]">{stats.docsCount}</p>
              <p className="text-[11px] text-[#2fb27a] font-bold">
                {stats.docsCount > 0 ? "Indexed in Grounded RAG" : "No documents uploaded yet"}
              </p>
            </div>
            <div className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 text-center space-y-1 shadow-[0_4px_0_#1d1b2e]">
              <span className="text-[#5b5670] text-xs uppercase tracking-wider font-bold">Simulations Run</span>
              <p className="font-display text-3xl font-bold text-[#1d1b2e]">{stats.simulationsCount}</p>
              <p className="text-[11px] text-[#5b5670] font-medium">
                {stats.simulationsCount > 0 ? "Evaluated with Semantic Engine" : "0 sessions recorded"}
              </p>
            </div>
            <div className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 text-center space-y-1 shadow-[0_4px_0_#1d1b2e]">
              <span className="text-[#5b5670] text-xs uppercase tracking-wider font-bold">SM-2 Due Revisions</span>
              <p className="font-display text-3xl font-bold text-[#1d1b2e]">{stats.dueRevisions}</p>
              <p className="text-[11px] text-[#5b5670] font-medium">
                {stats.dueRevisions > 0 ? "Scheduled for today" : "No pending revisions"}
              </p>
            </div>
          </div>

          {!stats.hasData && stats.docsCount === 0 ? (
            <div className="rounded-3xl border-[2.5px] border-dashed border-[#1d1b2e] bg-[#fffdf7] p-8 text-center space-y-4 shadow-[0_6px_0_#1d1b2e]">
              <div className="w-14 h-14 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] flex items-center justify-center text-[#1d1b2e] mx-auto shadow-[0_3px_0_#1d1b2e]">
                <Brain className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-lg font-display font-bold text-[#1d1b2e]">Your Learning Twin is Ready to Initialize</h3>
                <p className="text-xs text-[#5b5670] max-w-md mx-auto mt-1 leading-relaxed font-medium">
                  Start studying, upload your first course materials, or evaluate practice answers to calibrate your personalized cognitive model.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Link
                  href="/study"
                  className={buttonVariants({ variant: "brand", size: "sm" })}
                >
                  <FileUp className="w-3.5 h-3.5 mr-1.5" />
                  Upload First PDF
                </Link>
                <Link
                  href="/chat"
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  <MessageSquare className="w-3.5 h-3.5 mr-1.5" />
                  Ask ADA
                </Link>
              </div>
            </div>
          ) : (
            <TopicHeatmap topics={heatmapTopics} />
          )}
        </motion.div>
      )}

      {/* Tab 2: Team & Academic Credits */}
      {activeTab === "team" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          <div className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 space-y-2 shadow-[0_6px_0_#1d1b2e]">
            <h3 className="font-display font-bold text-lg text-[#1d1b2e]">Anvix — AI Learning Twin Platform</h3>
            <p className="text-xs text-[#5b5670] leading-relaxed font-medium">
              MSBTE K-Scheme • Semester 5 • Academic Year 2026–27 • Diploma in Computer Engineering
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {teamMembers.map((m) => (
              <div
                key={m.rollNo}
                className="rounded-2xl border-2 border-[#1d1b2e] bg-[#fffdf7] p-5 space-y-2 shadow-[0_4px_0_#1d1b2e] hover:shadow-[0_6px_0_#1d1b2e] hover:translate-y-[-2px] transition-all"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-base text-[#1d1b2e]">{m.name}</span>
                  <span className="px-2.5 py-0.5 rounded-lg text-[10px] bg-[#fff1c2] text-[#1d1b2e] border border-[#1d1b2e] font-mono font-bold">
                    Roll #{m.rollNo}
                  </span>
                </div>
                <p className="text-xs text-[#2fb27a] font-bold">{m.role}</p>
                <p className="text-[11px] text-[#5b5670] font-mono font-medium">Enrollment: {m.enrollment}</p>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Tab 3: Settings */}
      {activeTab === "settings" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          <form onSubmit={handleSaveProfile} className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 md:p-8 space-y-4 shadow-[0_6px_0_#1d1b2e]">
            <h3 className="font-display font-bold text-lg text-[#1d1b2e]">Account Details</h3>

            <div>
              <label className="block text-xs text-[#5b5670] mb-1.5 font-bold">Full Name</label>
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="Enter your name"
                className="w-full h-11 px-4 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-[#1d1b2e] text-sm focus:outline-none shadow-[0_2px_0_#1d1b2e] font-medium"
              />
            </div>

            <div>
              <label className="block text-xs text-[#5b5670] mb-1.5 font-bold">Email Address</label>
              <input
                type="email"
                value={userEmail}
                disabled
                className="w-full h-11 px-4 rounded-xl bg-[#fff1c2]/50 border-2 border-[#1d1b2e]/30 text-[#5b5670] text-sm cursor-not-allowed focus:outline-none font-medium"
              />
              <p className="text-[10px] text-[#5b5670] mt-1 font-medium">Email is managed by Supabase Authentication.</p>
            </div>

            <div>
              <label className="block text-xs text-[#5b5670] mb-1.5 font-bold">Institution / Program</label>
              <input
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="e.g. MSBTE K-Scheme"
                className="w-full h-11 px-4 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-[#1d1b2e] text-sm focus:outline-none shadow-[0_2px_0_#1d1b2e] font-medium"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <Button
                type="submit"
                variant="brand"
                size="md"
                disabled={saving}
                icon={<Check className="w-4 h-4" />}
              >
                {saving ? "Saving..." : "Save Profile Changes"}
              </Button>

              {savedSuccess && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#2fb27a] font-bold">
                  <Check className="w-3.5 h-3.5" />
                  <span>Profile saved successfully!</span>
                </span>
              )}
            </div>
          </form>
        </motion.div>
      )}

      {/* Tab 4: Bring Your Own API Keys (BYOK) */}
      {activeTab === "api-keys" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          <div className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 md:p-8 space-y-5 shadow-[0_6px_0_#1d1b2e]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-lg text-[#1d1b2e] flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#ffc53d]" />
                  <span>Bring Your Own AI API Keys</span>
                </h3>
                <p className="text-xs text-[#5b5670] mt-1 font-medium leading-relaxed">
                  Use your own Groq, OpenAI, xAI Grok, OpenRouter, Google Gemini, or local Ollama endpoint.
                  Keys are stored per account on the server and never exposed back to the browser.
                </p>
              </div>
              {apiSummary?.using_custom_keys && (
                <Badge variant="success" size="sm">
                  Personal API Active
                </Badge>
              )}
            </div>

            {apiNotice && (
              <div
                className={`p-3.5 rounded-2xl border-2 text-xs font-bold flex items-center gap-2 ${
                  apiNotice.ok
                    ? "bg-[#2fb27a]/15 border-[#2fb27a] text-[#1d1b2e]"
                    : "bg-[#fee2e2] border-[#dc2626] text-[#dc2626]"
                }`}
              >
                {apiNotice.ok ? <Check className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{apiNotice.text}</span>
              </div>
            )}

            {/* Preferred Provider & Show/Hide Toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-xs text-[#5b5670] mb-1.5 font-bold">
                  Preferred Routing Provider
                </label>
                <select
                  value={preferredProvider}
                  onChange={(e) => setPreferredProvider(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-xs font-bold text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]"
                >
                  <option value="auto">Auto (Use my configured keys first)</option>
                  <option value="groq">Groq (Fast LLaMA &amp; Vision)</option>
                  <option value="gemini">Google Gemini (YouTube URL &amp; Multimodal)</option>
                  <option value="openai">OpenAI (GPT-4o / GPT-4o-mini)</option>
                  <option value="grok">xAI Grok</option>
                  <option value="custom">Custom OpenAI-Compatible Endpoint</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowKeys((prev) => !prev)}
                  icon={showKeys ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                >
                  {showKeys ? "Hide Keys" : "Show Keys"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPreferredProvider("custom");
                    setCustomBaseUrl("https://openrouter.ai/api/v1");
                    setCustomModelInput("google/gemini-2.0-flash-001");
                  }}
                >
                  Preset: OpenRouter
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPreferredProvider("gemini");
                    setGeminiModelInput("gemini-3.5-flash-lite");
                  }}
                >
                  Preset: Gemini
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPreferredProvider("custom");
                    setCustomBaseUrl("http://localhost:11434/v1");
                    setCustomModelInput("llama3.2");
                  }}
                >
                  Preset: Ollama
                </Button>
              </div>
            </div>

            {/* Provider Key Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Groq */}
              <div className="p-4 rounded-2xl bg-[#fff7e8] border-2 border-[#1d1b2e] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-[#1d1b2e]">Groq API</span>
                  {apiSummary?.groq_configured && (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#2fb27a]/20 text-[#1d1b2e] border border-[#2fb27a]">
                      Saved: {apiSummary.groq_preview}
                    </span>
                  )}
                </div>
                <input
                  type={showKeys ? "text" : "password"}
                  value={groqKeyInput}
                  onChange={(e) => setGroqKeyInput(e.target.value)}
                  placeholder={apiSummary?.groq_configured ? "Leave blank to keep existing key" : "gsk_..."}
                  className="w-full h-10 px-3 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-xs font-mono text-[#1d1b2e]"
                />
                <input
                  type="text"
                  value={groqModelInput}
                  onChange={(e) => setGroqModelInput(e.target.value)}
                  placeholder="Model (e.g. llama-3.3-70b-versatile)"
                  className="w-full h-9 px-3 rounded-xl bg-[#fffdf7] border border-[#1d1b2e]/40 text-xs text-[#1d1b2e]"
                />
              </div>

              {/* OpenAI */}
              <div className="p-4 rounded-2xl bg-[#fff7e8] border-2 border-[#1d1b2e] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-[#1d1b2e]">OpenAI API</span>
                  {apiSummary?.openai_configured && (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#2fb27a]/20 text-[#1d1b2e] border border-[#2fb27a]">
                      Saved: {apiSummary.openai_preview}
                    </span>
                  )}
                </div>
                <input
                  type={showKeys ? "text" : "password"}
                  value={openaiKeyInput}
                  onChange={(e) => setOpenaiKeyInput(e.target.value)}
                  placeholder={apiSummary?.openai_configured ? "Leave blank to keep existing key" : "sk-..."}
                  className="w-full h-10 px-3 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-xs font-mono text-[#1d1b2e]"
                />
                <input
                  type="text"
                  value={openaiModelInput}
                  onChange={(e) => setOpenaiModelInput(e.target.value)}
                  placeholder="Model (e.g. gpt-4o-mini, gpt-4o)"
                  className="w-full h-9 px-3 rounded-xl bg-[#fffdf7] border border-[#1d1b2e]/40 text-xs text-[#1d1b2e]"
                />
              </div>

              {/* xAI Grok */}
              <div className="p-4 rounded-2xl bg-[#fff7e8] border-2 border-[#1d1b2e] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-[#1d1b2e]">xAI Grok API</span>
                  {apiSummary?.xai_configured && (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#2fb27a]/20 text-[#1d1b2e] border border-[#2fb27a]">
                      Saved: {apiSummary.xai_preview}
                    </span>
                  )}
                </div>
                <input
                  type={showKeys ? "text" : "password"}
                  value={xaiKeyInput}
                  onChange={(e) => setXaiKeyInput(e.target.value)}
                  placeholder={apiSummary?.xai_configured ? "Leave blank to keep existing key" : "xai-..."}
                  className="w-full h-10 px-3 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-xs font-mono text-[#1d1b2e]"
                />
                <input
                  type="text"
                  value={xaiModelInput}
                  onChange={(e) => setXaiModelInput(e.target.value)}
                  placeholder="Model (e.g. grok-beta)"
                  className="w-full h-9 px-3 rounded-xl bg-[#fffdf7] border border-[#1d1b2e]/40 text-xs text-[#1d1b2e]"
                />
              </div>

              {/* Google Gemini */}
              <div className="p-4 rounded-2xl bg-[#fff7e8] border-2 border-[#1d1b2e] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-[#1d1b2e]">Google Gemini (YouTube URLs)</span>
                  {apiSummary?.gemini_configured && (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#2fb27a]/20 text-[#1d1b2e] border border-[#2fb27a]">
                      Saved: {apiSummary.gemini_preview}
                    </span>
                  )}
                </div>
                <input
                  type={showKeys ? "text" : "password"}
                  value={geminiKeyInput}
                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                  placeholder={apiSummary?.gemini_configured ? "Leave blank to keep existing key" : "AIza... (aistudio.google.com/apikey)"}
                  className="w-full h-10 px-3 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-xs font-mono text-[#1d1b2e]"
                />
                <input
                  type="text"
                  value={geminiModelInput}
                  onChange={(e) => setGeminiModelInput(e.target.value)}
                  placeholder="Model (e.g. gemini-3.5-flash-lite, gemini-3.1-flash-lite)"
                  className="w-full h-9 px-3 rounded-xl bg-[#fffdf7] border border-[#1d1b2e]/40 text-xs text-[#1d1b2e]"
                />
              </div>

              {/* Custom OpenAI-Compatible */}
              <div className="p-4 rounded-2xl bg-[#fff7e8] border-2 border-[#1d1b2e] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-[#1d1b2e]">Custom Endpoint</span>
                  {apiSummary?.custom_configured && (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#2fb27a]/20 text-[#1d1b2e] border border-[#2fb27a]">
                      Active
                    </span>
                  )}
                </div>
                <input
                  type="url"
                  value={customBaseUrl}
                  onChange={(e) => setCustomBaseUrl(e.target.value)}
                  placeholder="Base URL (e.g. https://openrouter.ai/api/v1)"
                  className="w-full h-10 px-3 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-xs font-mono text-[#1d1b2e]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type={showKeys ? "text" : "password"}
                    value={customKeyInput}
                    onChange={(e) => setCustomKeyInput(e.target.value)}
                    placeholder={apiSummary?.custom_preview ? `Keep (${apiSummary.custom_preview})` : "API Key"}
                    className="w-full h-9 px-3 rounded-xl bg-[#fffdf7] border border-[#1d1b2e]/40 text-xs font-mono text-[#1d1b2e]"
                  />
                  <input
                    type="text"
                    value={customModelInput}
                    onChange={(e) => setCustomModelInput(e.target.value)}
                    placeholder="Model ID"
                    className="w-full h-9 px-3 rounded-xl bg-[#fffdf7] border border-[#1d1b2e]/40 text-xs text-[#1d1b2e]"
                  />
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                type="button"
                variant="brand"
                size="md"
                loading={apiSaving}
                onClick={async () => {
                  setApiSaving(true);
                  setApiNotice(null);
                  try {
                    const payload: Record<string, unknown> = {
                      preferred_provider: preferredProvider,
                      groq_model: groqModelInput.trim(),
                      openai_model: openaiModelInput.trim(),
                      xai_model: xaiModelInput.trim(),
                      gemini_model: geminiModelInput.trim(),
                      custom_base_url: customBaseUrl.trim(),
                      custom_model: customModelInput.trim(),
                    };
                    if (groqKeyInput.trim()) payload.groq_api_key = groqKeyInput.trim();
                    if (openaiKeyInput.trim()) payload.openai_api_key = openaiKeyInput.trim();
                    if (xaiKeyInput.trim()) payload.xai_api_key = xaiKeyInput.trim();
                    if (geminiKeyInput.trim()) payload.gemini_api_key = geminiKeyInput.trim();
                    if (customKeyInput.trim()) payload.custom_api_key = customKeyInput.trim();

                    const res = await api.put<{ success: boolean; config: UserApiKeySummary }>(
                      "/api/user/api-keys",
                      payload
                    );
                    if (res?.config) setApiSummary(res.config);
                    setGroqKeyInput("");
                    setOpenaiKeyInput("");
                    setXaiKeyInput("");
                    setGeminiKeyInput("");
                    setCustomKeyInput("");
                    setApiNotice({
                      ok: true,
                      text: "API settings saved! All AI features (Chat, Study, Whiteboard, Evaluation) now run with your configuration.",
                    });
                  } catch (err: unknown) {
                    setApiNotice({
                      ok: false,
                      text: err instanceof Error ? err.message : "Failed to save API keys.",
                    });
                  } finally {
                    setApiSaving(false);
                  }
                }}
                icon={<Check className="w-4 h-4" />}
              >
                Save &amp; Run With My Keys
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="md"
                loading={apiTesting}
                onClick={async () => {
                  setApiTesting(true);
                  setApiNotice(null);
                  try {
                    const payload: Record<string, unknown> = {
                      preferred_provider: preferredProvider,
                      groq_model: groqModelInput.trim(),
                      openai_model: openaiModelInput.trim(),
                      xai_model: xaiModelInput.trim(),
                      gemini_model: geminiModelInput.trim(),
                      custom_base_url: customBaseUrl.trim(),
                      custom_model: customModelInput.trim(),
                    };
                    if (groqKeyInput.trim()) payload.groq_api_key = groqKeyInput.trim();
                    if (openaiKeyInput.trim()) payload.openai_api_key = openaiKeyInput.trim();
                    if (xaiKeyInput.trim()) payload.xai_api_key = xaiKeyInput.trim();
                    if (geminiKeyInput.trim()) payload.gemini_api_key = geminiKeyInput.trim();
                    if (customKeyInput.trim()) payload.custom_api_key = customKeyInput.trim();

                    const res = await api.post<{
                      ok: boolean;
                      provider: string;
                      model?: string;
                      latency_ms?: number;
                      reply_preview?: string;
                      error?: string;
                    }>("/api/user/api-keys/test", payload);

                    if (res.ok) {
                      setApiNotice({
                        ok: true,
                        text: `Connected to ${res.provider} (${res.model}) in ${res.latency_ms}ms — "${res.reply_preview}"`,
                      });
                    } else {
                      setApiNotice({
                        ok: false,
                        text: `Connection test failed (${res.provider}): ${res.error || "Unknown error"}`,
                      });
                    }
                  } catch (err: unknown) {
                    setApiNotice({
                      ok: false,
                      text: err instanceof Error ? err.message : "Connection test error.",
                    });
                  } finally {
                    setApiTesting(false);
                  }
                }}
                icon={<PlugZap className="w-4 h-4" />}
              >
                Test Connection
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={async () => {
                  setApiNotice(null);
                  try {
                    const res = await api.delete<{ config: UserApiKeySummary }>("/api/user/api-keys");
                    if (res?.config) setApiSummary(res.config);
                    setPreferredProvider("auto");
                    setCustomBaseUrl("");
                    setCustomModelInput("");
                    setGroqKeyInput("");
                    setOpenaiKeyInput("");
                    setXaiKeyInput("");
                    setGeminiKeyInput("");
                    setCustomKeyInput("");
                    setApiNotice({ ok: true, text: "Personal keys cleared. Reverted to platform defaults." });
                  } catch {
                    setApiNotice({ ok: false, text: "Could not clear keys." });
                  }
                }}
                icon={<Trash2 className="w-4 h-4 text-[#dc2626]" />}
              >
                Clear My Keys
              </Button>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
