import { describe, expect, it, vi } from "vitest";
import { displayed, hostSync, rejoined, stats } from "@/test/session-fixtures";
import {
  hostReducer,
  initialHostState,
  type HostAction,
} from "./host/host-state";
import { createLiveSync } from "./live-sync";
import {
  initialPlayState,
  playReducer,
  type PlayAction,
} from "./play/play-state";

/** A promise resolved by hand, to hold a snapshot in flight. */
function gate() {
  let open = () => {};
  const promise = new Promise<void>((resolve) => (open = resolve));
  return { promise, open };
}

describe("createLiveSync", () => {
  it("collapses calls made during a snapshot into one follow-up", async () => {
    const first = gate();
    const load = vi
      .fn<() => Promise<boolean>>()
      .mockImplementationOnce(() => first.promise.then(() => true))
      .mockResolvedValue(true);
    const live = createLiveSync(vi.fn(), load);

    const all = [live.resync(), live.resync(), live.resync()];
    first.open();
    await Promise.all(all);

    expect(load).toHaveBeenCalledTimes(2);
  });

  it("replays events that landed mid-snapshot on top of it", async () => {
    const seen: string[] = [];
    const held = gate();
    const live = createLiveSync<string>(
      (action) => seen.push(action),
      async () => {
        await held.promise;
        seen.push("snapshot");
        return true;
      },
    );
    const done = live.resync();
    live.event("news");
    held.open();
    await done;
    expect(seen).toEqual(["news", "snapshot", "news"]);
  });

  it("replays nothing when the snapshot failed, and can run again", async () => {
    const seen: string[] = [];
    const load = vi
      .fn<() => Promise<boolean>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(true);
    const live = createLiveSync<string>((action) => seen.push(action), load);
    const done = live.resync();
    live.event("news");
    await done;
    expect(seen).toEqual(["news"]);
    await live.resync();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("a player's pick made while a slow snapshot is in flight", () => {
  function play(snapshotOf: number, selectedOnServer: number[]) {
    let state = initialPlayState;
    const dispatch = (action: PlayAction) => {
      state = playReducer(state, action);
    };
    const held = gate();
    const live = createLiveSync<PlayAction>(dispatch, async () => {
      await held.promise;
      dispatch({
        type: "REJOINED",
        at: Date.now(),
        response: rejoined(
          snapshotOf,
          {},
          { selectedOptionIds: selectedOnServer },
        ),
        keep: [7],
      });
      return true;
    });
    const done = live.resync();
    live.event({ type: "QUESTION_DISPLAYED", message: displayed(7) });
    live.event({ type: "TIMER_START", seconds: 20, at: Date.now() });
    dispatch({ type: "SELECT", questionId: 7, selected: [2] });
    return {
      async finish() {
        held.open();
        await done;
        return state;
      },
    };
  }

  it("survives a snapshot that already shows the question", async () => {
    const state = await play(7, [2]).finish();
    expect(state.questions[0].selected).toEqual([2]);
    expect(state.lifecycle).toBe("TIMED");
  });

  it("survives a snapshot read before the question went up", async () => {
    const state = await play(6, []).finish();
    expect(state.questions[0].id).toBe(7);
    expect(state.questions[0].selected).toEqual([2]);
    expect(state.lifecycle).toBe("TIMED");
  });
});

it("keeps the host's counts when a snapshot overlaps the question going up", async () => {
  let state = initialHostState("");
  const dispatch = (action: HostAction) => {
    state = hostReducer(state, action);
  };
  const held = gate();
  const live = createLiveSync<HostAction>(dispatch, async () => {
    await held.promise;
    dispatch({
      type: "SYNC",
      at: Date.now(),
      sync: hostSync(7, {
        questionStatsById: { 7: stats({ totalAnswered: 3 }) },
      }),
    });
    return true;
  });
  const done = live.resync();
  live.event({ type: "QUESTION_DISPLAYED", message: displayed(7) });
  held.open();
  await done;
  expect(state.stats[7].totalAnswered).toBe(3);
});
