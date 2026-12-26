"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** The smallest a block may shrink to fit; past it, it clips. */
const FIT_FLOOR = 0.62;

/**
 * Keeps a block inside the frame it sits in. A projector can't scroll, so
 * when a long question, passage or set of answers would run past the edge,
 * its type steps down (by CSS zoom, which reflows the text rather than
 * shrinking a picture of it) until the whole block shows. Content that
 * already fits is left at full size.
 */
export function FitFrame({
  children,
  className = "",
  align = "center",
}: {
  children: ReactNode;
  className?: string;
  /** Where the block sits when it is shorter than the frame. */
  align?: "center" | "start";
}) {
  const frame = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const outer = frame.current;
    const inner = content.current;
    if (!outer || !inner) return;
    const fits = () =>
      inner.getBoundingClientRect().height <= outer.clientHeight + 0.5;
    const fit = () => {
      inner.style.zoom = "1";
      if (fits()) return;
      let low = FIT_FLOOR;
      let high = 1;
      for (let step = 0; step < 7; step++) {
        const zoom = (low + high) / 2;
        inner.style.zoom = String(zoom);
        if (fits()) low = zoom;
        else high = zoom;
      }
      inner.style.zoom = String(low);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(outer);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={frame}
      className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
        align === "center" ? "[justify-content:safe_center]" : ""
      } ${className}`}
    >
      <div ref={content} className="flex-none">
        {children}
      </div>
    </div>
  );
}
