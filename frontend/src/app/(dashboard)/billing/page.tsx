"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import {
  Zap,
  Check,
  RotateCw,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  CreditCard,
  ShieldCheck,
  RefreshCw
} from "lucide-react";

interface BillingStatus {
  user_id: string;
  plan: string;
  plan_name: string;
  status: string;
  interval?: string;
  provider?: string;
  latest_order_id?: string;
  current_period_start?: string;
  current_period_end?: string;
  days_remaining?: number;
  is_expiring_soon?: boolean;
  features: string[];
  usage: {
    ai_credits_used: number;
    ai_credits_max: number;
    ai_credits_pct: number;
    ai_requests: number;
    file_uploads: number;
    file_uploads_max: number;
    file_uploads_pct: number;
    storage_mb_used: number;
    storage_mb_max: number;
    storage_mb_pct: number;
    youtube_requests: number;
    ocr_requests: number;
    reset_date: string;
  };
}

interface PaymentTransaction {
  id: string;
  order_id: string;
  gateway_payment_id?: string;
  plan_key: string;
  interval: string;
  duration_days: number;
  amount: number;
  currency: string;
  status: string;
  verification_status: string;
  verified_at?: string;
  bank_ref?: string;
  created_at: string;
}

function BillingContent() {
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const [data, setData] = useState<BillingStatus | null>(null);
  const [history, setHistory] = useState<PaymentTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{
    verified: boolean;
    status: string;
    message: string;
    bank_ref?: string;
    expires_at?: string;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const paymentIdParam = searchParams.get("payment_id") || searchParams.get("paymentId");
  const orderIdParam = searchParams.get("order_id") || searchParams.get("orderId");

  const fetchStatus = useCallback(() => {
    const targetId = user?.id || "";
    api
      .get<BillingStatus>(`/api/billing/status?user_id=${targetId}`)
      .then((res) => {
        setData(res);
        if (res.plan === "pro") {
          localStorage.setItem("anvix_is_pro", "true");
        } else {
          localStorage.setItem("anvix_is_pro", "false");
        }
        window.dispatchEvent(new Event("storage"));
        window.dispatchEvent(new Event("anvix:auth_changed"));
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));

    api
      .get<{ transactions: PaymentTransaction[] }>(`/api/billing/history?user_id=${targetId}`)
      .then((res) => {
        if (res?.transactions) setHistory(res.transactions);
      })
      .catch((err) => console.error(err));
  }, [user?.id]);

  // Payment Verification upon redirect from YouPI-PG
  const verifyPayment = useCallback(async (paymentId?: string, orderId?: string) => {
    if (!paymentId && !orderId) return;
    setVerifying(true);
    setVerifyResult(null);

    try {
      const q = new URLSearchParams();
      if (paymentId) q.set("payment_id", paymentId);
      if (orderId) q.set("order_id", orderId);

      const res = await api.get<{
        verified: boolean;
        status: string;
        message: string;
        bank_ref?: string;
        expires_at?: string;
      }>(`/api/billing/verify?${q.toString()}`);

      setVerifyResult(res);
      if (res.verified) {
        fetchStatus();
      }
    } catch (err: unknown) {
      setVerifyResult({
        verified: false,
        status: "FAILED",
        message: err instanceof Error ? err.message : "Payment verification failed."
      });
    } finally {
      setVerifying(false);
    }
  }, [fetchStatus]);

  useEffect(() => {
    fetchStatus();
    if (paymentIdParam || orderIdParam) {
      verifyPayment(paymentIdParam || undefined, orderIdParam || undefined);
    }
  }, [fetchStatus, paymentIdParam, orderIdParam, verifyPayment]);

  const devBillingEnabled =
    process.env.NEXT_PUBLIC_ENABLE_DEV_BILLING === "true" ||
    process.env.NODE_ENV !== "production";

  const handleDevToggle = async (targetPlan: "pro" | "free") => {
    try {
      await api.post("/api/billing/dev-simulate-pro", {
        user_id: user?.id || "",
        plan: targetPlan,
      });
      fetchStatus();
      setNotice(`Switched to ${targetPlan.toUpperCase()} mode (Development simulation).`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Plan simulation failed.";
      setNotice(msg);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto py-16 flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#1d1b2e]/20 border-t-[#ffc53d] animate-spin" />
        <p className="text-[#5b5670] text-xs font-bold">Loading subscription and usage data…</p>
      </div>
    );
  }

  const isPro = data?.plan === "pro";
  const usage = data?.usage || {
    ai_credits_used: 0,
    ai_credits_max: 100,
    ai_credits_pct: 0,
    ai_requests: 0,
    file_uploads: 0,
    file_uploads_max: 5,
    file_uploads_pct: 0,
    storage_mb_used: 0,
    storage_mb_max: 50,
    storage_mb_pct: 0,
    youtube_requests: 0,
    ocr_requests: 0,
    reset_date: "Next billing cycle",
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4 pb-12">
      {/* Title */}
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1d1b2e]">
          Billing & Subscription
        </h1>
        <p className="text-[#5b5670] text-xs sm:text-sm mt-1 font-medium">
          Manage your Anvix Pro plan, review real-time usage, and inspect verified UPI transactions.
        </p>
      </div>

      {/* Verification State Banner */}
      {verifying && (
        <div className="p-4 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] flex items-center gap-3 text-[#1d1b2e]">
          <RotateCw className="w-5 h-5 animate-spin text-[#1d1b2e] shrink-0" />
          <div className="text-xs sm:text-sm font-bold">
            Verifying payment status with YouPI-PG Gateway… Please wait a moment.
          </div>
        </div>
      )}

      {verifyResult && !verifying && (
        <div
          className={`p-5 rounded-2xl border-2 border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] ${
            verifyResult.verified
              ? "bg-[#2fb27a]/15 text-[#1d1b2e]"
              : verifyResult.status === "PROCESSING" || verifyResult.status === "ACTIVE"
              ? "bg-[#ffc53d]/25 text-[#1d1b2e]"
              : "bg-[#ef4444]/15 text-[#1d1b2e]"
          }`}
        >
          <div className="flex items-start gap-3">
            {verifyResult.verified ? (
              <CheckCircle2 className="w-6 h-6 text-[#2fb27a] shrink-0 mt-0.5" />
            ) : verifyResult.status === "PROCESSING" || verifyResult.status === "ACTIVE" ? (
              <Clock className="w-6 h-6 text-[#ffc53d] shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-6 h-6 text-[#ef4444] shrink-0 mt-0.5" />
            )}

            <div className="space-y-1 text-xs sm:text-sm">
              <div className="font-bold font-display text-base">
                {verifyResult.verified
                  ? "UPI Payment Verified Successfully!"
                  : verifyResult.status === "PROCESSING" || verifyResult.status === "ACTIVE"
                  ? "Payment In Verification (Processing)"
                  : "Payment Incomplete or Expired"}
              </div>
              <p className="font-medium text-[#3c3852]">{verifyResult.message}</p>
              {verifyResult.bank_ref && (
                <p className="text-xs font-mono font-bold text-[#1d1b2e] pt-1">
                  Bank Reference / UTR: {verifyResult.bank_ref}
                </p>
              )}

              {/* Re-verify action if pending */}
              {(!verifyResult.verified && (verifyResult.status === "PROCESSING" || verifyResult.status === "ACTIVE")) && (
                <div className="pt-2">
                  <Button
                    size="sm"
                    variant="brand"
                    onClick={() => verifyPayment(paymentIdParam || undefined, orderIdParam || undefined)}
                    icon={<RefreshCw className="w-3.5 h-3.5" />}
                  >
                    Re-check Payment Status
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-[#1d1b2e] text-xs font-bold shadow-[0_3px_0_#1d1b2e]">
          {notice}
        </div>
      )}

      {/* Plan Overview Card */}
      <div className="p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5b5670]">
                Current Plan
              </span>
              <span
                className={`px-3 py-1 rounded-xl text-xs font-bold uppercase tracking-wider border-2 border-[#1d1b2e] ${
                  isPro
                    ? "bg-[#ffc53d] text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]"
                    : "bg-[#fff1c2] text-[#1d1b2e]"
                }`}
              >
                {data?.plan_name || "Anvix Free"}
              </span>
              {data?.status && (
                <Badge variant={isPro ? "success" : "neutral"} size="sm">
                  {data.status.toUpperCase()}
                </Badge>
              )}
            </div>

            <h2 className="text-2xl font-display font-bold text-[#1d1b2e]">
              {isPro
                ? `${data?.interval === "year" ? "₹4,499 / year" : "₹499 / month"} (Anvix Pro)`
                : "Free Tier (Essential Quota)"}
            </h2>

            <p className="text-[#5b5670] text-xs sm:text-sm leading-relaxed font-medium">
              {isPro
                ? "You have full access to high-capacity AI reasoning, 5,000 monthly credits, multi-document RAG, and exam synthesis."
                : "You are currently on the Free plan. Upgrade to Anvix Pro via instant UPI to unlock 5,000 credits and deep exam preparation."}
            </p>

            {isPro && data?.current_period_end ? (
              <div className="pt-2 flex flex-wrap items-center gap-4 text-xs font-medium text-[#3c3852]">
                <div className="flex items-center gap-1.5 font-bold">
                  <Calendar className="w-4 h-4 text-[#2fb27a]" />
                  <span>
                    Valid until:{" "}
                    {new Date(data.current_period_end).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric"
                    })}
                  </span>
                </div>
                {typeof data.days_remaining === "number" && (
                  <Badge variant={data.days_remaining <= 7 ? "brand" : "neutral"} size="sm">
                    {data.days_remaining} {data.days_remaining === 1 ? "day" : "days"} remaining
                  </Badge>
                )}
                <span className="text-[#5b5670] text-[11px]">
                  (Billed via UPI — manual renewal upon expiry)
                </span>
              </div>
            ) : (
              <p className="text-[#5b5670] text-xs pt-1 font-medium">
                Quota resets on: <span className="text-[#1d1b2e] font-bold">{usage.reset_date}</span>
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 shrink-0">
            {isPro ? (
              <Link
                href="/pricing"
                id="billing-renew-btn"
                className={buttonVariants({ variant: "brand", size: "md" })}
              >
                <Zap className="w-4 h-4" />
                <span>Extend / Renew Plan</span>
              </Link>
            ) : (
              <Link
                href="/pricing"
                id="billing-upgrade-btn"
                className={buttonVariants({ variant: "brand", size: "md" })}
              >
                <Zap className="w-4 h-4" />
                <span>Upgrade to Anvix Pro</span>
              </Link>
            )}

            {/* Dev toggle */}
            {devBillingEnabled && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDevToggle(isPro ? "free" : "pro")}
                className="text-xs text-[#5b5670] hover:text-[#1d1b2e] font-bold"
              >
                Dev Toggle: Switch to {isPro ? "Free" : "Pro"}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Usage Meters */}
      <div className="space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#5b5670]">
          Monthly Quota & Usage
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* AI Credits */}
          <div className="p-5 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#5b5670] font-bold">AI Credits</span>
              <span className="text-[#1d1b2e] font-bold font-mono">{usage.ai_credits_pct}%</span>
            </div>
            <div className="w-full h-3 rounded-full bg-[#fff1c2] border border-[#1d1b2e] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#ffc53d] transition-all duration-500 border-r border-[#1d1b2e]"
                style={{ width: `${usage.ai_credits_pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#5b5670] font-bold">
              <span>{usage.ai_credits_used.toLocaleString()} used</span>
              <span>{usage.ai_credits_max.toLocaleString()} max</span>
            </div>
          </div>

          {/* Document Uploads */}
          <div className="p-5 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#5b5670] font-bold">Document Uploads</span>
              <span className="text-[#1d1b2e] font-bold font-mono">{usage.file_uploads_pct}%</span>
            </div>
            <div className="w-full h-3 rounded-full bg-[#fff1c2] border border-[#1d1b2e] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2fb27a] transition-all duration-500 border-r border-[#1d1b2e]"
                style={{ width: `${usage.file_uploads_pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#5b5670] font-bold">
              <span>{usage.file_uploads} uploaded</span>
              <span>{usage.file_uploads_max} allowed</span>
            </div>
          </div>

          {/* Storage Used */}
          <div className="p-5 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#5b5670] font-bold">Cloud Study Storage</span>
              <span className="text-[#1d1b2e] font-bold font-mono">{usage.storage_mb_pct}%</span>
            </div>
            <div className="w-full h-3 rounded-full bg-[#fff1c2] border border-[#1d1b2e] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#ffc53d] transition-all duration-500 border-r border-[#1d1b2e]"
                style={{ width: `${usage.storage_mb_pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#5b5670] font-bold">
              <span>{usage.storage_mb_used} MB</span>
              <span>{usage.storage_mb_max} MB limit</span>
            </div>
          </div>
        </div>
      </div>

      {/* Payment & Verification History */}
      <div className="p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5 text-[#1d1b2e]" />
            <h3 className="font-display font-bold text-base text-[#1d1b2e]">
              Payment & Verification History
            </h3>
          </div>
          <Badge variant="neutral" size="sm">
            YouPI-PG Gateway
          </Badge>
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-[#5b5670] font-medium py-3">
            No payment transactions recorded yet. Upgrade to Pro via UPI to initiate a session.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b-2 border-[#1d1b2e]/10 text-[#5b5670] uppercase font-bold text-[10px]">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Order ID</th>
                  <th className="py-2.5 px-3">Plan / Interval</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3">Bank Ref (UTR)</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1d1b2e]/10 font-medium text-[#1d1b2e]">
                {history.map((tx) => (
                  <tr key={tx.id || tx.order_id} className="hover:bg-[#fff1c2]/30 transition-colors">
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      {new Date(tx.created_at).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit"
                      })}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] font-bold">{tx.order_id}</td>
                    <td className="py-2.5 px-3 capitalize">
                      {tx.plan_key.replace("_", " ")} ({tx.interval})
                    </td>
                    <td className="py-2.5 px-3 font-bold">₹{tx.amount?.toFixed(2)}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#5b5670]">
                      {tx.bank_ref || "—"}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                          tx.status === "COMPLETED"
                            ? "bg-[#2fb27a]/20 text-[#1d1b2e] border-[#2fb27a]"
                            : tx.status === "PROCESSING" || tx.status === "ACTIVE"
                            ? "bg-[#ffc53d]/30 text-[#1d1b2e] border-[#ffc53d]"
                            : "bg-[#ef4444]/20 text-[#1d1b2e] border-[#ef4444]"
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Feature breakdown */}
      <div className="p-6 md:p-8 rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] space-y-4">
        <h3 className="font-display font-bold text-base text-[#1d1b2e]">
          Included in your {data?.plan_name || "Free"} plan
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {data?.features?.map((feat, idx) => (
            <div key={idx} className="flex items-center gap-2 text-xs sm:text-sm text-[#3c3852] font-medium">
              <Check className="w-4 h-4 text-[#2fb27a] shrink-0" />
              <span>{feat}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function BillingPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto py-16 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#1d1b2e]/20 border-t-[#ffc53d] animate-spin" />
          <p className="text-[#5b5670] text-xs font-bold">Loading billing information…</p>
        </div>
      }
    >
      <BillingContent />
    </Suspense>
  );
}
