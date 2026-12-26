// @vitest-environment node
import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { AUTH_COOKIE } from "@/lib/auth";
import { proxy } from "./proxy";

function visit(path: string, signedIn: boolean) {
  const request = new NextRequest(`https://hermes.test${path}`);
  if (signedIn) request.cookies.set(AUTH_COOKIE, "token");
  return proxy(request).headers.get("location");
}

it.each([
  "/dashboard",
  "/events/1",
  "/events/1/quizzes/5",
  "/session/9/host",
  "/session/9/screen",
  "/session/9/review",
])("sends a signed-out visit to %s to login, and back after", (path) => {
  expect(visit(path, false)).toBe(
    `https://hermes.test/auth/login?next=${encodeURIComponent(path)}`,
  );
});

it.each(["/session/9/play", "/session/9/results"])(
  "leaves %s open to players",
  (path) => expect(visit(path, false)).toBeNull(),
);

it("keeps a signed-in organiser out of the login pages", () => {
  expect(visit("/auth/login", true)).toBe("https://hermes.test/dashboard");
  expect(visit("/dashboard", true)).toBeNull();
});
