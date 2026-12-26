import { expect, signIn, test } from "./fixtures";

test("a host writes a quiz, is asked before losing a draft, and deletes it", async ({
  page,
  organiser,
}) => {
  await signIn(page, organiser);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "New quiz" }).click();
  await page.getByLabel("Quiz title").fill("Rivers");
  await page.getByRole("button", { name: "Create quiz" }).click();
  await expect(page.getByRole("heading", { name: "Rivers" })).toBeVisible();

  await page.getByRole("button", { name: "Add a question" }).click();
  await page.getByLabel("Question", { exact: true }).fill("Longest river?");
  for (const [index, text] of ["Nile", "Thames", "Seine", "Po"].entries()) {
    await page
      .getByRole("textbox", { name: `Option ${"ABCD"[index]} text` })
      .fill(text);
  }

  // Leaving with the question unsaved asks first.
  await page.getByRole("link", { name: "Quizzes" }).click();
  await expect(page.getByText("Leave without saving?")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).last().click();

  await page.getByRole("button", { name: "Add question" }).click();
  await expect(page.getByText("Longest river?")).toBeVisible();
  await expect(page.getByText("1 question", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Quizzes" }).click();
  await expect(page.getByText(/^1 question ·/)).toBeVisible();
  await page.getByRole("button", { name: "Delete quiz: Rivers" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete quiz" })
    .click();
  await expect(page.getByText("Write your first quiz")).toBeVisible();
});
