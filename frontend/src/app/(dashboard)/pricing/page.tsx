"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Check, Zap, Sparkles, ArrowRight, ShieldCheck, HelpCircle } from "lucide-react";
import { api } from "@/lib/api";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";

export default function PricingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [interval, setInterval] = useState<"month" | "year">("month");
  const [loading, setLoading] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Check current subscription
  useEffect(() => {
    async function checkSub() {
      try {
        const targetId = user?.id || "";
        const res = await api.get<{ is_pro: boolean }>(`/api/billing/subscription${targetId ? `?user_id=${targetId}` : ""}`);
        if (res && typeof res.is_pro === "boolean") {
          setIsPro(res.is_pro);
        }
      } catch {
        const localPro = localStorage.getItem("anvix_is_pro");
        if (localPro === "true") setIsPro(true);
      }
    }
    checkSub();
  }, [user?.id]);

  const handleUpgrade = async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const planKey = interval === "year" ? "pro_yearly" : "pro_monthly";
      const res = await api.post<{
        checkout_url?: string;
        order_id?: string;
        payment_id?: string;
        amount?: number;
      }>("/api/billing/checkout", {
        plan_key: planKey,
        interval: interval,
        user_id: user?.id || "",
        email: user?.email || "",
      });

      if (res.checkout_url) {
        window.location.href = res.checkout_url;
      } else {
        setStatusMsg("Unable to initialize payment session. Please try again.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Payment gateway error. Please try again.";
      setStatusMsg(`Checkout failed: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  const devBillingEnabled =
    process.env.NEXT_PUBLIC_ENABLE_DEV_BILLING === "true" ||
    process.env.NODE_ENV !== "production";

  const handleDevToggle = async (targetPlan: "free" | "pro") => {
    try {
      const proVal = targetPlan === "pro";
      await api.post("/api/billing/toggle-plan", { is_pro: proVal });
      setIsPro(proVal);
      localStorage.setItem("anvix_is_pro", proVal ? "true" : "false");
      window.dispatchEvent(new Event("storage"));
      window.dispatchEvent(new Event("anvix:auth_changed"));
      setStatusMsg(`Switched to ${targetPlan.toUpperCase()} Plan (Dev Mode)`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Plan switch is only available in development mode.";
      setStatusMsg(msg);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-16">
      {/* Header */}
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <Badge variant="brand" size="sm">TRANSPARENT PRICING</Badge>
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-display font-bold text-[#1d1b2e] tracking-tight">
          Invest in your memory. Learn with Anvix.
        </h1>
        <p className="text-[#5b5670] text-sm leading-relaxed font-medium">
          Choose the right plan to power your personalized AI Learning Twin, exam revision, and grounded study workflows.
        </p>

        {/* Monthly / Yearly Toggle */}
        <div className="pt-2 flex items-center justify-center">
          <div className="inline-flex items-center p-1.5 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] gap-1.5">
            <button
              onClick={() => setInterval("month")}
              className={`h-9 px-4 rounded-xl text-xs sm:text-[13px] font-bold transition-all ${
                interval === "month"
                  ? "bg-[#ffc53d] text-[#1d1b2e] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]"
                  : "text-[#5b5670] hover:text-[#1d1b2e]"
              }`}
            >
              Monthly Billing
            </button>
            <button
              onClick={() => setInterval("year")}
              className={`h-9 px-4 rounded-xl text-xs sm:text-[13px] font-bold transition-all flex items-center gap-1.5 ${
                interval === "year"
                  ? "bg-[#ffc53d] text-[#1d1b2e] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]"
                  : "text-[#5b5670] hover:text-[#1d1b2e]"
              }`}
            >
              <span>Annual Billing</span>
              <span className="text-[10px] px-2 py-0.5 rounded-lg bg-[#2fb27a]/20 text-[#1d1b2e] font-bold border border-[#2fb27a]">
                SAVE 25%
              </span>
            </button>
          </div>
        </div>
      </div>

      {statusMsg && (
        <div className="max-w-md mx-auto p-3 text-center text-xs font-bold rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-[#1d1b2e] shadow-[0_3px_0_#1d1b2e]">
          {statusMsg}
        </div>
      )}

      {/* Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch max-w-4xl mx-auto">
        {/* FREE PLAN */}
        <div className="flex flex-col justify-between p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] hover:shadow-[0_8px_0_#1d1b2e] transition-all">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5b5670]">Base Tier</span>
              {!isPro && (
                <Badge variant="neutral" size="sm">
                  CURRENT PLAN
                </Badge>
              )}
            </div>

            <h2 className="text-2xl font-display font-bold text-[#1d1b2e]">Anvix Free</h2>
            <p className="text-[#5b5670] text-xs sm:text-sm leading-relaxed font-medium">
              Essential AI study tools to experience adaptive learning and basic document extraction.
            </p>

            <div className="py-2 flex items-baseline gap-1">
              <span className="text-3xl font-display font-bold text-[#1d1b2e]">₹0</span>
              <span className="text-[#5b5670] text-xs font-bold">/ forever</span>
            </div>

            <div className="pt-3 border-t-2 border-[#1d1b2e]/10 space-y-2.5">
              {[
                "100 AI credits per month",
                "20 daily AI study queries",
                "Up to 5 document uploads / month (max 10MB)",
                "50 MB total study storage",
                "3 YouTube video transcript summaries",
                "5 Handwritten note OCR scans",
                "Standard 8-part summaries",
                "Basic 2-mark & 4-mark practice questions",
                "Basic memory retention tracking",
              ].map((feat, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-[#3c3852] font-medium">
                  <Check className="w-4 h-4 text-[#5b5670] shrink-0" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-6">
            {!isPro ? (
              <Button variant="secondary" size="lg" fullWidth disabled>
                Current Active Plan
              </Button>
            ) : (
              <Button
                variant="outline"
                size="lg"
                fullWidth
                onClick={() => handleDevToggle("free")}
              >
                Downgrade to Free
              </Button>
            )}
          </div>
        </div>

        {/* PRO PLAN */}
        <div className="relative flex flex-col justify-between p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_10px_0_#1d1b2e] ring-4 ring-[#ffc53d]/50 transition-all">
          <div className="absolute -top-3.5 right-6">
            <Badge variant="brand" size="sm" className="shadow-[0_2px_0_#1d1b2e]">
              MOST POPULAR
            </Badge>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#1d1b2e]">Pro Tier</span>
              {isPro && (
                <Badge variant="success" size="sm">
                  CURRENT PLAN
                </Badge>
              )}
            </div>

            <h2 className="text-2xl font-display font-bold text-[#1d1b2e]">Anvix Pro</h2>
            <p className="text-[#5b5670] text-xs sm:text-sm leading-relaxed font-medium">
              Unleash the full power of your AI Learning Twin with advanced reasoning, deep RAG, and comprehensive exam preparation.
            </p>

            <div className="py-2 flex items-baseline gap-1">
              <span className="text-3xl font-display font-bold text-[#1d1b2e]">
                {interval === "month" ? "₹499" : "₹4,499"}
              </span>
              <span className="text-[#5b5670] text-xs font-bold">
                {interval === "month" ? "/ month" : "/ year (save 25%)"}
              </span>
            </div>

            <div className="pt-3 border-t-2 border-[#1d1b2e]/10 space-y-2.5">
              {[
                "5,000 AI credits per month & 300 daily queries",
                "100 document uploads / month (up to 50MB files)",
                "2 GB total study cloud storage",
                "50 YouTube video lecture distillations",
                "100 Handwritten note OCR scans",
                "Multi-file comparative study & synthesis",
                "Complete Exam Generator: 2, 4, 6-mark, MCQs & Viva",
                "8-Part summaries with Shorten, Expand & Export",
                "Full grounded RAG document chat with exact citations",
                "Advanced Learning Twin spaced repetition & Exam Readiness",
                "Instant Activation via YouPI-PG (UPI QR / Intent)",
              ].map((feat, i) => (
                <div key={i} className="flex items-center gap-2 text-xs sm:text-sm text-[#1d1b2e] font-bold">
                  <Check className="w-4 h-4 text-[#2fb27a] shrink-0" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-6 space-y-2.5">
            {isPro ? (
              <Link
                href="/billing"
                id="pricing-manage-pro-btn"
                className={buttonVariants({ variant: "outline", size: "lg", fullWidth: true })}
              >
                <span>Manage Subscription & Billing</span>
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Link>
            ) : (
              <Button
                variant="brand"
                size="lg"
                fullWidth
                onClick={handleUpgrade}
                disabled={loading}
                loading={loading}
                loadingText="Redirecting to YouPI-PG UPI..."
                id="pricing-upgrade-pro-btn"
              >
                {`Pay with UPI (${interval === "month" ? "₹499/mo" : "₹4,499/yr"})`}
              </Button>
            )}

            {/* Test Mode Simulation Switch */}
            {devBillingEnabled && (
              <div className="pt-1 text-center">
                <button
                  onClick={() => handleDevToggle(isPro ? "free" : "pro")}
                  className="text-xs text-[#5b5670] hover:text-[#1d1b2e] underline transition-colors font-bold"
                >
                  [Dev Test Mode: Toggle {isPro ? "FREE" : "PRO"} Plan without Payment]
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Feature Comparison Table */}
      <div className="pt-6 max-w-4xl mx-auto space-y-4">
        <h3 className="text-xl font-display font-bold text-[#1d1b2e] text-center">
          Compare Features
        </h3>

        <div className="overflow-x-auto rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] shadow-[0_6px_0_#1d1b2e]">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b-2 border-[#1d1b2e] bg-[#fff1c2]">
                <th className="py-3.5 px-4 text-[#1d1b2e] font-display font-bold">Capability</th>
                <th className="py-3.5 px-4 text-[#5b5670] font-display font-bold w-1/3">Anvix Free</th>
                <th className="py-3.5 px-4 text-[#1d1b2e] font-display font-bold w-1/3">Anvix Pro</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-[#1d1b2e]/10 text-[#3c3852]">
              <tr>
                <td className="py-3.5 px-4 font-display font-bold text-[#1d1b2e]">Monthly AI Credits</td>
                <td className="py-3.5 px-4 font-medium">100 credits</td>
                <td className="py-3.5 px-4 text-[#1d1b2e] font-bold">5,000 credits</td>
              </tr>
              <tr>
                <td className="py-3.5 px-4 font-display font-bold text-[#1d1b2e]">Monthly File Uploads</td>
                <td className="py-3.5 px-4 font-medium">5 files (max 10MB)</td>
                <td className="py-3.5 px-4 text-[#1d1b2e] font-bold">100 files (max 50MB)</td>
              </tr>
              <tr>
                <td className="py-3.5 px-4 font-display font-bold text-[#1d1b2e]">Storage Allowance</td>
                <td className="py-3.5 px-4 font-medium">50 MB</td>
                <td className="py-3.5 px-4 text-[#1d1b2e] font-bold">2 GB</td>
              </tr>
              <tr>
                <td className="py-3.5 px-4 font-display font-bold text-[#1d1b2e]">YouTube Lecture Analysis</td>
                <td className="py-3.5 px-4 font-medium">3 videos / month</td>
                <td className="py-3.5 px-4 text-[#1d1b2e] font-bold">50 videos / month</td>
              </tr>
              <tr>
                <td className="py-3.5 px-4 font-display font-bold text-[#1d1b2e]">Handwritten OCR Scans</td>
                <td className="py-3.5 px-4 font-medium">5 scans / month</td>
                <td className="py-3.5 px-4 text-[#1d1b2e] font-bold">100 scans / month</td>
              </tr>
              <tr>
                <td className="py-3.5 px-4 font-display font-bold text-[#1d1b2e]">Question Formats</td>
                <td className="py-3.5 px-4 font-medium">2-mark & 4-mark basic</td>
                <td className="py-3.5 px-4 text-[#1d1b2e] font-bold">2, 4, 6-mark, MCQs & Viva</td>
              </tr>
              <tr>
                <td className="py-3.5 px-4 font-display font-bold text-[#1d1b2e]">Multi-File Compare</td>
                <td className="py-3.5 px-4 text-[#5b5670] font-medium">Not included</td>
                <td className="py-3.5 px-4 text-[#2fb27a] font-bold">Included</td>
              </tr>
              <tr>
                <td className="py-3.5 px-4 font-display font-bold text-[#1d1b2e]">Grounded RAG Document Chat</td>
                <td className="py-3.5 px-4 font-medium">25 queries</td>
                <td className="py-3.5 px-4 text-[#1d1b2e] font-bold">1,000 queries with citations</td>
              </tr>
              <tr>
                <td className="py-3.5 px-4 font-display font-bold text-[#1d1b2e]">Learning Twin Diagnostics</td>
                <td className="py-3.5 px-4 font-medium">Basic Retention</td>
                <td className="py-3.5 px-4 text-[#2fb27a] font-bold">Adaptive Spaced Repetition + Exam Readiness</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
