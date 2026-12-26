import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";

beforeEach(() => {
  if (typeof window === "undefined") return;
  localStorage.clear();
  document.cookie = "hermes_token=; Path=/; Max-Age=0";
});

afterEach(() => {
  cleanup();
});
