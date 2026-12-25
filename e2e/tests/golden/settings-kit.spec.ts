/**
 * Settings kit golden page (/dev/golden/school-day, the approved School day
 * screen). Every check runs the same steps on the build and, when PROTO_URL
 * points at the design prototype (served privately, never in CI), on the
 * prototype too: open a drawn state on a device, read what is there. The
 * prototype draws states, not steps, so a control is proved by pressing it in
 * the build and finding the state the prototype draws for its outcome.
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
  opts: { size?: string; persona?: string } = {},
) {
  const size = opts.size ?? "one";
  const persona = opts.persona ?? "admin";
  if (target === "prototype")
    await page.goto(
      `${PROTO}/screens/shell/settings/school-day.html?device=${device(page)}&theme=light&persona=${persona}&size=${size}&state=${state}`,
    );
  else
    await page.goto(
      `/dev/golden/school-day?state=${state}&size=${size}&persona=${persona}`,
    );
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "School day",
      includeHidden: true,
    }),
  ).toBeAttached();
}

test.use({ role: "TenantAdmin" });

for (const target of TARGETS) {
  test.describe(`settings kit golden on the ${target}, desktop`, () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test("default: three sections of sentences with the values inside, no scope line for one school", async ({
      page,
    }) => {
      await open(page, target, "default");
      for (const name of [
        "The bell",
        "Attendance",
        "Care before and after school",
      ])
        await expect(
          page.getByRole("heading", { level: 2, name }),
        ).toBeVisible();
      for (const value of [
        "Monday to Friday",
        "9:30 AM",
        "4:00 PM",
        "8 periods",
        "45 minutes",
        "11:45 AM to 12:15 PM",
        "every period",
        "9:40 AM",
        "sign in at the front desk",
        "7:15 AM",
        "6:00 PM",
      ])
        await expect(
          page.getByRole("button", { name: value, exact: true }),
        ).toBeVisible();
      await expect(
        page.getByText(
          "Today’s bell, the Calendar and the timetable all use these times.",
        ),
      ).toBeVisible();
      await expect(page.getByText("Set by your organization")).toHaveCount(0);
      await expect(page.getByText("Changed by this school")).toHaveCount(0);
    });

    test("default: the head, the first section and the first value sit where the design puts them", async ({
      page,
    }) => {
      await open(page, target, "default");
      const h1 = await page
        .getByRole("heading", { level: 1, name: "School day" })
        .boundingBox();
      const h2 = await page
        .getByRole("heading", { level: 2, name: "The bell" })
        .boundingBox();
      const chip = await page
        .getByRole("button", { name: "Monday to Friday" })
        .boundingBox();
      expect(Math.round(h1!.x)).toBe(272);
      expect(Math.round(h1!.y)).toBe(64);
      expect(Math.round(h2!.y)).toBe(144);
      expect(Math.round(chip!.y)).toBe(192);
      expect(Math.round(chip!.height)).toBe(32);
      expect(Math.abs(Math.round(chip!.x) - 413)).toBeLessThanOrEqual(1);
    });

    test("few schools: each section says who set it, and a school change offers the organization's back", async ({
      page,
    }) => {
      await open(page, target, "default", { size: "few" });
      await expect(
        page.getByText("Set by your organization · the same at all 3 schools"),
      ).toBeVisible();
      await expect(page.getByText("Changed by this school")).toHaveCount(2);
      await expect(page.getByText("the late time")).toBeVisible();
      await expect(page.getByText("Use the organization’s")).toHaveCount(2);
    });

    test("many schools: the organization line counts all 300", async ({
      page,
    }) => {
      await open(page, target, "default", { size: "many" });
      await expect(
        page.getByText(
          "Set by your organization · the same at all 300 schools",
        ),
      ).toBeVisible();
    });

    test("changed: the changed value is outlined and the save bar names what it does", async ({
      page,
    }) => {
      await open(page, target, "changed");
      await expect(
        page.getByRole("button", { name: "9:45 AM", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText("A student is late after 9:45 AM"),
      ).toBeVisible();
      await expect(
        page.getByText("Teachers see it from tomorrow morning"),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Save 1 change" }),
      ).toBeVisible();
    });

    test("saved: the toast says when teachers see it", async ({ page }) => {
      await open(page, target, "saved");
      await expect(
        page.getByText("Saved. Teachers see it from tomorrow morning."),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Save 1 change" }),
      ).toHaveCount(0);
    });

    test("apply, few schools: pick the schools the change goes to", async ({
      page,
    }) => {
      await open(page, target, "apply", { size: "few" });
      const panel = page.getByRole("dialog", { name: "Apply to schools" });
      await expect(panel).toBeVisible();
      await expect(
        panel.getByText(
          "Pick where the change goes. Schools you leave out keep what they have.",
        ),
      ).toBeVisible();
      await expect(
        panel.getByRole("checkbox", { name: "Alder Ridge School" }),
      ).toBeChecked();
      await expect(
        panel.getByRole("checkbox", { name: "Quarry Hill School" }),
      ).not.toBeChecked();
      await expect(
        panel.getByRole("checkbox", { name: "Fenwick Prep" }),
      ).not.toBeChecked();
      await expect(
        panel.getByRole("button", { name: "Apply to 1 school" }),
      ).toBeVisible();
      await expect(panel.getByRole("button", { name: "Cancel" })).toBeVisible();
    });

    test("apply, many schools: the groups say how many schools each holds", async ({
      page,
    }) => {
      await open(page, target, "apply", { size: "many" });
      const panel = page.getByRole("dialog", { name: "Apply to schools" });
      await expect(
        panel.getByText(
          "212 schools · they keep 9:40 AM unless you include them",
        ),
      ).toBeVisible();
      await expect(
        panel.getByText("87 schools · left as they are"),
      ).toBeVisible();
    });

    test("loading: the sections' shape and nothing to press", async ({
      page,
    }) => {
      await open(page, target, "loading");
      await expect(page.locator("[aria-busy=true]")).toHaveCount(1);
      await expect(page.getByRole("button", { name: "9:30 AM" })).toHaveCount(
        0,
      );
    });

    test("error: what didn't load, that nothing is lost, and Try again", async ({
      page,
    }) => {
      await open(page, target, "error");
      await expect(
        page.getByRole("heading", { name: "Couldn't load the school day" }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "Check your connection and try again. Nothing you saved is lost.",
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Try again" }),
      ).toBeVisible();
    });

    test("offline: one banner over the page, the values still there", async ({
      page,
    }) => {
      await open(page, target, "offline");
      await expect(
        page.getByText(
          "No internet. Showing what was here at 10:40 AM. Changes wait on this device and send by themselves.",
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "9:40 AM", exact: true }),
      ).toBeVisible();
    });

    test("principal: the same sentences, values in bold, and who changes them", async ({
      page,
    }) => {
      await open(page, target, "default", { persona: "principal" });
      await expect(page.getByText("9:40 AM", { exact: true })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "9:40 AM", exact: true }),
      ).toHaveCount(0);
      await expect(
        page.getByText(
          "An organization admin changes these. Ask Rachel Bennett.",
        ),
      ).toBeVisible();
    });
  });

  test.describe(`settings kit golden on the ${target}, phone`, () => {
    test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

    test("phone: the sections push under the large title at 16px", async ({
      page,
    }) => {
      await open(page, target, "default");
      const h1 = await page
        .getByRole("heading", { level: 1, name: "School day" })
        .boundingBox();
      const h2 = await page
        .getByRole("heading", { level: 2, name: "The bell" })
        .boundingBox();
      expect(Math.round(h1!.x)).toBe(16);
      expect(Math.round(h1!.y)).toBe(8);
      expect(Math.round(h2!.y)).toBe(96);
    });
  });

  test.describe(`settings kit golden on the ${target}, iPad`, () => {
    test.use({ viewport: IPAD, hasTouch: true });

    test("iPad: the reading column is 680 wide at 24px from the edge", async ({
      page,
    }) => {
      await open(page, target, "default");
      const section = await page
        .getByRole("heading", { level: 2, name: "The bell" })
        .locator("xpath=ancestor::section[1]")
        .boundingBox();
      expect(Math.round(section!.x)).toBe(24);
      expect(Math.round(section!.width)).toBe(680);
    });
  });
}

test.describe("settings kit golden, controls lead to the drawn states (build)", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("one school: Save 1 change ends in the saved state", async ({
    page,
  }) => {
    await open(page, "build", "changed");
    await page.getByRole("button", { name: "Save 1 change" }).click();
    await expect(
      page.getByText("Saved. Teachers see it from tomorrow morning."),
    ).toBeVisible();
    await expect(page).toHaveURL(/state=saved/);
  });

  test("few schools: Apply to schools opens the panel; a pick counts the schools; Cancel returns", async ({
    page,
  }) => {
    await open(page, "build", "changed", { size: "few" });
    await page.getByRole("button", { name: "Apply to schools" }).click();
    const panel = page.getByRole("dialog", { name: "Apply to schools" });
    await expect(panel).toBeVisible();
    await panel.getByRole("checkbox", { name: "Quarry Hill School" }).check();
    await expect(
      panel.getByRole("button", { name: "Apply to 2 schools" }),
    ).toBeVisible();
    await panel.getByRole("button", { name: "Cancel" }).click();
    await expect(panel).toHaveCount(0);
    await expect(page).toHaveURL(/state=changed/);
  });

  test("few schools: Apply ends in the saved state", async ({ page }) => {
    await open(page, "build", "apply", { size: "few" });
    await page.getByRole("button", { name: "Apply to 1 school" }).click();
    await expect(
      page.getByText("Saved. Teachers see it from tomorrow morning."),
    ).toBeVisible();
  });

  test("error: Try again loads the page", async ({ page }) => {
    await open(page, "build", "error");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(
      page.getByRole("button", { name: "9:40 AM", exact: true }),
    ).toBeVisible();
  });
});
