"use client";

import { useEffect, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CountUp } from "@/components/ui/AnimatedNumber";
import { Badge } from "@/components/ui/Badge";
import { Icon, type IconName } from "@/components/ui/Icon";
import { haptics } from "@/lib/haptics";
import { duration, ease } from "@/lib/motion";
import { AnswerOption, type OptionState } from "../components/AnswerOption";
import { VERDICT_LABEL, verdictOf, type Verdict } from "../session-state";
import type { QuestionLifecycle } from "../session-types";
import type { PlayQuestion } from "./play-state";

function optionState(
  question: PlayQuestion,
  optionId: number,
): OptionState | undefined {
  const selected = question.selected.includes(optionId);
  // A poll has no key to reveal: a vote stays a vote.
  if (question.stats.reviewed && question.poll) {
    return selected ? "selected" : undefined;
  }
  if (question.stats.reviewed) {
    const correct = question.stats.correctOptionIds.includes(optionId);
    if (selected) return correct ? "correct" : "wrong";
    return correct ? "missed" : "dimmed";
  }
  return selected ? "selected" : undefined;
}

export function PlayQuestionBlock({
  question,
  lifecycle,
  showNumber,
  pending,
  onToggle,
}: {
  question: PlayQuestion;
  lifecycle: QuestionLifecycle;
  showNumber: boolean;
  pending: boolean;
  onToggle: (optionId: number) => void;
}) {
  const multi = question.questionType === "MULTI_SELECT";
  const interactive = lifecycle === "TIMED" && !question.lockedIn && !pending;
  const reviewed = question.stats.reviewed;
  // One tab stop for the group, on the pick if there is one: the arrow
  // keys move between answers, and Space or Enter picks.
  const tabStop = Math.max(
    0,
    question.options.findIndex((option) =>
      question.selected.includes(option.id),
    ),
  );

  return (
    <section aria-label={`Question ${question.number}`}>
      <h2
        data-question-heading={question.id}
        tabIndex={-1}
        className="display text-[clamp(1.625rem,6.2vw,2.25rem)] leading-[1.1] text-foreground focus:outline-none"
      >
        {showNumber && (
          <span className="mr-2 font-mono text-base font-medium text-subtle">
            Q{question.number}
          </span>
        )}
        {question.text}
      </h2>
      <p className="mt-2 flex items-center gap-2 text-sm text-subtle">
        {question.poll
          ? multi
            ? "A poll: pick any you like. There's no right answer."
            : "A poll: pick one. There's no right answer."
          : multi
            ? "Pick every answer you think is right"
            : "Pick one answer"}
        {question.lockedIn && !reviewed && (
          <Badge tone="success" className="ml-1">
            Locked
          </Badge>
        )}
      </p>

      <div
        role={multi ? "group" : "radiogroup"}
        aria-label={`Answers for question ${question.number}`}
        onKeyDown={moveBetweenAnswers}
        className="mt-5 grid gap-2.5 sm:grid-cols-2"
      >
        {question.options.map((option, index) => (
          <AnswerOption
            key={option.id}
            index={index}
            text={option.text}
            size="lg"
            state={optionState(question, option.id)}
            role={multi ? "checkbox" : "radio"}
            locked={question.lockedIn && !reviewed}
            onPress={() => {
              haptics.select();
              onToggle(option.id);
            }}
            disabled={!interactive}
            tabIndex={index === tabStop ? 0 : -1}
          />
        ))}
      </div>

      <AnimatePresence>
        {reviewed && <ResultBanner question={question} />}
      </AnimatePresence>
    </section>
  );
}

const ARROW_STEP: Record<string, number> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
};

/**
 * Arrow keys move focus round the answers, Home and End to the ends. Focus
 * only: every pick is sent to the server, so picking stays a deliberate
 * Space or Enter.
 */
function moveBetweenAnswers(event: KeyboardEvent<HTMLDivElement>) {
  const answers = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
      "button:not(:disabled)",
    ),
  ];
  const current = answers.indexOf(document.activeElement as HTMLButtonElement);
  if (current < 0) return;
  const step = ARROW_STEP[event.key];
  const next =
    step !== undefined
      ? (current + step + answers.length) % answers.length
      : event.key === "Home"
        ? 0
        : event.key === "End"
          ? answers.length - 1
          : null;
  if (next === null) return;
  event.preventDefault();
  answers[next].focus();
}

const VERDICT_STYLE: Record<
  Verdict,
  { tone: string; icon: IconName | null; iconClass: string }
> = {
  correct: {
    tone: "border-success/50 bg-success/10",
    icon: "check",
    iconClass: "text-success",
  },
  partial: {
    tone: "border-warning/50 bg-warning/10",
    icon: "check",
    iconClass: "text-warning",
  },
  wrong: {
    tone: "border-danger/50 bg-danger/10",
    icon: "close",
    iconClass: "text-danger",
  },
  voted: {
    tone: "border-accent/40 bg-accent/10",
    icon: "poll",
    iconClass: "text-accent",
  },
  none: { tone: "border-border-strong bg-surface", icon: null, iconClass: "" },
};

/**
 * The moment of truth after each question: the verdict lands with a small
 * spring, and the points the server graded count up. The words match the
 * results page exactly, so an answer is never called two things.
 */
function ResultBanner({ question }: { question: PlayQuestion }) {
  const earned = question.earned ?? 0;
  const verdict = verdictOf({
    selected: question.selected,
    correctOptionIds: question.stats.correctOptionIds,
    earned,
    multiSelect: question.questionType === "MULTI_SELECT",
    poll: question.poll,
  });
  const style = VERDICT_STYLE[verdict];

  // The verdict lands in the hand on the same frame it lands on screen. A
  // vote is neither won nor lost, so it stays quiet.
  useEffect(() => {
    if (verdict !== "none" && verdict !== "voted") haptics.result(earned > 0);
  }, [verdict, earned]);

  return (
    <motion.div
      role="status"
      data-verdict={verdict}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.stage, ease: ease.out }}
      className={`mt-5 flex items-center justify-between gap-4 border px-5 py-4 ${style.tone}`}
    >
      <p className="flex items-center gap-2.5 text-lg font-semibold text-foreground">
        {style.icon && (
          <Icon name={style.icon} size={18} className={style.iconClass} />
        )}
        {VERDICT_LABEL[verdict]}
      </p>
      {!question.poll && (
        <p className="font-mono text-2xl font-semibold text-foreground">
          {earned > 0 ? "+" : ""}
          <CountUp value={earned} seconds={0.7} />
          <span className="ml-1.5 text-sm font-medium text-subtle">pts</span>
        </p>
      )}
    </motion.div>
  );
}
