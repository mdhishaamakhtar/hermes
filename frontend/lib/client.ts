import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/**
 * False while rendering on the server and during hydration, true after.
 * Gate anything that reads this device's storage behind it, so the server's
 * render and the first browser render agree.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

const PHONE =
  "(pointer: coarse) and (max-width: 40rem), (pointer: coarse) and (max-height: 30rem)";

/** A phone, held either way up. Tablets are not: they can drive a projector. */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(PHONE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}
