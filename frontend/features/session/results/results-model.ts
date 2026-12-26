import { byOrderIndex, optionLetter } from "@/lib/options";
import type {
  QuestionResult,
  ResultOption,
  SessionResults,
} from "../session-types";

function scoredQuestions(results: SessionResults): QuestionResult[] {
  return results.questions.filter(
    (question) => question.asked && !question.poll && question.totalAnswers > 0,
  );
}

export interface HardestQuestion {
  question: QuestionResult;
  right: number;
  answered: number;
}

/** Null until there are two to compare. */
export function hardestQuestion(
  results: SessionResults,
): HardestQuestion | null {
  const scored = scoredQuestions(results);
  if (scored.length < 2) return null;
  const rightCount = (questionId: number) =>
    results.players.filter((player) =>
      player.answers.some(
        (answer) => answer.questionId === questionId && answer.correct,
      ),
    ).length;
  return scored
    .map((question) => ({
      question,
      right: rightCount(question.id),
      answered: question.totalAnswers,
    }))
    .reduce((hardest, next) =>
      next.right / next.answered < hardest.right / hardest.answered
        ? next
        : hardest,
    );
}

export interface CommonWrongAnswer {
  question: QuestionResult;
  option: ResultOption;
  letter: string;
}

export function commonWrongAnswer(
  results: SessionResults,
): CommonWrongAnswer | null {
  let best: (CommonWrongAnswer & { share: number }) | null = null;
  for (const question of scoredQuestions(results)) {
    byOrderIndex(question.options).forEach((option, index) => {
      if (option.isCorrect || option.count === 0) return;
      const share = option.count / question.totalAnswers;
      if (!best || share > best.share) {
        best = { question, option, letter: optionLetter(index), share };
      }
    });
  }
  return best;
}

/**
 * Guards a spreadsheet cell: quotes it when needed, and defuses text a
 * spreadsheet would run as a formula (player names are typed by anyone).
 * Numbers are ours and pass as they are: a guarded -3 would arrive as text.
 */
function cell(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function resultsCsv(results: SessionResults): string {
  const asked = results.questions.filter((question) => question.asked);
  const header = [
    "Rank",
    "Player",
    "Score",
    "Right",
    "Answered",
    ...asked.flatMap((question) => [
      `Q${question.orderIndex} answer`,
      `Q${question.orderIndex} points`,
    ]),
  ];
  const rows = results.players.map((player) => [
    player.rank,
    player.displayName,
    player.score,
    player.correctCount,
    player.answeredCount,
    ...asked.flatMap((question) => {
      const answer = player.answers.find((a) => a.questionId === question.id);
      if (!answer || answer.selectedOptionIds.length === 0) return ["", ""];
      const letters = byOrderIndex(question.options)
        .map((option, index) =>
          answer.selectedOptionIds.includes(option.id)
            ? optionLetter(index)
            : null,
        )
        .filter(Boolean)
        .join(" ");
      return [letters, question.poll ? "" : answer.score];
    }),
  ]);
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
}

export function resultsFileName(results: SessionResults): string {
  const slug =
    results.quizTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "session";
  const day = (results.startedAt ?? results.endedAt ?? "").slice(0, 10);
  return `hermes-${slug}${day ? `-${day}` : ""}.csv`;
}
