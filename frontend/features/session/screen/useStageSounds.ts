"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { soundSetting, stageAudio } from "@/lib/stage-audio";
import { PODIUM_DELAY } from "../components/Leaderboard";
import type { HostSession } from "../host/useHostSession";

export function useSoundOn() {
  return useSyncExternalStore(
    soundSetting.subscribe,
    soundSetting.get,
    soundSetting.getServer,
  );
}

/**
 * Plays the stage cues off the session's real state changes, when the
 * screen's sound is on. Each cue fires on the transition, never on a
 * render, so a resync that repeats the same state stays silent.
 */
export function useStageSounds(session: HostSession) {
  const on = useSoundOn();
  const reviewed =
    session.questions.length > 0 &&
    session.questions.every((q) => session.stats[q.id]?.reviewed);
  const now = {
    status: session.status,
    lifecycle: session.lifecycle,
    reviewed,
    scene: session.scene,
  };
  const previous = useRef(now);

  // A saved "on" still needs a press before a browser lets audio play: the
  // clicker's first key, or any click, unlocks it.
  useEffect(() => {
    if (!on) return;
    const unlock = () => void stageAudio.unlock();
    window.addEventListener("keydown", unlock, { once: true });
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => {
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("pointerdown", unlock);
    };
  }, [on]);

  useEffect(() => {
    const before = previous.current;
    previous.current = now;
    if (!on || now.status !== "ACTIVE") return;
    if (now.lifecycle === "TIMED" && before.lifecycle !== "TIMED") {
      stageAudio.answersOpen();
    }
    if (now.lifecycle === "FROZEN" && before.lifecycle === "TIMED") {
      stageAudio.timeUp();
    }
    if (now.reviewed && !before.reviewed) stageAudio.reveal();
    if (now.scene === "STANDINGS" && before.scene !== "STANDINGS") {
      stageAudio.standings();
    }
  });

  // The finale's places land on the podium's own timing.
  const ended = session.status === "ENDED";
  const scorers = session.leaderboard.filter((e) => e.score > 0).length;
  useEffect(() => {
    if (!ended || !on) return;
    const timers = PODIUM_DELAY.show
      .slice(0, Math.min(3, scorers))
      .map((delay, index) =>
        window.setTimeout(() => stageAudio.place(index + 1), delay * 1000),
      );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [ended, on, scorers]);
}
