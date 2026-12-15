"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AuthView } from "@/components/AuthView";
import { LogoMark } from "@/components/Logo";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ToastProvider } from "@/components/ui/Toast";
import { Workspace } from "@/components/Workspace";
import type { AuthUser } from "@/lib/api";

const EASE = [0.22, 1, 0.36, 1] as const;
const STORAGE_KEY = "intellidoc_user";

function BootScreen() {
  return (
    <div className="flex h-full items-center justify-center bg-bg">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.35, ease: EASE }}
      >
        <LogoMark size={38} />
      </motion.div>
    </div>
  );
}

export default function HomePage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore of the saved session after hydration
      if (saved) setUser(JSON.parse(saved) as AuthUser);
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  return (
    <ThemeProvider>
      <ToastProvider>
        <div className="h-full">
          {!hydrated ? (
            <BootScreen />
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              {!user ? (
                <motion.div
                  key="auth"
                  className="h-full"
                  exit={{ opacity: 0, scale: reduce ? 1 : 0.994 }}
                  transition={{ duration: reduce ? 0.01 : 0.24, ease: EASE }}
                >
                  <AuthView
                    onAuthenticated={(u) => {
                      try {
                        localStorage.setItem(STORAGE_KEY, JSON.stringify(u));
                      } catch {
                        // ignore storage errors
                      }
                      setUser(u);
                    }}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="workspace"
                  className="h-full"
                  initial={{ opacity: 0, y: reduce ? 0 : 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: reduce ? 0.01 : 0.36, ease: EASE }}
                >
                  <Workspace
                    user={user}
                    onLogout={() => {
                      try {
                        localStorage.removeItem(STORAGE_KEY);
                      } catch {
                        // ignore storage errors
                      }
                      setUser(null);
                    }}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>
      </ToastProvider>
    </ThemeProvider>
  );
}
