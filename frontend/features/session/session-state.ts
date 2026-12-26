/**
 * Pure helpers shared by the organiser and player session state machines,
 * and by every screen that lays out finished results.
 */
import type { PassageTimerMode } from "@/lib/types";
import type { QuestionStats } from "./session-types";

/** The passage beside the questions on stage. */
export interface StagePassage {
  id: number;
  text: string;
  timerMode: PassageTimerMode;
}

/** JSON object keys arrive as strings; the id-keyed maps use numbers. */
export function numberKeyed(
  record: Record<string | number, number> | undefined,
): Record<number, number> {
  return Object.fromEntries(
    Object.entries(record ?? {}).map(([key, value]) => [
      Number(key),
      Number(value),
    ]),
  );
}

export function emptyStats(): QuestionStats {
  return {
    counts: {},
    totalAnswered: 0,
    totalLockedIn: 0,
    totalParticipants: 0,
    correctOptionIds: [],
    optionPoints: {},
    revealed: false,
    reviewed: false,
  };
}

/** A stats snapshot from REST, with its maps and ids made numeric. */
export function statsFromSnapshot(
  raw: Record<string, QuestionStats> | undefined,
): Record<number, QuestionStats> {
  return Object.fromEntries(
    Object.entries(raw ?? {}).map(([questionId, stats]) => [
      Number(questionId),
      {
        counts: numberKeyed(stats.counts),
        totalAnswered: stats.totalAnswered ?? 0,
        totalLockedIn: stats.totalLockedIn ?? 0,
        totalParticipants: stats.totalParticipants ?? 0,
        correctOptionIds: (stats.correctOptionIds ?? []).map(Number),
        optionPoints: numberKeyed(stats.optionPoints),
        revealed: Boolean(stats.revealed),
        reviewed: Boolean(stats.reviewed),
      } satisfies QuestionStats,
    ]),
  );
}

/**
 * The options that score. The point map wins when present, because it
 * reflects any correction the organiser made after grading.
 */
export function scoringOptionIds(
  optionPoints: Record<number, number>,
  correctOptionIds: number[],
): number[] {
  const fromPoints = Object.entries(optionPoints)
    .filter(([, points]) => points > 0)
    .map(([id]) => Number(id));
  return fromPoints.length > 0 ? fromPoints : correctOptionIds.map(Number);
}

export function patchStats(
  all: Record<number, QuestionStats>,
  questionId: number,
  patch: Partial<QuestionStats>,
): Record<number, QuestionStats> {
  return {
    ...all,
    [questionId]: { ...(all[questionId] ?? emptyStats()), ...patch },
  };
}

/**
 * The running clock of a question, held as the moment it runs out rather
 * than a number someone has to keep counting down: a throttled tab, a late
 * tick or a re-render can't make it drift. `run` changes whenever the clock
 * (re)starts, which restarts the draining bar.
 */
export interface Countdown {
  /** The question's full time, in seconds. */
  limit: number;
  /** When time runs out, in epoch milliseconds; 0 while nothing runs. */
  endsAt: number;
  run: number;
}

export const IDLE_COUNTDOWN: Countdown = { limit: 0, endsAt: 0, run: 0 };

/**
 * The server reports whole seconds, so two readings of one running clock can
 * disagree by a rounding and a round trip. Within this they are the same clock.
 */
const SAME_CLOCK_MS = 1500;

/**
 * A clock with `left` seconds on it as of `at`. A reading that agrees with
 * the clock already running changes nothing, so a routine resync never makes
 * the digits or the bar jump.
 */
export function startCountdown(
  previous: Countdown,
  left: number,
  limit: number,
  at: number,
): Countdown {
  const safeLeft = Math.max(0, left);
  const endsAt = at + safeLeft * 1000;
  if (
    previous.endsAt > at &&
    Math.abs(previous.endsAt - endsAt) <= SAME_CLOCK_MS
  ) {
    return previous;
  }
  return {
    limit: Math.max(limit, safeLeft),
    endsAt,
    run: previous.run + 1,
  };
}

/** The clock stopped: time ran out, the host ended it, or none has begun. */
export function stopCountdown(countdown: Countdown): Countdown {
  return { ...countdown, endsAt: 0 };
}

/** Whole seconds left at `now`, counting the one in progress. */
export function secondsLeft(countdown: Countdown, now: number): number {
  return Math.max(0, Math.ceil((countdown.endsAt - now) / 1000));
}

/** Consecutive questions from one passage, grouped for display. */
export type PassageGroup<Q> =
  | { kind: "single"; question: Q }
  | { kind: "passage"; passageId: number; text: string; questions: Q[] };

export function groupByPassage<
  Q extends { passageId: number | null; passageText: string | null },
>(questions: Q[]): PassageGroup<Q>[] {
  const groups: PassageGroup<Q>[] = [];
  for (const question of questions) {
    const last = groups.at(-1);
    if (question.passageId == null) {
      groups.push({ kind: "single", question });
    } else if (
      last?.kind === "passage" &&
      last.passageId === question.passageId
    ) {
      last.questions.push(question);
    } else {
      groups.push({
        kind: "passage",
        passageId: question.passageId,
        text: question.passageText ?? "",
        questions: [question],
      });
    }
  }
  return groups;
}

/**
 * How an answer went. Only an exact match is correct, but picking some of
 * the right answers can still score, and calling that wrong beside "+5 pts"
 * would contradict itself. One rule for the reveal, the results page and the
 * organiser's review, so a player never reads two verdicts for one answer.
 * A poll has no right answer, so a pick in one is only ever a vote.
 */
export type Verdict = "correct" | "partial" | "wrong" | "voted" | "none";

export function verdictOf({
  selected,
  correctOptionIds,
  earned,
  multiSelect,
  poll = false,
}: {
  selected: number[];
  correctOptionIds: number[];
  earned: number;
  multiSelect: boolean;
  poll?: boolean;
}): Verdict {
  if (selected.length === 0) return "none";
  if (poll) return "voted";
  const correct = multiSelect
    ? selected.length === correctOptionIds.length &&
      selected.every((id) => correctOptionIds.includes(id))
    : selected.every((id) => correctOptionIds.includes(id));
  if (correct) return "correct";
  return earned > 0 ? "partial" : "wrong";
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  correct: "Correct",
  partial: "Partly right",
  wrong: "Incorrect",
  voted: "Vote counted",
  none: "No answer",
};
