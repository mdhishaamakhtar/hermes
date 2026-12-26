"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, TextField } from "@/components/ui/Field";
import { LoadingRegion, Skeleton } from "@/components/ui/Skeleton";
import { sessionsApi } from "@/features/session/session-api";
import { describeError, errorStatus } from "@/lib/api";
import { rise } from "@/lib/motion";
import {
  listJoinedSessions,
  storePlayer,
  type JoinedSession,
} from "@/lib/session-storage";
import { CODE_LENGTH, CodeInput, normalizeCode } from "./CodeInput";

const NAME_MAX = 30;

type JoinErrors = Partial<Record<"code" | "name" | "form", string>>;

/** How many remembered sessions to ask about; older ones are long over. */
const RECENT = 5;

/**
 * Whether the server still knows this device's player in a session that has
 * not ended. False for a finished session or an unknown player; any other
 * failure is the connection's, and throws.
 */
async function stillPlaying({ sessionId, token }: JoinedSession) {
  try {
    const { status } = await sessionsApi.rejoin(sessionId, token);
    return status !== "ENDED";
  } catch (err) {
    if (errorStatus(err) === 404) return false;
    throw err;
  }
}

/** The newest session this device joined that is still running, if any. */
function useRunningSession() {
  const [sessionId, setSessionId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const recent = listJoinedSessions().slice(0, RECENT);
    void Promise.all(
      // The banner is a shortcut: if the check fails, there is just no banner.
      recent.map((session) => stillPlaying(session).catch(() => false)),
    ).then((running) => {
      if (!cancelled) {
        setSessionId(recent[running.indexOf(true)]?.sessionId ?? null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return sessionId;
}

/**
 * Gets this device into the session with `code`. A device already playing in
 * it goes back in as the same player: joining again would leave the first one
 * in the room, never answering, and orphan their score.
 */
async function enterSession(code: string, name: string) {
  const known = listJoinedSessions().find(
    (session) => session.joinCode === code,
  );
  if (known && (await stillPlaying(known))) return known.sessionId;

  const joined = await sessionsApi.join(code, name);
  storePlayer(joined.sessionId, joined.rejoinToken, name, code);
  return joined.sessionId;
}

/** The way back for a player who closed the tab mid-quiz. */
export function RunningSessionBanner() {
  const runningSession = useRunningSession();
  return (
    <AnimatePresence>
      {runningSession && (
        <motion.div
          {...rise}
          className="mb-10 flex flex-wrap items-center justify-between gap-4 border border-accent/30 bg-accent/5 px-4 py-3.5"
        >
          <div className="flex items-center gap-3">
            <Badge tone="live" dot>
              Live
            </Badge>
            <p className="text-sm text-foreground">
              You&apos;re still in a session.
            </p>
          </div>
          <ButtonLink
            href={`/session/${runningSession}/play`}
            variant="primary"
            size="sm"
            trailingIcon="arrow-right"
          >
            Rejoin
          </ButtonLink>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Pre-filled from `?code=`, which the QR code and the homepage carry. */
export function JoinForm() {
  const initialCode = normalizeCode(useSearchParams().get("code") ?? "");
  const router = useRouter();
  const codeId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState("");

  const [errors, submit, pending] = useActionState<JoinErrors>(async () => {
    const invalid: JoinErrors = {};
    if (code.length !== CODE_LENGTH) {
      invalid.code = "Enter all six characters of the code.";
    }
    if (!name.trim()) invalid.name = "Add the name other players will see.";
    if (Object.keys(invalid).length > 0) return invalid;

    try {
      const sessionId = await enterSession(code, name.trim());
      router.push(`/session/${sessionId}/play`);
      return {};
    } catch (err) {
      const status = errorStatus(err);
      if (status === 404) {
        return {
          code: "No live session uses that code. Check it with your host.",
        };
      }
      if (status === 409) {
        return {
          code: "That session has ended. Ask your host for a new code.",
        };
      }
      return { form: describeError(err, "Couldn't join that session.") };
    }
  }, {});

  return (
    <form action={submit} noValidate className="mt-10 flex flex-col gap-7">
      <Field id={codeId} label="Session code" error={errors.code}>
        <CodeInput
          id={codeId}
          value={code}
          onChange={(next) => {
            setCode(next);
            if (next.length === CODE_LENGTH && !name) nameRef.current?.focus();
          }}
          invalid={Boolean(errors.code)}
          aria-describedby={errors.code ? `${codeId}-error` : undefined}
          autoFocus={!initialCode}
          enterKeyHint="next"
        />
      </Field>
      <TextField
        ref={nameRef}
        label="Your name"
        hint="Shown on the leaderboard."
        autoComplete="nickname"
        maxLength={NAME_MAX}
        value={name}
        onChange={(event) => setName(event.target.value.slice(0, NAME_MAX))}
        error={errors.name}
        autoFocus={Boolean(initialCode)}
        enterKeyHint="go"
      />
      {errors.form && <Alert>{errors.form}</Alert>}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        trailingIcon="arrow-right"
        pending={pending}
        className="w-full"
      >
        {pending ? "Joining…" : "Join session"}
      </Button>
    </form>
  );
}

export function JoinFormSkeleton() {
  return (
    <LoadingRegion label="Loading the form">
      <div className="mt-10 flex flex-col gap-7">
        <Skeleton className="h-24 w-full sm:h-28" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    </LoadingRegion>
  );
}
