"use client";

import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ordinal } from "@/lib/format";
import { fade } from "@/lib/motion";
import { VERDICT_LABEL, verdictOf, type Verdict } from "../session-state";
import type { LeaderboardEntry, QuestionLifecycle } from "../session-types";
import type { PlayQuestion } from "./play-state";

/**
 * The reveal, said in one line for the dock, where it stays in view however
 * far the questions above have scrolled: the verdict, the points, the rank.
 */
export function reviewSummary(
  questions: PlayQuestion[],
  me: LeaderboardEntry | undefined,
): { verdict: Verdict; text: string } | null {
  if (questions.length === 0 || !questions.every((q) => q.stats.reviewed)) {
    return null;
  }
  const verdicts = questions.map((question) =>
    verdictOf({
      selected: question.selected,
      correctOptionIds: question.stats.correctOptionIds,
      earned: question.earned ?? 0,
      multiSelect: question.questionType === "MULTI_SELECT",
      poll: question.poll,
    }),
  );
  // Votes say nothing about how the scored questions went.
  const scored = verdicts.filter((v) => v !== "voted");
  const earned = questions.reduce((sum, q) => sum + (q.earned ?? 0), 0);
  const verdict: Verdict =
    scored.length === 0
      ? verdicts.includes("voted")
        ? "voted"
        : "none"
      : scored.length === 1
        ? scored[0]
        : scored.every((v) => v === "correct")
          ? "correct"
          : scored.every((v) => v === "none")
            ? "none"
            : earned > 0
              ? "partial"
              : "wrong";
  const allPolls = questions.every((question) => question.poll);
  const parts = [
    VERDICT_LABEL[verdict],
    allPolls ? null : `${earned > 0 ? "+" : ""}${earned} pts`,
    me && me.score > 0 ? `${ordinal(me.rank)} overall` : null,
  ].filter(Boolean);
  return { verdict, text: parts.join(" · ") };
}

const SUMMARY_ICON: Record<
  Verdict,
  { name: IconName; className: string } | null
> = {
  correct: { name: "check", className: "text-success" },
  partial: { name: "check", className: "text-warning" },
  wrong: { name: "close", className: "text-danger" },
  voted: { name: "poll", className: "text-accent" },
  none: null,
};

export function PlayDock({
  lifecycle,
  last,
  summary,
  standingsUp,
  allLocked,
  lockableCount,
  multiple,
  pending,
  onLockIn,
}: {
  lifecycle: QuestionLifecycle;
  /** The final question is on screen. */
  last: boolean;
  /** The reveal in a line, once every question on screen is graded. */
  summary: { verdict: Verdict; text: string } | null;
  /** The host has the standings up on the big screen. */
  standingsUp: boolean;
  allLocked: boolean;
  lockableCount: number;
  multiple: boolean;
  pending: boolean;
  onLockIn: () => void;
}) {
  if (lifecycle === "TIMED" && !allLocked) {
    return (
      <Button
        variant="primary"
        size="lg"
        icon="lock"
        className="w-full"
        disabled={lockableCount === 0 && !pending}
        pending={pending}
        onClick={onLockIn}
      >
        {pending
          ? "Locking in…"
          : multiple && lockableCount > 1
            ? `Lock in ${lockableCount} answers`
            : "Lock in"}
      </Button>
    );
  }

  if (lifecycle === "REVIEWING" && summary) {
    const icon = SUMMARY_ICON[summary.verdict];
    return (
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${summary.text}-${standingsUp}`}
          {...fade}
          className="flex min-h-12 flex-col items-center justify-center gap-0.5 text-center"
        >
          <p className="flex items-center gap-2 font-semibold text-foreground">
            {icon && (
              <Icon name={icon.name} size={16} className={icon.className} />
            )}
            {summary.text}
          </p>
          <p className="text-xs text-muted">
            {standingsUp
              ? "The standings are up on the big screen."
              : last
                ? "That was the last question. Final standings are next."
                : "Next question coming up."}
          </p>
        </motion.div>
      </AnimatePresence>
    );
  }

  const message =
    lifecycle === "DISPLAYED"
      ? "Read the question. Answers open when the host starts the timer."
      : lifecycle === "TIMED"
        ? "Locked in. Hang tight until time's up."
        : lifecycle === "FROZEN"
          ? "Time's up. Grading answers…"
          : standingsUp
            ? "The standings are up on the big screen."
            : last
              ? "That was the last question. Final standings are next."
              : "Next question coming up. Keep this screen open.";

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.p
        key={message}
        {...fade}
        className="flex min-h-12 items-center justify-center gap-2 text-center text-sm text-muted"
      >
        {lifecycle === "TIMED" && (
          <Icon name="lock" size={15} className="text-success" />
        )}
        {message}
      </motion.p>
    </AnimatePresence>
  );
}
