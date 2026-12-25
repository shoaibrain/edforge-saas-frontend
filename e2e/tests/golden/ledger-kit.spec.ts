/**
 * Ledger kit golden page (/dev/golden/enter-scores, the approved Enter scores
 * screen). Every test runs the same steps on the build and, when PROTO_URL
 * points at the design prototype (served privately, never in CI), on the
 * prototype too. The prototype wires this screen, so the steps are real
 * presses and keys on both: type, Enter, "ab", an impossible score, 7 or 70,
 * ⋯, the history, Bring scores in, Worth a look, and on a phone the exam
 * number on the cover and Next.
 */
import { test, expect, type Page } from "../../fixtures/test";

const PHONE = { width: 390, height: 844 };
const IPAD = { width: 1180, height: 820 };
const PROTO = process.env.PROTO_URL;

type Target = "build" | "prototype";
const TARGETS: Target[] = PROTO ? ["build", "prototype"] : ["build"];

function device(page: Page): string {
  const w = page.viewportSize()?.width ?? 1440;
  return w < 768 ? "phone" : w < 1366 ? "ipad" : "desktop";
}

async function open(
  page: Page,
  target: Target,
  state: string,
  persona = "teacher",
) {
  if (target === "prototype")
    await page.goto(
      `${PROTO}/screens/academics/classes/marks.html?device=${device(page)}&theme=light&persona=${persona}&size=one&state=${state}`,
    );
  else await page.goto(`/dev/golden/enter-scores?state=${state}&persona=${persona}`);
  await expect(page.getByText("scores close today at 4:00 PM").first()).toBeVisible();
}

const theory = (page: Page, name: string) =>
  page.getByRole("textbox", { name: `Theory for ${name}, out of 75` });
const row = (page: Page, name: string) =>
  page.locator("tr", { has: page.getByText(name, { exact: true }) });

test.use({ role: "TenantAdmin" });

for (const target of TARGETS) {
  test.describe(`ledger kit golden on the ${target}, desktop`, () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test("default: the paper's head, stages, facts and the grid with totals and grades", async ({ page }) => {
      await open(page, target, "default");
      await expect(page.getByRole("heading", { level: 1, name: "Science · 10 A" })).toBeVisible();
      await expect(page.getByRole("list", { name: "Stage" })).toContainText("Scoring");
      await expect(page.getByText("Theory out of 75, passing 45 · Practical out of 25, passing 15")).toBeVisible();
      await expect(page.getByText("Saved 10:42 AM")).toBeVisible();
      for (const h of ["Student", "Theory/75", "Practical/25", "Total/100"])
        await expect(page.getByRole("columnheader", { name: new RegExp(`^${h.replace("/", "\\s*/")}`) })).toBeVisible();
      await expect(theory(page, "Dylan Brooks")).toHaveValue("45");
      await expect(row(page, "Adrian Powell")).toContainText("81.5 · B");
      await expect(row(page, "Elena Jackson")).toContainText("Theory under 60%");
      await expect(row(page, "Leo Morgan").getByRole("button", { name: "Absent, Leo Morgan. Change" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Theory so far" })).toBeVisible();
      await expect(page.getByText("Middle score 59, last term 60. 1 under the passing score.")).toBeVisible();
      await expect(page.getByRole("heading", { name: "Worth a look" })).toBeVisible();
      await expect(page.getByText("Retest on Feb 12; the score lands here")).toBeVisible();
      await expect(page.getByText("Theory · you")).toBeVisible();
      await expect(page.getByText("12 of 18")).toBeVisible();
      await expect(page.getByRole("button", { name: "Send 18 scores to Daniel Okafor" })).toHaveAttribute("aria-disabled", "true");
      await expect(page.getByText("6 still to enter")).toBeVisible();
      await expect(theory(page, "Victor Collins")).toBeFocused();
    });

    test("default: positions on a desktop", async ({ page }) => {
      await open(page, target, "default");
      const h1 = await page.getByRole("heading", { level: 1 }).boundingBox();
      expect([h1?.x, h1?.y]).toEqual([272, 64]);
      const box = await theory(page, "Dylan Brooks").boundingBox();
      expect(box?.width).toBe(72);
      expect(box?.height).toBe(44);
      expect(Math.abs((box?.x ?? 0) - 665)).toBeLessThanOrEqual(2);
      const rail = await page.getByRole("heading", { name: "Theory so far" }).boundingBox();
      expect(rail?.x).toBe(1104);
    });

    test("typing a score and Enter moves down the part, and the shape takes the dot", async ({ page }) => {
      await open(page, target, "default");
      await theory(page, "Victor Collins").fill("62");
      await page.keyboard.press("Enter");
      await expect(theory(page, "Isaac Lawson")).toBeFocused();
      await expect(row(page, "Victor Collins")).toContainText("77 · C");
      await expect(page.getByText("Middle score 59, last term 60. 1 under the passing score.")).toBeVisible();
      await expect(page.getByText("5 still to enter")).toBeVisible();
    });

    test("ab marks the student absent", async ({ page }) => {
      await open(page, target, "default");
      await theory(page, "Victor Collins").fill("ab");
      await page.keyboard.press("Enter");
      await expect(row(page, "Victor Collins").getByRole("button", { name: "Absent, Victor Collins. Change" })).toBeVisible();
      await expect(row(page, "Victor Collins")).toContainText("Absent at the sitting · Hall 3, recorded by Nicole Doyle");
    });

    test("an impossible score stops on its box and says why", async ({ page }) => {
      await open(page, target, "default");
      await theory(page, "Victor Collins").fill("80");
      await page.keyboard.press("Enter");
      await expect(theory(page, "Victor Collins")).toBeFocused();
      await expect(row(page, "Victor Collins")).toContainText("Theory is out of 75. Check the answer book.");
      await expect(page.getByText("A score above what the part is out of")).toBeVisible();
      await theory(page, "Victor Collins").fill("27.3");
      await page.keyboard.press("Enter");
      await expect(theory(page, "Victor Collins")).toBeFocused();
      await expect(row(page, "Victor Collins")).toContainText("Use whole or half points, like 27.5.");
    });

    test("7 or 70: Make it 70 fixes the score, 7 is right keeps it", async ({ page }) => {
      await open(page, target, "check");
      await expect(row(page, "Elena Jackson")).toContainText("Elena had 64 last term. 7 or 70?");
      await row(page, "Elena Jackson").getByRole("button", { name: "Make it 70" }).click();
      await expect(theory(page, "Elena Jackson")).toHaveValue("70");
      await expect(row(page, "Elena Jackson")).toContainText("85 · B");
      await open(page, target, "check");
      await row(page, "Elena Jackson").getByRole("button", { name: "7 is right" }).click();
      await expect(row(page, "Elena Jackson")).not.toContainText("7 or 70?");
      await expect(page.getByText("Kept. Add a word for the checker if you like.")).toBeVisible();
    });

    test("⋯ sets a reason, and its history opens beside the grid", async ({ page }) => {
      await open(page, target, "default");
      await page.getByRole("button", { name: "Absent, leave or more for Victor Collins" }).click();
      const menu = page.getByRole("menu");
      await expect(menu.getByRole("menuitemradio")).toHaveCount(4);
      await expect(menu.getByRole("menuitemradio", { name: /^Has a score/ })).toHaveAttribute("aria-checked", "true");
      await menu.getByRole("menuitemradio", { name: /^On leave/ }).click();
      await expect(menu).toHaveCount(0);
      await expect(row(page, "Victor Collins").getByRole("button", { name: "On leave, Victor Collins. Change" })).toBeVisible();
      await expect(page.getByText("Victor Collins: On leave")).toBeVisible();
      await page.getByRole("button", { name: "Absent, leave or more for Alice Hamilton" }).click();
      await page.getByRole("menuitem", { name: /^History of this score/ }).click();
      const sheet = page.getByRole("dialog");
      await expect(sheet).toContainText("Alice Hamilton");
      await expect(sheet).toContainText("Read from Claire Greene's photo of the score sheet, checked by her");
      await page.keyboard.press("Escape");
      await expect(sheet).toHaveCount(0);
    });

    test("the menu opens on its first choice and closes with Escape", async ({ page }) => {
      await open(page, target, "default");
      await page.getByRole("button", { name: "Absent, leave or more for Victor Collins" }).click();
      await expect(page.getByRole("menuitemradio", { name: /^Has a score/ })).toBeFocused();
      if (target === "build") {
        // The prototype's menu has no arrow keys; the build adds them (menu keyboard, rubric 11).
        await page.keyboard.press("ArrowDown");
        await expect(page.getByRole("menuitemradio", { name: /^Absent/ })).toBeFocused();
      }
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
    });

    test("Bring scores in lists every way scores get in", async ({ page }) => {
      await open(page, target, "default");
      await page.getByRole("button", { name: "Bring scores in" }).click();
      for (const name of ["From a photo of the score sheet", "From a spreadsheet", "Download this class's sheet", "Print a blank score sheet"])
        await expect(page.getByRole("menuitem", { name: new RegExp(`^${name}`) })).toBeVisible();
    });

    test("Worth a look takes you to the student's row", async ({ page }) => {
      await open(page, target, "default");
      await page.getByRole("button", { name: "Elena Jackson", exact: true }).click();
      await expect(row(page, "Elena Jackson").getByRole("button", { name: "Make it 70" })).toBeFocused();
    });

    test("conflict: Keep 22 takes Ryan's score", async ({ page }) => {
      await open(page, target, "conflict");
      await expect(row(page, "Colin Barnes")).toContainText("Ryan Doyle saved 22 in Practical at 10:39 while you had 20 open.");
      await row(page, "Colin Barnes").getByRole("button", { name: "Keep 22" }).click();
      await expect(row(page, "Colin Barnes")).not.toContainText("while you had 20 open");
      await expect(row(page, "Colin Barnes")).toContainText("86 · B");
    });

    for (const [state, text] of [
      ["submitted", "Sent to Daniel Okafor on Feb 9 at 3:12 PM."],
      ["offline", "4 scores saved on this computer · they send when you're online"],
      ["reexam", "Retest sitting · Feb 1 · only students who missed the paper"],
      ["unit", "Score out of 20, passing 12"],
      ["empty", "No scores entered yet"],
      ["done", "Send 18 scores to Daniel Okafor"],
      ["error", "The score ledger couldn't open"],
      ["no-access", "Scores are entered by the teachers who score the paper"],
    ] as const)
      test(`${state}: draws its state`, async ({ page }) => {
        await open(page, target, state);
        await expect(page.getByText(text).first()).toBeVisible();
      });

    test("locked: Ask to change a score opens with the reason", async ({ page }) => {
      await open(page, target, "locked");
      const sheet = page.getByRole("dialog");
      await expect(sheet).toContainText("Ask to change a score");
      await expect(sheet.getByRole("textbox", { name: "New theory score" })).toHaveValue("58");
      await expect(sheet.getByRole("button", { name: "Send to Daniel Okafor" })).toBeVisible();
    });

    test("principal reads: no boxes, the reading banner", async ({ page }) => {
      await open(page, target, "default", "principal");
      await expect(page.getByText("You're reading. Claire Greene and Ryan Doyle enter these scores; Daniel Okafor checks them.")).toBeVisible();
      await expect(page.getByRole("textbox")).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^Absent, leave or more/ })).toHaveCount(0);
    });

    test("admin types both parts and the side column says so", async ({ page }) => {
      await open(page, target, "default", "admin");
      await expect(page.getByRole("textbox", { name: "Practical for Dylan Brooks, out of 25" })).toHaveValue("15");
      await expect(page.getByText("You're typing for the teachers who score. Each score records you and them.")).toBeVisible();
    });
  });

  test.describe(`ledger kit golden on the ${target}, phone`, () => {
    test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

    test("one answer book at a time: the exam number finds it and Next goes on", async ({ page }) => {
      await open(page, target, "default");
      await expect(page.getByRole("radio", { name: "Answer books" }).or(page.getByRole("button", { name: "Answer books" }))).toBeVisible();
      await expect(page.getByText("Victor Collins", { exact: true })).toBeVisible();
      await page.getByRole("textbox", { name: "Exam number on the answer book" }).fill("1003");
      await expect(page.getByText("Theo Richardson", { exact: true }).first()).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Theory for Theo Richardson" })).toBeFocused();
      await page.getByRole("button", { name: "Next" }).click();
      await expect(page.getByRole("textbox", { name: "Theory for Victor Collins" })).toBeVisible();
      await expect(page.getByText("12 of 18 answer books in").first()).toBeVisible();
    });

    test("a score typed on the book and Enter goes to the next book still to enter", async ({ page }) => {
      await open(page, target, "default");
      await page.getByRole("textbox", { name: "Theory for Victor Collins" }).fill("62");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("textbox", { name: "Theory for Isaac Lawson" })).toBeVisible();
      await expect(page.getByText("13 of 18 answer books in").first()).toBeVisible();
    });

    test("an impossible score stops on its book", async ({ page }) => {
      await open(page, target, "default");
      await page.getByRole("textbox", { name: "Theory for Victor Collins" }).fill("90");
      await page.getByRole("button", { name: "Next" }).click();
      await expect(page.getByRole("textbox", { name: "Theory for Victor Collins" })).toBeVisible();
      await expect(page.getByText("Theory is out of 75. Check the answer book.")).toBeVisible();
    });

    test("positions on a phone", async ({ page }) => {
      await open(page, target, "default");
      const sub = await page.getByText("Science · 10 A · Unit test 2 · scores close today at 4:00 PM").boundingBox();
      expect([sub?.x, sub?.y]).toEqual([16, 60]);
      const big = await page.getByRole("textbox", { name: "Theory for Victor Collins" }).boundingBox();
      expect(big?.height).toBe(64);
    });
  });

  test.describe(`ledger kit golden on the ${target}, iPad`, () => {
    test.use({ viewport: IPAD, hasTouch: true });

    test("one 900px column: shape and Worth a look above the grid", async ({ page }) => {
      await open(page, target, "default");
      const card = await page.getByRole("heading", { name: "Theory so far" }).boundingBox();
      const grid = await page.getByRole("columnheader", { name: "Student" }).boundingBox();
      expect(card?.x).toBe(156);
      expect(grid?.x).toBe(140);
      expect((card?.y ?? 0) < (grid?.y ?? 0)).toBe(true);
    });
  });
}
