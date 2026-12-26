import { describe, expect, it } from "vitest";
import type { QuestionResult, SessionResults } from "../session-types";
import {
  commonWrongAnswer,
  hardestQuestion,
  resultsCsv,
  resultsFileName,
} from "./results-model";

function question(id: number, patch: Partial<QuestionResult> = {}) {
  return {
    id,
    text: `Q${id}`,
    orderIndex: id,
    timeLimitSeconds: 20,
    passageId: null,
    passageText: null,
    asked: true,
    totalAnswers: 2,
    poll: false,
    options: [
      {
        id: id * 10 + 1,
        text: "A",
        orderIndex: 0,
        isCorrect: true,
        count: 1,
        pointValue: 10,
      },
      {
        id: id * 10 + 2,
        text: "B",
        orderIndex: 1,
        isCorrect: false,
        count: 1,
        pointValue: -3,
      },
    ],
    ...patch,
  } satisfies QuestionResult;
}

const answer = (questionId: number, option: number, score: number) => ({
  questionId,
  selectedOptionIds: [option],
  score,
  correct: score > 0,
  answerTimeMs: 900,
});

const results: SessionResults = {
  sessionId: 9,
  quizId: 5,
  eventId: 1,
  quizTitle: "Friday Trivia: Round 1!",
  startedAt: "2026-03-04T19:00:00Z",
  endedAt: null,
  participantCount: 2,
  questionsAsked: 2,
  leaderboard: [],
  questions: [question(1), question(2), question(3, { asked: false })],
  players: [
    {
      participantId: 1,
      displayName: "Ada, Countess",
      rank: 1,
      score: 20,
      correctCount: 2,
      answeredCount: 2,
      answers: [answer(1, 11, 10), answer(2, 21, 10)],
    },
    {
      participantId: 2,
      displayName: "=HYPERLINK(1)",
      rank: 2,
      score: -3,
      correctCount: 0,
      answeredCount: 1,
      answers: [answer(1, 12, -3)],
    },
  ],
};

describe("resultsCsv", () => {
  const [header, first, second] = resultsCsv(results).split("\r\n");

  it("has two columns per question asked", () => {
    expect(header).toBe(
      "Rank,Player,Score,Right,Answered,Q1 answer,Q1 points,Q2 answer,Q2 points",
    );
  });
  it("quotes names with commas", () => {
    expect(first).toBe('1,"Ada, Countess",20,2,2,A,10,A,10');
  });
  it("defuses formulas in names but leaves negative scores as numbers", () => {
    expect(second).toBe("2,'=HYPERLINK(1),-3,0,1,B,-3,,");
  });
});

it("finds the hardest question and the most common wrong answer", () => {
  expect(hardestQuestion(results)?.question.id).toBe(1);
  expect(commonWrongAnswer(results)?.letter).toBe("B");
});

it("names the file after the quiz and the day", () => {
  expect(resultsFileName(results)).toBe(
    "hermes-friday-trivia-round-1-2026-03-04.csv",
  );
});
