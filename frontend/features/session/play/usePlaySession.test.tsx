import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { displayed, rejoined } from "@/test/session-fixtures";
import { sessionsApi } from "../session-api";
import { usePlaySession } from "./usePlaySession";

const replace = vi.fn();
const router = { replace };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

type Sent = { destination: string; body: Record<string, unknown> };
const socket = vi.hoisted(() => ({
  sent: [] as Sent[],
  topics: new Map<string, (body: unknown) => void>(),
}));
vi.mock("../useStompClient", () => {
  const client = {
    connected: true,
    subscribe: (topic: string, callback: (body: unknown) => void) =>
      void socket.topics.set(topic, callback),
    unsubscribe: (topic: string) => void socket.topics.delete(topic),
    publish: (destination: string, body: Record<string, unknown>) => {
      socket.sent.push({ destination, body });
      return true;
    },
  };
  return { useStompClient: () => client };
});

const receive = (message: unknown) =>
  act(async () => socket.topics.get("/topic/session.9.question")?.(message));
const acknowledge = (sent: Sent, patch = {}) =>
  act(async () =>
    socket.topics.get("/user/queue/answers")?.({
      event: "ANSWER_ACCEPTED",
      clientRequestId: sent.body.clientRequestId,
      questionId: sent.body.questionId,
      lockedIn: false,
      ...patch,
    }),
  );

async function open(snapshot = rejoined(7)) {
  vi.spyOn(sessionsApi, "rejoin").mockResolvedValue(snapshot);
  const hook = renderHook(() => usePlaySession("9", "tok"));
  await act(async () => {});
  return hook.result;
}

beforeEach(() => {
  vi.useFakeTimers();
  replace.mockClear();
  socket.sent.length = 0;
  socket.topics.clear();
});
afterEach(() => vi.useRealTimers());

it("shows a pick at once and settles when the server has it", async () => {
  const session = await open();
  await act(async () => session.current.toggleOption(7, 2));
  expect(session.current.questions[0].selected).toEqual([2]);
  expect(session.current.sync.status).toBe("saving");
  await acknowledge(socket.sent[0]);
  expect(session.current.sync.status).toBe("idle");
});

it("sends the latest pick after a change of mind", async () => {
  const session = await open();
  await act(async () => session.current.toggleOption(7, 1));
  await act(async () => session.current.toggleOption(7, 2));
  expect(socket.sent.map((sent) => sent.body.selectedOptionIds)).toEqual([
    [1],
    [2],
  ]);
});

it("falls back to HTTP when no acknowledgement comes", async () => {
  const submit = vi.spyOn(sessionsApi, "submitAnswer").mockResolvedValue();
  const session = await open();
  await act(async () => session.current.toggleOption(7, 2));
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(submit).toHaveBeenCalledWith(
    "9",
    expect.objectContaining({ selectedOptionIds: [2] }),
  );
  expect(session.current.sync.status).toBe("idle");
});

it("says so when an answer is refused, and goes back to the server's", async () => {
  const session = await open();
  await act(async () => session.current.toggleOption(7, 2));
  await acknowledge(socket.sent[0], {
    event: "ANSWER_REJECTED",
    code: "CONFLICT",
    message: "Time's up",
  });
  expect(session.current.sync).toEqual({
    status: "error",
    message: "Time's up",
  });
  expect(session.current.questions[0].selected).toEqual([]);
});

it("locks in only once the server holds the pick", async () => {
  const session = await open();
  await act(async () => session.current.toggleOption(7, 2));
  await acknowledge(socket.sent[0]);
  await act(async () => session.current.lockAll());
  expect(socket.sent.at(-1)?.destination).toBe("/app/session/9/answer");
  await acknowledge(socket.sent.at(-1)!);
  expect(socket.sent.at(-1)?.destination).toBe("/app/session/9/lock-in");
  expect(session.current.questions[0].lockedIn).toBe(true);
  await acknowledge(socket.sent.at(-1)!, { lockedIn: true });
  await act(async () => session.current.toggleOption(7, 1));
  expect(session.current.questions[0].selected).toEqual([2]);
});

it("follows the show from question to results", async () => {
  const session = await open();
  await receive(displayed(8, { questionIndex: 2 }));
  expect(session.current.questions[0].id).toBe(8);
  expect(session.current.lifecycle).toBe("DISPLAYED");
  await receive({ event: "TIMER_START", timeLimitSeconds: 20 });
  await receive({
    event: "QUESTION_REVIEWED",
    questionId: 8,
    correctOptionIds: [1],
    optionPoints: { 1: 10, 2: 0 },
    scores: { 11: 10 },
  });
  expect(session.current.questions[0].earned).toBe(10);
  await receive({ event: "SESSION_END" });
  expect(replace).toHaveBeenCalledWith("/session/9/results");
});

it("does not re-render the screen for every second on the clock", async () => {
  vi.spyOn(sessionsApi, "rejoin").mockResolvedValue(rejoined(7));
  let renders = 0;
  renderHook(() => {
    renders += 1;
    return usePlaySession("9", "tok");
  });
  await act(async () => {});
  const before = renders;
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(renders).toBe(before);
});
