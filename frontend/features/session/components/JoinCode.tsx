"use client";

import { useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { toast } from "@/components/ui/Toast";
import { duration, ease, stagger } from "@/lib/motion";

const PLACEHOLDER = "······";

const SIZES = {
  /** The big screen's lobby, sized by the projector rather than the page. */
  screen: "h-[clamp(5rem,17vh,12rem)] text-[clamp(3rem,11vh,8rem)] gap-[1vw]",
  /** A strip on the live stage, for latecomers. */
  strip: "h-14 text-3xl gap-1.5",
} as const;

/**
 * The join code as the room sees it: six mono cells, slashed zero and all,
 * so "0" and "O" never get confused from across a hall. The cells land one
 * after another when the code first appears.
 */
export function JoinCodeDisplay({
  code,
  size,
}: {
  code: string;
  size: keyof typeof SIZES;
}) {
  const characters = (code || PLACEHOLDER).split("");
  return (
    <div
      className={`grid grid-cols-6 font-mono font-semibold text-foreground ${SIZES[size]}`}
      aria-label={
        code ? `Join code ${code.split("").join(" ")}` : "Join code loading"
      }
      role="img"
    >
      {characters.map((character, index) => (
        <motion.span
          key={`${index}-${character}`}
          aria-hidden
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: duration.stage,
            delay: stagger(index),
            ease: ease.out,
          }}
          className="flex h-full items-center justify-center border border-border-strong bg-background"
        >
          {character}
        </motion.span>
      ))}
    </div>
  );
}

const noSubscribe = () => () => {};

/** The public join URL for this deployment, known only in the browser. */
export function useJoinUrl(code: string) {
  const origin = useSyncExternalStore(
    noSubscribe,
    () => window.location.origin,
    () => "",
  );
  return {
    display: origin ? `${new URL(origin).host}/join` : "/join",
    withCode: `${origin}/join?code=${encodeURIComponent(code)}`,
  };
}

export async function copy(text: string, confirmation: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(confirmation);
  } catch {
    toast.error("Couldn't copy. Select it and copy by hand.");
  }
}
