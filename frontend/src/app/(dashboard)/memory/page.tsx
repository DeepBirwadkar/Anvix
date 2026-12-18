"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "@/lib/api";
import { Button, IconButton, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Label } from "@/components/ui/Label";
import {
  RetentionAnalyticsChart,
  SubjectProgressChart,
} from "@/components/charts";
import {
  Brain,
  Plus,
  Search,
  Trash2,
  Calendar,
  AlertCircle,
  Activity,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Tag,
  X,
  Check,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import RetentionRing from "@/components/memory/RetentionRing";
import RevisionSchedule, { RevisionItem } from "@/components/memory/RevisionSchedule";
import TopicHeatmap, { HeatmapTopic } from "@/components/memory/TopicHeatmap";
import TopicCard from "@/components/memory/TopicCard";

interface LearnerTopic {
  name: string;
  subject: string;
  mastery: number;
  retention: number;
  last_reviewed_days: number;
  status: string;
  interval?: number;
}

interface LearnerOverview {
  user_id: string;
  has_data?: boolean;
  learning_progress: {
    subjects_count: number;
    subjects: string[];
    topics_studied: number;
    completed_sessions: number;
    revision_due_count: number;
    weak_topics_count: number;
    weak_topics: string[];
  };
  exam_readiness: {
    has_data?: boolean;
    score_pct: number;
    confidence_band: string;
    disclaimer: string;
    recommendation: string;
  };
  todays_revision: {
    due_today: string[];
    overdue: string[];
    recommended_focus: string | null;
  };
  recent_study: Array<{
    type: string;
    topic: string;
    timestamp: string;
  }>;
  topics_breakdown?: LearnerTopic[];
}

type MemoryItem = {
  id: string;
  topic: string;
  content: string;
  tags: string[];
  createdAt: string;
};

export default function MemoryPage() {
  const { user } = useAuth();
  const [learnerOverview, setLearnerOverview] = useState<LearnerOverview | null>(null);
  const [items, setItems] = useState<MemoryItem[]>([]);
  const [topic, setTopic] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const targetId = user?.id || "";
    setLearnerOverview(null);
    setItems([]);
    setLoading(true);
    Promise.all([
      api.get<LearnerOverview>(`/api/memory/overview?user_id=${targetId}`).catch(() => null),
      api.get<{ memories?: MemoryItem[] }>(`/api/memory/list?user_id=${targetId}`).catch(() => null),
    ]).then(([overviewRes, listRes]) => {
      if (overviewRes) setLearnerOverview(overviewRes);
      if (listRes?.memories) setItems(listRes.memories);
      setLoading(false);
    });
  }, [user?.id]);

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || !content.trim()) return;
    setLoading(true);
    setError(null);

    const payload = {
      user_id: user?.id,
      topic: topic.trim(),
      content: content.trim(),
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
    };

    try {
      const data = await api.post<{ id?: string }>("/api/memory/add", payload);
      const newItem: MemoryItem = {
        id: data.id ?? crypto.randomUUID(),
        topic: payload.topic,
        content: payload.content,
        tags: payload.tags,
        createdAt: new Date().toISOString(),
      };
      setItems((prev) => [newItem, ...prev]);
      setTopic("");
      setContent("");
      setTags("");
      setShowForm(false);
    } catch (err) {
      setError("Failed to save memory item. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const deleteItem = async (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    api.delete(`/api/memory/${id}`).catch(() => {});
  };

  const topicsBreakdown = learnerOverview?.topics_breakdown || [];
  const progress = learnerOverview?.learning_progress;

  // Average retention calculation
  const avgRetention =
    topicsBreakdown.length > 0
      ? Math.round(
          topicsBreakdown.reduce((acc, t) => acc + (t.retention ?? 70), 0) /
            topicsBreakdown.length
        )
      : null;

  // Real schedule items derived from cognitive twin
  const realSchedule: RevisionItem[] = [];
  if (learnerOverview?.todays_revision?.overdue) {
    learnerOverview.todays_revision.overdue.forEach((t) => {
      const details = topicsBreakdown.find((x) => x.name === t);
      realSchedule.push({
        topic: t,
        dueDate: "Overdue",
        intervalDays: details?.interval ?? 1,
        retention: details?.retention ?? 0,
      });
    });
  }
  if (learnerOverview?.todays_revision?.due_today) {
    learnerOverview.todays_revision.due_today.forEach((t) => {
      const details = topicsBreakdown.find((x) => x.name === t);
      realSchedule.push({
        topic: t,
        dueDate: "Today (Due)",
        intervalDays: details?.interval ?? 1,
        retention: details?.retention ?? 0,
      });
    });
  }

  // Real heatmap data derived from topics
  const realHeatmap: HeatmapTopic[] = topicsBreakdown.map((t) => ({
    name: t.name,
    score: t.mastery ?? 0,
  }));

  // Subject-wise completion for chart
  const subjectChartData =
    progress?.subjects && progress.subjects.length > 0
      ? progress.subjects.map((subj) => {
          const matching = topicsBreakdown.filter((t) => t.subject === subj);
          const completed = matching.filter((t) => t.mastery >= 70).length;
          return {
            subject: subj,
            completedTopics: completed,
            totalTopics: matching.length,
          };
        })
      : [];

  // Retention curve derived from tracked topics' average mastery & retention
  const retentionChartData =
    topicsBreakdown.length > 0
      ? (() => {
          const avgCurrent = avgRetention ?? 70;
          const avgMastery = Math.round(
            topicsBreakdown.reduce((acc, t) => acc + (t.mastery ?? avgCurrent), 0) /
              topicsBreakdown.length
          );
          const start = Math.max(avgCurrent, avgMastery, 70);
          return [
            { day: "Day 1", observed: Math.min(100, start), projected: 100 },
            { day: "Day 2", observed: Math.max(0, Math.round(start - (start - avgCurrent) * 0.2)), projected: 75 },
            { day: "Day 3", observed: Math.max(0, Math.round(start - (start - avgCurrent) * 0.45)), projected: 58 },
            { day: "Day 5", observed: Math.max(0, Math.round(start - (start - avgCurrent) * 0.7)), projected: 45 },
            { day: "Day 7", observed: Math.max(0, Math.round(start - (start - avgCurrent) * 0.85)), projected: 36 },
            { day: "Day 14", observed: Math.max(0, avgCurrent), projected: 28 },
          ];
        })()
      : undefined;

  const filteredMemories = items.filter(
    (i) =>
      i.topic.toLowerCase().includes(search.toLowerCase()) ||
      i.content.toLowerCase().includes(search.toLowerCase()) ||
      i.tags.some((t) => t.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#2fb27a] animate-pulse border border-[#1d1b2e]" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#1d1b2e] font-mono">
              Adaptive Cognitive Twin
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-display font-bold text-[#1d1b2e] tracking-tight">
            Learning Twin &amp; Memory Bank
          </h1>
          <p className="text-[#5b5670] text-sm leading-relaxed mt-0.5 font-medium">
            Ebbinghaus forgetting curve tracking, SM-2 spaced repetition schedules, and personal concept storage.
          </p>
        </div>

        <Button
          onClick={() => setShowForm((prev) => !prev)}
          id="memory-add-note-btn"
          variant={showForm ? "secondary" : "brand"}
          size="sm"
          icon={showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
        >
          {showForm ? "Cancel" : "Add Memory Item"}
        </Button>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-[#fee2e2] border-2 border-[#dc2626] text-xs text-[#dc2626] font-bold flex items-center gap-2 shadow-[0_3px_0_#dc2626]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Top Cognitive Stats Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-6 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[11px] text-[#5b5670] uppercase tracking-wider font-mono font-bold">Average Retention</span>
            <p className="text-2xl font-display font-bold text-[#1d1b2e]">{avgRetention !== null ? `${avgRetention}%` : "No Data"}</p>
            <p className="text-[11px] text-[#5b5670] font-medium">{avgRetention !== null ? "Across tracked concepts" : "Record learning to see retention"}</p>
          </div>
          <RetentionRing retention={avgRetention ?? 0} size={64} label="" />
        </div>

        <div className="p-6 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] space-y-1">
          <span className="text-[11px] text-[#5b5670] uppercase tracking-wider font-mono font-bold">Topics Studied</span>
          <p className="text-2xl font-display font-bold text-[#1d1b2e]">{progress?.topics_studied ?? 0}</p>
          <p className="text-[11px] text-[#5b5670] font-medium">{progress?.subjects_count ?? 0} active subjects</p>
        </div>

        <div className="p-6 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] space-y-1">
          <span className="text-[11px] text-[#5b5670] uppercase tracking-wider font-mono font-bold">Revisions Due</span>
          <p className="text-2xl font-display font-bold text-[#1d1b2e]">{realSchedule.length}</p>
          <p className="text-[11px] text-[#5b5670] font-medium">SM-2 scheduled today</p>
        </div>

        <div className="p-6 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] space-y-1">
          <span className="text-[11px] text-[#5b5670] uppercase tracking-wider font-mono font-bold">Weak Areas</span>
          <p
            className={`text-2xl font-display font-bold ${
              progress?.weak_topics_count ? "text-[#dc2626]" : "text-[#2fb27a]"
            }`}
          >
            {progress?.weak_topics_count ?? 0}
          </p>
          <p className="text-[11px] text-[#5b5670] font-medium">Requires reinforcement</p>
        </div>
      </div>

      {/* Advanced Recharts Visualizations: Retention Analytics & Subject Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RetentionAnalyticsChart data={retentionChartData} loading={loading} />
        <SubjectProgressChart data={subjectChartData} />
      </div>

      {/* Spaced Revision Schedule & Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RevisionSchedule schedule={realSchedule} />
        <TopicHeatmap topics={realHeatmap} />
      </div>

      {/* Tracked Topics Cards */}
      {topicsBreakdown.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-display font-bold text-[#1d1b2e]">Tracked Topic Mastery Breakdown</h3>
            <span className="text-xs text-[#5b5670] font-mono font-bold">{topicsBreakdown.length} Topics</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {topicsBreakdown.map((t) => (
              <TopicCard
                key={t.name}
                title={t.name}
                category={t.subject}
                mastery={t.mastery}
                retention={t.retention}
                tags={[t.status]}
              />
            ))}
          </div>
        </div>
      )}

      {/* Concept Notes Section */}
      <div className="p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-bold text-[#1d1b2e]">Personal Knowledge Bank</h2>
            <p className="text-[#5b5670] text-xs mt-0.5 font-medium">Saved definitions, formulas, and custom mnemonic notes</p>
          </div>

          {/* Search bar */}
          <div className="relative w-full sm:w-64">
            <Input
              type="text"
              size="sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter notes..."
              leftIcon={<Search className="w-3.5 h-3.5 text-[#5b5670]" />}
            />
          </div>
        </div>

        {/* Add Note Form - Animated */}
        <AnimatePresence>
          {showForm && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={addMemory}
              className="p-6 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] space-y-4 overflow-hidden shadow-[0_4px_0_#1d1b2e]"
            >
              <h4 className="text-base font-display font-bold text-[#1d1b2e]">Add New Concept Note</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="mb-1 block font-bold text-[#1d1b2e]">Topic Name</Label>
                  <Input
                    required
                    size="sm"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. Bankers Algorithm"
                  />
                </div>
                <div>
                  <Label className="mb-1 block font-bold text-[#1d1b2e]">Tags (comma separated)</Label>
                  <Input
                    size="sm"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="e.g. OS, Deadlock, Resource"
                  />
                </div>
              </div>
              <div>
                <Label className="mb-1 block font-bold text-[#1d1b2e]">Concept Content / Formula / Notes</Label>
                <Textarea
                  required
                  rows={3}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Explain the concept key steps, formulas, or mnemonics..."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="ghost" size="sm" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="brand" size="sm" loading={loading}>
                  Save to Knowledge Bank
                </Button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Notes Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredMemories.length > 0 ? (
            filteredMemories.map((item) => (
              <div
                key={item.id}
                className="p-5 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] hover:shadow-[0_4px_0_#1d1b2e] hover:translate-y-[-2px] transition-all space-y-3 flex flex-col justify-between shadow-[0_2px_0_#1d1b2e]"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-display font-bold text-[#1d1b2e]">{item.topic}</h4>
                    <IconButton
                      variant="ghost"
                      size="sm"
                      icon={<Trash2 className="w-3.5 h-3.5 text-[#5b5670] hover:text-[#dc2626]" />}
                      onClick={() => deleteItem(item.id)}
                      aria-label="Delete note"
                    />
                  </div>
                  <p className="text-xs text-[#3c3852] leading-relaxed whitespace-pre-line font-medium">
                    {item.content}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t-2 border-[#1d1b2e]/10">
                  {item.tags.map((t, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-mono bg-[#fff1c2] text-[#1d1b2e] border border-[#1d1b2e] font-bold"
                    >
                      #{t}
                    </span>
                  ))}
                  <span className="ml-auto text-[10px] text-[#5b5670] font-mono font-bold">
                    {new Date(item.createdAt || (item as any).created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))
          ) : (
            <div className="col-span-2 p-8 text-center text-[#5b5670] text-xs space-y-2 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e]">
              <Brain className="w-8 h-8 text-[#5b5670] mx-auto" />
              <p className="font-display font-bold text-sm text-[#1d1b2e]">No concept notes stored yet</p>
              <p className="font-medium">Add personal summaries or formulas to reinforce with your Learning Twin.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
