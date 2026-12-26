"use client";

import { RollingNumber } from "@/components/ui/AnimatedNumber";
import { countNoun } from "@/lib/format";
import { JoinCodeDisplay, useJoinUrl } from "../components/JoinCode";
import { JoinQr } from "../components/JoinQr";
import { PlayerRoll } from "../components/PlayerRoll";
import type { HostSession } from "../host/useHostSession";
import { ScreenShell } from "./ScreenShell";

export function ScreenLobby({ session }: { session: HostSession }) {
  const url = useJoinUrl(session.joinCode);
  const count = session.participantCount;
  return (
    <ScreenShell session={session} tally="standby" joinStrip={false}>
      <div className="grid flex-1 animate-rise grid-cols-[minmax(0,1fr)_auto] items-center gap-[5vw]">
        <div className="flex min-w-0 flex-col gap-[6vh]">
          {session.title && (
            <h1 className="display display-tight optical-start max-w-[18ch] text-[clamp(2.5rem,7vh,5.5rem)] leading-[0.92] text-balance text-foreground">
              {session.title}
            </h1>
          )}
          <div className="flex flex-col gap-[2.5vh]">
            <p className="text-[clamp(1.25rem,3.2vh,2.5rem)] text-muted">
              Join at{" "}
              <span className="font-mono text-foreground">{url.display}</span>{" "}
              with the code
            </p>
            <div className="w-[min(100%,calc(17vh*6+5vw))]">
              <JoinCodeDisplay code={session.joinCode} size="screen" />
            </div>
          </div>
        </div>
        {session.joinCode && (
          <figure className="flex flex-col items-center gap-[1.5vh]">
            <JoinQr
              url={url.withCode}
              className="size-[clamp(11rem,34vh,24rem)]"
            />
            <figcaption className="text-[clamp(1rem,2.4vh,1.75rem)] text-muted">
              or scan to join
            </figcaption>
          </figure>
        )}
      </div>

      <div className="flex flex-col gap-[2vh] border-t border-border pt-[2.5vh]">
        <p className="flex items-baseline gap-[1vw]">
          <RollingNumber
            value={count}
            className="optical-start font-mono text-[clamp(3rem,9vh,7rem)] leading-none font-semibold text-foreground"
          />
          <span className="flex items-center gap-[0.6em] text-[clamp(1.25rem,3vh,2.25rem)] text-muted">
            {count === 0 && (
              <span aria-hidden className="live-dot text-accent" />
            )}
            {count === 0
              ? "Waiting for the first player"
              : `${countNoun(count, "player", "players")} in`}
          </span>
        </p>
        {session.players.length > 0 && (
          <PlayerRoll
            players={session.players}
            limit={24}
            size="screen"
            className="max-h-[16vh] overflow-hidden"
          />
        )}
      </div>
    </ScreenShell>
  );
}
