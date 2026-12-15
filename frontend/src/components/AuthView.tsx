"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  Layers,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from "lucide-react";
import { LogoMark, Wordmark } from "@/components/Logo";
import { useTheme } from "@/components/ThemeProvider";
import { api, type AuthUser } from "@/lib/api";
import { cx } from "@/lib/format";

type Mode = "login" | "signup" | "reset";
type FieldKey = "fullName" | "email" | "password" | "confirmPassword";

const EASE = [0.22, 1, 0.36, 1] as const;

const COPY: Record<Mode, { title: string; subtitle: string; cta: string; busy: string }> = {
  login: {
    title: "Welcome back",
    subtitle: "Sign in to continue to your document workspace.",
    cta: "Sign in",
    busy: "Signing in…",
  },
  signup: {
    title: "Create your account",
    subtitle: "Start asking better questions of your documents.",
    cta: "Create account",
    busy: "Creating account…",
  },
  reset: {
    title: "Reset your password",
    subtitle: "Enter your email and we’ll send you a recovery link.",
    cta: "Send recovery link",
    busy: "Sending…",
  },
};

const FEATURES = [
  {
    icon: FileCheck2,
    title: "Grounded answers",
    text: "Every claim links to the page it came from.",
  },
  {
    icon: Layers,
    title: "Hybrid retrieval",
    text: "Vector and keyword search across your selected PDFs.",
  },
  {
    icon: ShieldCheck,
    title: "Private by design",
    text: "Your documents and conversations stay in your workspace.",
  },
];

export function AuthView({ onAuthenticated }: { onAuthenticated: (user: AuthUser) => void }) {
  const [mode, setMode] = useState<Mode>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});

  const { theme, toggleTheme } = useTheme();
  const reduce = useReducedMotion();
  const redirectTimer = useRef<number | null>(null);

  const copy = COPY[mode];

  const requirements = useMemo(
    () => [
      { label: "At least 8 characters", met: password.length >= 8 },
      {
        label: "Passwords match",
        met: confirmPassword.length > 0 && confirmPassword === password,
      },
    ],
    [password, confirmPassword]
  );

  const switchMode = (next: Mode) => {
    if (loading) return;
    setMode(next);
    setError(null);
    setInfo(null);
    setFieldErrors({});
    setShowPassword(false);
    if (next !== "signup") {
      setConfirmPassword("");
    }
    if (next === "login") {
      setPassword("");
    }
  };

  const clearFieldError = (key: FieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const validate = (): boolean => {
    const errs: Partial<Record<FieldKey, string>> = {};
    if (mode === "signup" && !fullName.trim()) {
      errs.fullName = "Please enter your full name.";
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      errs.email = "Enter a valid email address.";
    }
    if (mode !== "reset") {
      if (password.length < 8) {
        errs.password =
          mode === "signup"
            ? "Use at least 8 characters."
            : "Please enter your password.";
      }
      if (mode === "signup" && confirmPassword !== password) {
        errs.confirmPassword = confirmPassword ? "Passwords don’t match." : "Confirm your password.";
      }
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || signedIn) return;
    setError(null);
    setInfo(null);
    if (!validate()) return;

    setLoading(true);
    try {
      if (mode === "login") {
        const user = await api.login(email.trim(), password);
        setSignedIn(true);
        // Let the success state register, then hand off to the workspace.
        redirectTimer.current = window.setTimeout(() => onAuthenticated(user), 380);
        return;
      }
      if (mode === "signup") {
        await api.signup(fullName.trim(), email.trim(), password, confirmPassword);
        setInfo("Account created. Sign in to continue.");
        setMode("login");
        setPassword("");
        setConfirmPassword("");
        setShowPassword(false);
        setFieldErrors({});
      } else {
        const res = await api.resetPassword(email.trim());
        setInfo(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      // Keep the button in its loading state while the login transition runs.
      if (mode !== "login") setLoading(false);
      else window.setTimeout(() => setLoading(false), 400);
    }
  };

  const fadeUp = (delay: number) => ({
    initial: reduce ? { opacity: 0 } : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.55, delay, ease: EASE },
  });

  return (
    <div className="relative grid h-full min-h-0 grid-cols-1 overflow-y-auto bg-bg lg:grid-cols-[1.02fr_1fr] lg:overflow-hidden">
      {/* ---------------- Brand panel (desktop) ---------------- */}
      <aside className="relative hidden overflow-hidden border-r border-line bg-surface lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14">
        <div className="dot-grid pointer-events-none absolute inset-0" aria-hidden="true" />

        <motion.div {...fadeUp(0)} className="relative">
          <Wordmark markSize={30} />
        </motion.div>

        <div className="relative max-w-[480px] py-10">
          <motion.p
            {...fadeUp(0.06)}
            className="flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.16em] text-muted"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
            Document Intelligence
          </motion.p>
          <motion.h1
            {...fadeUp(0.12)}
            className="mt-6 text-[46px] font-semibold leading-[1.05] tracking-[-0.04em] text-ink xl:text-[54px]"
          >
            Read less.
            <br />
            <span className="font-serif text-[1.04em] font-normal italic tracking-[-0.015em]">
              Understand more.
            </span>
          </motion.h1>
          <motion.p
            {...fadeUp(0.18)}
            className="mt-6 max-w-[420px] text-[15px] leading-relaxed text-muted"
          >
            Turn dense PDFs into clear, cited answers. Ask in plain language and see exactly which
            page supports every point.
          </motion.p>

          <div className="mt-10 space-y-5">
            {FEATURES.map((f, i) => (
              <motion.div key={f.title} {...fadeUp(0.24 + i * 0.07)} className="flex items-start gap-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-bg text-ink">
                  <f.icon className="h-[17px] w-[17px]" strokeWidth={1.75} />
                </span>
                <div className="pt-0.5">
                  <p className="text-[13.5px] font-medium leading-tight text-ink">{f.title}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{f.text}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        <motion.p {...fadeUp(0.4)} className="relative text-xs text-faint">
          © {new Date().getFullYear()} IntelliDoc AI
        </motion.p>
      </aside>

      {/* ---------------- Form panel ---------------- */}
      <main className="relative flex min-h-full flex-col px-5 py-6 sm:px-10 lg:px-12 lg:py-8">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="lg:hidden">
            <Wordmark markSize={26} />
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-muted transition-colors hover:border-line hover:bg-surface hover:text-ink"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={theme}
                initial={reduce ? { opacity: 0 } : { opacity: 0, rotate: -30, scale: 0.8 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, rotate: 30, scale: 0.8 }}
                transition={{ duration: 0.18 }}
                className="block"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center py-8 sm:py-10">
          <motion.div
            {...fadeUp(0.08)}
            className="w-full max-w-[400px]"
          >
            <div className="mb-8">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={mode}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: EASE }}
                >
                  <h2 className="text-[28px] font-semibold leading-tight tracking-[-0.03em] text-ink">
                    {copy.title}
                  </h2>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{copy.subtitle}</p>
                </motion.div>
              </AnimatePresence>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.form
                key={mode}
                noValidate
                onSubmit={handleSubmit}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: EASE }}
                className="space-y-4"
              >
                {mode === "signup" && (
                  <Field
                    id="fullName"
                    label="Full name"
                    type="text"
                    icon={User}
                    placeholder="Jane Doe"
                    autoComplete="name"
                    value={fullName}
                    onChange={(v) => {
                      setFullName(v);
                      clearFieldError("fullName");
                    }}
                    error={fieldErrors.fullName}
                  />
                )}

                <Field
                  id="email"
                  label="Email address"
                  type="email"
                  icon={Mail}
                  placeholder="you@company.com"
                  autoComplete="email"
                  value={email}
                  onChange={(v) => {
                    setEmail(v);
                    clearFieldError("email");
                  }}
                  error={fieldErrors.email}
                />

                {mode !== "reset" && (
                  <Field
                    id="password"
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    icon={Lock}
                    placeholder={mode === "signup" ? "At least 8 characters" : "Enter your password"}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    value={password}
                    onChange={(v) => {
                      setPassword(v);
                      clearFieldError("password");
                      clearFieldError("confirmPassword");
                    }}
                    error={fieldErrors.password}
                    trailing={
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="rounded-md p-1.5 text-faint transition-colors hover:text-ink"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    }
                    labelAction={
                      mode === "login" ? (
                        <button
                          type="button"
                          onClick={() => switchMode("reset")}
                          className="text-[12.5px] font-medium text-muted transition-colors hover:text-accent"
                        >
                          Forgot password?
                        </button>
                      ) : undefined
                    }
                  />
                )}

                {mode === "signup" && (
                  <>
                    <Field
                      id="confirmPassword"
                      label="Confirm password"
                      type={showPassword ? "text" : "password"}
                      icon={Lock}
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(v) => {
                        setConfirmPassword(v);
                        clearFieldError("confirmPassword");
                      }}
                      error={fieldErrors.confirmPassword}
                    />
                    <ul className="space-y-1.5 pt-0.5" aria-label="Password requirements">
                      {requirements.map((r) => (
                        <li
                          key={r.label}
                          className={cx(
                            "flex items-center gap-2 text-[12.5px] transition-colors duration-200",
                            r.met ? "text-success" : "text-faint"
                          )}
                        >
                          <span
                            className={cx(
                              "flex h-4 w-4 items-center justify-center rounded-full border transition-colors duration-200",
                              r.met
                                ? "border-success/40 bg-success-soft"
                                : "border-line bg-transparent"
                            )}
                          >
                            {r.met && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                          </span>
                          {r.label}
                        </li>
                      ))}
                    </ul>
                  </>
                )}

                <AnimatePresence initial={false} mode="wait">
                  {error && (
                    <motion.div
                      key={`err-${error}`}
                      initial={reduce ? { opacity: 0 } : { opacity: 0, y: -4, height: 0 }}
                      animate={{ opacity: 1, y: 0, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      role="alert"
                      className="overflow-hidden"
                    >
                      <div className="flex items-start gap-2.5 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-3 text-[13px] leading-relaxed text-danger">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    </motion.div>
                  )}
                  {info && (
                    <motion.div
                      key={`info-${info}`}
                      initial={reduce ? { opacity: 0 } : { opacity: 0, y: -4, height: 0 }}
                      animate={{ opacity: 1, y: 0, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      role="status"
                      className="overflow-hidden"
                    >
                      <div className="flex items-start gap-2.5 rounded-xl border border-success/25 bg-success-soft px-3.5 py-3 text-[13px] leading-relaxed text-success">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{info}</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  type="submit"
                  disabled={loading || signedIn}
                  className={cx(
                    "group mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-medium transition-all duration-200 active:scale-[0.985] disabled:opacity-80",
                    signedIn
                      ? "bg-success text-white dark:text-[#0f1a14]"
                      : "bg-accent text-accent-fg hover:bg-accent-hover"
                  )}
                >
                  {signedIn ? (
                    <>
                      <Check className="h-4 w-4" strokeWidth={2.5} />
                      Signed in
                    </>
                  ) : loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {copy.busy}
                    </>
                  ) : (
                    <>
                      {copy.cta}
                      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </>
                  )}
                </button>

                {mode === "reset" && (
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="mx-auto flex items-center gap-1.5 text-[13px] font-medium text-muted transition-colors hover:text-ink"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to sign in
                  </button>
                )}
              </motion.form>
            </AnimatePresence>

            {mode !== "reset" && (
              <p className="mt-7 text-center text-[13.5px] text-muted">
                {mode === "login" ? "New to IntelliDoc AI?" : "Already have an account?"}{" "}
                <button
                  type="button"
                  onClick={() => switchMode(mode === "login" ? "signup" : "login")}
                  className="font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
                >
                  {mode === "login" ? "Create an account" : "Sign in instead"}
                </button>
              </p>
            )}

            <p className="mt-8 flex items-center justify-center gap-1.5 text-[12px] text-faint">
              <LogoMark size={14} className="opacity-60" />
              <span>Answers cite their sources. Always verify what matters.</span>
            </p>
          </motion.div>
        </div>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ */

interface FieldProps {
  id: string;
  label: string;
  type: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  placeholder?: string;
  autoComplete?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  trailing?: React.ReactNode;
  labelAction?: React.ReactNode;
}

function Field({
  id,
  label,
  type,
  icon: Icon,
  placeholder,
  autoComplete,
  value,
  onChange,
  error,
  trailing,
  labelAction,
}: FieldProps) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-muted">
          {label}
        </label>
        {labelAction}
      </div>
      <div className="group relative">
        <Icon
          className={cx(
            "pointer-events-none absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 transition-colors duration-200",
            error
              ? "text-danger"
              : "text-faint group-focus-within:text-accent group-hover:text-muted"
          )}
          strokeWidth={1.75}
        />
        <input
          id={id}
          name={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cx(
            "h-11 w-full rounded-xl border bg-surface pl-10 text-[14.5px] text-ink shadow-[0_1px_1px_rgba(0,0,0,0.02)] outline-none transition-[border-color,box-shadow,background-color] duration-200 placeholder:text-faint focus:bg-bg focus:ring-4",
            trailing ? "pr-11" : "pr-3.5",
            error
              ? "border-danger/50 focus:border-danger focus:ring-danger/10"
              : "border-line hover:border-line-strong focus:border-accent focus:ring-accent-soft"
          )}
        />
        {trailing && (
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2">{trailing}</div>
        )}
      </div>
      <AnimatePresence initial={false}>
        {error && (
          <motion.p
            id={`${id}-error`}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden pt-1.5 text-[12.5px] text-danger"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
