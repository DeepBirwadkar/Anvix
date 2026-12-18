"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { PublicOnlyRoute } from "@/components/auth/PublicOnlyRoute";
import { Check, ArrowRight, AlertCircle, Mail, Lock, User, Eye, EyeOff } from "lucide-react";

const POINTS = [
  "AI-powered cognitive model that adapts to your learning curves",
  "Document intelligence with MSBTE K-Scheme alignment and RAG",
  "Subjective answer evaluation and spaced repetition schedules",
  "YouTube lecture intelligence with structured 8-part summaries",
];

/* Only allow redirects to pages on this site. Blocks //evil.com and /\\evil.com */
const isSafePath = (p: string | null): p is string =>
  !!p && p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/\\");

function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <Link href="/" className={`sx-logo${dark ? " sx-logo-dark" : ""}`} id="signup-logo" style={{ display: "inline-flex", alignItems: "center", gap: "10px", fontFamily: "var(--disp)", fontSize: "28px", fontWeight: 700, color: dark ? "#1d1b2e" : "#fffdf7" }}>
      <span style={{ width: "38px", height: "38px", border: "2.5px solid currentColor", borderRadius: "50% 50% 50% 8%", background: "#ffc53d", color: "#1d1b2e", display: "grid", placeItems: "center", fontSize: "19px", fontWeight: "bold" }}>A</span>
      ANVIX
    </Link>
  );
}

/* Illustration 1: sticky notes showing how it starts */
function Notes() {
  return (
    <div className="sx-notes-wrap">
      <p className="sx-eg">How it starts</p>
      <div className="sx-notes">
        <p className="sx-note sx-n1"><b>1. Upload notes</b>PDFs or handwritten pages.</p>
        <p className="sx-note sx-n2"><b>2. Write an answer</b>Get marks and what you missed.</p>
      </div>
    </div>
  );
}

/* Illustration 2: the forgetting curve, drawn once */
function MiniCurve() {
  return (
    <figure className="sx-curve">
      <svg viewBox="0 0 420 140" role="img" aria-label="Memory falls after learning. Each review restores it, and every fall is slower than the last.">
        <g stroke="#ffffff" strokeWidth="2" strokeLinecap="round">
          <line x1="20" y1="8" x2="20" y2="120" />
          <line x1="20" y1="120" x2="405" y2="120" />
        </g>
        <path d="M20 30 C50 32 90 60 130 100" className="sx-draw" pathLength={1} fill="none" stroke="#ffffff" strokeWidth="3" strokeDasharray="4 4" strokeLinecap="round" />
        <path d="M130 30 C170 32 220 52 262 82" className="sx-draw" pathLength={1} style={{ animationDelay: ".8s" }} fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M262 30 C310 32 360 42 400 56" className="sx-draw" pathLength={1} style={{ animationDelay: "1.6s" }} fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
        <g fill="#000000" stroke="#ffffff" strokeWidth="2.5">
          <circle cx="130" cy="30" r="6" /><circle cx="262" cy="30" r="6" />
        </g>
        <g fill="#ffffff" fontFamily="sans-serif" fontWeight="700" fontSize="13">
          <text x="142" y="22">Review 1</text><text x="274" y="22">Review 2</text>
        </g>
      </svg>
      <figcaption>Each review slows the fall. ANVIX books the next one for you.</figcaption>
    </figure>
  );
}

export default function SignupPage() {
  const router = useRouter();
  const { signup, signInWithGoogle } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [redirectUrl, setRedirectUrl] = useState<string | null>(null);
  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get("redirect");
    if (isSafePath(r)) setRedirectUrl(r);
  }, []);

  const destination = redirectUrl ?? "/home";
  const busy = loading || googleLoading;
  const pwOk = password.length >= 8;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setLoading(true);
    try {
      const res = await signup(name.trim(), email.trim(), password);
      if (res?.success) {
        router.replace(destination);
        return; // stay in loading state while the page changes
      }
      setError(res?.error || "Failed to create account. Please try again.");
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Something went wrong. Please try again.");
    }
    setLoading(false);
  };

  const handleGoogleSignup = async () => {
    if (busy) return;
    setGoogleLoading(true);
    setError(null);
    try {
      const res = await signInWithGoogle();
      if (res?.error) {
        setError(res.error);
        setGoogleLoading(false);
      }
      // on success the browser is redirected to Google, so keep the button disabled
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Could not connect to Google. Please try again.");
      setGoogleLoading(false);
    }
  };

  const clearError = () => {
    if (error) setError(null);
  };

  return (
    <PublicOnlyRoute>
      <div className="sx-root">
        {/* Left: chalkboard panel with illustrations */}
        <aside className="sx-side">
          <Logo />

          <div className="sx-side-body">
            <h2 className="sx-side-title">Know your marks before the exam does.</h2>
            <ul className="sx-points">
              {POINTS.map((t) => (
                <li key={t}>
                  <span className="sx-check" aria-hidden="true">
                    <Check size={14} strokeWidth={3} />
                  </span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
            <Notes />
            <MiniCurve />
          </div>

          <p className="sx-copy">&copy; 2026 Anvix. Built for MSBTE K-Scheme students.</p>
        </aside>

        {/* Right: form */}
        <main className="sx-main">
          <div className="sx-card">
            <div className="sx-mobile-logo">
              <Logo dark />
            </div>

            <h1 className="sx-h1">Create your account</h1>
            <p className="sx-sub">Begin your personalized learning experience</p>

            {error && (
              <div className="sx-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              id="google-signup-btn"
              onClick={handleGoogleSignup}
              disabled={busy}
              className="sx-google"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              <span>{googleLoading ? "Connecting to Google..." : "Sign up with Google"}</span>
            </button>

            <div className="sx-or">
              <span>Or with email</span>
            </div>

            <form onSubmit={handleSubmit} className="sx-form">
              <div className="sx-field">
                <label htmlFor="signup-name">Full name</label>
                <div className="sx-input">
                  <User size={18} aria-hidden="true" />
                  <input
                    id="signup-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      clearError();
                    }}
                    placeholder="Birwadkar Deep D."
                  />
                </div>
              </div>

              <div className="sx-field">
                <label htmlFor="signup-email">Email address</label>
                <div className="sx-input">
                  <Mail size={18} aria-hidden="true" />
                  <input
                    id="signup-email"
                    type="email"
                    required
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearError();
                    }}
                    placeholder="deep@anvix.ai"
                  />
                </div>
              </div>

              <div className="sx-field">
                <label htmlFor="signup-password">Password</label>
                <div className="sx-input">
                  <Lock size={18} aria-hidden="true" />
                  <input
                    id="signup-password"
                    className="sx-pw"
                    type={showPw ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    aria-describedby="signup-password-hint"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearError();
                    }}
                    placeholder="Min. 8 characters"
                  />
                  <button
                    type="button"
                    className="sx-eye"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? "Hide password" : "Show password"}
                    aria-pressed={showPw}
                  >
                    {showPw ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
                <p id="signup-password-hint" className={`sx-hint${pwOk ? " ok" : ""}`}>
                  {pwOk ? "Good, that is at least 8 characters." : "Use at least 8 characters."}
                </p>
              </div>

              <button id="signup-submit" type="submit" disabled={busy} className="sx-submit">
                {loading && <span className="sx-spin" aria-hidden="true" />}
                <span>{loading ? "Creating account..." : "Create account"}</span>
                {!loading && <ArrowRight size={18} aria-hidden="true" />}
              </button>
            </form>

            <p className="sx-legal">By signing up you agree to our Terms of Service and Privacy Policy.</p>

            <p className="sx-switch">
              Already have an account?{" "}
              <Link href={redirectUrl ? `/login?redirect=${encodeURIComponent(redirectUrl)}` : "/login"}>
                Log in
              </Link>
            </p>
          </div>
        </main>

        <style
          dangerouslySetInnerHTML={{
            __html: `
@import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;700;800&display=swap');

.sx-root{
  --cream:#fff7e8; --paper:#fffdf7; --dew:#fff1c2; --blue:#ffc53d; --yellow:#ffc53d; --orange:#ffc53d; --sienna:#3c3852; --pink:#fffdf7; --ink:#1d1b2e; --cocoa:#1d1b2e; --mute:#5b5670; --rule:#1d1b2e; --soft:#fff7e8; --err:#dc2626; --okc:#2fb27a;
  --disp:'Fredoka','Nunito',system-ui,sans-serif;
  --body:'Nunito',system-ui,-apple-system,sans-serif;
  min-height:100vh;min-height:100dvh;display:flex;background:var(--cream);color:var(--ink);
  font-family:var(--body);font-size:17px;font-weight:600;line-height:1.6;color-scheme:light;
  -webkit-font-smoothing:antialiased;
}
.sx-root *{box-sizing:border-box}
.sx-root a{color:inherit;text-decoration:none}
/* focus rings */
.sx-root a:focus-visible,.sx-root button:focus-visible{outline:3px solid var(--ink);outline-offset:3px;border-radius:10px}
.sx-side a:focus-visible,.sx-side button:focus-visible{outline-color:#ffc53d}

.sx-logo{display:inline-flex;align-items:center;gap:10px;font-family:var(--disp);font-size:26px;font-weight:700;letter-spacing:-.01em;color:#fffdf7}
.sx-logo-dark{color:#1d1b2e}

/* side banner */
.sx-side{position:relative;display:none;flex-direction:column;justify-content:space-between;gap:24px;padding:44px 48px;background:#1d1b2e;color:#fffdf7;border-radius:0 36px 36px 0;border-right:3px solid #1d1b2e;box-shadow:0 10px 0 #1d1b2e}
.sx-side::before{content:"";position:absolute;inset:14px 18px 14px 14px;border:2px dashed rgba(255,255,255,.2);border-radius:24px;pointer-events:none}
.sx-side>*{position:relative}
.sx-side-body{flex:1;min-height:0;max-width:640px;display:flex;flex-direction:column;justify-content:center;overflow:hidden}
.sx-side-title{font-family:var(--disp);font-weight:700;font-size:clamp(28px,2.6vw,40px);line-height:1.15;letter-spacing:-.01em;margin:0 0 20px;max-width:20ch;text-wrap:balance;color:#fffdf7}
.sx-points{list-style:none;margin:0 0 28px;padding:0;display:flex;flex-direction:column;gap:14px}
.sx-points li{display:flex;align-items:flex-start;gap:12px;color:#fffdf7;font-size:16.5px;font-weight:600;line-height:1.45}
.sx-check{flex:none;margin-top:1px;width:24px;height:24px;display:grid;place-items:center;background:#ffc53d;border-radius:50%;color:#1d1b2e}
.sx-copy{margin:0;font-size:14px;font-weight:600;color:rgba(255,255,255,.65)}

.sx-notes-wrap{margin:0 0 24px}
.sx-eg{margin:0 0 6px;font-size:14px;font-weight:800;color:#ffc53d}
.sx-notes{display:flex;gap:18px;padding-top:12px}
.sx-note b{display:block;font-weight:700;font-size:17px;margin-bottom:2px}
.sx-note{position:relative;flex:1 1 0;min-width:0;margin:0;padding:16px 18px;border-radius:12px;font-family:var(--disp);font-weight:700;font-size:15.5px;line-height:1.4;box-shadow:0 4px 0 rgba(0,0,0,.35)}
.sx-n1{background:#ffc53d;color:#1d1b2e;border:2.5px solid #1d1b2e;transform:rotate(-2deg)}
.sx-n2{background:#fffdf7;color:#1d1b2e;border:2.5px solid #1d1b2e;transform:rotate(2deg)}
.sx-note::before{content:"";position:absolute;top:-10px;left:50%;width:64px;height:20px;transform:translateX(-50%) rotate(-2deg);background:rgba(255,255,255,.4);border-radius:2px}

.sx-curve{margin:0}
.sx-curve svg{display:block;width:100%;height:auto;max-width:340px}
.sx-curve figcaption{margin-top:6px;font-size:14.5px;font-weight:600;color:rgba(255,255,255,.7)}
.sx-draw{stroke-dasharray:1;stroke-dashoffset:1;animation:sx-draw .8s ease-out forwards}
@keyframes sx-draw{to{stroke-dashoffset:0}}

/* form side */
.sx-main{flex:1;min-width:0;display:flex;align-items:center;justify-content:center;padding:48px 20px}
.sx-card{width:100%;max-width:440px;background:#fffdf7;border:2.5px solid #1d1b2e;border-radius:24px;padding:36px 32px;box-shadow:0 6px 0 #1d1b2e}
.sx-mobile-logo{margin-bottom:32px}
.sx-h1{font-family:var(--disp);font-weight:700;font-size:36px;line-height:1.1;letter-spacing:-.01em;margin:0 0 8px;color:#1d1b2e}
.sx-sub{margin:0 0 24px;color:var(--mute);font-size:16px;font-weight:600}

.sx-error{display:flex;align-items:flex-start;gap:10px;margin-bottom:16px;padding:12px 14px;border:2px solid var(--err);border-radius:12px;background:#fef2f2;color:var(--err);font-size:15px;font-weight:700;line-height:1.5}
.sx-error svg{flex:none;margin-top:2px}

.sx-google{width:100%;min-height:52px;display:flex;align-items:center;justify-content:center;gap:12px;margin-bottom:8px;border:2.5px solid #1d1b2e;border-radius:14px;background:#fffdf7;color:#1d1b2e;font:inherit;font-family:var(--disp);font-size:16px;font-weight:700;cursor:pointer;box-shadow:0 3px 0 #1d1b2e;transition:transform .08s ease, box-shadow .08s ease}
.sx-google:hover:not(:disabled){background:var(--soft);transform:translateY(-2px);box-shadow:0 5px 0 #1d1b2e}

.sx-or{display:flex;align-items:center;gap:14px;margin:20px 0;color:var(--mute);font-size:14px;font-weight:800}
.sx-or::before,.sx-or::after{content:"";flex:1;height:2px;background:#1d1b2e}

.sx-form{display:flex;flex-direction:column;gap:18px}
.sx-field label{display:block;margin-bottom:6px;font-size:15px;font-weight:700;color:#1d1b2e;font-family:var(--disp)}
.sx-input{position:relative}
.sx-input>svg{position:absolute;left:14px;top:50%;transform:translateY(-50%);color:var(--mute);pointer-events:none}
.sx-input input{width:100%;min-height:52px;padding:0 14px 0 44px;border:2.5px solid #1d1b2e;border-radius:14px;background:#fffdf7;color:#1d1b2e;font:inherit;font-size:16px;font-weight:600;transition:box-shadow 140ms ease,border-color 140ms ease}
.sx-input input.sx-pw{padding-right:54px}
.sx-input input::placeholder{color:#a1a1aa}
.sx-input input:focus{outline:none;border-color:#1d1b2e;box-shadow:0 0 0 3px #ffc53d}
.sx-eye{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:44px;height:44px;display:grid;place-items:center;border:0;border-radius:10px;background:transparent;color:var(--mute);cursor:pointer;transition:background 140ms ease,color 140ms ease}
.sx-eye:hover{background:var(--soft);color:#1d1b2e}
.sx-hint{margin:6px 0 0;font-size:14px;font-weight:600;color:var(--mute)}
.sx-hint.ok{color:var(--okc)}

.sx-submit{width:100%;min-height:54px;display:flex;align-items:center;justify-content:center;gap:10px;margin-top:4px;border:2.5px solid #1d1b2e;border-radius:14px;background:#ffc53d;color:#1d1b2e;font-family:var(--disp);font-size:17px;font-weight:700;cursor:pointer;box-shadow:0 4px 0 #1d1b2e;transition:transform .08s ease,box-shadow .08s ease,background .08s ease}
.sx-submit:hover:not(:disabled){background:#ffd269;transform:translateY(-2px);box-shadow:0 6px 0 #1d1b2e}
.sx-submit:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #1d1b2e}
.sx-google:disabled,.sx-submit:disabled{opacity:.65;cursor:not-allowed}
.sx-spin{width:18px;height:18px;border:3px solid #1d1b2e;border-right-color:transparent;border-radius:50%;animation:sx-spin .7s linear infinite}
@keyframes sx-spin{to{transform:rotate(360deg)}}

.sx-legal{margin:16px 0 0;text-align:center;font-size:14px;line-height:1.5;font-weight:600;color:var(--mute)}
.sx-switch{margin:16px 0 0;text-align:center;font-size:16px;color:var(--mute);font-weight:600}
.sx-switch a{color:#1d1b2e;font-weight:800;text-decoration:underline;text-underline-offset:4px;padding:10px 2px}
.sx-switch a:hover{color:#3c3852}

@media (max-width:420px){
  .sx-h1{font-size:32px}
}

/* Desktop: the side stays pinned while the form side scrolls naturally */
@media (min-width:1024px){
  .sx-side{display:flex;flex:0 0 50%;align-self:flex-start;position:sticky;top:0;height:100vh;height:100dvh;overflow:hidden}
  .sx-mobile-logo{display:none}
  .sx-main{padding:32px 20px}
}
@media (min-width:1024px) and (max-height:860px){.sx-curve{display:none}}
@media (min-width:1024px) and (max-height:700px){.sx-notes-wrap{display:none}}
@media (min-width:1024px) and (max-height:560px){.sx-points li:nth-child(n+3){display:none}}

@media (min-width:1024px) and (max-height:960px){
  .sx-main{padding:16px 20px}
  .sx-h1{font-size:32px}
  .sx-sub{margin-bottom:16px}
  .sx-google{min-height:48px}
  .sx-or{margin:14px 0}
  .sx-form{gap:12px}
  .sx-field label{margin-bottom:4px}
  .sx-input input{min-height:48px}
  .sx-hint{margin-top:4px;font-size:13px}
  .sx-submit{min-height:50px}
  .sx-legal{margin-top:12px}
  .sx-switch{margin-top:8px}
  .sx-side{padding:32px 48px}
  .sx-points{gap:10px;margin-bottom:20px}
  .sx-notes-wrap{margin-bottom:18px}
}

@media (prefers-reduced-motion:reduce){
  .sx-root *{transition:none!important}
  .sx-draw{animation:none;stroke-dashoffset:0}
  .sx-spin{animation:none}
}
`,
          }}
        />
      </div>
    </PublicOnlyRoute>
  );
}