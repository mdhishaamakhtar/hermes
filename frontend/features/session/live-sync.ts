/**
 * Mixes REST snapshots with the STOMP events around them. Two races are
 * ordinary: several triggers ask for a snapshot at once, so calls made during
 * one collapse into a single follow-up; and an event can land while a snapshot
 * is in flight, so it is replayed on top. Events carry absolute values, so the
 * result is never older than what the stream has already said.
 */
export interface LiveSync<A> {
  event: (action: A) => void;
  /**
   * Resolves once a snapshot requested after this call has been applied, or has
   * failed.
   */
  resync: () => Promise<void>;
}

export function createLiveSync<A>(
  dispatch: (action: A) => void,
  load: () => Promise<boolean>,
): LiveSync<A> {
  let running: Promise<void> | null = null;
  let again = false;
  /** Events since the in-flight snapshot was requested, or null if none. */
  let inFlight: A[] | null = null;

  const once = async () => {
    const replay: A[] = [];
    inFlight = replay;
    try {
      if (await load()) replay.forEach(dispatch);
    } catch {
      // `load` reports its own failures; a throw just means nothing applied.
    } finally {
      inFlight = null;
    }
  };

  return {
    event(action) {
      dispatch(action);
      inFlight?.push(action);
    },
    resync() {
      if (running) {
        again = true;
        return running;
      }
      running = (async () => {
        try {
          do {
            again = false;
            await once();
          } while (again);
        } finally {
          running = null;
        }
      })();
      return running;
    },
  };
}
