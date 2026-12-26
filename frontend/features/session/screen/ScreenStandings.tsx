"use client";

import { motion } from "motion/react";
import { fade } from "@/lib/motion";
import { FinalStandings, Leaderboard } from "../components/Leaderboard";
import type { HostSession } from "../host/useHostSession";
import { ScreenShell } from "./ScreenShell";

/** The scoreboard segment the host cuts to between questions. */
export function ScreenStandings({ session }: { session: HostSession }) {
  const last = session.questions.at(-1);
  // A scoreboard lists who has scored; the rest are level on zero.
  const scorers = session.leaderboard.filter((entry) => entry.score > 0);
  return (
    <ScreenShell session={session} tally="on-air">
      <motion.div
        {...fade}
        className="mx-auto flex min-h-0 w-full max-w-[min(80rem,90vw)] flex-1 flex-col justify-center gap-[3.5vh]"
      >
        <div className="flex items-baseline justify-between gap-[3vw]">
          <h1 className="display display-tight optical-start text-[clamp(2.5rem,8vh,5rem)] leading-[0.9] text-foreground">
            Standings
          </h1>
          {last && (
            <p className="font-mono text-[clamp(1.125rem,2.6vh,2rem)] text-muted">
              after <span className="text-foreground">Q{last.number}</span> of{" "}
              {session.totalQuestions}
            </p>
          )}
        </div>
        <Leaderboard
          entries={scorers}
          limit={8}
          size={scorers.length > 5 ? "screen" : "screen-lg"}
          emptyText="Nobody has scored yet."
        />
      </motion.div>
    </ScreenShell>
  );
}

export function ScreenEnded({ session }: { session: HostSession }) {
  return (
    <ScreenShell session={session} tally="off-air" joinStrip={false}>
      <motion.div
        {...fade}
        className="mx-auto flex w-full max-w-[min(80rem,90vw)] flex-1 flex-col justify-center gap-[5vh]"
      >
        <h1 className="display display-tight optical-start text-[clamp(3rem,10vh,6rem)] leading-[0.9] text-foreground">
          Final standings
        </h1>
        <FinalStandings
          entries={session.leaderboard}
          size="screen"
          pace="show"
        />
      </motion.div>
    </ScreenShell>
  );
}
