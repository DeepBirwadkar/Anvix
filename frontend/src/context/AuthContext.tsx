"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { api, ApiError } from "@/lib/api";
import type { Session, User as SupabaseUser } from "@supabase/supabase-js";

export interface AnvixUser {
  id: string;
  email: string;
  name: string;
  role?: string;
  institution?: string;
}

interface AuthResponse {
  success?: boolean;
  token?: string;
  user?: AnvixUser;
  detail?: string;
  error?: string;
}

export interface AuthContextType {
  user: AnvixUser | null;
  session: Session | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; user?: AnvixUser; error?: string }>;
  signup: (name: string, email: string, password: string, institution?: string) => Promise<{ success: boolean; user?: AnvixUser; error?: string }>;
  logout: () => Promise<void>;
  signInWithGoogle: () => Promise<{ error?: string }>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function extractAuthError(err: unknown): string {
  if (!err) return "Authentication failed. Please try again.";
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null) {
    const obj = err as Record<string, unknown>;
    if (typeof obj.message === "string") return obj.message;
    if (typeof obj.error_description === "string") return obj.error_description;
    if (typeof obj.error === "string") return obj.error;
    if (typeof obj.detail === "string") return obj.detail;
  }
  return "Authentication failed. Please verify your credentials.";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AnvixUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Sync user state from Supabase user object or localStorage
  const mapSupabaseUser = useCallback((sbUser: SupabaseUser): AnvixUser => {
    const meta = sbUser.user_metadata || {};
    return {
      id: sbUser.id,
      email: sbUser.email || "",
      name: meta.name || meta.full_name || (sbUser.email ? sbUser.email.split("@")[0] : "Learner"),
      role: meta.role || "student",
      institution: meta.institution || "MSBTE K-Scheme",
    };
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      if (isSupabaseConfigured()) {
        const { data: { session: currentSession } } = await supabase.auth.getSession();
        if (currentSession?.user) {
          setSession(currentSession);
          const mapped = mapSupabaseUser(currentSession.user);
          setUser(mapped);
          if (typeof window !== "undefined") {
            localStorage.setItem("anvix_token", currentSession.access_token);
            localStorage.setItem("anvix_user", JSON.stringify(mapped));
          }
          return;
        }
      }

      // Check localStorage token fallback
      if (typeof window !== "undefined") {
        const token = localStorage.getItem("anvix_token");
        const storedUser = localStorage.getItem("anvix_user");
        if (token && storedUser) {
          try {
            // Verify token with backend
            const profile = await api.get<AnvixUser>("/api/user/me");
            if (profile && profile.id) {
              setUser(profile);
              localStorage.setItem("anvix_user", JSON.stringify(profile));
              return;
            }
          } catch (err: unknown) {
            if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
              localStorage.removeItem("anvix_token");
              localStorage.removeItem("anvix_user");
              setUser(null);
              setSession(null);
            }
          }
        }
      }
    } catch (err) {
      console.warn("[Auth] refreshUser error:", err);
    }
  }, [mapSupabaseUser]);

  // Initial session verification & auth listener
  useEffect(() => {
    let mounted = true;

    async function initializeAuth() {
      try {
        if (isSupabaseConfigured()) {
          const { data: { session: initialSession } } = await supabase.auth.getSession();
          if (!mounted) return;

          if (initialSession?.user) {
            setSession(initialSession);
            const mapped = mapSupabaseUser(initialSession.user);
            setUser(mapped);
            if (typeof window !== "undefined") {
              localStorage.setItem("anvix_token", initialSession.access_token);
              localStorage.setItem("anvix_user", JSON.stringify(mapped));
            }
            setLoading(false);
            return;
          }
        }

        // Check local storage for existing session
        if (typeof window !== "undefined") {
          const token = localStorage.getItem("anvix_token");
          const storedUser = localStorage.getItem("anvix_user");
          if (token && storedUser) {
            try {
              const parsed = JSON.parse(storedUser);
              setUser(parsed);
              // Verify in background without blocking initial state
              api.get<AnvixUser>("/api/user/me")
                .then((verified) => {
                  if (mounted && verified && verified.id) {
                    setUser(verified);
                    localStorage.setItem("anvix_user", JSON.stringify(verified));
                  }
                })
                .catch((err: unknown) => {
                  if (mounted && err instanceof ApiError && (err.status === 401 || err.status === 403)) {
                    localStorage.removeItem("anvix_token");
                    localStorage.removeItem("anvix_user");
                    setUser(null);
                  }
                });
            } catch {
              localStorage.removeItem("anvix_token");
              localStorage.removeItem("anvix_user");
            }
          }
        }
      } catch (err) {
        console.warn("[Auth] Init error:", err);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    initializeAuth();

    // Subscribe to Supabase auth state transitions
    let authListener: { unsubscribe: () => void } | null = null;
    if (isSupabaseConfigured()) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange(
        async (event, newSession) => {
          if (!mounted) return;

          if (event === "SIGNED_IN" && newSession?.user) {
            setSession(newSession);
            const mapped = mapSupabaseUser(newSession.user);
            setUser(mapped);
            if (typeof window !== "undefined") {
              localStorage.setItem("anvix_token", newSession.access_token);
              localStorage.setItem("anvix_user", JSON.stringify(mapped));
            }
            setLoading(false);
          } else if (event === "SIGNED_OUT") {
            setSession(null);
            setUser(null);
            if (typeof window !== "undefined") {
              localStorage.removeItem("anvix_token");
              localStorage.removeItem("anvix_user");
              localStorage.removeItem("anvix_is_pro");
            }
            setLoading(false);
          } else if (event === "TOKEN_REFRESHED" && newSession) {
            setSession(newSession);
            if (typeof window !== "undefined") {
              localStorage.setItem("anvix_token", newSession.access_token);
            }
          } else if (event === "USER_UPDATED" && newSession?.user) {
            setSession(newSession);
            const mapped = mapSupabaseUser(newSession.user);
            setUser(mapped);
            if (typeof window !== "undefined") {
              localStorage.setItem("anvix_user", JSON.stringify(mapped));
            }
          }
        }
      );
      authListener = subscription;
    }

    const syncFromStorage = () => {
      if (!mounted || typeof window === "undefined") return;
      const storedUser = localStorage.getItem("anvix_user");
      const token = localStorage.getItem("anvix_token");
      if (!token || !storedUser) {
        setUser(null);
        return;
      }
      try {
        const parsed = JSON.parse(storedUser) as AnvixUser;
        setUser(parsed);
      } catch {}
    };

    if (typeof window !== "undefined") {
      window.addEventListener("storage", syncFromStorage);
      window.addEventListener("anvix:auth_changed", syncFromStorage);
    }

    return () => {
      mounted = false;
      if (authListener) {
        authListener.unsubscribe();
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("storage", syncFromStorage);
        window.removeEventListener("anvix:auth_changed", syncFromStorage);
      }
    };
  }, [mapSupabaseUser]);

  // Login handler
  // Login handler
  const login = useCallback(
    async (email: string, password: string): Promise<{ success: boolean; user?: AnvixUser; error?: string }> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !password) {
        return { success: false, error: "Please enter both email and password." };
      }

      try {
        // 1. First attempt Supabase sign-in if configured
        if (isSupabaseConfigured()) {
          try {
            const { data, error } = await supabase.auth.signInWithPassword({
              email: cleanEmail,
              password,
            });

            if (error) {
              const errMsg = error.message || "";
              if (/email not confirmed/i.test(errMsg)) {
                return { success: false, error: "Please confirm your email address before signing in." };
              }
            } else if (data?.user) {
              const mapped = mapSupabaseUser(data.user);
              if (data.session) {
                setSession(data.session);
              }
              setUser(mapped);
              if (typeof window !== "undefined") {
                if (data.session) {
                  localStorage.setItem("anvix_token", data.session.access_token);
                }
                localStorage.setItem("anvix_user", JSON.stringify(mapped));
                window.dispatchEvent(new Event("anvix:auth_changed"));
              }

              // Sync with backend API using verified Supabase session token
              if (data.session?.access_token) {
                try {
                  await api.post<AuthResponse>(
                    "/api/user/login",
                    {
                      id: data.user.id,
                      email: cleanEmail,
                      password,
                      name: mapped.name,
                    },
                    {
                      headers: {
                        Authorization: `Bearer ${data.session.access_token}`,
                      },
                    }
                  );
                } catch {}
              }

              return { success: true, user: mapped };
            }
          } catch (sbErr: any) {
            console.warn("[Auth] Supabase sign-in notice:", sbErr?.message || sbErr);
          }
        }

        // 2. Resilient fallback to backend API authentication
        const res = await api.post<AuthResponse>("/api/user/login", { email: cleanEmail, password });
        if (res.user && res.token) {
          const userObj: AnvixUser = {
            id: res.user.id,
            email: res.user.email,
            name: res.user.name,
            role: res.user.role || "student",
            institution: res.user.institution || "MSBTE K-Scheme",
          };
          setUser(userObj);
          if (typeof window !== "undefined") {
            localStorage.setItem("anvix_token", res.token);
            localStorage.setItem("anvix_user", JSON.stringify(userObj));
            window.dispatchEvent(new Event("anvix:auth_changed"));
          }
          return { success: true, user: userObj };
        }

        return { success: false, error: "Invalid email or password." };
      } catch (err: unknown) {
        const msg = extractAuthError(err);
        if (/failed to fetch/i.test(msg)) {
          return {
            success: false,
            error: `Unable to reach the ANVIX API server (${api.BASE}). Check NEXT_PUBLIC_API_BASE_URL or CORS configuration.`,
          };
        }
        return { success: false, error: msg };
      }
    },
    [mapSupabaseUser]
  );

  // Signup handler
  const signup = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      institution: string = "MSBTE K-Scheme"
    ): Promise<{ success: boolean; user?: AnvixUser; error?: string }> => {
      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();

      if (!cleanName) return { success: false, error: "Please enter your full name." };
      if (!cleanEmail || !cleanEmail.includes("@")) return { success: false, error: "Please enter a valid email address." };
      if (!password || password.length < 8) return { success: false, error: "Password must be at least 8 characters long." };

      try {
        let authUserId: string | undefined = undefined;
        let authToken: string | undefined = undefined;

        // 1. If Supabase is configured, attempt registration with Supabase Auth first
        if (isSupabaseConfigured()) {
          try {
            const { data: sbData, error: sbError } = await supabase.auth.signUp({
              email: cleanEmail,
              password,
              options: {
                data: {
                  name: cleanName,
                  institution,
                  role: "student",
                },
              },
            });

            if (sbError) {
              const sbMsg = sbError.message || "Registration failed.";
              const isTransientOrRateLimit =
                sbError.status === 429 ||
                /failed to fetch|network|fetch|rate limit|too many/i.test(sbMsg);
              // Surface non-rate-limit validation errors directly; allow 429/network to fall back to ANVIX backend signup
              if (!isTransientOrRateLimit) {
                return { success: false, error: sbMsg };
              }
              console.warn("[Auth] Supabase signUp fallback triggered:", sbMsg);
            } else if (sbData?.user) {
              authUserId = sbData.user.id;
              if (sbData.session) {
                authToken = sbData.session.access_token;
                setSession(sbData.session);
              }
            }
          } catch (sbErr: any) {
            console.warn("[Auth] Supabase signUp notice:", sbErr?.message || sbErr);
          }
        }

        // 2. Email confirmation required (Supabase created user without active session yet)
        if (authUserId && !authToken) {
          return {
            success: false,
            error: "Account created! Please confirm your email address before signing in.",
          };
        }

        // 3. If Supabase already issued a verified session, sync backend profile best-effort
        if (authUserId && authToken) {
          let syncedUser: Partial<AnvixUser> = {};
          try {
            const syncRes = await api.post<AuthResponse>(
              "/api/user/signup",
              {
                id: authUserId,
                name: cleanName,
                email: cleanEmail,
                password,
                institution,
              },
              { headers: { Authorization: `Bearer ${authToken}` } }
            );
            if (syncRes?.user) syncedUser = syncRes.user;
          } catch {
            // Backend sync is non-blocking when Supabase Auth session is already active
          }

          const userObj: AnvixUser = {
            id: authUserId,
            email: cleanEmail,
            name: cleanName,
            role: syncedUser.role || "student",
            institution: syncedUser.institution || institution,
          };
          setUser(userObj);
          if (typeof window !== "undefined") {
            localStorage.setItem("anvix_token", authToken);
            localStorage.setItem("anvix_user", JSON.stringify(userObj));
            window.dispatchEvent(new Event("anvix:auth_changed"));
          }
          return { success: true, user: userObj };
        }

        // 4. Fallback to backend API signup when Supabase session was not created
        const res = await api.post<AuthResponse>("/api/user/signup", {
          name: cleanName,
          email: cleanEmail,
          password,
          institution,
        });

        const effectiveId = res?.user?.id || "";
        const effectiveToken = res?.token || "";
        if (!effectiveId || !effectiveToken) {
          return { success: false, error: "Could not complete signup verification. Please try again." };
        }

        const userObj: AnvixUser = {
          id: effectiveId,
          email: cleanEmail,
          name: cleanName,
          role: res?.user?.role || "student",
          institution: res?.user?.institution || institution,
        };

        setUser(userObj);
        if (typeof window !== "undefined") {
          localStorage.setItem("anvix_token", effectiveToken);
          localStorage.setItem("anvix_user", JSON.stringify(userObj));
          window.dispatchEvent(new Event("anvix:auth_changed"));
        }
        return { success: true, user: userObj };
      } catch (err: unknown) {
        const msg = extractAuthError(err);
        if (/failed to fetch/i.test(msg)) {
          return {
            success: false,
            error: `Unable to reach the ANVIX API server (${api.BASE}). Check NEXT_PUBLIC_API_BASE_URL or CORS configuration.`,
          };
        }
        return { success: false, error: msg };
      }
    },
    []
  );

  // Logout handler
  const logout = useCallback(async () => {
    try {
      if (isSupabaseConfigured()) {
        await supabase.auth.signOut().catch(() => {});
      }
      await api.post("/api/user/logout", {}).catch(() => {});
    } catch {}

    if (typeof window !== "undefined") {
      localStorage.removeItem("anvix_token");
      localStorage.removeItem("anvix_user");
      localStorage.removeItem("anvix_is_pro");
      localStorage.removeItem("anvix_ada_history");
      localStorage.removeItem("anvix_ocr_results");
      window.dispatchEvent(new Event("anvix:auth_changed"));
    }
    setSession(null);
    setUser(null);
    router.push("/login");
  }, [router]);

  // Google OAuth handler
  const signInWithGoogle = useCallback(async (): Promise<{ error?: string }> => {
    if (!isSupabaseConfigured()) {
      return { error: "OAuth is not configured on this deployment." };
    }
    try {
      const redirectUrl = typeof window !== "undefined" ? `${window.location.origin}/auth/callback` : undefined;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: redirectUrl,
        },
      });
      if (error) return { error: error.message };
      return {};
    } catch (err: unknown) {
      return { error: extractAuthError(err) };
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      session,
      loading,
      isAuthenticated: !loading && !!user,
      login,
      signup,
      logout,
      signInWithGoogle,
      refreshUser,
    }),
    [user, session, loading, login, signup, logout, signInWithGoogle, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
