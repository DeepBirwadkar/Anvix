"use client";
import { Button, IconButton, ButtonGroup, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { X, Trash2, AlertTriangle, Theater, Check, Play, Plus, RefreshCw } from "lucide-react";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "@/lib/api";

type Scenario = {
  id: string;
  title: string;
  description: string;
  difficulty: "Easy" | "Medium" | "Hard";
  status: "pending" | "running" | "done";
  result?: string;
  createdAt: Date;
};

const DIFFICULTY_COLORS = {
  Easy: "text-[#2fb27a] bg-[#2fb27a]/20 border-2 border-[#2fb27a] font-bold",
  Medium: "text-[#1d1b2e] bg-[#ffc53d] border-2 border-[#1d1b2e] font-bold",
  Hard: "text-[#dc2626] bg-[#fee2e2] border-2 border-[#dc2626] font-bold",
};

export default function ScenarioPage() {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [difficulty, setDifficulty] = useState<"Easy" | "Medium" | "Hard">("Medium");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [studentResponses, setStudentResponses] = useState<Record<string, string>>({});

  useEffect(() => {
    let mounted = true;
    const fetchScenarios = async () => {
      try {
        const data = await api.get<{
          scenarios: Array<{
            id: string;
            title: string;
            description?: string;
            difficulty?: "Easy" | "Medium" | "Hard";
            status?: string;
            result?: string;
            created_at?: string;
          }>;
        }>("/api/scenario/list");
        if (mounted && data.scenarios) {
          setScenarios(
            data.scenarios.map((s) => ({
              id: s.id,
              title: s.title,
              description: s.description || "",
              difficulty: (s.difficulty as "Easy" | "Medium" | "Hard") || "Medium",
              status: (s.status as "pending" | "running" | "done") || (s.result ? "done" : "pending"),
              result: s.result,
              createdAt: s.created_at ? new Date(s.created_at) : new Date(),
            }))
          );
        }
      } catch (e) {
        console.warn("Could not fetch scenarios from backend", e);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchScenarios();
    return () => {
      mounted = false;
    };
  }, []);

  const addScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError(null);

    const payload = { title: title.trim(), description: description.trim(), difficulty };

    try {
      const data = await api.post<{ id?: string }>("/api/scenario/create", payload);
      setScenarios((prev) => [
        { id: data.id ?? crypto.randomUUID(), ...payload, status: "pending", createdAt: new Date() },
        ...prev,
      ]);
    } catch {
      setScenarios((prev) => [
        { id: crypto.randomUUID(), ...payload, status: "pending", createdAt: new Date() },
        ...prev,
      ]);
      setError("Saved locally (backend unavailable).");
    } finally {
      setSaving(false);
      setTitle("");
      setDescription("");
      setDifficulty("Medium");
      setShowForm(false);
    }
  };

  const runScenario = async (id: string) => {
    setScenarios((prev) => prev.map((s) => (s.id === id ? { ...s, status: "running" } : s)));
    const responseText = studentResponses[id]?.trim() || "";
    try {
      const data = await api.post<{ result?: string; evaluation?: string }>(`/api/scenario/${id}/run`, {
        student_response: responseText,
      });
      const finalResult = data.result || data.evaluation || "Scenario simulation completed.";
      setScenarios((prev) =>
        prev.map((s) => (s.id === id ? { ...s, status: "done", result: finalResult } : s))
      );
    } catch {
      setScenarios((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, status: "done", result: "Backend simulation evaluation unavailable." } : s
        )
      );
    }
  };

  const deleteScenario = (id: string) => {
    setScenarios((prev) => prev.filter((s) => s.id !== id));
    api.delete(`/api/scenario/${id}`).catch(() => {});
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1d1b2e]">Simulation Scenarios</h1>
          <p className="text-[#5b5670] text-xs sm:text-sm mt-0.5 font-medium">Create and run AI-driven training simulations</p>
        </div>
        <Button
          id="scenario-add-btn"
          variant={showForm ? "secondary" : "brand"}
          size="sm"
          onClick={() => setShowForm((v) => !v)}
          icon={showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
        >
          {showForm ? "Cancel" : "New Scenario"}
        </Button>
      </div>

      <AnimatePresence>
        {showForm && (
          <motion.form
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }}
            onSubmit={addScenario}
            className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 space-y-4 shadow-[0_6px_0_#1d1b2e]"
          >
            <h2 className="font-display font-bold text-base text-[#1d1b2e]">New Scenario</h2>
            <div>
              <label className="block text-xs text-[#5b5670] font-bold mb-1.5">Title *</label>
              <input
                id="scenario-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Clinical diagnosis roleplay / Power Grid Failure"
                className="w-full px-4 py-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-[#1d1b2e] placeholder:text-[#5b5670] text-sm focus:outline-none shadow-[0_2px_0_#1d1b2e] font-medium"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5b5670] font-bold mb-1.5">Description</label>
              <textarea
                id="scenario-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the scenario context…"
                rows={3}
                className="w-full px-4 py-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-[#1d1b2e] placeholder:text-[#5b5670] text-sm focus:outline-none shadow-[0_2px_0_#1d1b2e] font-medium resize-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5b5670] mb-1.5 font-bold">Difficulty</label>
              <div className="flex gap-2">
                {(["Easy", "Medium", "Hard"] as const).map((d) => (
                  <Button
                    key={d}
                    type="button"
                    variant={difficulty === d ? "brand" : "secondary"}
                    size="sm"
                    onClick={() => setDifficulty(d)}
                  >
                    {d}
                  </Button>
                ))}
              </div>
            </div>
            <Button
              id="scenario-save-btn"
              type="submit"
              variant="brand"
              size="sm"
              disabled={saving}
              loading={saving}
              icon={<Check className="w-3.5 h-3.5" />}
            >
              Create Scenario
            </Button>
          </motion.form>
        )}
      </AnimatePresence>

      {error && (
        <div className="px-4 py-3 rounded-2xl bg-[#fee2e2] border-2 border-[#dc2626] text-[#dc2626] text-xs font-bold flex items-center gap-2 shadow-[0_3px_0_#dc2626]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 gap-3 text-[#5b5670]">
          <RefreshCw className="w-6 h-6 animate-spin text-[#1d1b2e]" />
          <span className="text-sm font-bold">Loading scenarios…</span>
        </div>
      ) : scenarios.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center gap-3 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e]">
          <div className="w-14 h-14 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] flex items-center justify-center text-[#1d1b2e] shadow-[0_3px_0_#1d1b2e]">
            <Theater className="w-7 h-7" />
          </div>
          <p className="font-display font-bold text-lg text-[#1d1b2e]">No scenarios yet</p>
          <p className="text-[#5b5670] text-sm font-medium">Create your first scenario to start practising.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <AnimatePresence>
            {scenarios.map((s) => (
              <motion.div
                key={s.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
                className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 shadow-[0_6px_0_#1d1b2e] hover:shadow-[0_8px_0_#1d1b2e] transition-all group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display font-bold text-base text-[#1d1b2e]">{s.title}</h3>
                      <span className={`px-2.5 py-0.5 rounded-lg text-[10px] ${DIFFICULTY_COLORS[s.difficulty]}`}>
                        {s.difficulty}
                      </span>
                      {s.status === "running" && (
                        <span className="flex items-center gap-1 text-[11px] font-bold text-[#1d1b2e]">
                          <span className="w-2 h-2 rounded-full bg-[#ffc53d] animate-pulse border border-[#1d1b2e]" />
                          Running…
                        </span>
                      )}
                      {s.status === "done" && (
                        <span className="text-[11px] font-bold text-[#2fb27a] flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          Done
                        </span>
                      )}
                    </div>
                    {s.description && <p className="text-[#5b5670] text-xs mt-1 font-medium">{s.description}</p>}
                    
                    {s.status === "pending" && (
                      <div className="mt-3">
                        <input
                          type="text"
                          placeholder="Your decision or action (e.g., Isolate power circuit, inspect sensor log)..."
                          value={studentResponses[s.id] || ""}
                          onChange={(e) =>
                            setStudentResponses((prev) => ({ ...prev, [s.id]: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] text-[#1d1b2e] placeholder:text-[#5b5670] text-xs font-medium focus:outline-none shadow-[0_2px_0_#1d1b2e]"
                        />
                      </div>
                    )}

                    {s.result && (
                      <div className="mt-3 px-4 py-3 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-[#1d1b2e] text-xs leading-relaxed font-medium">
                        {s.result}
                      </div>
                    )}
                    <p className="text-[#5b5670] text-[10px] font-mono font-bold mt-2">{s.createdAt.toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {s.status === "pending" && (
                      <Button
                        variant="brand"
                        size="sm"
                        onClick={() => runScenario(s.id)}
                        icon={<Play className="w-3.5 h-3.5" />}
                      >
                        Start
                      </Button>
                    )}
                    <IconButton
                      variant="ghost"
                      size="sm"
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() => deleteScenario(s.id)}
                      aria-label="Delete scenario"
                      className="text-[#5b5670] hover:text-[#dc2626]"
                    />
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
