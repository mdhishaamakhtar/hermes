import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { sessionsApi } from "@/features/session/session-api";
import { HermesError } from "@/lib/api";
import { getStoredRejoinToken, storePlayer } from "@/lib/session-storage";
import { rejoined } from "@/test/session-fixtures";
import { JoinForm, RunningSessionBanner } from "./JoinForm";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => push.mockClear());

function submit(code: string, name: string) {
  fireEvent.change(screen.getByLabelText("Session code"), {
    target: { value: code },
  });
  fireEvent.change(screen.getByLabelText("Your name"), {
    target: { value: name },
  });
  fireEvent.click(screen.getByRole("button", { name: "Join session" }));
}

it("joins, remembers the player, and opens the session", async () => {
  vi.spyOn(sessionsApi, "join").mockResolvedValue({
    participantId: 1,
    rejoinToken: "tok",
    sessionId: 9,
  });
  render(<JoinForm />);
  submit("k7q-2xm", "Ada");
  await waitFor(() => expect(push).toHaveBeenCalledWith("/session/9/play"));
  expect(sessionsApi.join).toHaveBeenCalledWith("K7Q2XM", "Ada");
  expect(getStoredRejoinToken(9)).toBe("tok");
});

it("goes back in as the same player instead of adding a second one", async () => {
  storePlayer(9, "tok", "Ada", "K7Q2XM");
  const join = vi.spyOn(sessionsApi, "join");
  vi.spyOn(sessionsApi, "rejoin").mockResolvedValue(rejoined(7));
  render(<JoinForm />);
  submit("K7Q2XM", "Ada");
  await waitFor(() => expect(push).toHaveBeenCalledWith("/session/9/play"));
  expect(join).not.toHaveBeenCalled();
});

it("joins afresh when the remembered player is gone", async () => {
  storePlayer(9, "old", "Ada", "K7Q2XM");
  vi.spyOn(sessionsApi, "rejoin").mockRejectedValue(
    new HermesError("Unknown player", "NOT_FOUND", 404),
  );
  vi.spyOn(sessionsApi, "join").mockResolvedValue({
    participantId: 2,
    rejoinToken: "new",
    sessionId: 9,
  });
  render(<JoinForm />);
  submit("K7Q2XM", "Ada");
  await waitFor(() => expect(push).toHaveBeenCalledWith("/session/9/play"));
  expect(getStoredRejoinToken(9)).toBe("new");
});

it("offers the session still running, not whichever is stored first", async () => {
  storePlayer(3, "finished", "Ada", "AAAAAA");
  storePlayer(12, "running", "Ada", "BBBBBB");
  vi.spyOn(sessionsApi, "rejoin").mockImplementation(async (id) =>
    rejoined(7, { status: String(id) === "12" ? "ACTIVE" : "ENDED" }),
  );
  render(<RunningSessionBanner />);
  const link = await screen.findByRole("link", { name: "Rejoin" });
  expect(link.getAttribute("href")).toBe("/session/12/play");
});

it("says which field is wrong", async () => {
  render(<JoinForm />);
  fireEvent.click(screen.getByRole("button", { name: "Join session" }));
  expect(
    await screen.findByText("Enter all six characters of the code."),
  ).toBeTruthy();
  expect(screen.getByText("Add the name other players will see.")).toBeTruthy();
});
