"use client";

import { useParams } from "next/navigation";
import { useOrganiserGuard } from "@/features/auth/organiser-session";
import { useWakeLock } from "@/lib/wake-lock";
import { SessionLoading } from "../components/SessionLoading";
import { useScrollToTopOn } from "../live-hooks";
import { HostEnded } from "./HostEnded";
import { HostLobby } from "./HostLobby";
import { HostStage } from "./HostStage";
import { SessionLoadError } from "./SessionLoadError";
import { useHostSession } from "./useHostSession";

export function HostClient() {
  const { id } = useParams<{ id: string }>();
  useOrganiserGuard();
  const session = useHostSession(id);
  useWakeLock(session.status !== "ENDED");
  useScrollToTopOn(session.status);

  if (session.loadError) return <SessionLoadError session={session} />;
  if (!session.hydrated) return <SessionLoading />;
  if (session.status === "LOBBY") return <HostLobby session={session} />;
  if (session.status === "ENDED") return <HostEnded session={session} />;
  return <HostStage session={session} />;
}
