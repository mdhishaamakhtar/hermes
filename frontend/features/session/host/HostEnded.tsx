"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { countLabel } from "@/lib/format";
import { SessionTopBar } from "../components/SessionChrome";
import { WrapUp } from "../components/WrapUp";
import { RunAgainButton } from "../results/RunAgain";
import { sessionsApi } from "../session-api";
import type { HostSession } from "./useHostSession";
import { ScreenButton } from "./HostParts";

export function HostEnded({ session }: { session: HostSession }) {
  const { results, participantCount } = session;
  const router = useRouter();
  const [discardOpen, setDiscardOpen] = useState(false);
  const quizHref = results
    ? `/events/${results.eventId}/quizzes/${results.quizId}`
    : "/dashboard";
  return (
    <>
      <SessionTopBar
        connected
        participantCount={participantCount}
        tally="off-air"
      >
        <ScreenButton sessionId={session.sessionId} />
      </SessionTopBar>
      <main
        id="main"
        className="mx-auto w-full max-w-7xl flex-1 px-4 pt-10 pb-24 sm:px-6"
      >
        <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="display display-tight text-[clamp(2.75rem,6vw,4.5rem)] leading-[0.92] text-foreground">
              That&apos;s a wrap
            </h1>
            <p className="mt-3 text-muted">
              {[
                countLabel(participantCount, "player", "players"),
                results &&
                  countLabel(
                    results.questionsAsked ?? results.questions.length,
                    "question",
                    "questions",
                  ),
                results?.quizTitle,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="ghost"
              icon="trash"
              onClick={() => setDiscardOpen(true)}
              className="hover:text-danger"
            >
              Discard this run
            </Button>
            {results && (
              <ButtonLink href={quizHref}>Back to the quiz</ButtonLink>
            )}
            {results && (
              <RunAgainButton quizId={results.quizId} variant="secondary" />
            )}
            <ButtonLink
              href={`/session/${session.sessionId}/review`}
              variant="primary"
              trailingIcon="arrow-right"
            >
              Full review
            </ButtonLink>
          </div>
        </header>
        <WrapUp
          results={results}
          leaderboard={session.leaderboard}
          onCorrectScoring={session.correctScoring}
        />
      </main>
      <ConfirmDialog
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title="Discard this run?"
        description="Its players, answers and scores are deleted, and it stops counting towards the event's standings. Use this after a practice run. This can't be undone."
        confirmLabel="Discard run"
        onConfirm={async () => {
          await sessionsApi.abandon(session.sessionId);
          router.replace(quizHref);
        }}
      />
    </>
  );
}
