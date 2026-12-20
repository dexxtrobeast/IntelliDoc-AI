"use client";

import { useState } from "react";
import { AuthView } from "@/components/AuthView";
import { Workspace } from "@/components/Workspace";

export default function HomePage() {
  const [sessionId, setSessionId] = useState<string | null>(null);

  if (!sessionId) {
    return (
      <AuthView
        onContinue={() => {
          const id =
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `sess_${Date.now()}`;
          setSessionId(id);
        }}
      />
    );
  }

  return <Workspace sessionId={sessionId} />;
}
