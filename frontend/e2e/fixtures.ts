import {
  test as base,
  devices,
  expect,
  type APIRequestContext,
  type Browser,
  type Page,
} from "@playwright/test";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

export interface Organiser {
  email: string;
  password: string;
  token: string;
  api: <T>(method: "GET" | "POST", path: string, data?: unknown) => Promise<T>;
}

async function call<T>(
  request: APIRequestContext,
  method: string,
  path: string,
  data?: unknown,
  token?: string,
): Promise<T> {
  const response = await request.fetch(`${API}${path}`, {
    method,
    data,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  expect(response.ok(), `${method} ${path}: ${response.status()}`).toBe(true);
  const body = await response.text();
  return (body ? JSON.parse(body).data : undefined) as T;
}

/** Signs this browser in without going through the form. */
export async function signIn(page: Page, organiser: Organiser) {
  await page.context().addCookies([
    {
      name: "hermes_token",
      value: organiser.token,
      url: page.url().startsWith("http") ? page.url() : "http://localhost:3000",
    },
  ]);
  await page.addInitScript((token) => {
    if (document.cookie.includes("hermes_token=")) {
      localStorage.setItem("hermes_token", token);
    }
  }, organiser.token);
}

/** A quiz with two questions, "Jupiter" and "Four" being right. */
export async function createQuiz(organiser: Organiser, title: string) {
  const quiz = await organiser.api<{ id: number; eventId: number }>(
    "POST",
    "/api/quizzes",
    { title },
  );
  const questions = [
    ["Which planet has the shortest day?", "Jupiter", "Venus"],
    ["How many strings has a violin?", "Four", "Six"],
  ];
  for (const [index, [text, right, wrong]] of questions.entries()) {
    await organiser.api("POST", `/api/quizzes/${quiz.id}/questions`, {
      text,
      questionType: "SINGLE_SELECT",
      orderIndex: index + 1,
      timeLimitSeconds: 60,
      options: [
        { text: right, orderIndex: 0, pointValue: 10 },
        { text: wrong, orderIndex: 1, pointValue: 0 },
      ],
    });
  }
  return quiz;
}

/** A player on their own phone. */
export async function newPhone(browser: Browser) {
  const context = await browser.newContext(devices["Pixel 7"]);
  return context.newPage();
}

export async function join(page: Page, code: string, name: string) {
  await page.goto(`/join?code=${code}`);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Join session" }).click();
}

export const test = base.extend<{ organiser: Organiser }>({
  organiser: async ({ request }, provide) => {
    const email = `host-${crypto.randomUUID()}@example.test`;
    const password = "correct-horse-25";
    await call(request, "POST", "/api/auth/register", {
      displayName: "Test Host",
      email,
      password,
    });
    const { token } = await call<{ token: string }>(
      request,
      "POST",
      "/api/auth/login",
      { email, password },
    );
    await provide({
      email,
      password,
      token,
      api: (method, path, data) => call(request, method, path, data, token),
    });
  },
});

export { expect };
