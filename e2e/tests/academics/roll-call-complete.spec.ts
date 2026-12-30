// edforge#1665: the roll call never saves over marks it could not read. A
// 120-student classroom shows every saved mark (exceptions after row 100
// included), and a failed read of the saved marks blocks Save and the bulk
// actions until a retry brings it back. Remote route — requires served remotes.

import type { Page } from "@playwright/test";
import { test, expect } from "../../fixtures/test";
import {
  mockAcademicsApi,
  switchToOldAttendanceList,
  ACADEMICS_SECTION_ID,
} from "../../fixtures/academics";

const URL = `/academics/classrooms/${ACADEMICS_SECTION_ID}?tab=progress&mode=attendance`;
const STUDENTS = Array.from({ length: 120 }, (_, i) => ({
  studentId: `stu-${i + 1}`,
  studentName: `Student ${String(i + 1).padStart(3, "0")}`,
  studentNumber: `N-${i + 1}`,
  rollNumber: String(i + 1),
}));
const json = (body: unknown) => ({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify(body),
});

async function mockRoll(
  page: Page,
  records: () => { status: number; body?: unknown },
) {
  const saves: unknown[] = [];
  await page.route(
    "**/api/academics/section-attendance/bulk**",
    async (route) => {
      saves.push(route.request().postDataJSON());
      await route.fulfill(
        json({
          success: true,
          totalProcessed: 0,
          recordsCreated: 0,
          recordsUpdated: 0,
          errors: [],
        }),
      );
    },
  );
  await page.route("**/api/academics/sections/*/students**", (r) =>
    r.fulfill(
      json({
        sectionId: ACADEMICS_SECTION_ID,
        students: STUDENTS,
        total: STUDENTS.length,
      }),
    ),
  );
  await page.route("**/api/academics/section-attendance?**", (r) => {
    const answer = records();
    return r.fulfill({
      status: answer.status,
      contentType: "application/json",
      body: JSON.stringify(answer.body ?? { message: "unavailable" }),
    });
  });
  await page.route("**/api/academics/attendance/policy**", (r) =>
    r.fulfill(json({ effectiveMode: "per_section_granular" })),
  );
  await page.route("**/api/schools/*/calendar-dates/**", (r) =>
    r.fulfill(json({ isInstructionalDay: true, calendarEvents: [] })),
  );
  return saves;
}

const SAVED = STUDENTS.map((s, i) => ({
  studentId: s.studentId,
  sectionId: ACADEMICS_SECTION_ID,
  status: i + 1 === 105 ? "absent" : i + 1 === 118 ? "late" : "present",
  excuseReason: i + 1 === 105 ? "medical" : undefined,
  notes: "",
}));

/** A roll marked for everyone opens as saved: who was not here, then the whole count once it is reopened. */
async function expectSavedMarks(page: Page) {
  await expect(page.getByText("Absent · medical · not excused")).toBeVisible();
  await expect(page.getByText("Student 118").first()).toBeVisible();
  await page.getByRole("button", { name: "Change attendance" }).first().click();
  await expect(
    page.getByText("118 here · 1 absent · 1 late").first(),
  ).toBeVisible();
}

for (const tag of ["", " @phone"]) {
  test.describe(`Roll call reads in full before it saves (#1665)${tag}`, () => {
    test.beforeEach(async ({ page }) => {
      await mockAcademicsApi(page);
    });

    test(`a 120-student roll shows the marks saved after row 100${tag}`, async ({
      page,
    }) => {
      const saves = await mockRoll(page, () => ({
        status: 200,
        body: { items: SAVED, hasMore: false },
      }));
      await page.goto(URL);
      await expectSavedMarks(page);
      await expect(page.getByRole("button", { name: /^Student 120/ }).first()).toBeAttached();
      expect(saves).toHaveLength(0);
    });

    test(`a failed read of the saved marks blocks Save until a retry loads them${tag}`, async ({
      page,
    }) => {
      let fail = true;
      const saves = await mockRoll(page, () =>
        fail
          ? { status: 500 }
          : { status: 200, body: { items: SAVED, hasMore: false } },
      );
      await page.goto(URL);
      const unavailable = page.getByText("Grade 9 Math's list couldn't load");
      await expect(unavailable).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole("button", { name: /^Student/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^Save/ })).toHaveCount(0);
      fail = false;
      await page.getByRole("button", { name: "Try again" }).click();
      await expectSavedMarks(page);
      await expect(unavailable).toHaveCount(0);
      expect(saves).toHaveLength(0);
    });
    test(`old list: a failed read of the saved marks blocks Save until a retry loads them${tag}`, async ({
      page,
    }) => {
      await switchToOldAttendanceList(page);
      let fail = true;
      const saves = await mockRoll(page, () =>
        fail
          ? { status: 500 }
          : { status: 200, body: { items: SAVED, hasMore: false } },
      );
      await page.goto(URL);
      const unavailable = page.getByText(
        "Couldn't load this day's attendance in full, so nothing can be saved yet.",
      );
      await expect(unavailable).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole("radiogroup")).toHaveCount(0);
      for (const save of await page
        .getByRole("button", { name: /^Save/ })
        .all())
        await expect(save).toBeDisabled();
      fail = false;
      await page.getByRole("button", { name: "Try again" }).click();
      await expect(
        page.getByText("118 present · 1 absent · 1 late").first(),
      ).toBeVisible();
      await expect(unavailable).toHaveCount(0);
      expect(saves).toHaveLength(0);
    });
  });
}
