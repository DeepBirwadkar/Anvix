"use client";

import { AnvixIcon } from "@/components/ui/AnvixLogo";


import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";

export default function AuthCallbackPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function handleAuthCallback() {
      try {
        let dest = "/home";
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const red = params.get("redirect");
          if (red && red.startsWith("/") && !red.startsWith("//")) {
            dest = red;
          }
        }

        if (isSupabaseConfigured()) {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (error) {
            setErrorMsg(error.message);
            setTimeout(() => router.replace("/login"), 2500);
            return;
          }

          if (session?.user) {
            await refreshUser();
            router.replace(dest);
            return;
          }
        }

        setTimeout(() => {
          router.replace(dest);
        }, 1200);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Authentication callback failed.";
        setErrorMsg(msg);
        setTimeout(() => router.replace("/login"), 2500);
      }
    }

    handleAuthCallback();
  }, [router, refreshUser]);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#040506",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "16px",
        fontFamily: "'Inter', sans-serif",
      }}
    >
      <div style={{ position: "relative", width: "40px", height: "40px", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <AnvixIcon size={32} />
      </div>
      <p style={{ color: "#ffffff", fontSize: "14px", fontWeight: 500 }}>
        {errorMsg ? `Authentication issue: ${errorMsg}` : "Completing authentication..."}
      </p>
    </div>
  );
}
