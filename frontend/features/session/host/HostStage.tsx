"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Icon } from "@/components/ui/Icon";
import { displayModeNote } from "@/features/quizzes/editor-model";
import { formatNumber, percent } from "@/lib/format";
import { spring, stageCut } from "@/lib/motion";
import { AnswerOption } from "../components/AnswerOption";
import { CountdownBar, CountdownClock } from "../components/Countdown";
import { Leaderboard } from "../components/Leaderboard";
import { ScoringDrawer, type ScoringTarget } from "../components/ScoringDrawer";
import { Rundown } from "../components/Rundown";
import { PassagePanel, SessionTopBar } from "../components/SessionChrome";
import { emptyStats } from "../session-state";
import type { QuestionStats } from "../session-types";
import type { StageQuestion } from "./host-state";
import { useClicker } from "./useClicker";
import type { HostSession } from "./useHostSession";
import { Dock, PlayerList, ScreenButton } from "./HostParts";

export function HostStage({ session }: { session: HostSession }) {
  const {
    sessionId,
    lifecycle,
    questions,
    passage,
    displayMode,
    countdown,
    stats,
    leaderboard,
    totalQuestions,
    joinCode,
    participantCount,
    controls,
    pending,
    controlError,
    canAdvance,
    nextStep,
  } = session;
  const [scoring, setScoring] = useState<ScoringTarget | null>(null);
  const [scoringOpen, setScoringOpen] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  useClicker(
    session.advance,
    !confirmEnd && !scoringOpen,
    session.toggleStandings,
  );

  const first = questions[0];
  const last = questions.at(-1);
  const answered = questions.reduce(
    (sum, q) => sum + (stats[q.id]?.totalAnswered ?? 0),
    0,
  );
  const lockedIn = questions.reduce(
    (sum, q) => sum + (stats[q.id]?.totalLockedIn ?? 0),
    0,
  );
  const expected = participantCount * Math.max(1, questions.length);
  const grading =
    lifecycle === "FROZEN" || (lifecycle === "REVIEWING" && !canAdvance);
  const hiddenFromRoom = displayMode !== "LIVE";

  const phase =
    lifecycle === "DISPLAYED"
      ? "Players can read the question. Answers open when you start the timer."
      : lifecycle === "TIMED"
        ? `${formatNumber(answered)} of ${formatNumber(expected)} answers in${
            hiddenFromRoom
              ? ". The big screen keeps them hidden until time is up."
              : "."
          }`
        : grading
          ? "Time's up. Grading answers…"
          : "Results are in. The big screen shows the right answer.";

  const openScoring = (question: StageQuestion) => {
    const points = stats[question.id]?.optionPoints ?? {};
    setScoring({
      questionId: question.id,
      number: question.number,
      text: question.text,
      options: question.options.map((option) => ({
        id: option.id,
        text: option.text,
        pointValue: points[option.id] ?? 0,
      })),
    });
    setScoringOpen(true);
  };

  return (
    <>
      <SessionTopBar
        connected={session.connected}
        participantCount={participantCount}
        tally="on-air"
        clock
      >
        <span className="hidden items-center gap-2 text-sm text-muted md:flex">
          Code
          <span className="font-mono text-foreground">{joinCode}</span>
        </span>
        <ScreenButton sessionId={sessionId} />
      </SessionTopBar>

      <main
        id="main"
        className="mx-auto grid w-full max-w-7xl flex-1 content-start gap-6 px-4 py-6 sm:px-6 xl:grid-cols-[minmax(0,1fr)_21rem]"
      >
        <section
          aria-label="Now on the big screen"
          className="flex min-w-0 flex-col gap-4"
        >
          {passage && <PassagePanel text={passage.text} />}

          <div className="border border-border bg-surface">
            <CountdownBar countdown={countdown} lifecycle={lifecycle} />
            <div className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-6">
              <p className="pt-1.5 text-sm text-muted">
                <span className="font-mono text-foreground">
                  {first && last && last.number > first.number
                    ? `Questions ${first.number}–${last.number}`
                    : `Question ${first?.number ?? "–"}`}
                </span>{" "}
                of {totalQuestions}
                {questions.length === 1 && first?.poll && (
                  <span className="text-accent"> · Poll</span>
                )}
                <span className="max-sm:block">
                  <span className="max-sm:hidden"> · </span>
                  {displayModeNote(displayMode)}
                </span>
              </p>
              <CountdownClock
                countdown={countdown}
                lifecycle={lifecycle}
                className="text-4xl"
              />
            </div>

            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={questions.map((q) => q.id).join("-")}
                {...stageCut}
                className="divide-y divide-border px-5 pb-6 sm:px-6"
              >
                {questions.length === 0 ? (
                  <p className="py-10 text-center text-muted">
                    The next question is on its way…
                  </p>
                ) : (
                  questions.map((question) => (
                    <ControllerQuestion
                      key={question.id}
                      question={question}
                      stats={stats[question.id] ?? emptyStats()}
                      compact={questions.length > 1}
                      countsVisible={lifecycle !== "DISPLAYED"}
                      onEditScoring={
                        lifecycle === "REVIEWING" &&
                        !question.poll &&
                        stats[question.id]?.reviewed
                          ? () => openScoring(question)
                          : undefined
                      }
                    />
                  ))
                )}
              </motion.div>
            </AnimatePresence>

            {lifecycle !== "DISPLAYED" && (
              <div className="border-t border-border px-5 py-4 sm:px-6">
                <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
                  <span className="text-muted">
                    <span className="font-mono text-foreground">
                      {formatNumber(answered)}
                    </span>{" "}
                    answered
                  </span>
                  <span className="text-subtle">
                    {formatNumber(lockedIn)} locked in
                  </span>
                </div>
                <div aria-hidden className="h-1 overflow-hidden bg-border">
                  <motion.div
                    className="h-full origin-left bg-accent"
                    initial={false}
                    animate={{
                      scaleX:
                        expected > 0 ? Math.min(1, answered / expected) : 0,
                    }}
                    transition={spring.bar}
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-20 xl:self-start">
          {first && last && (
            <Rundown
              total={totalQuestions}
              first={first.number}
              last={last.number}
              lifecycle={lifecycle}
            />
          )}
          <section
            aria-labelledby="standings-heading"
            className="border border-border bg-surface p-5"
          >
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2
                id="standings-heading"
                className="text-base font-semibold text-foreground"
              >
                Standings
              </h2>
              <span className="text-xs text-subtle">Only you see these</span>
            </div>
            <Leaderboard entries={leaderboard} limit={10} />
          </section>
          <details className="group border border-border bg-surface">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5 text-base font-semibold text-foreground">
              <span>
                Players{" "}
                <span className="font-mono text-sm font-medium text-subtle">
                  {participantCount}
                </span>
              </span>
              <Icon
                name="chevron-down"
                className="text-subtle transition-transform duration-(--duration-base) group-open:rotate-180"
              />
            </summary>
            <PlayerList
              players={session.players}
              onRemove={session.removePlayer}
              className="px-5 pb-5"
            />
          </details>
        </aside>
      </main>

      <Dock
        status={
          controlError ? (
            <span className="text-danger">{controlError}</span>
          ) : (
            phase
          )
        }
      >
        <Button
          variant="ghost"
          onClick={() => setConfirmEnd(true)}
          className="shrink-0 hover:text-danger max-sm:ghost-flush-start"
        >
          End session
        </Button>
        {session.canShowStandings && (
          <Button
            icon="standings"
            onClick={() => void session.toggleStandings()}
            aria-pressed={session.scene === "STANDINGS"}
            title="Shortcut: S"
            className="shrink-0 max-sm:ml-auto"
          >
            {session.scene === "STANDINGS" ? "Hide standings" : "Standings"}
          </Button>
        )}
        {lifecycle === "TIMED" ? (
          <Button
            size="lg"
            icon="stop"
            onClick={controls.endTimer}
            pending={pending !== null}
            className="max-sm:basis-full"
          >
            {pending === "end-timer" ? "Stopping…" : "End timer now"}
          </Button>
        ) : nextStep ? (
          <Button
            variant="primary"
            size="lg"
            icon={nextStep.control === "start-timer" ? "play" : undefined}
            trailingIcon={
              nextStep.control === "next" ? "arrow-right" : undefined
            }
            onClick={nextStep.run}
            pending={pending !== null}
            title="Shortcut: → or Page Down"
            className="max-sm:basis-full"
          >
            {nextStep.label}
          </Button>
        ) : (
          <Button
            variant="primary"
            size="lg"
            pending
            className="max-sm:basis-full"
          >
            Grading…
          </Button>
        )}
      </Dock>

      <ScoringDrawer
        open={scoringOpen}
        target={scoring}
        onClose={() => setScoringOpen(false)}
        onSave={session.correctScoring}
      />
      <ConfirmDialog
        open={confirmEnd}
        onClose={() => setConfirmEnd(false)}
        title="End the session now?"
        description="Questions not yet asked are skipped, and every player goes straight to their results."
        confirmLabel="End session"
        onConfirm={controls.end}
      />
    </>
  );
}

/** A question as the host sees it: every count, whatever the room is shown. */
function ControllerQuestion({
  question,
  stats,
  compact,
  countsVisible,
  onEditScoring,
}: {
  question: StageQuestion;
  stats: QuestionStats;
  compact: boolean;
  countsVisible: boolean;
  onEditScoring?: () => void;
}) {
  const total = stats.totalAnswered;
  return (
    <div className="py-4 first:pt-3">
      {/* Beside the question on a wide screen; under it on a phone, where
          it would squeeze the question to a word a line. */}
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between sm:gap-4">
        <h2
          className={`display text-balance text-foreground ${
            compact
              ? "text-lg leading-tight sm:text-xl"
              : "text-2xl leading-[1.1] sm:text-3xl"
          }`}
        >
          {compact && (
            <span className="mr-2 font-mono text-base font-medium text-subtle">
              Q{question.number}
            </span>
          )}
          {question.text}
        </h2>
        {onEditScoring && (
          <Button
            size="sm"
            icon="pencil"
            onClick={onEditScoring}
            className="shrink-0"
          >
            Edit scoring
          </Button>
        )}
      </div>
      <ul className="mt-5 grid gap-2 md:grid-cols-2">
        {question.options.map((option, index) => {
          const count = stats.counts[option.id] ?? 0;
          return (
            <li key={option.id}>
              <AnswerOption
                index={index}
                text={option.text}
                state={
                  // A poll has no key: its reveal is the split alone.
                  stats.reviewed && !question.poll
                    ? stats.correctOptionIds.includes(option.id)
                      ? "correct"
                      : "dimmed"
                    : undefined
                }
                share={
                  countsVisible ? (total > 0 ? count / total : 0) : undefined
                }
                aside={
                  countsVisible && (
                    <>
                      <span className="text-foreground">
                        {formatNumber(count)}
                      </span>
                      <span className="w-10 text-right text-muted">
                        {percent(count, total)}%
                      </span>
                    </>
                  )
                }
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
