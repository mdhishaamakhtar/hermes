import { describe, expect, it } from "vitest";
import {
  groupByPassage,
  IDLE_COUNTDOWN,
  scoringOptionIds,
  secondsLeft,
  startCountdown,
  stopCountdown,
  verdictOf,
} from "./session-state";

describe("the countdown", () => {
  const NOW = 1_000_000;
  const running = startCountdown(IDLE_COUNTDOWN, 20, 20, NOW);

  it("counts to a deadline, whatever happened in between", () => {
    expect(secondsLeft(running, NOW)).toBe(20);
    expect(secondsLeft(running, NOW + 1)).toBe(20);
    expect(secondsLeft(running, NOW + 1000)).toBe(19);
    expect(secondsLeft(running, NOW + 14_200)).toBe(6);
    expect(secondsLeft(running, NOW + 60_000)).toBe(0);
  });

  it("ignores a reading that agrees with it, so nothing jumps", () => {
    expect(startCountdown(running, 15, 20, NOW + 5400)).toBe(running);
  });

  it("moves for one that does not", () => {
    const corrected = startCountdown(running, 10, 20, NOW + 5000);
    expect(secondsLeft(corrected, NOW + 5000)).toBe(10);
    expect(corrected.run).toBe(running.run + 1);
  });

  it("starts afresh after a stop", () => {
    const stopped = stopCountdown(running);
    expect(secondsLeft(stopped, NOW)).toBe(0);
    expect(startCountdown(stopped, 20, 20, NOW + 500).run).toBe(2);
  });
});

describe("verdictOf", () => {
  const base = { correctOptionIds: [1, 2], earned: 0, multiSelect: true };
  it.each([
    ["correct", { selected: [2, 1], earned: 10 }],
    ["partial", { selected: [1], earned: 5 }],
    ["wrong", { selected: [3] }],
    ["none", { selected: [] }],
    ["voted", { selected: [3], poll: true }],
  ])("%s", (verdict, answer) => {
    expect(verdictOf({ ...base, ...answer })).toBe(verdict);
  });
});

it("lets corrected points decide what scores", () => {
  expect(scoringOptionIds({ 1: 0, 2: 5 }, [1])).toEqual([2]);
  expect(scoringOptionIds({}, [1])).toEqual([1]);
});

it("groups only neighbouring questions of one passage", () => {
  const q = (id: number, passageId: number | null) => ({
    id,
    passageId,
    passageText: passageId ? "text" : null,
  });
  const groups = groupByPassage([q(1, null), q(2, 5), q(3, 5), q(4, null)]);
  expect(groups.map((group) => group.kind)).toEqual([
    "single",
    "passage",
    "single",
  ]);
});
