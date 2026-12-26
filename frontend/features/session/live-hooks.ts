"use client";

import { useEffect, useEffectEvent } from "react";
import type { useStompClient } from "./useStompClient";

/** Listens to one topic for as long as the screen is up. */
export function useTopic<T>(
  { subscribe, unsubscribe }: ReturnType<typeof useStompClient>,
  topic: string,
  onMessage: (message: T) => void,
) {
  const receive = useEffectEvent(onMessage);
  useEffect(() => {
    subscribe(topic, (body) => receive(body as T));
    return () => unsubscribe(topic);
  }, [topic, subscribe, unsubscribe]);
}

/**
 * Resyncs on arrival and whenever this tab comes back to the front. Browsers
 * suspend background tabs, sockets included, so messages may have been missed;
 * this does not wait for the socket to reconnect.
 */
export function useResyncOnReturn(resync: () => void) {
  const onReturn = useEffectEvent(resync);
  useEffect(() => {
    onReturn();
    const onVisible = () => {
      if (document.visibilityState === "visible") onReturn();
    };
    const onFocus = () => onReturn();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
}

/** The lobby, the stage and the wrap-up are separate screens: open each at the top. */
export function useScrollToTopOn(screen: string) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);
}
