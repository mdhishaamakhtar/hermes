"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useIsClient } from "@/lib/client";
import { getStoredRejoinToken } from "@/lib/session-storage";
import { SessionLoading } from "../components/SessionLoading";
import { useScrollToTopOn } from "../live-hooks";
import { PlayLobby } from "./PlayLobby";
import { PlayStage } from "./PlayStage";
import { PlayEnded, PlayUnavailable } from "./PlayStatus";
import { usePlaySession } from "./usePlaySession";

/** A player's phone. The rejoin token stored on it says who they are. */
export function PlayClient() {
  const { id } = useParams<{ id: string }>();
  const isClient = useIsClient();
  if (!isClient) return <SessionLoading />;
  return <PlayRoot sessionId={id} />;
}

function PlayRoot({ sessionId }: { sessionId: string }) {
  // Read once: a 404 later clears storage, and this screen should then say
  // the session is gone, not that the player never joined.
  const [token] = useState(() => getStoredRejoinToken(sessionId));
  if (!token) return <PlayUnavailable reason="not-joined" />;
  return <PlaySessionScreen sessionId={sessionId} rejoinToken={token} />;
}

function PlaySessionScreen({
  sessionId,
  rejoinToken,
}: {
  sessionId: string;
  rejoinToken: string;
}) {
  const session = usePlaySession(sessionId, rejoinToken);
  useScrollToTopOn(session.status);

  if (session.removed) return <PlayUnavailable reason="removed" />;
  if (session.missing) return <PlayUnavailable reason="missing" />;
  if (session.loadError) {
    return <PlayUnavailable reason="unreachable" onRetry={session.retry} />;
  }
  if (!session.hydrated) return <SessionLoading />;
  if (session.status === "LOBBY") {
    return <PlayLobby session={session} sessionId={sessionId} />;
  }
  if (session.status === "ENDED") return <PlayEnded />;
  return <PlayStage session={session} />;
}
