"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { loading, isAuthenticated } = useAuth();
  const router = useRouter();
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    if (!loading && isAuthenticated) {
      setRedirecting(true);
      let destination = "/home";
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const red = params.get("redirect");
        if (red && red.startsWith("/") && !red.startsWith("//")) {
          destination = red;
        }
      }
      router.replace(destination);
    }
  }, [loading, isAuthenticated, router]);

  if (loading || isAuthenticated || redirecting) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: "#040506",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ width: "24px", height: "24px", position: "relative" }}>
          <svg width="24" height="24" viewBox="0 0 18 18" fill="none" aria-hidden="true">
            <path d="M9 1L17 9L9 17L1 9L9 1Z" fill="#ff6363" />
          </svg>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
