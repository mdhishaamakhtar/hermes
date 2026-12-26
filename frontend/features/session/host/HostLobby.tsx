"use client";

import { RollingNumber } from "@/components/ui/AnimatedNumber";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { countNoun } from "@/lib/format";
import { copy, JoinCodeDisplay, useJoinUrl } from "../components/JoinCode";
import { JoinQr } from "../components/JoinQr";
import { ScoringRules } from "../components/ScoringRules";
import { SessionTopBar } from "../components/SessionChrome";
import { useClicker } from "./useClicker";
import type { HostSession } from "./useHostSession";
import {
  Dock,
  openScreen,
  PlayerList,
  ScreenButton,
  screenUrl,
} from "./HostParts";

export function HostLobby({ session }: { session: HostSession }) {
  const {
    sessionId,
    participantCount,
    joinCode,
    nextStep,
    pending,
    controlError,
  } = session;
  const url = useJoinUrl(joinCode);
  useClicker(session.advance);

  return (
    <>
      <SessionTopBar
        connected={session.connected}
        participantCount={participantCount}
        tally="standby"
        clock
      >
        <ScreenButton sessionId={sessionId} />
      </SessionTopBar>

      <main
        id="main"
        className="mx-auto grid w-full max-w-6xl flex-1 animate-rise content-start gap-8 px-4 pt-8 pb-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:pt-12"
      >
        <div className="flex min-w-0 flex-col gap-8">
          <header>
            <h1 className="display display-tight text-[clamp(2.5rem,6vw,4rem)] leading-[0.92] text-balance text-foreground">
              {session.title || "Lobby"}
            </h1>
            <p className="mt-3 max-w-[38rem] text-lg text-muted">
              Players are joining. Put the big screen on the projector, then
              start when the room is ready.
            </p>
          </header>

          <section
            aria-labelledby="screen-heading"
            className="flex flex-col gap-5 border border-border bg-surface p-5 sm:flex-row sm:items-center sm:p-6"
          >
            <span
              aria-hidden
              className="grid size-12 shrink-0 place-items-center border border-primary/60 bg-primary/10 text-accent"
            >
              <Icon name="screen" size={22} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="screen-heading" className="font-semibold text-foreground">
                The big screen
              </h2>
              <p className="mt-1 text-sm text-muted">
                It shows the join code now and each question once you start. You
                run the show from here, from your phone, or with a clicker on
                either.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                variant="primary"
                trailingIcon="external"
                onClick={() => openScreen(sessionId)}
              >
                Open it
              </Button>
              <Button
                icon="link"
                onClick={() =>
                  void copy(
                    `${window.location.origin}${screenUrl(sessionId)}`,
                    "Big screen link copied",
                  )
                }
              >
                Copy link
              </Button>
            </div>
          </section>

          <section
            aria-labelledby="join-heading"
            className="flex flex-col gap-6 border border-border bg-surface p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6"
          >
            <div className="min-w-0">
              <h2 id="join-heading" className="font-semibold text-foreground">
                Players join at{" "}
                <span className="font-mono text-accent">{url.display}</span>
              </h2>
              <div className="mt-5 max-w-md">
                <JoinCodeDisplay code={joinCode} size="strip" />
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  icon="copy"
                  disabled={!joinCode}
                  onClick={() => void copy(joinCode, "Join code copied")}
                >
                  Copy code
                </Button>
                <Button
                  size="sm"
                  icon="link"
                  disabled={!joinCode}
                  onClick={() => void copy(url.withCode, "Join link copied")}
                >
                  Copy join link
                </Button>
              </div>
            </div>
            {joinCode && (
              <figure className="flex shrink-0 items-center gap-4 sm:w-32 sm:flex-col sm:items-start sm:gap-2">
                <JoinQr url={url.withCode} className="size-24 sm:size-32" />
                <figcaption className="text-sm text-muted">
                  Scan to join. Try it on your own phone first.
                </figcaption>
              </figure>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-6">
          <section
            aria-labelledby="players-heading"
            className="border border-border bg-surface p-5"
          >
            <h2
              id="players-heading"
              className="text-base font-semibold text-foreground"
            >
              Players
            </h2>
            <p className="mt-3 flex items-baseline gap-3">
              <RollingNumber
                value={participantCount}
                className="font-mono text-5xl leading-none font-semibold text-foreground"
              />
              <span className="flex items-center gap-2 text-muted">
                {participantCount === 0 ? (
                  <>
                    <span aria-hidden className="live-dot text-accent" />
                    Waiting for the first
                  </>
                ) : (
                  `${countNoun(participantCount, "player", "players")} in`
                )}
              </span>
            </p>
            <PlayerList
              players={session.players}
              onRemove={session.removePlayer}
              className="mt-4"
            />
          </section>
          <ScoringRules
            rules={session.scoring}
            audience="host"
            className="border border-border bg-surface p-5"
          />
        </aside>
      </main>

      <Dock
        status={
          controlError ? (
            <span className="text-danger">{controlError}</span>
          ) : participantCount === 0 ? (
            "You can start once the first player is in."
          ) : (
            "Latecomers can still join with the code once you start."
          )
        }
      >
        <Button
          variant="primary"
          size="lg"
          icon="play"
          onClick={session.controls.start}
          pending={pending !== null}
          disabled={!nextStep}
          title="Shortcut: → or Page Down"
          className="max-sm:flex-1"
        >
          {pending === "start" ? "Starting…" : "Start the quiz"}
        </Button>
      </Dock>
    </>
  );
}
