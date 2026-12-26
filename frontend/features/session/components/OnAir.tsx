"use client";

import { useSyncExternalStore } from "react";

export type TallyState = "standby" | "on-air" | "off-air";

const TALLY_LABEL: Record<TallyState, string> = {
  standby: "Standby",
  "on-air": "On air",
  "off-air": "Off air",
};

export function Tally({
  state,
  size = "page",
  className = "",
}: {
  state: TallyState;
  size?: "page" | "screen";
  className?: string;
}) {
  return (
    <span
      data-tally={state}
      data-size={size === "screen" ? "screen" : undefined}
      className={`tally ${className}`}
    >
      {TALLY_LABEL[state]}
    </span>
  );
}

function subscribeSeconds(listener: () => void) {
  // Just after the second turns, so the clock never lags the wall by most of a
  // second.
  let timer = window.setTimeout(
    function tick() {
      listener();
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    },
    1000 - (Date.now() % 1000) + 5,
  );
  return () => window.clearTimeout(timer);
}

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function StationClock({
  className = "text-sm",
}: {
  className?: string;
}) {
  const now = useSyncExternalStore(
    subscribeSeconds,
    () => Math.floor(Date.now() / 1000),
    () => null,
  );
  return (
    <span
      aria-hidden
      className={`font-mono text-muted tabular-nums ${className}`}
    >
      {now === null ? "––:––:––" : timeFormat.format(now * 1000)}
    </span>
  );
}
