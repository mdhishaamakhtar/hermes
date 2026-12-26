"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { useIsPhone } from "@/lib/client";
import type { PlayerInfo } from "../session-types";

export function screenUrl(sessionId: string) {
  return `/session/${sessionId}/screen`;
}

/** Opens the big screen in its own window, or brings that window back. */
export function openScreen(sessionId: string) {
  window.open(screenUrl(sessionId), `hermes-screen-${sessionId}`);
}

/** Never on a phone, where the big screen would only take the controls away. */
export function ScreenButton({ sessionId }: { sessionId: string }) {
  if (useIsPhone()) return null;
  return (
    <Button
      size="sm"
      icon="screen"
      onClick={() => openScreen(sessionId)}
      title="Open the big screen in a new window"
    >
      Big screen
    </Button>
  );
}

/** The step the dock is waiting on, under the host's thumb on a phone. */
export function Dock({
  status,
  children,
}: {
  status: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="chrome dock-inset sticky bottom-0 z-[var(--z-dock)] border-t border-border">
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:gap-6 sm:px-6">
        <p
          role="status"
          aria-live="polite"
          className="min-w-0 text-sm text-muted sm:flex-1"
        >
          {status}
        </p>
        {/* On a phone the main control takes a row of its own under the
            others, so nothing is pushed off the edge. */}
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Everyone in the room, newest first, each with a way out: a name that
 * should not be on the big screen can be removed before anyone reads it.
 */
export function PlayerList({
  players,
  onRemove,
  className = "",
}: {
  /** In the order they arrived. */
  players: PlayerInfo[];
  onRemove: (participantId: number) => Promise<void>;
  className?: string;
}) {
  const [target, setTarget] = useState<{ id: number; name: string } | null>(
    null,
  );
  const [open, setOpen] = useState(false);

  if (players.length === 0) return null;

  return (
    <>
      <ul
        className={`flex max-h-80 flex-col overflow-y-auto border-t border-border ${className}`}
      >
        {players.toReversed().map((player) => (
          <li
            key={player.participantId}
            className="flex items-center justify-between gap-3 border-b border-border py-1.5 last:border-b-0"
          >
            <span className="min-w-0 truncate text-sm text-foreground">
              {player.displayName}
            </span>
            <Button
              size="sm"
              variant="ghost"
              icon="close"
              aria-label={`Remove ${player.displayName}`}
              title="Remove from the session"
              className="ghost-flush-end shrink-0 hover:text-danger"
              onClick={() => {
                setTarget({
                  id: player.participantId,
                  name: player.displayName,
                });
                setOpen(true);
              }}
            />
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Remove ${target?.name ?? "this player"}?`}
        description="They leave the session, their answers and points go with them, and their phone tells them so. They can join again with the code."
        confirmLabel="Remove"
        onConfirm={() => (target ? onRemove(target.id) : undefined)}
      />
    </>
  );
}
