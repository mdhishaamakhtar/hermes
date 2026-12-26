"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RollingNumber } from "@/components/ui/AnimatedNumber";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { countNoun } from "@/lib/format";
import { getStoredDisplayName } from "@/lib/session-storage";
import { SessionTopBar } from "../components/SessionChrome";
import { ScoringRules } from "../components/ScoringRules";
import type { PlaySession } from "./usePlaySession";

export function PlayLobby({
  session,
  sessionId,
}: {
  session: PlaySession;
  sessionId: string;
}) {
  const router = useRouter();
  const [confirmLeave, setConfirmLeave] = useState(false);
  // The player tree renders only in the browser, so storage is readable.
  const [name] = useState(() => getStoredDisplayName(sessionId));

  return (
    <>
      <SessionTopBar
        connected={session.connected}
        participantCount={session.participantCount}
        tally="standby"
      />
      <main
        id="main"
        className="mx-auto flex w-full max-w-xl flex-1 animate-rise flex-col justify-center px-4 py-12 sm:px-6"
      >
        <Badge tone="success" dot className="self-start">
          You&apos;re in
        </Badge>
        <h1 className="display display-tight mt-6 text-[clamp(2.75rem,11vw,4.5rem)] leading-[0.95] text-foreground">
          {name ? `Nice to see you, ${name}.` : "You're in."}
        </h1>
        {session.title && (
          <p className="mt-4 text-xl text-muted">{session.title}</p>
        )}

        {/* The status line sits on the same baseline as "players here". */}
        <div className="mt-12 flex [align-items:last_baseline] justify-between gap-6 border-t border-border pt-6">
          <p className="flex items-center gap-2.5 text-foreground">
            <span aria-hidden className="live-dot text-accent" />
            Waiting for the host to start
          </p>
          <p className="flex shrink-0 flex-col items-end text-sm text-muted">
            <RollingNumber
              value={session.participantCount}
              className="font-mono text-3xl leading-none font-semibold text-foreground"
            />
            <span className="mt-1.5">
              {countNoun(session.participantCount, "player", "players")} here
            </span>
          </p>
        </div>

        <ScoringRules
          rules={session.scoring}
          audience="player"
          className="mt-10 border-t border-border pt-6"
        />

        <p className="mt-10 text-sm text-subtle">
          Keep this screen open. Questions appear here the moment the host
          starts.
        </p>
        <Button
          variant="ghost"
          size="sm"
          icon="sign-out"
          className="mt-4 self-start ghost-flush-start"
          onClick={() => setConfirmLeave(true)}
        >
          Leave session
        </Button>
      </main>

      <ConfirmDialog
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        title="Leave this session?"
        description="To come back you'll need the code again, and you'll join as a new player."
        confirmLabel="Leave"
        onConfirm={() => {
          session.leave();
          router.push("/");
        }}
      />
    </>
  );
}
