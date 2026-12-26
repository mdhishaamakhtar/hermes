import { describe, expect, it } from "vitest";
import type { Question, Quiz } from "@/lib/types";
import {
  isCorrect,
  newQuestionDraft,
  nextOrderIndex,
  questionCount,
  questionPayload,
  quizBlocks,
  toggleCorrect,
  validateQuestion,
  withoutQuestion,
  withPoll,
  withQuestion,
  withQuestionType,
} from "./editor-model";

const filled = () => {
  const draft = newQuestionDraft();
  return {
    ...draft,
    text: "Which planet?",
    options: draft.options.map((option, i) => ({ ...option, text: `O${i}` })),
  };
};
const correct = (draft: ReturnType<typeof newQuestionDraft>) =>
  draft.options.map(isCorrect);

describe("marking answers", () => {
  it("keeps one right answer on a single-answer question", () => {
    expect(correct(toggleCorrect(filled(), 2))).toEqual([
      false,
      false,
      true,
      false,
    ]);
  });
  it("lets several be right on a multi-answer one", () => {
    const multi = withQuestionType(filled(), "MULTI_SELECT");
    expect(correct(toggleCorrect(multi, 2)).filter(Boolean)).toHaveLength(2);
  });
  it("keeps the first right answer when going back to one", () => {
    const multi = toggleCorrect(withQuestionType(filled(), "MULTI_SELECT"), 2);
    expect(correct(withQuestionType(multi, "SINGLE_SELECT"))).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });
  it("gives a poll no right answer, and a quiz question one again", () => {
    const poll = withPoll(filled(), true);
    expect(correct(poll)).not.toContain(true);
    expect(correct(withPoll(poll, false))[0]).toBe(true);
  });
});

describe("validateQuestion", () => {
  const check = (patch: Partial<ReturnType<typeof filled>>) =>
    validateQuestion({ ...filled(), ...patch }, { ownTimer: true });
  it("passes a complete question", () => expect(check({})).toBeNull());
  it("needs text", () => expect(check({ text: " " })).toMatch(/Write/));
  it("needs a real timer", () =>
    expect(check({ timeLimitSeconds: "4" })).toMatch(/at least 5/));
  it("needs every option filled", () =>
    expect(check({ options: newQuestionDraft().options })).toMatch(/Fill in/));
});

it("sends points as numbers and no timer under a shared one", () => {
  const payload = questionPayload(filled(), 3, { ownTimer: false });
  expect(payload.timeLimitSeconds).toBeUndefined();
  expect(payload.options.map((option) => option.pointValue)).toEqual([
    10, 0, 0, 0,
  ]);
});

describe("the cached quiz", () => {
  const question = (id: number, orderIndex: number, passageId: number | null) =>
    ({ id, orderIndex, passageId }) as Question;
  const quiz = {
    questions: [question(1, 1, null), question(3, 3, null)],
    passages: [{ id: 7, orderIndex: 2, subQuestions: [question(2, 0, 7)] }],
  } as Quiz;

  it("interleaves questions and passages in running order", () => {
    expect(quizBlocks(quiz).map((block) => block.kind)).toEqual([
      "question",
      "passage",
      "question",
    ]);
    expect(questionCount(quiz)).toBe(3);
    expect(nextOrderIndex(quiz)).toBe(4);
  });
  it("adds a question to the passage it belongs to, and removes it", () => {
    const added = withQuestion(quiz, question(4, 1, 7));
    expect(added.passages[0].subQuestions.map((q) => q.id)).toEqual([2, 4]);
    expect(questionCount(withoutQuestion(added, 4))).toBe(3);
  });
});
