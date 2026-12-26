import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  IDLE_COUNTDOWN,
  startCountdown,
  type Countdown,
} from "../session-state";
import { CountdownClock } from "./Countdown";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const label = () => screen.getByRole("timer").getAttribute("aria-label");
const show = (countdown: Countdown) =>
  render(<CountdownClock countdown={countdown} lifecycle="TIMED" />);

it("ticks each second and stops at zero", () => {
  show(startCountdown(IDLE_COUNTDOWN, 3, 20, Date.now()));
  const seen = [label()];
  for (let i = 0; i < 4; i++) {
    act(() => void vi.advanceTimersByTime(1000));
    act(() => void vi.advanceTimersByTime(5));
    seen.push(label());
  }
  expect(seen).toEqual([
    "3 seconds left",
    "2 seconds left",
    "1 seconds left",
    "0 seconds left",
    "0 seconds left",
  ]);
});

it("is right after a tab was frozen past several ticks", () => {
  show(startCountdown(IDLE_COUNTDOWN, 20, 20, Date.now()));
  vi.setSystemTime(Date.now() + 12_000);
  act(() => void vi.advanceTimersByTime(1005));
  expect(label()).toBe("7 seconds left");
});
