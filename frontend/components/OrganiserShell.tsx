"use client";

import type { ReactNode } from "react";
import useSWR from "swr";
import { TopBar } from "@/components/TopBar";
import { Button } from "@/components/ui/Button";
import { signOut, useOrganiserGuard } from "@/features/auth/organiser-session";

interface Organiser {
  id: number;
  email: string;
  displayName: string;
}

/** Everything behind the organiser login: the account bar, and the guard. */
export function OrganiserShell({ children }: { children: ReactNode }) {
  useOrganiserGuard();
  const { data: organiser } = useSWR<Organiser>("/api/auth/me");

  return (
    <>
      <TopBar home="/dashboard">
        {organiser && (
          <span className="hidden max-w-48 truncate text-sm text-muted sm:block">
            {organiser.displayName}
          </span>
        )}
        <Button
          variant="ghost"
          size="sm"
          icon="sign-out"
          onClick={signOut}
          className="ghost-flush-end"
        >
          Sign out
        </Button>
      </TopBar>
      {children}
    </>
  );
}
