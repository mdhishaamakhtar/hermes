import { createQuiz, expect, signIn, test } from "./fixtures";

test("a host signs up, signs out, and signs back in", async ({ page }) => {
  const email = `new-${crypto.randomUUID()}@example.test`;
  await page.goto("/auth/register");
  await page.getByLabel("Your name").fill("Grace");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct-horse-25");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Write your first quiz")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/auth\/login\?next=%2Fdashboard/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct-horse-25");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/dashboard");
});

test("a cookie that outlived its token still lets the host log in", async ({
  page,
  context,
}) => {
  await context.addCookies([
    { name: "hermes_token", value: "stale", url: "http://localhost:3000" },
  ]);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/auth\/login/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("an expired host lands back on the live screen after signing in", async ({
  page,
  organiser,
}) => {
  const quiz = await createQuiz(organiser, "Expiry");
  const session = await organiser.api<{ id: number }>("POST", "/api/sessions", {
    quizId: quiz.id,
  });
  await signIn(page, { ...organiser, token: "expired.jwt.token" });
  await page.goto(`/session/${session.id}/host`);
  await expect(page).toHaveURL(/\/auth\/login/);
  await page.getByLabel("Email").fill(organiser.email);
  await page.getByLabel("Password", { exact: true }).fill(organiser.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`/session/${session.id}/host`);
});
