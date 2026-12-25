/**
 * The Table golden page (/dev/golden/table) in every state of the locked
 * student list (design 2.0.1, academics/students/list). GOLDEN_CAPTURE=<dir>
 * writes the build and, with DESIGN_PROTOTYPE_URL, the prototype for each
 * device, theme and state, for the side-by-side check.
 */
import type { Locator } from "@playwright/test";
import { expect, test } from "../../fixtures/test";

const PROTOTYPE = process.env.DESIGN_PROTOTYPE_URL;
const DEVICES = {
  desktop: { width: 1440, height: 900, touch: false },
  ipad: { width: 1180, height: 820, touch: true },
  phone: { width: 390, height: 844, touch: true },
} as const;
const STATES = [
  "default",
  "empty",
  "loading",
  "error",
  "offline",
  "big",
  "no-access",
  "to-fix",
  "enrollments",
] as const;

test.describe("table golden captures", () => {
  const dir = process.env.GOLDEN_CAPTURE;
  test.skip(!dir, "GOLDEN_CAPTURE is not set");
  const themes = (process.env.GOLDEN_THEMES ?? "light,dark").split(",") as (
    | "light"
    | "dark"
  )[];
  for (const theme of themes)
    for (const [device, d] of Object.entries(DEVICES))
      test.describe(`${device} ${theme}`, () => {
        test.use({
          role: "TenantAdmin",
          theme,
          colorScheme: theme,
          viewport: { width: d.width, height: d.height },
          hasTouch: d.touch,
        });
        for (const state of STATES) {
          test(`build ${state}`, async ({ page }) => {
            await page.goto(`/dev/golden/table?state=${state}`);
            await expect(
              page.getByRole("heading", { level: 1, name: "Students" }),
            ).toBeVisible();
            await page.waitForTimeout(600);
            await page.screenshot({
              path: `${dir}/${device}-${theme}-${state}-build.png`,
            });
          });
          test(`prototype ${state}`, async ({ browser }) => {
            test.skip(!PROTOTYPE, "DESIGN_PROTOTYPE_URL is not set");
            const page = await browser.newPage({
              viewport: {
                width: Math.max(d.width + 80, 1200),
                height: d.height + 200,
              },
            });
            const persona = state === "no-access" ? "parent" : "admin";
            await page.goto(
              `${PROTOTYPE}/screens/academics/students/list.html?device=${device}&theme=${theme}&persona=${persona}&state=${state}`,
            );
            await page.waitForTimeout(600);
            await page
              .locator(`.d-${device}`)
              .first()
              .screenshot({
                path: `${dir}/${device}-${theme}-${state}-proto.png`,
              });
            await page.close();
          });
        }
      });
});

/** The same steps on the prototype and the build: a row opens the quick look beside the list; Escape closes it. */
for (const device of ["desktop", "ipad"] as const) {
  const d = DEVICES[device];
  const width = device === "desktop" ? 384 : 340;
  test.describe(`quick look on ${device}`, () => {
    test.use({
      role: "TenantAdmin",
      viewport: { width: d.width, height: d.height },
      hasTouch: d.touch,
    });
    const check = async (look: Locator, press: () => Promise<void>) => {
      await expect(look).toBeVisible();
      await expect(look).toContainText("Ryan Bennett");
      await expect(look).toContainText("Grade 8 A · ID 2023-0486");
      await expect(look).toContainText(
        "92% present this term · GPA 3.45 fall term",
      );
      for (const words of [
        "Parent",
        "Call",
        "Message",
        "Recent",
        "Open record",
      ])
        await expect(look).toContainText(words);
      expect(Math.round((await look.boundingBox())!.width)).toBe(width);
      await press();
      await expect(look).toBeHidden();
    };
    test("build", async ({ page }) => {
      await page.goto("/dev/golden/table");
      await page
        .getByRole("row", { name: /Ryan Bennett/ })
        .getByText("8 A")
        .click();
      await check(page.getByRole("complementary", { name: "Quick look" }), () =>
        page.keyboard.press("Escape"),
      );
    });
    test("prototype", async ({ browser }) => {
      test.skip(!PROTOTYPE, "DESIGN_PROTOTYPE_URL is not set");
      const page = await browser.newPage({
        viewport: { width: d.width, height: d.height },
        hasTouch: d.touch,
      });
      await page.goto(
        `${PROTOTYPE}/screens/academics/students/list.html?device=${device}&theme=light&persona=admin&state=default`,
      );
      await page
        .locator(`.d-${device} tbody tr`, { hasText: "Ryan Bennett" })
        .getByText("8 A")
        .click();
      await check(page.locator(`.d-${device} aside.ql`), () =>
        page.keyboard.press("Escape"),
      );
      await page.close();
    });
  });
}

/** On phone the row is a link to the record (the prototype draws it as a link; it goes nowhere there). */
test.describe("row tap on phone", () => {
  const d = DEVICES.phone;
  test.use({
    role: "TenantAdmin",
    viewport: { width: d.width, height: d.height },
    hasTouch: true,
    isMobile: true,
  });
  test("build", async ({ page }) => {
    await page.goto("/dev/golden/table");
    await page.getByText("Ryan Bennett").first().click();
    await expect(page).toHaveURL(/\/dev\/golden\/record/);
  });
  test("prototype", async ({ browser }) => {
    test.skip(!PROTOTYPE, "DESIGN_PROTOTYPE_URL is not set");
    const page = await browser.newPage({
      viewport: { width: d.width, height: d.height },
      hasTouch: true,
      isMobile: true,
    });
    await page.goto(
      `${PROTOTYPE}/screens/academics/students/list.html?device=phone&theme=light&persona=admin&state=default`,
    );
    await expect(
      page.locator(".d-phone a", { hasText: "Ryan Bennett" }).first(),
    ).toBeVisible();
    await page.close();
  });
});
