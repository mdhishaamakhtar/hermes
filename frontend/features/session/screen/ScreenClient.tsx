"use client";

import { useParams } from "next/navigation";
import { useOrganiserGuard } from "@/features/auth/organiser-session";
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
