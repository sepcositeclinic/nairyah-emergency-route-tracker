"use client";

import React, { useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Globe,
  Lock,
  LogIn,
  Mail,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  UserCog,
  UserPlus,
} from "lucide-react";
import { UI_STRINGS, type UiLang } from "@/lib/i18n";
import {
  getKeepLoggedInPreference,
  getSupabaseBrowserClient,
  isSupabaseConfigured,
  setKeepLoggedInPreference,
} from "@/lib/supabase/client";
import type { Profile, UserRole } from "@/types/database";

export interface LocalStaffRegistrationInput {
  fullName: string;
  email: string;
  password: string;
  requestedRole: "medical" | "safety";
  department: string;
}

interface AuthScreenProps {
  onEnterDemo: (role: UserRole) => void;
  onLocalRegisterStaff: (
    input: LocalStaffRegistrationInput
  ) => { ok: true; profile: Profile } | { ok: false; error: string };
  onLocalSignInStaff: (
    email: string,
    password: string
  ) => { ok: true; profile: Profile } | { ok: false; error: string };
  pendingCount: number;
  onTriggerInstall: () => void;
  isInstalled: boolean;
  uiLang?: UiLang;
  onToggleLang?: () => void;
}

export default function AuthScreen({
  onEnterDemo,
  onLocalRegisterStaff,
  onLocalSignInStaff,
  pendingCount,
  onTriggerInstall,
  isInstalled,
  uiLang = "en",
  onToggleLang,
}: AuthScreenProps) {
  const t = UI_STRINGS[uiLang];
  const supabaseReady = isSupabaseConfigured();
  const [authView, setAuthView] = useState<"signin" | "signup">("signin");
  const [signInMethod, setSignInMethod] = useState<"password" | "magic">(
    "password"
  );

  // Form fields
  const [fullName, setFullName] = useState("");
  const [requestedRole, setRequestedRole] = useState<"medical" | "safety">(
    "medical"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [keepLoggedIn, setKeepLoggedIn] = useState<boolean>(() =>
    getKeepLoggedInPreference()
  );
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleGoogleSignIn = async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setFeedback({
        type: "error",
        text: "Google Sign-In requires Supabase keys in .env.local. Use Create Staff Account or Demo Mode below to test locally.",
      });
      return;
    }
    setKeepLoggedInPreference(keepLoggedIn);
    setLoading(true);
    setFeedback(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ""}/auth/callback/`,
      },
    });
    if (error) {
      setFeedback({ type: "error", text: error.message });
      setLoading(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    // Read live DOM FormData so 1-tap Google Password Manager / browser autofill
    // always submits the exact filled credentials even before React onChange fires.
    const formData = new FormData(e.currentTarget);
    const rawEmail = String(formData.get("email") ?? email);
    const rawPassword = String(formData.get("password") ?? password);
    const rawFullName = String(formData.get("fullName") ?? fullName);

    const cleanEmail = rawEmail.trim().toLowerCase();
    const cleanPassword = rawPassword;
    const cleanFullName = rawFullName.trim();

    if (rawEmail !== email) setEmail(rawEmail);
    if (rawPassword !== password) setPassword(rawPassword);
    if (rawFullName !== fullName) setFullName(rawFullName);
    if (!cleanEmail) return;

    const department =
      requestedRole === "safety"
        ? "HSE / Site Safety Team"
        : "Medical / Ambulance Team";

    // Local / Demo Mode Self-Signup & Sign-In
    if (!supabaseReady) {
      if (authView === "signup") {
        if (!cleanFullName) {
          setFeedback({ type: "error", text: "Please enter your full name." });
          return;
        }
        if (cleanPassword.length < 6) {
          setFeedback({
            type: "error",
            text: "Password must be at least 6 characters.",
          });
          return;
        }
        const res = onLocalRegisterStaff({
          fullName: cleanFullName,
          email: cleanEmail,
          password: cleanPassword,
          requestedRole,
          department,
        });
        if (!res.ok) {
          setFeedback({ type: "error", text: res.error });
        }
        return;
      } else {
        const res = onLocalSignInStaff(cleanEmail, cleanPassword);
        if (!res.ok) {
          setFeedback({ type: "error", text: res.error });
        }
        return;
      }
    }

    // Live Supabase Auth
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const isFetchError = (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err ?? "");
      return /failed to fetch|networkerror|load failed|network request failed/i.test(msg);
    };

    const runWithFetchRetry = async <T,>(fn: () => Promise<T>): Promise<T> => {
      try {
        return await fn();
      } catch (firstErr) {
        if (isFetchError(firstErr)) {
          await new Promise((r) => setTimeout(r, 650));
          return await fn();
        }
        throw firstErr;
      }
    };

    setKeepLoggedInPreference(keepLoggedIn);
    setLoading(true);
    try {
      if (authView === "signup") {
        if (!cleanFullName) {
          throw new Error(
            uiLang === "zh" ? "请输入您的姓名。" : "Please enter your full name."
          );
        }
        const { data, error } = await runWithFetchRetry(async () => {
          const res = await supabase.auth.signUp({
            email: cleanEmail,
            password: cleanPassword,
            options: {
              data: {
                full_name: cleanFullName,
                department,
                requested_role: requestedRole,
              },
            },
          });
          if (res.error && isFetchError(res.error)) throw res.error;
          return res;
        });
        if (error) throw error;

        if (!data.session) {
          // Attempt immediate sign-in (works directly once Confirm Email is OFF in Supabase)
          const { error: signInErr } = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password: cleanPassword,
          });
          if (signInErr) {
            setFeedback({
              type: "success",
              text:
                uiLang === "zh"
                  ? "员工账号已提交！请等待项目管理员审批，然后登录。"
                  : "Staff account submitted! Once the Project Admin approves your account, sign in with your email and password.",
            });
          }
        }
      } else if (signInMethod === "magic") {
        const { error } = await runWithFetchRetry(async () => {
          const res = await supabase.auth.signInWithOtp({
            email: cleanEmail,
            options: {
              emailRedirectTo: `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ""}/auth/callback/`,
            },
          });
          if (res.error && isFetchError(res.error)) throw res.error;
          return res;
        });
        if (error) throw error;
        setFeedback({
          type: "success",
          text:
            uiLang === "zh"
              ? "请检查您的邮箱收件箱，点击一键登录链接。"
              : "Check your email inbox for your one-tap sign-in link.",
        });
      } else {
        const { error } = await runWithFetchRetry(async () => {
          const res = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password: cleanPassword,
          });
          if (res.error && isFetchError(res.error)) throw res.error;
          return res;
        });
        if (error) throw error;
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : "Authentication failed.";
      let friendlyMsg = rawMsg;
      if (/email rate limit exceeded/i.test(rawMsg)) {
        friendlyMsg =
          uiLang === "zh"
            ? "Supabase 邮件发送已达每小时上限。请在 Supabase 后台关闭 Confirm Email（无需邮箱验证），或直接使用上方的 Google 登录。"
            : "Supabase email verification limit reached. Turn OFF 'Confirm email' in Supabase Dashboard (Authentication → Providers → Email), or use 'Continue with Google' above.";
      } else if (isFetchError(err)) {
        friendlyMsg =
          uiLang === "zh"
            ? "网络连接中断，无法连接服务器。请检查手机网络后重试。"
            : "Connection interrupted — could not reach the server. Please check your internet connection and tap Sign In again.";
      }
      setFeedback({
        type: "error",
        text: friendlyMsg,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center px-4 py-8 relative overflow-hidden">
      {/* Subtle radial glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[620px] h-[620px] rounded-full bg-red-600/10 blur-3xl" />

      <div className="w-full max-w-md relative z-10 space-y-5">
        {onToggleLang && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold bg-slate-900 border border-sky-500/40 text-sky-200 hover:text-white hover:border-sky-400 transition cursor-pointer shadow"
              title={t.switchLangTitle}
            >
              <Globe className="w-3.5 h-3.5 text-sky-400" />
              <span>{uiLang === "en" ? "中文 (Chinese)" : "English (EN)"}</span>
            </button>
          </div>
        )}
        {/* Brand Header */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-red-600 shadow-lg shadow-red-600/30 border border-red-400/30">
            <Activity className="w-8 h-8 text-white" strokeWidth={2.5} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              {t.appTitle}
            </h1>
            <p className="text-xs sm:text-sm font-semibold text-sky-300 mt-1">
              {t.preparedBy}
            </p>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              {t.subtitleAuth}
            </p>
          </div>
          {!isInstalled && (
            <button
              type="button"
              onClick={onTriggerInstall}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-slate-900 border border-slate-700 hover:border-red-500/60 text-slate-200 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-red-400" />
              {t.addShortcut}
            </button>
          )}
        </div>

        {/* Main Auth Card */}
        <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4">
          {/* Top Switcher: Sign In vs Create Staff Account */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setAuthView("signin");
                setFeedback(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                authView === "signin"
                  ? "bg-red-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              {t.staffSignIn}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthView("signup");
                setFeedback(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                authView === "signup"
                  ? "bg-red-600 text-white shadow"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              {t.createStaffAccount}
            </button>
          </div>

          {authView === "signup" && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3 text-xs text-amber-200 flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-amber-100">
                  {t.adminApprovalRequired}
                </p>
                <p className="text-amber-200/85 mt-0.5 leading-relaxed">
                  {t.adminApprovalBody}
                </p>
              </div>
            </div>
          )}

          {/* Google / Gmail OAuth (Live Supabase) */}
          {supabaseReady && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 font-semibold text-sm shadow transition cursor-pointer disabled:cursor-not-allowed"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                {t.continueWithGoogle}
              </button>

              <div className="relative flex items-center">
                <div className="flex-grow border-t border-slate-800" />
                <span className="px-3 text-[11px] uppercase tracking-wider text-slate-500">
                  {t.orWithEmail}
                </span>
                <div className="flex-grow border-t border-slate-800" />
              </div>
            </>
          )}

          {/* Email Form */}
          <form onSubmit={handleFormSubmit} className="space-y-3">
            {authView === "signin" && supabaseReady && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setSignInMethod("password")}
                  className={`py-1.5 rounded-md transition cursor-pointer ${
                    signInMethod === "password"
                      ? "bg-slate-800 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {t.emailAndPassword}
                </button>
                <button
                  type="button"
                  onClick={() => setSignInMethod("magic")}
                  className={`py-1.5 rounded-md transition cursor-pointer ${
                    signInMethod === "magic"
                      ? "bg-slate-800 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {t.magicLink}
                </button>
              </div>
            )}

            <div className="space-y-2.5">
              {authView === "signup" && (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      {t.fullName}
                    </label>
                    <input
                      type="text"
                      name="fullName"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.fullNamePlaceholder}
                      className="auth-dark-input w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      {t.teamDepartment}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRequestedRole("medical")}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                          requestedRole === "medical"
                            ? "bg-sky-600/25 border-sky-400 text-sky-100"
                            : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                        }`}
                      >
                        <Stethoscope className="w-3.5 h-3.5" />
                        {t.medicalTeam}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRequestedRole("safety")}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                          requestedRole === "safety"
                            ? "bg-amber-500/25 border-amber-400 text-amber-100"
                            : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                        }`}
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        {t.siteSafetyHse}
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {t.workEmail}
                </label>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.workEmailPlaceholder}
                  className="auth-dark-input w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500"
                />
              </div>

              {(authView === "signup" || signInMethod === "password") && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {t.password}
                  </label>
                  <input
                    type="password"
                    name="password"
                    autoComplete={
                      authView === "signup"
                        ? "new-password"
                        : "current-password"
                    }
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    className="auth-dark-input w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500"
                  />
                </div>
              )}

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={keepLoggedIn}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setKeepLoggedIn(checked);
                    setKeepLoggedInPreference(checked);
                  }}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500/40 accent-emerald-500 cursor-pointer"
                />
                <span className="text-xs text-slate-200 font-medium">
                  {t.alwaysKeepLoggedIn}
                </span>
              </label>
            </div>

            {feedback && (
              <div
                className={`rounded-xl p-3 text-xs flex items-start gap-2 ${
                  feedback.type === "success"
                    ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-200"
                    : "bg-red-500/10 border border-red-500/30 text-red-200"
                }`}
              >
                {feedback.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold text-sm transition cursor-pointer disabled:cursor-not-allowed shadow-lg shadow-red-600/20"
            >
              {authView === "signup" ? (
                <>
                  <UserPlus className="w-4 h-4" />
                  {t.submitForApproval}
                </>
              ) : signInMethod === "magic" && supabaseReady ? (
                <>
                  <Mail className="w-4 h-4" />
                  {t.sendMagicLink}
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  {t.signIn}
                </>
              )}
            </button>
          </form>
        </div>

        {/* Instant Demo / Local Preview Card */}
        <div className="bg-slate-900/75 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              {t.quickDemoPreview}
            </span>
            {pendingCount > 0 && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-200">
                {pendingCount} {t.pendingApproval}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            {supabaseReady
              ? t.previewOfflineHint
              : t.previewLocalHint}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onEnterDemo("admin")}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-red-600/15 hover:bg-red-600/25 border border-red-500/40 text-red-200 text-xs font-semibold transition cursor-pointer"
            >
              <UserCog className="w-4 h-4 text-red-400" />
              {t.doctorAdminBtn}
            </button>
            <button
              type="button"
              onClick={() => onEnterDemo("safety")}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-semibold transition cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              {t.siteSafetyBtn}
            </button>
            <button
              type="button"
              onClick={() => onEnterDemo("medical")}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-200 text-xs font-semibold transition cursor-pointer"
            >
              <Stethoscope className="w-4 h-4 text-sky-400" />
              {t.medicalTeam}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
