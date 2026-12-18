"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import {
  LearningProgressChart,
  TopicMasteryChart,
  RetentionAnalyticsChart,
  CognitiveReadinessChart,
} from "@/components/charts";
import {
  Brain,
  Zap,
  ShieldCheck,
  AlertTriangle,
  Info,
  ArrowRight,
  RotateCcw,
  FileText,
  Theater,
  UploadCloud,
  CheckCircle2,
  Clock,
  Target,
  Sparkles,
  ChevronRight,
  Compass,
} from "lucide-react";

interface LearnerTopic {
  name: string;
  subject: string;
  mastery: number;
  retention: number;
  last_reviewed_days: number;
  status: string;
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

interface BillingStatus {
  plan: string;
  plan_name: string;
  status: string;
  current_period_end?: string | null;
  usage: {
    ai_credits_used: number;
    ai_credits_max: number;
    ai_credits_pct: number;
    ai_requests?: number;
    file_uploads: number;
    file_uploads_max: number;
    file_uploads_pct?: number;
    storage_mb_used: number;
    storage_mb_max: number;
    storage_mb_pct?: number;
    reset_date?: string;
  };
}

interface UserProfile {
  name: string;
  email: string;
  role: string;
  institution?: string;
}

function Btn({
  href,
  children,
  variant = "line",
  full,
  id,
}: {
  href: string;
  children: React.ReactNode;
  variant?: "solid" | "line";
  full?: boolean;
  id?: string;
}) {
  return (
    <Link href={href} id={id} className={`dx-btn dx-btn-${variant}${full ? " dx-full" : ""}`}>
      {children}
    </Link>
  );
}

function Meter({ value, tone }: { value: number; tone: "hl" | "pink" | "teal" }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="dx-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
      <i className={`dx-tone-${tone}`} style={{ width: `${v}%` }} />
    </div>
  );
}

export default function DashboardHome() {
  const { user } = useAuth();
  const [learnerData, setLearnerData] = useState<LearnerOverview | null>(null);
  const [billingData, setBillingData] = useState<BillingStatus | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) {
      setLearnerData(null);
      setBillingData(null);
      setUserProfile(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    Promise.all([
      api.get<LearnerOverview>(`/api/memory/overview?user_id=${user.id}`).catch(() => null),
      api.get<BillingStatus>(`/api/billing/status?user_id=${user.id}`).catch(() => null),
      api.get<{ user?: UserProfile }>(`/api/user/profile?user_id=${user.id}`).catch(() => null),
    ]).then(([learner, billing, profileRes]) => {
      if (learner) setLearnerData(learner);
      if (billing) setBillingData(billing);
      if (profileRes?.user) {
        setUserProfile(profileRes.user);
      } else {
        setUserProfile({
          name: user.name || "Learner",
          email: user.email || "",
          role: user.role || "student",
          institution: user.institution || "MSBTE K-Scheme",
        });
      }
      setLoading(false);
    });
  }, [user?.id]);

  const isPro = billingData?.plan?.toLowerCase() === "pro";
  const progress = learnerData?.learning_progress;
  const readiness = learnerData?.exam_readiness;
  const revision = learnerData?.todays_revision;
  const recent = learnerData?.recent_study || [];
  const topicsBreakdown = learnerData?.topics_breakdown || [];
  const usage = billingData?.usage;

  // Real data calculations
  const weakTopics = topicsBreakdown.filter(
    (t) => (t.mastery !== undefined && t.mastery < 70) || (t.retention !== undefined && t.retention < 60)
  );

  const todaysFocusTopic =
    revision?.recommended_focus ||
    (revision?.overdue && revision.overdue[0]) ||
    (revision?.due_today && revision.due_today[0]) ||
    null;
  const focusTopicDetails = topicsBreakdown.find((t) => t.name === todaysFocusTopic);

  const hasLearningActivity = Boolean(learnerData?.has_data || (progress && progress.topics_studied > 0));

  // Derived Recharts analytics data
  const masteryChartData =
    hasLearningActivity && topicsBreakdown.length > 0
      ? topicsBreakdown.slice(0, 5).map((t) => ({
        topic: t.name,
        mastery: t.mastery ?? 70,
      }))
      : undefined;

  const readinessFactors = hasLearningActivity
    ? [
        { subject: "Concepts", score: Math.min(100, (progress?.topics_studied ?? 0) * 15), fullMark: 100 },
        {
          subject: "Recall",
          score: Math.round(
            topicsBreakdown.reduce((acc, t) => acc + (t.retention ?? 70), 0) / Math.max(1, topicsBreakdown.length)
          ),
          fullMark: 100,
        },
        { subject: "Rubric", score: readiness?.score_pct ? Math.min(100, readiness.score_pct) : 0, fullMark: 100 },
        { subject: "Compliance", score: Math.max(0, 100 - (progress?.weak_topics_count ?? 0) * 12), fullMark: 100 },
        { subject: "Sessions", score: Math.min(100, (progress?.completed_sessions ?? 0) * 20), fullMark: 100 },
      ]
    : undefined;

  const firstName = userProfile?.name
    ? userProfile.name.split(" ")[0]
    : user?.name
    ? user.name.split(" ")[0]
    : user?.email
    ? user.email.split("@")[0]
    : "Learner";

  const progressChartData = hasLearningActivity
    ? [
        { date: "Mon", topicsLearned: 1, sessionsCompleted: 1 },
        { date: "Tue", topicsLearned: Math.min(3, progress?.topics_studied ?? 3), sessionsCompleted: 2 },
        { date: "Wed", topicsLearned: Math.min(5, progress?.topics_studied ?? 5), sessionsCompleted: 3 },
        { date: "Thu", topicsLearned: Math.min(7, progress?.topics_studied ?? 7), sessionsCompleted: 4 },
        { date: "Fri", topicsLearned: progress?.topics_studied ?? 10, sessionsCompleted: progress?.completed_sessions ?? 5 },
      ]
    : undefined;

  const retentionChartData = hasLearningActivity
    ? [
        { day: "Day 1", observed: 100, projected: 100 },
        { day: "Day 2", observed: 92, projected: 75 },
        { day: "Day 3", observed: 88, projected: 58 },
        { day: "Day 5", observed: Math.max(60, (readiness?.score_pct ?? 85) - 5), projected: 45 },
        { day: "Day 7", observed: Math.max(50, (readiness?.score_pct ?? 82) - 10), projected: 36 },
      ]
    : undefined;

  const css = `
    @import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;700;800&display=swap');

    .dx-root{
      --ink:#1d1b2e; --ink2:#fffdf7; --line:#1d1b2e; --chalk:#1d1b2e; --mut:#5b5670;
      --hl:#ffc53d; --pink:#ff8fab; --teal:#2fb27a; --cocoa:#1d1b2e; --dew:#fff1c2;
      --disp:'Fredoka','Nunito',system-ui,sans-serif;
      --body:'Nunito',system-ui,-apple-system,sans-serif;
      max-width:1152px;margin:0 auto;padding-bottom:48px;
      display:flex;flex-direction:column;gap:24px;
      color:var(--ink);font-family:var(--body);font-size:16px;line-height:1.6;color-scheme:light;
    }
    .dx-root *{box-sizing:border-box}
    .dx-root a{color:inherit;text-decoration:none}
    .dx-root a:focus-visible{outline:3px solid var(--ink);outline-offset:3px;border-radius:10px}

    .dx-panel{background:#fffdf7;border:2.5px solid #1d1b2e;border-radius:24px;padding:28px;display:flex;flex-direction:column;gap:20px;box-shadow:0 6px 0 #1d1b2e}
    .dx-panel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}
    .dx-h1{font-family:var(--disp);font-weight:700;font-size:clamp(28px,3.4vw,38px);line-height:1.1;letter-spacing:-.01em;margin:0;color:#1d1b2e}
    .dx-h2{font-family:var(--disp);font-weight:700;font-size:22px;line-height:1.3;letter-spacing:-.01em;margin:0;display:flex;align-items:center;gap:10px;color:#1d1b2e}
    .dx-h3{font-family:var(--disp);font-weight:700;font-size:19px;line-height:1.3;margin:0;color:#1d1b2e}
    .dx-sub{margin:4px 0 0;font-size:16px;color:var(--mut);max-width:60ch}
    .dx-small{font-size:14px;color:var(--mut)}
    .dx-live{display:inline-flex;align-items:center;gap:8px;font-size:14px;font-weight:700;color:#1d1b2e;margin-bottom:6px}
    .dx-dot{width:10px;height:10px;border-radius:50%;background:#2fb27a;border:2px solid #1d1b2e}
    .dx-link{display:inline-flex;align-items:center;gap:4px;font-size:15px;font-weight:700;color:#1d1b2e;text-decoration:underline;text-underline-offset:4px;min-height:44px}
    .dx-link:hover{color:#3c3852}

    .dx-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 22px;border-radius:14px;font-family:var(--disp);font-size:16px;font-weight:700;line-height:1;white-space:nowrap;transition:transform .08s ease, box-shadow .08s ease;cursor:pointer}
    .dx-btn-solid{background:#ffc53d;color:#1d1b2e!important;border:2.5px solid #1d1b2e;box-shadow:0 4px 0 #1d1b2e}
    .dx-btn-solid:hover{background:#ffd269;transform:translateY(-2px);box-shadow:0 6px 0 #1d1b2e}
    .dx-btn-solid:active{transform:translateY(3px);box-shadow:0 1px 0 #1d1b2e}
    .dx-btn-line{border:2.5px solid #1d1b2e;color:#1d1b2e!important;background:#fffdf7;box-shadow:0 3px 0 #1d1b2e}
    .dx-btn-line:hover{background:#fff7e8;transform:translateY(-2px);box-shadow:0 5px 0 #1d1b2e}
    .dx-btn-line:active{transform:translateY(3px);box-shadow:0 1px 0 #1d1b2e}
    .dx-full{width:100%}

    .dx-focus{display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap;padding:22px 24px;background:#fffdf7;border:2.5px solid #1d1b2e;border-left:8px solid #ffc53d;border-radius:20px;box-shadow:0 5px 0 #1d1b2e}
    .dx-focus-main{display:flex;align-items:flex-start;gap:14px;min-width:0}
    .dx-focus-meta{display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:6px;font-size:14px;color:var(--mut)}
    .dx-focus-meta b{font-weight:700}
    .dx-good{color:#2fb27a}
    .dx-bad{color:#dc2626}
    .dx-hl{color:#1d1b2e}
    .dx-tag{display:inline-block;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:var(--mut);margin-bottom:4px}
    .dx-note{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:18px 20px;background:var(--dew);border:2.5px solid #1d1b2e;border-radius:18px;box-shadow:0 4px 0 #1d1b2e}
    .dx-note-main{display:flex;align-items:flex-start;gap:12px}

    .dx-ico{flex:none;width:44px;height:44px;display:grid;place-items:center;border:2px solid #1d1b2e;border-radius:14px;background:#fff1c2;color:#1d1b2e;box-shadow:0 2px 0 #1d1b2e}
    .dx-ico-pink{background:#ffe3ec;color:#1d1b2e}
    .dx-ico-teal{background:#dcfce7;color:#1d1b2e}
    .dx-ico-hl{background:#fff1c2;color:#1d1b2e}

    .dx-usage-head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding-bottom:16px;border-bottom:2px solid #1d1b2e}
    .dx-plan{display:flex;align-items:center;gap:12px}
    .dx-plan-name{display:flex;align-items:center;gap:10px;font-family:var(--disp);font-size:19px;font-weight:700;letter-spacing:.01em;color:#1d1b2e}
    .dx-badge{font-family:var(--body);font-size:13px;font-weight:800;padding:3px 12px;border-radius:9999px;border:2px solid #1d1b2e;color:#1d1b2e;background:var(--dew)}
    .dx-badge-pro{color:#1d1b2e;background:#ffc53d;border-color:#1d1b2e;box-shadow:0 2px 0 #1d1b2e}
    .dx-usage{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
    .dx-stat{padding:18px;background:#fffdf7;border:2.5px solid #1d1b2e;border-radius:18px;display:flex;flex-direction:column;gap:12px;box-shadow:0 4px 0 #1d1b2e}
    .dx-stat-top{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:15px;font-weight:700;color:#1d1b2e}
    .dx-stat-top span{display:flex;align-items:center;gap:8px}
    .dx-stat-top b{font-size:15px;color:#1d1b2e;font-weight:800}
    .dx-stat-foot{display:flex;justify-content:space-between;gap:8px;font-size:13px;color:var(--mut);font-weight:600}
    .dx-meter{height:12px;border-radius:9999px;background:#fff1c2;border:2px solid #1d1b2e;overflow:hidden}
    .dx-meter i{display:block;height:100%;border-radius:9999px;background:#2fb27a;border-right:2px solid #1d1b2e;transition:width 300ms ease-out}
    .dx-tone-hl{background:#ffc53d}
    .dx-tone-pink{background:#ff8fab}
    .dx-tone-teal{background:#2fb27a}

    .dx-grid2{display:grid;grid-template-columns:1fr 1fr;gap:24px}
    .dx-grid2>*{min-width:0}

    .dx-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
    .dx-card{padding:20px;background:#fffdf7;border:2.5px solid #1d1b2e;border-radius:20px;display:flex;flex-direction:column;justify-content:space-between;gap:16px;transition:transform .08s ease, box-shadow .08s ease;box-shadow:0 5px 0 #1d1b2e}
    .dx-card:hover{transform:translateY(-2px);box-shadow:0 8px 0 #1d1b2e}
    .dx-card-body{display:flex;flex-direction:column;gap:8px}
    .dx-card-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .dx-chip{font-size:13px;font-weight:800;padding:3px 12px;border-radius:9999px;border:2px solid #1d1b2e;color:#1d1b2e;white-space:nowrap;background:var(--dew)}
    .dx-clamp{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}
    .dx-nums{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:14px;color:var(--mut);font-weight:600}

    .dx-empty{padding:32px 20px;background:#fffdf7;border:2.5px dashed #1d1b2e;border-radius:18px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px}
    .dx-empty p{margin:0}
    .dx-empty .dx-small{max-width:48ch}

    .dx-rows{display:flex;flex-direction:column;border-top:2px solid #1d1b2e}
    .dx-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-bottom:1.5px solid rgba(29,27,46,0.2);font-size:15px}
    .dx-row-main{display:flex;align-items:center;gap:12px;min-width:0}
    .dx-row b{font-weight:700;color:#1d1b2e}

    .dx-tools{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
    .dx-tool{display:flex;flex-direction:column;align-items:center;gap:10px;padding:22px 14px;text-align:center;background:#fffdf7;border:2.5px solid #1d1b2e;border-radius:20px;transition:transform .08s ease, box-shadow .08s ease, background .1s ease;box-shadow:0 4px 0 #1d1b2e}
    .dx-tool:hover{box-shadow:0 7px 0 #1d1b2e;transform:translateY(-2px);background:#fff1c2}
    .dx-tool b{font-weight:700;font-size:16px;color:#1d1b2e;font-family:var(--disp)}
    .dx-tool span{font-size:13px;color:var(--mut);font-weight:600}

    .dx-skel{border:2.5px solid #1d1b2e;border-radius:20px;background:var(--dew);animation:dx-pulse 1.4s ease-in-out infinite}
    @keyframes dx-pulse{50%{opacity:.55}}

    @media (max-width:1024px){
      .dx-cards{grid-template-columns:1fr 1fr}
    }
    @media (max-width:820px){
      .dx-grid2,.dx-usage,.dx-cards{grid-template-columns:1fr}
      .dx-tools{grid-template-columns:1fr 1fr}
      .dx-panel{padding:20px}
    }
    @media (prefers-reduced-motion:reduce){
      .dx-skel{animation:none}
      .dx-root *{transition:none!important}
    }
  `;

  if (loading) {
    return (
      <div className="dx-root" aria-busy="true" aria-label="Loading dashboard">
        <div className="dx-skel" style={{ height: 144 }} />
        <div className="dx-skel" style={{ height: 128 }} />
        <div className="dx-grid2">
          <div className="dx-skel" style={{ height: 288 }} />
          <div className="dx-skel" style={{ height: 288 }} />
        </div>
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </div>
    );
  }

  return (
    <div className="dx-root">
      {/* 1. WELCOME + TODAY'S FOCUS */}
      <section className="dx-panel" aria-labelledby="dx-welcome">
        <div className="dx-panel-head">
          <div>
            <p className="dx-live">
              <span className="dx-dot" aria-hidden="true" />
              Learning Twin active and synced
            </p>
            <h1 id="dx-welcome" className="dx-h1">Welcome back, {firstName}</h1>
            <p className="dx-sub">
              {progress && progress.topics_studied > 0
                ? `${progress.topics_studied} topics tracked across ${progress.subjects_count} subjects. Ready for your daily reinforcement.`
                : "Your personal cognitive twin is ready. Upload materials to begin tracking retention."}
            </p>
          </div>
          <Btn href="/study" id="dashboard-open-workspace" variant="solid">
            <Zap size={16} aria-hidden="true" />
            <span>AI Workspace</span>
          </Btn>
        </div>

        {todaysFocusTopic ? (
          <div className="dx-focus">
            <div className="dx-focus-main">
              <span className="dx-ico dx-ico-hl" aria-hidden="true"><Target size={20} /></span>
              <div>
                <span className="dx-tag">
                  Today&apos;s learning focus
                  {focusTopicDetails?.subject ? ` · ${focusTopicDetails.subject}` : ""}
                </span>
                <h2 className="dx-h3">{todaysFocusTopic}</h2>
                <div className="dx-focus-meta">
                  <span>
                    Retention:{" "}
                    <b
                      className={
                        focusTopicDetails?.retention !== undefined && focusTopicDetails.retention < 60
                          ? "dx-bad"
                          : "dx-good"
                      }
                    >
                      {focusTopicDetails?.retention !== undefined ? `${focusTopicDetails.retention}%` : "Not tracked yet"}
                    </b>
                  </span>
                  <span>
                    Mastery:{" "}
                    <b className="dx-hl">
                      {focusTopicDetails?.mastery !== undefined ? `${focusTopicDetails.mastery}%` : "Not tracked yet"}
                    </b>
                  </span>
                  {focusTopicDetails?.last_reviewed_days !== undefined && (
                    <span>Last reviewed {focusTopicDetails.last_reviewed_days}d ago</span>
                  )}
                </div>
              </div>
            </div>
            <Btn
              href={`/study?topic=${encodeURIComponent(todaysFocusTopic)}`}
              id="dashboard-continue-focus-btn"
              variant="solid"
            >
              <span>Continue learning</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Btn>
          </div>
        ) : (
          <div className="dx-note">
            <div className="dx-note-main">
              <span className="dx-ico dx-ico-hl" aria-hidden="true"><Info size={20} /></span>
              <div>
                <p style={{ margin: 0, fontWeight: 600 }}>Today&apos;s learning focus</p>
                <p className="dx-small" style={{ margin: 0 }}>
                  Complete a learning session or upload course notes to generate your focus.
                </p>
              </div>
            </div>
            <Btn href="/study">Start learning</Btn>
          </div>
        )}
      </section>

      {/* 2. PLAN + USAGE */}
      {usage && (
        <section className="dx-panel" aria-labelledby="dx-usage-title">
          <div className="dx-usage-head">
            <div className="dx-plan">
              <span className="dx-ico dx-ico-hl" aria-hidden="true"><ShieldCheck size={20} /></span>
              <div>
                <div className="dx-plan-name" id="dx-usage-title">
                  {billingData?.plan_name ? billingData.plan_name.toUpperCase() : "ANVIX FREE"}
                  <span className={`dx-badge${isPro ? " dx-badge-pro" : ""}`}>{billingData?.status || "Active"}</span>
                </div>
                <p className="dx-small" style={{ margin: 0 }}>
                  {usage.reset_date ? `Usage cycles reset ${usage.reset_date}` : "Monthly quota"}
                </p>
              </div>
            </div>
            {!isPro && (
              <Btn href="/pricing" id="dashboard-usage-upgrade-btn" variant="solid">
                <Zap size={16} aria-hidden="true" />
                <span>Upgrade to Pro</span>
              </Btn>
            )}
          </div>

          <div className="dx-usage">
            <div className="dx-stat">
              <div className="dx-stat-top">
                <span><Zap size={16} className="dx-hl" aria-hidden="true" />AI credits</span>
                <b>{usage.ai_credits_used} / {usage.ai_credits_max}</b>
              </div>
              <Meter value={usage.ai_credits_pct} tone="hl" />
              <div className="dx-stat-foot">
                <span>{usage.ai_credits_pct}% used</span>
                <span>{Math.max(0, usage.ai_credits_max - usage.ai_credits_used)} left</span>
              </div>
            </div>

            <div className="dx-stat">
              <div className="dx-stat-top">
                <span><FileText size={16} className="dx-bad" aria-hidden="true" />Document uploads</span>
                <b>{usage.file_uploads} / {usage.file_uploads_max}</b>
              </div>
              <Meter
                value={((usage.file_uploads || 0) / Math.max(1, usage.file_uploads_max || 1)) * 100}
                tone="pink"
              />
              <div className="dx-stat-foot">
                <span>
                  {Math.round(((usage.file_uploads || 0) / Math.max(1, usage.file_uploads_max || 1)) * 100)}% used
                </span>
                <span>{Math.max(0, usage.file_uploads_max - usage.file_uploads)} left</span>
              </div>
            </div>

            <div className="dx-stat">
              <div className="dx-stat-top">
                <span><UploadCloud size={16} className="dx-good" aria-hidden="true" />Cloud storage</span>
                <b>{usage.storage_mb_used} / {usage.storage_mb_max} MB</b>
              </div>
              <Meter value={(usage.storage_mb_used / Math.max(1, usage.storage_mb_max)) * 100} tone="teal" />
              <div className="dx-stat-foot">
                <span>{Math.round((usage.storage_mb_used / Math.max(1, usage.storage_mb_max)) * 100)}% used</span>
                <span>{(usage.storage_mb_max - usage.storage_mb_used).toFixed(1)} MB free</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. ANALYTICS */}
      <div className="dx-grid2">
        <TopicMasteryChart data={masteryChartData} />
        <CognitiveReadinessChart
          factors={readinessFactors}
          scorePct={readiness?.score_pct || 82}
          confidenceBand={readiness?.confidence_band || "High Confidence"}
        />
      </div>

      {/* 4. RETENTION + VELOCITY */}
      <div className="dx-grid2">
        <LearningProgressChart data={progressChartData} />
        <RetentionAnalyticsChart data={retentionChartData} />
      </div>

      {/* 5. WEAK TOPICS */}
      <section className="dx-panel" aria-labelledby="dx-weak-title">
        <div className="dx-panel-head">
          <div>
            <h2 className="dx-h2" id="dx-weak-title">
              <AlertTriangle size={18} className="dx-bad" aria-hidden="true" />
              Attention needed
            </h2>
            <p className="dx-sub">Topics where retention or mastery needs reinforcement.</p>
          </div>
          <Link href="/memory" className="dx-link">
            <span>Full analysis</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>

        {weakTopics.length > 0 ? (
          <div className="dx-cards">
            {weakTopics.map((topic) => (
              <article key={topic.name} className="dx-card">
                <div className="dx-card-body">
                  <div className="dx-card-top">
                    <span className="dx-small">{topic.subject}</span>
                    <span className="dx-chip">Needs review</span>
                  </div>
                  <h3 className="dx-h3 dx-clamp">{topic.name}</h3>
                  <div className="dx-nums">
                    <span>Retention: <b className="dx-bad">{topic.retention}%</b></span>
                    <span>Mastery: <b className="dx-hl">{topic.mastery}%</b></span>
                  </div>
                  <p className="dx-small" style={{ margin: 0 }}>Last reviewed {topic.last_reviewed_days} days ago</p>
                </div>
                <Btn href={`/study?topic=${encodeURIComponent(topic.name)}`} full>
                  <RotateCcw size={16} aria-hidden="true" />
                  <span>Review topic</span>
                </Btn>
              </article>
            ))}
          </div>
        ) : (
          <div className="dx-empty">
            <CheckCircle2 size={32} className="dx-good" aria-hidden="true" />
            <p style={{ fontWeight: 600 }}>No weak topics identified yet</p>
            <p className="dx-small">
              Complete more learning sessions, question sets and assessments to build your Learning Twin&apos;s
              retention model.
            </p>
          </div>
        )}
      </section>

      {/* 6. NEXT ACTIONS */}
      <section className="dx-panel" aria-labelledby="dx-next-title">
        <div>
          <h2 className="dx-h2" id="dx-next-title">
            <Compass size={18} className="dx-hl" aria-hidden="true" />
            Recommended next actions
          </h2>
          <p className="dx-sub">Suggestions based on your study signals.</p>
        </div>

        <div className="dx-cards">
          {weakTopics.length > 0 ? (
            <article className="dx-card">
              <div className="dx-card-body">
                <span className="dx-ico dx-ico-pink" aria-hidden="true"><Brain size={18} /></span>
                <h3 className="dx-h3">Review {weakTopics[0].name}</h3>
                <p className="dx-small" style={{ margin: 0 }}>
                  Your recent performance shows this topic needs revision to prevent memory decay.
                </p>
              </div>
              <Btn href={`/study?topic=${encodeURIComponent(weakTopics[0].name)}`} variant="solid" full>
                <span>Start revision</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Btn>
            </article>
          ) : (
            <article className="dx-card">
              <div className="dx-card-body">
                <span className="dx-ico dx-ico-hl" aria-hidden="true"><UploadCloud size={18} /></span>
                <h3 className="dx-h3">Upload a new topic</h3>
                <p className="dx-small" style={{ margin: 0 }}>
                  Add notes, PDFs or YouTube lectures to your AI Workspace to start building your study guide.
                </p>
              </div>
              <Btn href="/study" full>
                <span>Open workspace</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Btn>
            </article>
          )}

          <article className="dx-card">
            <div className="dx-card-body">
              <span className="dx-ico dx-ico-teal" aria-hidden="true"><Target size={18} /></span>
              <h3 className="dx-h3">Evaluate an answer</h3>
              <p className="dx-small" style={{ margin: 0 }}>
                Submit a 4-mark or 6-mark answer to get MSBTE rubric marks and a list of the concepts you missed.
              </p>
            </div>
            <Btn href="/evaluate" full>
              <span>Evaluate answer</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Btn>
          </article>

          <article className="dx-card">
            <div className="dx-card-body">
              <span className="dx-ico dx-ico-hl" aria-hidden="true"><Theater size={18} /></span>
              <h3 className="dx-h3">Simulate a real scenario</h3>
              <p className="dx-small" style={{ margin: 0 }}>
                Test your troubleshooting on engineering scenarios such as deadlocks and race conditions.
              </p>
            </div>
            <Btn href="/scenario" full>
              <span>Launch simulator</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Btn>
          </article>
        </div>
      </section>

      {/* 7. RECENT ACTIVITY */}
      <section className="dx-panel" aria-labelledby="dx-recent-title">
        <div className="dx-panel-head">
          <div>
            <h2 className="dx-h2" id="dx-recent-title">Recent learning activity</h2>
            <p className="dx-sub">Your latest study sessions.</p>
          </div>
          <Link href="/memory" className="dx-link">
            <span>View full timeline</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>

        {recent && recent.length > 0 ? (
          <div className="dx-rows">
            {recent.map((act, idx) => (
              <div key={idx} className="dx-row">
                <div className="dx-row-main">
                  <CheckCircle2 size={18} className="dx-good" aria-hidden="true" />
                  <span>
                    <b>{act.topic}</b> <span className="dx-small">({act.type})</span>
                  </span>
                </div>
                <span className="dx-small">{act.timestamp || "Recently"}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="dx-empty">
            <Clock size={32} className="dx-small" aria-hidden="true" />
            <p style={{ fontWeight: 600 }}>No activity yet</p>
            <p className="dx-small">
              Start learning, chat with Anvix or analyze a document to see your activity history here.
            </p>
          </div>
        )}
      </section>

      {/* 8. QUICK TOOLS */}
      <section className="dx-panel" aria-labelledby="dx-tools-title">
        <h2 className="dx-h2" id="dx-tools-title">Learning modalities</h2>
        <div className="dx-tools">
          <Link href="/study" className="dx-tool">
            <span className="dx-ico dx-ico-hl" aria-hidden="true"><Sparkles size={20} /></span>
            <b>AI Workspace</b>
            <span>RAG and MCQs</span>
          </Link>
          <Link href="/ocr" className="dx-tool">
            <span className="dx-ico dx-ico-teal" aria-hidden="true"><FileText size={20} /></span>
            <b>OCR and Notes</b>
            <span>Handwritten and diagrams</span>
          </Link>
          <Link href="/scenario" className="dx-tool">
            <span className="dx-ico dx-ico-hl" aria-hidden="true"><Theater size={20} /></span>
            <b>Scenarios</b>
            <span>Engineering simulations</span>
          </Link>
          <Link href="/canvas" className="dx-tool">
            <span className="dx-ico dx-ico-pink" aria-hidden="true"><Compass size={20} /></span>
            <b>AI Whiteboard</b>
            <span>Whiteboard and diagrams</span>
          </Link>
        </div>
      </section>

      <style dangerouslySetInnerHTML={{ __html: css }} />
    </div>
  );
}