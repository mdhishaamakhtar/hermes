"use client";

import { AnimatePresence, motion } from "motion/react";
import { formatNumber, percent } from "@/lib/format";
import { duration, ease, spring, stageCut } from "@/lib/motion";
import { AnswerOption } from "../components/AnswerOption";
import { CountdownBar, CountdownClock } from "../components/Countdown";
import { QuestionSlate, slateDetail } from "../components/Slate";
import { emptyStats } from "../session-state";
import type { QuestionStats } from "../session-types";
import type { StageQuestion } from "../host/host-state";
import type { HostSession } from "../host/useHostSession";
import { FitFrame } from "./FitFrame";
import { ScreenShell } from "./ScreenShell";

/**
 * The question's size: a lone question takes the stage; one that shares it
 * with a passage or another question steps down, and a long one steps down
 * again, so the frame is filled rather than overrun.
 */
function questionSize(text: string, tight: boolean) {
  if (tight)
    return text.length > 120
      ? "text-[clamp(1.375rem,min(2.3vw,4.3vh),2.875rem)] leading-[1.1]"
      : "text-[clamp(1.5rem,min(2.8vw,5.2vh),3.5rem)] leading-[1.06]";
  if (text.length > 150)
    return "text-[clamp(1.75rem,min(3.4vw,6vh),4.25rem)] leading-[1.08]";
  return "text-[clamp(2.25rem,min(4.6vw,8.5vh),6rem)] leading-[1.03] tracking-[-0.022em]";
}

/** Short answers sit two by two; long ones get a full line each. */
const LONG_OPTION = 34;

export function ScreenStage({ session }: { session: HostSession }) {
  const {
    lifecycle,
    questions,
    passage,
    displayMode,
    countdown,
    stats,
    totalQuestions,
    participantCount,
  } = session;
  const first = questions[0];
  const last = questions.at(-1);
  const tight = questions.length > 1 || Boolean(passage);
  const answered = questions.reduce(
    (sum, q) => sum + (stats[q.id]?.totalAnswered ?? 0),
    0,
  );
  const expected = participantCount * Math.max(1, questions.length);
  // How many have answered says nothing about which way they went, so it
  // shows in every display mode once answers open.
  const showProgress = lifecycle !== "DISPLAYED";
  const key = questions.map((q) => q.id).join("-");

  return (
    <ScreenShell session={session} tally="on-air">
      <div className="flex items-baseline justify-between gap-[3vw]">
        <p className="font-mono text-[clamp(1.125rem,2.6vh,2rem)] text-muted">
          <span className="text-foreground">
            {first && last && last.number > first.number
              ? `Questions ${first.number}–${last.number}`
              : `Question ${first?.number ?? "–"}`}
          </span>{" "}
          of {totalQuestions}
          {questions.length === 1 && first?.poll && (
            <span className="text-accent"> · Poll</span>
          )}
        </p>
        <CountdownClock
          countdown={countdown}
          lifecycle={lifecycle}
          className="optical-end text-[clamp(3rem,10vh,8rem)]"
        />
      </div>
      <CountdownBar
        countdown={countdown}
        lifecycle={lifecycle}
        className="mt-[1.5vh] h-[0.7vh]!"
      />

      <div
        className={`mt-[3.5vh] min-h-0 flex-1 ${
          passage
            ? "grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-[2.5vw]"
            : "flex flex-col"
        }`}
      >
        {passage && (
          <section
            aria-label="Passage"
            className="flex max-h-full min-h-0 flex-col self-start border border-border bg-surface px-[2vw] py-[2.5vh]"
          >
            <p className="label mb-[1.5vh] text-[clamp(0.75rem,1.5vh,1.125rem)]">
              Passage
            </p>
            <FitFrame align="start">
              <p className="max-w-[62ch] text-[clamp(1.125rem,min(1.7vw,3vh),2rem)] leading-[1.55] whitespace-pre-wrap text-foreground/90">
                {passage.text}
              </p>
            </FitFrame>
          </section>
        )}

        <div className="relative flex min-h-0 flex-1 flex-col">
          {first && last && (
            <QuestionSlate
              key={key}
              lifecycle={lifecycle}
              first={first.number}
              last={last.number}
              total={totalQuestions}
              detail={slateDetail(questions)}
            />
          )}
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={key}
              {...stageCut}
              className="flex min-h-0 flex-1 flex-col"
            >
              {questions.length === 0 ? (
                <p className="m-auto text-[clamp(1.25rem,3vh,2rem)] text-muted">
                  The next question is on its way…
                </p>
              ) : (
                <FitFrame align={passage ? "start" : "center"}>
                  <div className="flex flex-col gap-[4vh]">
                    {questions.map((question) => (
                      <ScreenQuestion
                        key={question.id}
                        question={question}
                        stats={stats[question.id] ?? emptyStats()}
                        tight={tight}
                        numbered={questions.length > 1}
                        countsVisible={
                          displayMode === "LIVE"
                            ? lifecycle !== "DISPLAYED"
                            : Boolean(stats[question.id]?.revealed)
                        }
                      />
                    ))}
                  </div>
                </FitFrame>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Always laid out, only faded in: if the row arrived with the timer,
          the stage above would shrink and reflow mid-question. */}
      <motion.div
        aria-hidden={!showProgress}
        className="mt-[3vh]"
        initial={false}
        animate={{ opacity: showProgress ? 1 : 0 }}
        transition={{ duration: duration.enter, ease: ease.out }}
      >
        <div className="mb-[1vh] flex justify-between font-mono text-[clamp(1rem,2.2vh,1.5rem)] text-muted">
          <span>
            <span className="text-foreground">{formatNumber(answered)}</span> of{" "}
            {formatNumber(expected)} answered
          </span>
          <span>{percent(answered, expected)}%</span>
        </div>
        <div aria-hidden className="h-[0.7vh] overflow-hidden bg-border">
          <motion.div
            className="h-full origin-left bg-accent"
            initial={false}
            animate={{
              scaleX: expected > 0 ? Math.min(1, answered / expected) : 0,
            }}
            transition={spring.bar}
          />
        </div>
      </motion.div>
    </ScreenShell>
  );
}

function ScreenQuestion({
  question,
  stats,
  tight,
  numbered,
  countsVisible,
}: {
  question: StageQuestion;
  stats: QuestionStats;
  /** Shares the frame with a passage or another question. */
  tight: boolean;
  /** Several questions are up at once, so each says which it is. */
  numbered: boolean;
  countsVisible: boolean;
}) {
  const total = stats.totalAnswered;
  const oneColumn =
    tight && question.options.some((o) => o.text.length > LONG_OPTION);
  return (
    <section aria-label={`Question ${question.number}`}>
      <h2
        className={`display optical-start text-balance text-foreground ${questionSize(question.text, tight)}`}
      >
        {numbered && (
          <span className="mr-[0.5em] font-mono text-[0.6em] font-medium text-subtle">
            Q{question.number}
          </span>
        )}
        {question.text}
      </h2>
      <ul
        className={`grid ${oneColumn ? "grid-cols-1" : "grid-cols-2"} ${
          tight ? "mt-[3vh] gap-[1.2vh]" : "mt-[6vh] gap-[1.6vh]"
        }`}
      >
        {question.options.map((option, index) => {
          const count = stats.counts[option.id] ?? 0;
          return (
            <li key={option.id}>
              <AnswerOption
                index={index}
                text={option.text}
                size={tight ? "screen-sm" : "screen"}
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
                      <span className="w-[3.2em] text-right text-muted">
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
    </section>
  );
}
