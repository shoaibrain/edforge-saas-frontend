/**
 * Public door golden page (/dev/door/join, the approved Join screen). Every
 * test opens the same case on the build and, when PROTO_URL points at the
 * design prototype (served privately, never in CI), on the prototype too, and
 * checks the same words and the same boxes. The prototype draws these states
 * without wiring them, so the presses (Close this link, Try again) are
 * build-only and lead to the states the prototype draws.
 */
import { test, expect, type Page } from "../../fixtures/test";

const DEVICES = {
  phone: { width: 390, height: 844 },
  ipad: { width: 1180, height: 820 },
  desktop: { width: 1440, height: 900 },
} as const;
type Device = keyof typeof DEVICES;
const PROTO = process.env.PROTO_URL;
type Target = "build" | "prototype";
const TARGETS: Target[] = PROTO ? ["build", "prototype"] : ["build"];

async function open(
  page: Page,
  target: Target,
  device: Device,
  persona: string,
  state: string,
) {
  await page.goto(
    target === "prototype"
      ? `${PROTO}/screens/onboarding/join/invited.html?device=${device}&theme=light&persona=${persona}&size=one&state=${state}`
      : `/dev/door/join?persona=${persona}&state=${state}`,
  );
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

async function box(page: Page, locator: ReturnType<Page["locator"]>) {
  const b = await locator.boundingBox();
  expect(b).not.toBeNull();
  return b!;
}

test.use({ role: "TenantAdmin" });

for (const target of TARGETS) {
  for (const device of Object.keys(DEVICES) as Device[]) {
    test.describe(`public door golden on the ${target}, ${device}`, () => {
      test.use({
        viewport: DEVICES[device],
        hasTouch: device !== "desktop",
        isMobile: device === "phone",
      });

      test("set-password, parent: crest, welcome, the two fields and Join", async ({
        page,
      }) => {
        await open(page, target, device, "parent", "set-password");
        await expect(
          page.getByText("Alder Ridge School").first(),
        ).toBeVisible();
        const h1 = page.getByRole("heading", { level: 1 });
        await expect(h1).toHaveText("Welcome, Sarah");
        await expect(
          page.getByText("The code is right. Choose a password and you’re in."),
        ).toBeVisible();
        await expect(
          page.getByText("Your email", { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByText(
            "From the school’s records. Change it if you use another.",
          ),
        ).toBeVisible();
        await expect(page.getByText("Long enough.")).toBeVisible();
        const join = page.getByRole("button", { name: "Join Alder Ridge" });
        await expect(join).toBeVisible();
        await expect(page.getByText("Not Sarah?")).toBeVisible();
        const h = await box(page, h1);
        const j = await box(page, join);
        const expected = {
          phone: { h1: [16, 108], join: [16, 744, 358, 48] },
          ipad: { h1: [370, 266], join: [370, 598, 174, 48] },
          desktop: { h1: [500, 306], join: [500, 638, 159, 48] },
        }[device];
        expect(Math.round(h.x)).toBe(expected.h1[0]);
        expect(Math.round(h.y)).toBe(expected.h1[1]);
        expect([j.x, j.y, j.width].map(Math.round)).toEqual(
          expected.join.slice(0, 3),
        );
        expect(Math.round(j.height)).toBe(48);
      });

      test("expired, teacher: the link has run out, Send a new one, the office line", async ({
        page,
      }) => {
        await open(page, target, device, "teacher", "expired");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
          "This link has run out",
        );
        await expect(
          page.getByText(
            "It worked for 14 days. A new one can go to your school email now, without asking the office.",
          ),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Send a new one" }),
        ).toBeVisible();
        await expect(
          page.getByText(
            "New email address? Call the office at (970) 555-0145.",
          ),
        ).toBeVisible();
      });

      test("expired, parent: the code has run out and goes to the school's email for them", async ({
        page,
      }) => {
        await open(page, target, device, "parent", "expired");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
          "This code has run out",
        );
        await expect(
          page.getByText("the email the school has for you", { exact: false }),
        ).toBeVisible();
      });

      test("wrong-person: closed, no crest, nothing to press", async ({
        page,
      }) => {
        await open(page, target, device, "teacher", "wrong-person");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
          "This link is closed",
        );
        await expect(page.getByText("You can close this page.")).toBeVisible();
        await expect(page.getByText("Alder Ridge School")).toHaveCount(0);
        await expect(page.getByRole("button")).toHaveCount(0);
      });

      test("error, student: that didn't go through, Try again", async ({
        page,
      }) => {
        await open(page, target, device, "student", "error");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
          "That didn’t go through",
        );
        await expect(
          page.getByRole("button", { name: "Try again" }),
        ).toBeVisible();
        await expect(page.getByText("Not Ethan?")).toBeVisible();
      });
    });
  }
}

test.describe("public door golden on the build: the presses lead to the drawn states", () => {
  test.use({ viewport: DEVICES.desktop });

  test("Close this link closes it; Try again goes back to the password", async ({
    page,
  }) => {
    await open(page, "build", "desktop", "student", "error");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Welcome, Ethan",
    );
    await expect(page.getByLabel("Your student ID number")).toHaveValue(
      "ID 2024-0412",
    );
    await page.getByRole("button", { name: "Close this link" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "This link is closed",
    );
  });

  test("the password hint says when it is long enough", async ({ page }) => {
    await open(page, "build", "desktop", "parent", "set-password");
    const pw = page.getByLabel("Choose a password");
    await pw.fill("short");
    await expect(page.getByText("12 characters or more")).toBeVisible();
    await pw.fill("twelve chars");
    await expect(page.getByText("Long enough.")).toBeVisible();
  });

  test("no sidebar and no dock: the door stands outside the app frame", async ({
    page,
  }) => {
    await open(page, "build", "desktop", "parent", "set-password");
    await expect(page.getByRole("navigation")).toHaveCount(0);
  });
});
