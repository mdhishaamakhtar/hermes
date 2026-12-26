import { defineConfig, devices } from "@playwright/test";

const APP = "http://localhost:3000";
const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

/*
 * Runs the production build against the real backend. Needs Postgres and Redis
 * on their default ports and the backend's JAR built; see README.md.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: APP,
    ...devices["Desktop Chrome"],
    trace: "on-first-retry",
  },
  webServer: [
    {
      command:
        "java -jar ../backend/target/hermes-0.0.1.jar --spring.profiles.active=local",
      url: `${API}/actuator/health`,
      timeout: 90_000,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "bun run e2e:serve",
      url: APP,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
