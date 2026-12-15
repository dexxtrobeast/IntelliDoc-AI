"use client";

import { useEffect, useState } from "react";
import { AuthView } from "@/components/AuthView";
import { Workspace } from "@/components/Workspace";
import type { AuthUser } from "@/lib/api";

export default function HomePage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("intellidoc_user");
      if (saved) setUser(JSON.parse(saved));
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  if (!hydrated) return null;

  if (!user) {
    return (
      <AuthView
        onAuthenticated={(u) => {
          localStorage.setItem("intellidoc_user", JSON.stringify(u));
          setUser(u);
        }}
      />
    );
  }

  return (
    <Workspace
      user={user}
      onLogout={() => {
        localStorage.removeItem("intellidoc_user");
        setUser(null);
      }}
    />
  );
}
