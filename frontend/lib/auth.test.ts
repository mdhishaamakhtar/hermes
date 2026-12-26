import { describe, expect, it } from "vitest";
import {
  AUTH_COOKIE,
  clearStoredAuthToken,
  getStoredAuthToken,
  safeReturnPath,
  setStoredAuthToken,
} from "./auth";

describe("safeReturnPath", () => {
  it.each([
    ["/events/1?tab=2", "/events/1?tab=2"],
    [null, "/dashboard"],
    ["https://evil.example", "/dashboard"],
    ["//evil.example", "/dashboard"],
    ["/\\evil.example", "/dashboard"],
    ["/auth/login", "/dashboard"],
  ])("%s goes to %s", (next, expected) => {
    expect(safeReturnPath(next)).toBe(expected);
  });
});

it("writes and clears the token and its cookie together", () => {
  setStoredAuthToken("abc");
  expect(getStoredAuthToken()).toBe("abc");
  expect(document.cookie).toContain(`${AUTH_COOKIE}=abc`);
  clearStoredAuthToken();
  expect(getStoredAuthToken()).toBeNull();
  expect(document.cookie).not.toContain(AUTH_COOKIE);
});
