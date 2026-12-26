"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { RollingNumber } from "@/components/ui/AnimatedNumber";
import { Button } from "@/components/ui/Button";
import { countNoun } from "@/lib/format";
import { soundSetting } from "@/lib/stage-audio";
import { useJoinUrl } from "../components/JoinCode";
import { StationClock, Tally, type TallyState } from "../components/OnAir";
import { ConnectionStatus } from "../components/SessionChrome";
import type { HostSession } from "../host/useHostSession";
import { useSoundOn } from "./useStageSounds";

/*
 * The big screen: the programme output the room watches. It carries no
 * button a viewer can see. The host runs the show from the controller, or
 * from a clicker plugged into this machine; a small strip with full screen
 * and the keys appears only while the mouse moves, and the cursor hides
 * with it.
 */

const IDLE_MS = 2500;

function usePointerIdle() {
  const [idle, setIdle] = useState(true);
  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), IDLE_MS);
    };
    window.addEventListener("pointermove", wake);
    window.addEventListener("pointerdown", wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
    };
  }, []);
  return idle;
}

function useFullscreen() {
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey)
        return;
      if (event.key === "f" || event.key === "F") toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return { fullscreen, toggle };
}

/** The frame every scene sits in: the station's bug above, the join strip below. */
export function ScreenShell({
  session,
  tally,
  joinStrip = true,
  children,
}: {
  session: Pick<HostSession, "connected" | "participantCount" | "joinCode">;
  tally: TallyState;
  /** The lower third telling latecomers how to join. */
  joinStrip?: boolean;
  children: ReactNode;
}) {
  const idle = usePointerIdle();
  const { fullscreen, toggle } = useFullscreen();
  const sound = useSoundOn();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey)
        return;
      if (event.key === "m" || event.key === "M") void soundSetting.set(!sound);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sound]);

  return (
    <div
      className={`flex h-dvh flex-col overflow-hidden bg-background ${idle ? "cursor-none" : ""}`}
    >
      <header className="flex items-center justify-between gap-6 px-[3vw] pt-[3vh]">
        <Logo size="md" />
        <div className="flex items-center gap-[1.75vw] text-[clamp(1rem,2.2vh,1.5rem)] leading-none">
          <ConnectionStatus connected={session.connected} />
          <span className="flex items-baseline gap-[0.4em] text-muted">
            <RollingNumber
              value={session.participantCount}
              className="font-mono text-foreground"
            />
            {countNoun(session.participantCount, "player", "players")}
          </span>
          <StationClock className="" />
          <Tally state={tally} size="screen" />
        </div>
      </header>

      <main
        id="main"
        className="flex min-h-0 flex-1 flex-col px-[3vw] pt-[3vh] pb-[2vh]"
      >
        {children}
      </main>

      {joinStrip && <JoinStrip code={session.joinCode} />}

      <div
        className={`fixed right-[2vw] bottom-[2vh] flex items-center gap-4 border border-border-strong bg-surface px-4 py-2.5 shadow-(--shadow-float) transition-opacity duration-(--duration-enter) ${
          idle ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <p className="text-sm text-muted">
          <kbd className="font-mono text-foreground">→</kbd> next ·{" "}
          <kbd className="font-mono text-foreground">S</kbd> standings ·{" "}
          <kbd className="font-mono text-foreground">M</kbd> sound ·{" "}
          <kbd className="font-mono text-foreground">F</kbd> full screen
        </p>
        <Button
          size="sm"
          icon={sound ? "volume" : "volume-off"}
          onClick={() => void soundSetting.set(!sound)}
        >
          {sound ? "Sound on" : "Sound off"}
        </Button>
        <Button
          size="sm"
          icon={fullscreen ? "collapse" : "expand"}
          onClick={toggle}
        >
          {fullscreen ? "Exit full screen" : "Full screen"}
        </Button>
      </div>
    </div>
  );
}

/** How to get in, kept on screen all show long: joining is open until the end. */
function JoinStrip({ code }: { code: string }) {
  const url = useJoinUrl(code);
  return (
    <footer className="flex items-baseline gap-[1.5vw] border-t border-border px-[3vw] py-[1.6vh] text-[clamp(1rem,2.2vh,1.5rem)] leading-none">
      <span className="text-muted">Join at</span>
      <span className="font-mono text-foreground">{url.display}</span>
      <span aria-hidden className="h-[1em] w-px self-center bg-border-strong" />
      <span className="font-mono font-semibold tracking-[0.18em] text-foreground">
        {code}
      </span>
    </footer>
  );
}
