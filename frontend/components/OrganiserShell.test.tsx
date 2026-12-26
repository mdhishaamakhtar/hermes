import { render, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AUTH_COOKIE } from "@/lib/auth";
import { leaveTo } from "@/lib/leave";
import { OrganiserShell } from "./OrganiserShell";

vi.mock("@/lib/leave", () => ({ leaveTo: vi.fn() }));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  api: { get: vi.fn().mockResolvedValue(null) },
}));

beforeEach(() => vi.mocked(leaveTo).mockClear());

it("drops a leftover cookie on the way to login, so login stays reachable", async () => {
  // The cookie outlived the token: storage was cleared, or never written.
  document.cookie = `${AUTH_COOKIE}=stale; Path=/`;
  render(<OrganiserShell>page</OrganiserShell>);
  await waitFor(() =>
    expect(leaveTo).toHaveBeenCalledWith("/auth/login?next=%2F"),
  );
  expect(document.cookie).not.toContain(AUTH_COOKIE);
});
