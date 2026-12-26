"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { Button, ButtonLink } from "@/components/ui/Button";
import { StatusScreen } from "@/components/ui/StatusScreen";
import { useOrganiserGuard } from "@/features/auth/organiser-session";
import { useIsPhone } from "@/lib/client";
import { useWakeLock } from "@/lib/wake-lock";
import { SessionLoading } from "../components/SessionLoading";
import { SessionLoadError } from "../host/SessionLoadError";
import { useClicker } from "../host/useClicker";
import { useHostSession } from "../host/useHostSession";
import { ScreenLobby } from "./ScreenLobby";
import { ScreenStage } from "./ScreenStage";
import { ScreenEnded, ScreenStandings } from "./ScreenStandings";
import { useStageSounds } from "./useStageSounds";

/** The big screen: what the room watches. It shows no control to the room. */
export function ScreenClient() {
  const { id } = useParams<{ id: string }>();
  const phone = useIsPhone();
  const [anyway, setAnyway] = useState(false);
  if (phone && !anyway) {
    return <OnAPhone sessionId={id} onShow={() => setAnyway(true)} />;
  }
  return <BigScreen id={id} />;
}

/** Full screen with no controls is a trap on a phone, so say so first. */
function OnAPhone({
  sessionId,
  onShow,
}: {
  sessionId: string;
  onShow: () => void;
}) {
  return (
    <>
      <TopBar home={null} />
      <main id="main" className="flex flex-1 flex-col">
        <StatusScreen
          title="This is the projector view"
          description="It's made for a computer plugged into a projector or TV, and has no controls. Run the quiz from the host controls."
          actions={
            <>
              <ButtonLink
                href={`/session/${sessionId}/host`}
                variant="primary"
                icon="arrow-left"
              >
                Host controls
              </ButtonLink>
              <Button variant="ghost" onClick={onShow}>
                Show it anyway
              </Button>
            </>
          }
        />
      </main>
    </>
  );
}

function BigScreen({ id }: { id: string }) {
  useOrganiserGuard();
  const session = useHostSession(id);
  useWakeLock(session.status !== "ENDED");
  useClicker(session.advance, true, session.toggleStandings);
  useStageSounds(session);

  if (session.loadError) return <SessionLoadError session={session} />;
  if (!session.hydrated) return <SessionLoading />;
  if (session.status === "LOBBY") return <ScreenLobby session={session} />;
  if (session.status === "ENDED") return <ScreenEnded session={session} />;
  if (session.scene === "STANDINGS") {
    return <ScreenStandings session={session} />;
  }
  return <ScreenStage session={session} />;
}
