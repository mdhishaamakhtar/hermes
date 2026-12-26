import { createQuiz, expect, join, newPhone, signIn, test } from "./fixtures";

test("a whole show, from the lobby to the results", async ({
  page: host,
  context,
  browser,
  organiser,
}) => {
  test.setTimeout(60_000);
  const quiz = await createQuiz(organiser, "Space night");
  await signIn(host, organiser);
  await host.goto(`/events/${quiz.eventId}/quizzes/${quiz.id}`);
  await host.getByRole("button", { name: "Start a session" }).click();
  await expect(host).toHaveURL(/\/session\/\d+\/host/);
  const id = new URL(host.url()).pathname.split("/")[2];
  const { joinCode } = await organiser.api<{ joinCode: string }>(
    "GET",
    `/api/sessions/${id}/lobby`,
  );

  const screen = await context.newPage();
  await screen.goto(`/session/${id}/screen`);
  const [ada, bob] = await Promise.all([newPhone(browser), newPhone(browser)]);
  await join(ada, joinCode, "Ada");
  await join(bob, joinCode, "Bob");
  await expect(ada.getByText("Nice to see you, Ada.")).toBeVisible();
  await expect(screen.getByText("Ada")).toBeVisible();
  await expect(screen.getByText("Bob")).toBeVisible();

  await host.getByRole("button", { name: "Start the quiz" }).click();
  for (const view of [host, screen, ada, bob]) {
    await expect(
      view.getByRole("heading", { name: /shortest day/ }),
    ).toBeVisible();
  }

  await host.getByRole("button", { name: "Start timer" }).click();
  await ada.getByRole("radio", { name: "Jupiter" }).click();
  await ada.getByRole("button", { name: "Lock in" }).click();
  await expect(ada.getByText("Locked in. Hang tight")).toBeVisible();
  // Bob changes his mind; the last pick is the one that counts.
  await bob.getByRole("radio", { name: "Jupiter" }).click();
  await bob.getByRole("radio", { name: "Venus" }).click();
  await expect(host.getByText("2 of 2 answers in")).toBeVisible();
  await expect(screen.getByRole("timer")).toHaveAttribute(
    "aria-label",
    /^\d+ seconds left$/,
  );

  await host.getByRole("button", { name: "End timer now" }).click();
  await expect(ada.locator("[data-verdict]")).toHaveAttribute(
    "data-verdict",
    "correct",
  );
  await expect(bob.locator("[data-verdict]")).toHaveAttribute(
    "data-verdict",
    "wrong",
  );

  await host.getByRole("button", { name: "Standings", exact: true }).click();
  await expect(
    screen.getByRole("heading", { name: "Standings" }),
  ).toBeVisible();

  // The clicker's key moves the show on from either of the host's screens.
  await host.keyboard.press("ArrowRight");
  await expect(ada.getByRole("heading", { name: /violin/ })).toBeFocused();
  await expect(screen.getByRole("heading", { name: /violin/ })).toBeVisible();

  // A player who reloads mid-question keeps their pick.
  await host.getByRole("button", { name: "Start timer" }).click();
  await ada.getByRole("radio", { name: "Six" }).click();
  await expect(host.getByText("1 of 2 answers in")).toBeVisible();
  await ada.reload();
  await expect(ada.getByRole("radio", { name: /Six/ })).toBeChecked();

  await host.getByRole("button", { name: "End timer now" }).click();
  await host.getByRole("button", { name: "Finish quiz" }).click();
  await expect(
    host.getByRole("heading", { name: "That's a wrap" }),
  ).toBeVisible();
  await expect(
    screen.getByRole("heading", { name: "Final standings" }),
  ).toBeVisible();
  await expect(ada).toHaveURL(`/session/${id}/results`);
  await expect(
    ada.getByRole("heading", { name: "Your answers" }),
  ).toBeVisible();

  await host.getByRole("link", { name: "Full review" }).click();
  await expect(
    host.getByRole("heading", { name: "Session review" }),
  ).toBeVisible();
});

test("joining twice from one phone is one player", async ({
  browser,
  organiser,
}) => {
  const quiz = await createQuiz(organiser, "Twice");
  const session = await organiser.api<{ id: number; joinCode: string }>(
    "POST",
    "/api/sessions",
    { quizId: quiz.id },
  );
  const phone = await newPhone(browser);
  for (let i = 0; i < 2; i++) {
    await join(phone, session.joinCode, "Ada");
    await expect(phone).toHaveURL(`/session/${session.id}/play`);
  }
  const lobby = await organiser.api<{ participantCount: number }>(
    "GET",
    `/api/sessions/${session.id}/lobby`,
  );
  expect(lobby.participantCount).toBe(1);
});

test("a player the host removes is told so", async ({
  page: host,
  browser,
  organiser,
}) => {
  const quiz = await createQuiz(organiser, "Removal");
  const session = await organiser.api<{ id: number; joinCode: string }>(
    "POST",
    "/api/sessions",
    { quizId: quiz.id },
  );
  const phone = await newPhone(browser);
  await join(phone, session.joinCode, "Rude Name");
  await expect(phone.getByText("You're in", { exact: true })).toBeVisible();
  await signIn(host, organiser);
  await host.goto(`/session/${session.id}/host`);
  await host.getByRole("button", { name: "Remove Rude Name" }).click();
  await host.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(
    phone.getByRole("heading", { name: /took you out/ }),
  ).toBeVisible();
});

test("a host on a phone is never dropped into the projector view", async ({
  browser,
  organiser,
}) => {
  const quiz = await createQuiz(organiser, "Phone host");
  const session = await organiser.api<{ id: number; joinCode: string }>(
    "POST",
    "/api/sessions",
    { quizId: quiz.id },
  );
  const phone = await newPhone(browser);
  await signIn(phone, organiser);
  await phone.goto(`/session/${session.id}/host`);
  await expect(
    phone.getByRole("button", { name: "Send link to a computer" }),
  ).toBeVisible();
  await expect(phone.getByRole("button", { name: /big screen/i })).toHaveCount(
    0,
  );

  // Even the link itself, opened here, leads back to the controls.
  await phone.goto(`/session/${session.id}/screen`);
  await phone.getByRole("link", { name: "Host controls" }).click();
  await expect(
    phone.getByRole("button", { name: "Start the quiz" }),
  ).toBeVisible();
});
