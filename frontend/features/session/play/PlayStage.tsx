"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ordinal } from "@/lib/format";
import { haptics } from "@/lib/haptics";
import { rise, stageCut } from "@/lib/motion";
import { CountdownBar, CountdownClock } from "../components/Countdown";
import { Leaderboard } from "../components/Leaderboard";
import { PassagePanel, SessionTopBar } from "../components/SessionChrome";
import { QuestionSlate, slateDetail } from "../components/Slate";
import { type Countdown } from "../session-state";
import type { QuestionLifecycle } from "../session-types";
import { useSecondsLeft } from "../useSecondsLeft";
import type { PlaySession } from "./usePlaySession";
import { PlayDock, reviewSummary } from "./PlayDock";
import { PlayQuestionBlock } from "./PlayQuestionBlock";

export function PlayStage({ session }: { session: PlaySession }) {
  const {
    lifecycle,
    questions,
    passage,
    countdown,
    totalQuestions,
    lockPending,
    lockable,
    leaderboard,
    participantId,
    sync,
  } = session;
  const first = questions[0];
  const last = questions.at(-1);
  const reviewed = lifecycle === "REVIEWING";
  const me = leaderboard.find((entry) => entry.participantId === participantId);
  const anyPending = Object.keys(lockPending).length > 0;
  const allLocked =
    questions.length > 0 && questions.every((question) => question.lockedIn);
  const stageKey = questions.map((question) => question.id).join("-");
  const verdictInView = useVerdictInView(reviewed ? stageKey : null);

  // A new question takes focus, so a screen reader reads it out and a
  // keyboard starts from it. By id: the last one is still leaving.
  const stage = useRef<HTMLElement>(null);
  const firstId = first?.id;
  useEffect(() => {
    if (!firstId || document.activeElement?.closest("dialog")) return;
    stage.current
      ?.querySelector<HTMLElement>(`[data-question-heading="${firstId}"]`)
      ?.focus({ preventScroll: true });
  }, [firstId]);

  return (
    <>
      <SessionTopBar
        connected={session.connected}
        participantCount={session.participantCount}
        tally="on-air"
      />
      <div className="chrome sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-[var(--z-raised)] border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          <p className="text-sm text-muted">
            <span className="font-mono text-foreground">
              {first && last && last.number > first.number
                ? `Q${first.number}–${last.number}`
                : `Q${first?.number ?? "–"}`}
            </span>{" "}
            of {totalQuestions}
          </p>
          <CountdownClock
            countdown={countdown}
            lifecycle={lifecycle}
            className="text-2xl"
          />
        </div>
        <CountdownBar countdown={countdown} lifecycle={lifecycle} />
      </div>

      <main
        id="main"
        ref={stage}
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 pt-6 pb-10 sm:px-6"
      >
        <p aria-live="polite" aria-atomic="true" className="sr-only">
          <TimingAnnouncement lifecycle={lifecycle} countdown={countdown} />
        </p>
        {passage && <PassagePanel text={passage.text} />}

        <div className="relative">
          {first && last && (
            <QuestionSlate
              key={stageKey}
              lifecycle={lifecycle}
              first={first.number}
              last={last.number}
              total={totalQuestions}
              detail={slateDetail(questions)}
              size="compact"
            />
          )}

          {/* The next question starts from the top, not wherever the last one
            was scrolled to. */}
          {/* popLayout, not wait: the new question mounts at once, so the
              area under the slate reaches its final height in the slate's
              first frame instead of resizing mid-drop and jolting it. */}
          <AnimatePresence
            mode="popLayout"
            initial={false}
            onExitComplete={() => window.scrollTo(0, 0)}
          >
            <motion.div
              key={stageKey}
              {...stageCut}
              className="flex flex-col gap-10"
            >
              {questions.length === 0 ? (
                <p className="py-16 text-center text-muted">
                  The next question is on its way…
                </p>
              ) : (
                questions.map((question) => (
                  <PlayQuestionBlock
                    key={question.id}
                    question={question}
                    lifecycle={lifecycle}
                    showNumber={questions.length > 1}
                    pending={Boolean(lockPending[question.id])}
                    onToggle={(optionId) =>
                      session.toggleOption(question.id, optionId)
                    }
                  />
                ))
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {reviewed && leaderboard.length > 0 && (
          <motion.section
            {...rise}
            aria-labelledby="standings-heading"
            className="mt-6 border border-border bg-surface p-5"
          >
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <h2
                id="standings-heading"
                className="text-base font-semibold text-foreground"
              >
                Standings
              </h2>
              {me &&
                (me.score > 0 ? (
                  <p className="text-sm text-muted">
                    You&apos;re{" "}
                    <span className="font-semibold text-foreground">
                      {ordinal(me.rank)}
                    </span>{" "}
                    of {leaderboard.length}
                  </p>
                ) : (
                  <p className="text-sm text-muted">No points yet</p>
                ))}
            </div>
            <Leaderboard entries={leaderboard} meId={participantId} limit={5} />
          </motion.section>
        )}
      </main>

      <div className="chrome dock-inset sticky bottom-0 z-[var(--z-dock)] border-t border-border">
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-3 sm:px-6">
          {sync.status !== "idle" && sync.message && (
            <p
              role={sync.status === "error" ? "alert" : "status"}
              className={`text-sm ${sync.status === "error" ? "text-danger" : "text-muted"}`}
            >
              {sync.message}
            </p>
          )}
          <PlayDock
            lifecycle={lifecycle}
            last={Boolean(last && last.number >= totalQuestions)}
            summary={verdictInView ? null : reviewSummary(questions, me)}
            standingsUp={session.scene === "STANDINGS"}
            allLocked={allLocked}
            lockableCount={lockable.length}
            multiple={questions.length > 1}
            pending={anyPending}
            onLockIn={() => {
              haptics.commit();
              session.lockAll();
            }}
          />
        </div>
      </div>
    </>
  );
}

/**
 * The clock in words, for screen readers only, each said once as it
 * changes: answers opening, ten seconds left, time up. The question itself
 * is read when it takes focus, and the verdict has its own status.
 */
function TimingAnnouncement({
  lifecycle,
  countdown,
}: {
  lifecycle: QuestionLifecycle;
  countdown: Countdown;
}) {
  const left = useSecondsLeft(countdown);
  if (lifecycle === "FROZEN") return "Time's up.";
  if (lifecycle !== "TIMED") return "";
  if (countdown.limit > 10 && left > 0 && left <= 10) {
    return "Ten seconds left.";
  }
  return `Answers are open. ${countdown.limit} seconds.`;
}

/**
 * Whether any verdict banner is in sight between the sticky bars. The dock
 * repeats the verdict only once the banners have scrolled away, so the
 * screen never says it twice. `watch` changes when a new set of verdicts
 * lands; null while nothing is graded.
 */
function useVerdictInView(watch: string | null) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    if (watch === null) return;
    const banners = document.querySelectorAll("[data-verdict]");
    const visible = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target);
          else visible.delete(entry.target);
        }
        setInView(visible.size > 0);
      },
      // Clear of the top bar and question strip above, and the dock below.
      { rootMargin: "-104px 0px -96px 0px" },
    );
    banners.forEach((banner) => observer.observe(banner));
    return () => observer.disconnect();
  }, [watch]);
  return watch !== null && inView;
}
