"use client";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useIsPhone } from "@/lib/client";
import { copy } from "../components/JoinCode";
import { openScreen, screenUrl } from "./HostParts";

async function sendLink(url: string) {
  if (!navigator.share) {
    await copy(url, "Big screen link copied");
    return;
  }
  // Closing the share sheet rejects; that isn't a failure.
  await navigator.share({ title: "Hermes big screen", url }).catch(() => {});
}

/**
 * Gets the big screen onto a projector. A phone can't be one, so there it
 * offers the link to send to a computer and never opens the screen itself.
 */
export function BigScreenCard({ sessionId }: { sessionId: string }) {
  const phone = useIsPhone();
  const link = () => `${window.location.origin}${screenUrl(sessionId)}`;

  return (
    <section
      aria-labelledby="screen-heading"
      className={`flex flex-col gap-5 border border-border bg-surface p-5 sm:flex-row sm:items-center sm:p-6 ${phone ? "order-last" : ""}`}
    >
      <span
        aria-hidden
        className="grid size-12 shrink-0 place-items-center border border-primary/60 bg-primary/10 text-accent"
      >
        <Icon name="screen" size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="screen-heading" className="font-semibold text-foreground">
          {phone ? "Got a projector or TV?" : "The big screen"}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {phone
            ? "Send this link to the computer it's plugged into and sign in there. It shows the room the join code and each question. Your phone stays the remote."
            : "It shows the join code now and each question once you start. You run the show from here, from your phone, or with a clicker on either."}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {phone ? (
          <Button icon="link" onClick={() => void sendLink(link())}>
            Send link to a computer
          </Button>
        ) : (
          <>
            <Button
              variant="primary"
              trailingIcon="external"
              onClick={() => openScreen(sessionId)}
            >
              Open the big screen
            </Button>
            <Button
              icon="link"
              onClick={() => void copy(link(), "Big screen link copied")}
            >
              Copy link
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
