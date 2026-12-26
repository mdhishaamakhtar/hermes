import { createQuiz, expect, newPhone, signIn, test } from "./fixtures";

test("the quiz and its host screen open without waiting for the server", async ({
  page,
  organiser,
}) => {
  const quiz = await createQuiz(organiser, "Instant");
  const session = await organiser.api<{ id: number }>("POST", "/api/sessions", {
    quizId: quiz.id,
  });
  await signIn(page, organiser);
  let held = false;
  await page.route(
    (url) => url.searchParams.has("_rsc"),
    (route) => (held ? undefined : route.continue()),
  );
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Instant" })).toBeVisible();
  await page.waitForLoadState("networkidle");

  // From here Next's server answers nothing: what shows comes from the
  // prefetched shell and the API alone.
  held = true;
  await page.getByRole("link", { name: "Instant" }).click();
  await expect(page.getByRole("heading", { name: "Instant" })).toBeVisible();

  held = false;
  await page.goto(`/events/${quiz.eventId}/quizzes/${quiz.id}`);
  await expect(
    page.getByRole("status").getByRole("link", { name: "Open host view" }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
  held = true;
  await page
    .getByRole("status")
    .getByRole("link", { name: "Open host view" })
    .click();
  await expect(
    page.getByRole("heading", { name: "The big screen" }),
  ).toBeVisible();
  await expect(page).toHaveURL(`/session/${session.id}/host`);
});

test("login and join are ready before any script runs", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/auth/login?next=%2Fevents%2F1");
  await expect(page.getByLabel("Email")).toBeVisible();
  await page.goto("/join?code=K7Q2XM");
  await expect(
    page.getByRole("heading", { name: "Join a session" }),
  ).toBeVisible();
});

test("a page opened again from a link starts clean", async ({
  page,
  organiser,
}) => {
  await createQuiz(organiser, "Clean");
  await signIn(page, organiser);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "New event" }).click();
  await expect(page.getByLabel("Title")).toBeVisible();
  await page.getByRole("link", { name: "Clean" }).click();
  await expect(page.getByRole("heading", { name: "Clean" })).toBeVisible();
  await page.getByRole("link", { name: "Quizzes" }).click();
  await expect(page.getByRole("button", { name: "New event" })).toBeVisible();
  await expect(page.getByLabel("Title")).toBeHidden();
});

test("the back button never finds a control stuck mid-press", async ({
  page,
  organiser,
}) => {
  await createQuiz(organiser, "Back");
  await signIn(page, organiser);
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Back" }).click();
  await page.getByRole("button", { name: "Start a session" }).click();
  await expect(page).toHaveURL(/\/host$/);
  await page.goBack();
  await expect(
    page.getByRole("button", { name: "Start a session" }),
  ).toBeVisible();
  await expect(page.getByText("Opening lobby…")).toBeHidden();
});

test("a phone that opened the session first can still join it", async ({
  browser,
  organiser,
}) => {
  const quiz = await createQuiz(organiser, "Late");
  const session = await organiser.api<{ id: number; joinCode: string }>(
    "POST",
    "/api/sessions",
    { quizId: quiz.id },
  );
  const phone = await newPhone(browser);
  await phone.goto(`/session/${session.id}/play`);
  await phone.getByRole("link", { name: "Join a session" }).click();
  await phone.getByLabel("Session code").fill(session.joinCode);
  await phone.getByLabel("Your name").fill("Ada");
  await phone.getByRole("button", { name: "Join session" }).click();
  await expect(phone.getByText("Nice to see you, Ada.")).toBeVisible();
});

test("skip to content reaches the page on screen", async ({
  page,
  organiser,
}) => {
  await createQuiz(organiser, "Skip");
  await signIn(page, organiser);
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Skip", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Skip" })).toBeVisible();
  await page.getByRole("link", { name: "Skip to content" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});

test("each public page names its own address", async ({ page }) => {
  for (const path of ["/join", "/auth/login", "/auth/register"]) {
    await page.goto(path);
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
      "href",
      new RegExp(`${path}$`),
    );
  }
});
