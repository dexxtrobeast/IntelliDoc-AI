"use client";

import { Check, LogOut, Moon, Sun } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useTheme } from "@/components/ThemeProvider";
import type { AnswerDepth } from "@/components/Composer";
import type { AuthUser } from "@/lib/api";
import { cx, initials } from "@/lib/format";

const DEPTH_OPTIONS: Array<{ value: AnswerDepth; label: string; hint: string }> = [
  { value: "Concise", label: "Concise", hint: "Short, direct answers" },
  { value: "Balanced", label: "Balanced", hint: "Answer with explanation" },
  { value: "Detailed", label: "Detailed", hint: "Full structured breakdown" },
];

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  user: AuthUser;
  answerDepth: AnswerDepth;
  onDepthChange: (depth: AnswerDepth) => void;
  onLogout: () => void;
}

export function SettingsModal({
  open,
  onClose,
  user,
  answerDepth,
  onDepthChange,
  onLogout,
}: SettingsModalProps) {
  const { theme, setTheme } = useTheme();

  return (
    <Modal open={open} onClose={onClose} labelledBy="settings-title" className="max-w-[520px]">
      <div className="max-h-[85vh] overflow-y-auto p-6">
        <h2 id="settings-title" className="text-[18px] font-semibold tracking-[-0.02em] text-ink">
          Settings
        </h2>
        <p className="mt-1 text-[13px] text-muted">Preferences for your workspace on this device.</p>

        {/* Appearance */}
        <section className="mt-6">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
            Appearance
          </h3>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            {(
              [
                { value: "light", label: "Light", hint: "Warm paper", icon: Sun },
                { value: "dark", label: "Dark", hint: "Warm charcoal", icon: Moon },
              ] as const
            ).map((opt) => {
              const active = theme === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTheme(opt.value)}
                  aria-pressed={active}
                  className={cx(
                    "relative flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors duration-150",
                    active
                      ? "border-accent/50 bg-accent-soft"
                      : "border-line bg-bg hover:border-line-strong"
                  )}
                >
                  <span
                    className={cx(
                      "flex h-9 w-9 items-center justify-center rounded-lg border",
                      opt.value === "light"
                        ? "border-line bg-[#f4f2ed] text-[#1c1b18]"
                        : "border-line bg-[#111110] text-[#f1efe9]"
                    )}
                  >
                    <opt.icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium text-ink">{opt.label}</span>
                    <span className="block text-[11.5px] text-faint">{opt.hint}</span>
                  </span>
                  {active && (
                    <span className="absolute right-2.5 top-2.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-accent-fg">
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Chat */}
        <section className="mt-6">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
            Answer depth
          </h3>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
            The default depth new questions are answered with. You can change it per question from
            the composer.
          </p>
          <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl border border-line bg-bg p-1">
            {DEPTH_OPTIONS.map((opt) => {
              const active = answerDepth === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onDepthChange(opt.value)}
                  aria-pressed={active}
                  title={opt.hint}
                  className={cx(
                    "rounded-lg px-2 py-2 text-center text-[12.5px] font-medium transition-all duration-150",
                    active
                      ? "bg-surface text-ink shadow-soft"
                      : "text-muted hover:text-ink"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11.5px] text-faint">
            {DEPTH_OPTIONS.find((d) => d.value === answerDepth)?.hint}
          </p>
        </section>

        {/* Account */}
        <section className="mt-6">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
            Account
          </h3>
          <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-line bg-bg p-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-[12.5px] font-semibold text-bg">
              {initials(user.full_name || user.email)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-medium text-ink">
                {user.full_name || "Account"}
              </p>
              <p className="truncate text-[12.5px] text-muted">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[12.5px] font-medium text-ink transition-colors hover:border-danger/40 hover:text-danger"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </section>

        <p className="mt-6 border-t border-line pt-4 text-[11.5px] text-faint">
          IntelliDoc AI · Document Intelligence API v2.0
        </p>
      </div>
    </Modal>
  );
}
