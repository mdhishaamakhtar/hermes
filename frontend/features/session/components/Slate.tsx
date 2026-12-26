"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { duration, ease } from "@/lib/motion";
import type { QuestionLifecycle } from "../session-types";

const HOLD_MS = 1300;

function pad(number: number) {
  return String(number).padStart(2, "0");
}

export function segmentLabel(first: number, last: number) {
  return last > first ? `Q${pad(first)}–${pad(last)}` : `Q${pad(first)}`;
}

export function slateDetail(
  questions: { questionType: string; poll?: boolean }[],
): string {
  if (questions.length > 1) return `${questions.length} questions, one passage`;
  const multi = questions[0]?.questionType === "MULTI_SELECT";
  if (questions[0]?.poll) return multi ? "Poll, pick any" : "Poll, one vote";
  return multi ? "Pick every right answer" : "One answer";
}

/* Both legs share one top speed, so the drop and the lift feel alike. */
const ABOVE = "translateY(-100%)";
const IN_PLACE = "translateY(0%)";

/**
 * Appears only when a question arrives before its timer runs, so it never costs
 * a player answering time. Place it in a `relative` box and key it by the
 * question.
 */
export function QuestionSlate({
  lifecycle,
  first,
  last,
  total,
  detail,
  size = "stage",
}: {
  lifecycle: QuestionLifecycle;
  first: number;
  last: number;
  total: number;
  detail: string;
  size?: "stage" | "compact";
}) {
  const reduceMotion = useReducedMotion();
  // Decided once, on arrival: a slate never comes back mid-question.
  const [holding, setHolding] = useState(lifecycle === "DISPLAYED");

  useEffect(() => {
    if (!holding) return;
    const timer = window.setTimeout(() => setHolding(false), HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [holding]);

  const [gone, setGone] = useState(!holding);
  const down = holding && lifecycle === "DISPLAYED";
  if (gone) return null;

  return (
    <div aria-hidden className="slate-frame">
      <AnimatePresence onExitComplete={() => setGone(true)}>
        {down && (
          <motion.div
            key="slate"
            className="slate"
            initial={reduceMotion ? { opacity: 0 } : { transform: ABOVE }}
            animate={reduceMotion ? { opacity: 1 } : { transform: IN_PLACE }}
            exit={
              reduceMotion
                ? { opacity: 0, transition: { duration: duration.enter } }
                : {
                    transform: ABOVE,
                    transition: { duration: duration.lift, ease: ease.inOut },
                  }
            }
            transition={
              reduceMotion
                ? { duration: duration.enter }
                : { duration: duration.lift, ease: ease.arrive }
            }
          >
            <p
              className={`display display-tight leading-[0.82] ${
                size === "stage"
                  ? "text-[clamp(4.5rem,11vw,8.5rem)]"
                  : "text-[clamp(3.75rem,17vw,5.5rem)]"
              }`}
            >
              {segmentLabel(first, last)}
            </p>
            <p
              className={`mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono font-medium text-on-primary-muted uppercase ${
                size === "stage" ? "text-base sm:text-lg" : "text-sm"
              }`}
            >
              <span>of {pad(total)}</span>
              <span aria-hidden className="text-on-primary-muted">
                /
              </span>
              <span>{detail}</span>
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
