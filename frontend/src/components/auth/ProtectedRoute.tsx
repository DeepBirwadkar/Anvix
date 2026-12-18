"use client";

import React, { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

function AuthLoadingScreen({ message = "Verifying session..." }: { message?: string }) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "#040506",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "20px",
        fontFamily: "'Inter', sans-serif",
      }}
    >
      <div style={{ position: "relative", width: "48px", height: "48px", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "14px",
            border: "1px solid rgba(255,99,99,0.35)",
            animation: "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite",
          }}
        />
        <svg width="24" height="24" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M9 1L17 9L9 17L1 9L9 1Z" fill="#ff6363" />
        </svg>
      </div>

      <div style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: "6px" }}>
        <p style={{ color: "#ffffff", fontSize: "14px", fontWeight: 600, letterSpacing: "0.02em", margin: 0 }}>
          {message}
        </p>
        <p style={{ color: "#6a6b6c", fontSize: "12px", margin: 0, letterSpacing: "0.01em" }}>
          Adaptive AI Learning Twin &bull; Secure Workspace
        </p>
      </div>

      <style dangerouslySetInnerHTML={{
        __html: `
          @keyframes pulse {
            0%, 100% { opacity: 0.2; transform: scale(0.95); }
            50% { opacity: 0.8; transform: scale(1.08); }
          }
        `
      }} />
    </div>
  );
}

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { loading, isAuthenticated } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    // Only evaluate after initial auth check is finished
    if (!loading && !isAuthenticated) {
      setRedirecting(true);
      const search = typeof window !== "undefined" ? window.location.search : "";
      const fullPath = search ? `${pathname}${search}` : pathname;
      const target = `/login?redirect=${encodeURIComponent(fullPath)}`;
      router.replace(target);
    }
  }, [loading, isAuthenticated, pathname, router]);

  if (loading) {
    return <AuthLoadingScreen message="Verifying session..." />;
  }

  if (!isAuthenticated || redirecting) {
    return <AuthLoadingScreen message="Redirecting to login..." />;
  }

  return <>{children}</>;
}
