/**
 * Task kit golden page (/dev/golden/task, the approved Bill students task).
 * Runs the prototype's own steps: fee switch, family pager, invoice/message
 * view, delivery choice, offline commit, and the foot on each device.
 */
import { test, expect } from "../../fixtures/test";

const OUTCOME = /34 invoices · \$164,970 in total/;

test.describe("task kit golden", () => {
  test.use({ role: "Accountant" });

  test("desktop: page head, steps, preview and commit bar", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dev/golden/task");
    await expect(
      page.getByRole("heading", { level: 1, name: "Bill students" }),
    ).toBeVisible();
    for (const name of ["Who", "For", "Fees", "How it goes out"]) {
      await expect(
        page.getByRole("heading", { level: 3, name, exact: true }),
      ).toBeVisible();
    }
    await expect(page.getByText(OUTCOME)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Keep as draft" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Issue 34 invoices" }),
    ).toBeEnabled();
  });

  test("a fee switched on changes the total", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dev/golden/task");
    await page.getByRole("checkbox", { name: /Field trip/ }).click();
    await expect(
      page.getByText(/34 invoices · \$165,825 in total/),
    ).toBeVisible();
    await page.getByRole("checkbox", { name: /Field trip/ }).click();
    await expect(page.getByText(OUTCOME)).toBeVisible();
  });

  test("the pager walks the families and wraps", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dev/golden/task");
    await expect(page.getByText("1 of 34 · Ethan Carter")).toBeVisible();
    await page.getByRole("button", { name: "Next family" }).click();
    await expect(page.getByText("2 of 34 · Penelope Cooper")).toBeVisible();
    await page.getByRole("button", { name: "Previous family" }).click();
    await page.getByRole("button", { name: "Previous family" }).click();
    await expect(page.getByText("4 of 34 · Summer Porter")).toBeVisible();
  });

  test("the preview flips to the message and the delivery choice moves", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dev/golden/task");
    await page.getByText("Message", { exact: true }).click();
    await expect(page.getByText(/Ethan’s February invoice/)).toBeVisible();
    const later = page.getByRole("radio", {
      name: /Message tomorrow at 10:00 AM/,
    });
    await later.click();
    await expect(later).toHaveAttribute("aria-checked", "true");
    await expect(
      page.getByRole("radio", { name: /Message to each parent now/ }),
    ).toHaveAttribute("aria-checked", "false");
  });

  test("offline holds the commit and says why", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dev/golden/task?state=offline");
    await expect(
      page.getByRole("button", { name: "Issue when back online" }),
    ).toBeDisabled();
  });

  test("phone: the foot carries the way out, draft and the commit", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/golden/task");
    await expect(
      page.getByRole("heading", { level: 1, name: "Bill students" }),
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Issue 34 invoices" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Preview" }),
    ).toBeVisible();
  });

  test("issued: the outcome with one way on", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dev/golden/task?state=issued");
    await expect(
      page.getByRole("heading", { level: 2, name: "34 invoices issued" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "See the invoices" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Done" })).toHaveCount(0);
  });

  test("issued on a phone: Done and the next step ride in the foot", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/golden/task?state=issued");
    const foot = page.locator("[data-task-foot]");
    await expect(foot.getByRole("button", { name: "Done" })).toBeVisible();
    await expect(
      foot.getByRole("button", { name: "See the invoices" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "See the invoices" }),
    ).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Print 2" })).toBeVisible();
  });
});
