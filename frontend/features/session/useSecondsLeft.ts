"use client";

import { useCallback, useSyncExternalStore } from "react";
import { secondsLeft, type Countdown } from "./session-state";

/**
 * Whole seconds left on a clock, re-read from its deadline as each second
 * turns. Call it in the component that shows the number: only that component
 * then renders every second, not the screen around it.
 */
export function useSecondsLeft(countdown: Countdown): number {
  const { endsAt } = countdown;
  const subscribe = useCallback(
    (onSecond: () => void) => {
      let timer = 0;
      const schedule = () => {
        const remaining = endsAt - Date.now();
        if (remaining <= 0) return;
        // Land just past the turn of the second, never just before it.
        timer = window.setTimeout(
          () => {
            onSecond();
            schedule();
          },
          (remaining % 1000) + 5,
        );
      };
      schedule();
      return () => window.clearTimeout(timer);
    },
    [endsAt],
  );
  return useSyncExternalStore(
    subscribe,
    () => secondsLeft(countdown, Date.now()),
    () => 0,
  );
}
