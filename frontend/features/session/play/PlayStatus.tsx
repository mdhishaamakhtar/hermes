"use client";

import { TopBar } from "@/components/TopBar";
import { Button, ButtonLink } from "@/components/ui/Button";
import { StatusScreen } from "@/components/ui/StatusScreen";

export function PlayEnded() {
  return (
    <>
      <TopBar home={null} width="stage" />
      <main id="main" className="flex flex-1 items-center justify-center px-4">
        <div
          role="status"
          className="flex animate-fade flex-col items-center gap-4 text-center"
        >
          <h1 className="display display-tight text-[clamp(2.5rem,9vw,3.75rem)] leading-[0.95] text-balance text-foreground">
            That&apos;s the end of the quiz
          </h1>
          <p className="flex items-center gap-2.5 text-muted">
            <span aria-hidden className="live-dot text-accent" />
            Adding up your results…
          </p>
        </div>
      </main>
    </>
  );
}

/** For a device that is not, or is no longer, a player in this session. */
export function PlayUnavailable({
  reason,
  onRetry,
}: {
  reason: "not-joined" | "missing" | "removed" | "unreachable";
  onRetry?: () => void;
}) {
  const copy = {
    "not-joined": {
      status: "Not joined",
      title: "You haven't joined this session",
      description: "Join with the code on the host's screen, then you're in.",
    },
    removed: {
      status: "Off air",
      title: "The host took you out of this session",
      description:
        "If that was a mistake, ask the host, then join again with the code on the big screen.",
    },
    missing: {
      status: "Off air",
      title: "This session isn't running any more",
      description:
        "The host ended or discarded it. If they've started a new one, join with the new code.",
    },
    unreachable: {
      status: "Signal lost",
      title: "Can't reach the session",
      description:
        "Check your connection. We'll keep trying, and your answers so far are safe.",
    },
  }[reason];

  return (
    <>
      <TopBar width="stage" />
      <main id="main" className="flex flex-1 flex-col">
        <StatusScreen
          status={copy.status}
          statusTone={reason === "unreachable" ? "warning" : "neutral"}
          title={copy.title}
          description={copy.description}
          actions={
            reason === "unreachable" && onRetry ? (
              <Button variant="primary" icon="refresh" onClick={onRetry}>
                Try again
              </Button>
            ) : (
              <ButtonLink
                href="/join"
                variant="primary"
                trailingIcon="arrow-right"
              >
                Join a session
              </ButtonLink>
            )
          }
        />
      </main>
    </>
  );
}
