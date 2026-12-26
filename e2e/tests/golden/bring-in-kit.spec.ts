/**
 * Bring in kit golden page (/dev/golden/bring-in, the approved Import students
 * screen). The prototype draws states, not steps: each test opens one state on
 * the device the prototype draws it for and checks what the prototype shows
 * there, including which frame it sits in (a task foot or the page's dock).
 */
import { test, expect, type Page } from "../../fixtures/test";

const PHONE = { width: 390, height: 844 };
const IPAD = { width: 1180, height: 820 };

const open = (page: Page, state: string) =>
  page.goto(`/dev/golden/bring-in?state=${state}`);

test.use({ role: "Accountant" });

test.describe("bring in kit golden, desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("check: counts, three questions, rows to fix and the one commit in the head", async ({
    page,
  }) => {
    await open(page, "default");
    await expect(
      page.getByRole("heading", { level: 1, name: "Import students" }),
    ).toBeVisible();
    await expect(page.getByText("students-2026.xlsx")).toBeVisible();
    await expect(page.getByText("kept as sent")).toBeVisible();
    await expect(page.getByText("3 questions, then 4 rows")).toBeVisible();
    await expect(page.getByText("5 already here, skipped")).toBeVisible();
    await expect(
      page.getByText('23 rows say "7C". Which class is that?'),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Leave all 4 out" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Add 398 students" }),
    ).toHaveCount(1);
    await expect(
      page.getByText("4 rows left out if you add now · Undo for 7 days"),
    ).toBeVisible();
    await expect(page.locator("[data-task-foot]")).toHaveCount(0);
  });

  test("a big file counts in thousands and leaves all 14 out", async ({
    page,
  }) => {
    await open(page, "big");
    await expect(page.getByText("2,371", { exact: true })).toBeVisible();
    await expect(page.getByText("3 questions, then 14 rows")).toBeVisible();
    await expect(
      page.getByText('61 rows say "7C". Which class is that?'),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Leave all 14 out" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Add 2,371 students" }),
    ).toBeVisible();
  });

  test("done: the result, three ways on, where they went", async ({ page }) => {
    await open(page, "done");
    await expect(page.getByText("Finished")).toBeHidden();
    await expect(page.getByText("398 students added")).toBeVisible();
    for (const name of [
      "See the students",
      "Download rows left out",
      "Undo this import",
    ])
      await expect(page.getByRole("button", { name })).toBeVisible();
    await expect(page.getByText("Where they went")).toBeVisible();
  });

  test("desktop rows to fix: the cell as sent is typed over in place", async ({
    page,
  }) => {
    await open(page, "default");
    const cell = page.getByRole("textbox", { name: /Name, row 301/ });
    await expect(cell).toHaveText("Angelina");
    await expect(page.getByText("Row 52 as sent")).toHaveCount(0);
  });

  test("matched on a desktop says what comes next", async ({ page }) => {
    await open(page, "matched");
    await expect(page.getByText("Next: check the rows")).toBeVisible();
  });
});

test.describe("bring in kit golden, phone", () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test("check sits in the task foot: Cancel and Add 398", async ({ page }) => {
    await open(page, "default");
    const foot = page.locator('[data-task-foot="phone"]');
    await expect(foot.getByRole("button", { name: "Cancel" })).toBeVisible();
    await expect(foot.getByRole("button", { name: "Add 398" })).toBeVisible();
    await expect(page.getByText("Check", { exact: true })).toBeVisible();
    await expect(page.getByText("· step 3 of 4")).toBeVisible();
  });

  test("bringing the file is a plain page: large title, no task foot", async ({
    page,
  }) => {
    await open(page, "upload");
    await expect(
      page.getByRole("heading", { level: 1, name: "Import students" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Paste cells" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Download the template" }),
    ).toBeVisible();
    await expect(page.locator("[data-task-foot]")).toHaveCount(0);
  });

  test("a staff list asks first: two ways on and Cancel alone", async ({
    page,
  }) => {
    await open(page, "wrong");
    await expect(
      page.getByRole("button", { name: "Import staff instead" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "It is students, carry on" }),
    ).toBeVisible();
    const foot = page.locator('[data-task-foot="phone"]');
    await expect(foot.getByRole("button", { name: "Cancel" })).toBeVisible();
    await expect(page.locator("[data-task-commit]")).toHaveCount(0);
  });

  test("no access names who can and keeps only Cancel", async ({ page }) => {
    await open(page, "no-access");
    await expect(
      page.getByText("Only the office imports students"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to Today" }),
    ).toBeVisible();
    await expect(page.locator("[data-task-commit]")).toHaveCount(0);
  });

  test("finished reads all 4 steps", async ({ page }) => {
    await open(page, "undone");
    await expect(page.getByText("Finished")).toBeVisible();
    await expect(page.getByText("· all 4 steps")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "See the 12" }),
    ).toBeVisible();
  });
});

test.describe("bring in kit golden, controls lead to the drawn states (RULINGS 21:44)", () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test("an answer is pressed, and Leave out lowers the count", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "default");
    const sevenB = page.getByRole("button", { name: "7 B", exact: true });
    await expect(sevenB).toHaveAttribute("aria-pressed", "false");
    await sevenB.click();
    await expect(sevenB).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("3 questions, then 4 rows")).toBeVisible();
    await page.getByRole("button", { name: "Leave this row out" }).click();
    await expect(page.getByText("3 questions, then 3 rows")).toBeVisible();
    // A row left out by hand is still left out when the person adds.
    await expect(
      page.getByText("4 rows left out if you add now · Undo for 7 days"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Leave all 3 out" }).click();
    await expect(page.getByText("3 questions", { exact: true })).toBeVisible();
    await expect(page.getByText(/then 0 rows/)).toHaveCount(0);
    await expect(
      page.getByText("4 rows left out if you add now · Undo for 7 days"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("3 questions, then 3 rows")).toBeVisible();
  });

  test("a row tapped on a phone opens its panel as a sheet (22:52 ruling)", async ({
    page,
  }) => {
    await open(page, "default");
    await page.getByRole("button", { name: /Row 118/ }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText("Row 118 as sent")).toBeVisible();
    await expect(sheet.getByText("Peyton Jenkins")).toBeVisible();
    await sheet.getByRole("button", { name: "Leave this row out" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Row 118/ })).toHaveCount(0);
  });

  test("Cancel asks first once there are answers; Discard goes back to bringing the file", async ({
    page,
  }) => {
    await open(page, "default");
    await page.getByRole("button", { name: "7 A", exact: true }).click();
    await page
      .locator('[data-task-foot="phone"]')
      .getByRole("button", { name: "Cancel" })
      .click();
    await expect(page.getByText("Discard your changes?")).toBeVisible();
    await page.getByRole("button", { name: "Keep editing" }).click();
    await expect(page.getByText("Discard your changes?")).toBeHidden();
    await page
      .locator('[data-task-foot="phone"]')
      .getByRole("button", { name: "Cancel" })
      .click();
    await page.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(page.getByText("Bring your list")).toBeVisible();
  });

  test("Check, then Add, then Undo walk through the drawn states", async ({
    page,
  }) => {
    await open(page, "matched");
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByText("· step 3 of 4")).toBeVisible();
    await page.getByRole("button", { name: "Add 398", exact: true }).click();
    await expect(page.getByText("Adding 398 students")).toBeVisible();
    await open(page, "done");
    await page.getByRole("button", { name: "Undo this import" }).click();
    await expect(page.getByText("Removed 386 students")).toBeVisible();
  });
});

test.describe("bring in kit golden, iPad", () => {
  test.use({ viewport: IPAD, hasTouch: true });

  test("check: the outcome line over Cancel and Add 398 students", async ({
    page,
  }) => {
    await open(page, "default");
    const foot = page.locator('[data-task-foot="tablet"]');
    await expect(
      foot.getByText("4 rows left out if you add now · Undo for 7 days"),
    ).toBeVisible();
    await expect(foot.getByRole("button", { name: "Cancel" })).toBeVisible();
    await expect(
      foot.getByRole("button", { name: "Add 398 students" }),
    ).toBeVisible();
  });

  test("rows to fix: the list beside the chosen row as sent", async ({
    page,
  }) => {
    await open(page, "default");
    await expect(page.getByText("Row 52 as sent")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Save the fix" }),
    ).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
    await page.getByRole("button", { name: /Row 301/ }).click();
    await expect(page.getByText("Row 301 as sent")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Angelina Porter" }),
    ).toBeVisible();
  });
});
