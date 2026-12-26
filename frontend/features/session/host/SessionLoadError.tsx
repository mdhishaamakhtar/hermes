"use client";

import { LoadError } from "@/components/LoadError";
import { TopBar } from "@/components/TopBar";
import type { HostSession } from "./useHostSession";

export function SessionLoadError({
  session,
}: {
  session: Pick<HostSession, "loadError" | "retry">;
}) {
  return (
    <>
      <TopBar home="/dashboard" width="stage" />
      <main id="main" className="flex flex-1 flex-col">
        <LoadError
          error={session.loadError}
          resource="session"
          back={{ href: "/dashboard", label: "Back to your quizzes" }}
          onRetry={session.retry}
        />
      </main>
    </>
  );
}
