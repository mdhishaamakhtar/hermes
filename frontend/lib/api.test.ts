import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, describeError, HermesError, onUnauthorized } from "./api";
import { getStoredAuthToken, setStoredAuthToken } from "./auth";

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

const reply = (status: number, body: unknown) =>
  fetchMock.mockResolvedValueOnce(Response.json(body, { status }));
const refusal = (status: number, message: string) =>
  reply(status, {
    success: false,
    data: null,
    error: { code: "REFUSED", message },
  });
const sent = () => fetchMock.mock.calls[0][0] as Request;

describe("api", () => {
  it("unwraps the envelope and sends the token", async () => {
    setStoredAuthToken("abc");
    reply(200, { success: true, data: { id: 1 }, error: null });
    expect(await api.get("/api/events/1")).toEqual({ id: 1 });
    expect(sent().headers.get("Authorization")).toBe("Bearer abc");
  });

  it("never sends the organiser's token on a player's call", async () => {
    setStoredAuthToken("abc");
    reply(200, { success: true, data: null, error: null });
    await api.get("/api/x", { skipAuth: true });
    expect(sent().headers.get("Authorization")).toBeNull();
  });

  it("throws the server's own words", async () => {
    refusal(409, "The session has ended");
    await expect(api.post("/api/x", {})).rejects.toMatchObject({
      status: 409,
      code: "REFUSED",
      message: "The session has ended",
    });
  });

  it("ends the session once when an organiser's token dies", async () => {
    setStoredAuthToken("abc");
    const ended = vi.fn();
    const stop = onUnauthorized(ended);
    refusal(401, "Expired");
    await expect(api.get("/api/x")).rejects.toBeInstanceOf(HermesError);
    refusal(401, "Expired");
    await expect(api.get("/api/x")).rejects.toBeInstanceOf(HermesError);
    expect(ended).toHaveBeenCalledOnce();
    expect(getStoredAuthToken()).toBeNull();
    stop();
  });
});

it("describes failures in words a person can act on", () => {
  expect(describeError(new TypeError("Failed to fetch"), "x")).toMatch(
    /Check your connection/,
  );
  expect(describeError(new HermesError("NPE", "E", 500), "x")).toMatch(
    /on its side/,
  );
  expect(describeError(new HermesError("Too long", "E", 400), "x")).toBe(
    "Too long",
  );
});
