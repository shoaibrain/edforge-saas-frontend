// spec: docs/responsiveness-sprint-plan.md (P2c — curriculum drawers on the shared Drawer)
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// CourseDrawer used to avoid Headless UI because its outside-click detection
// closed the drawer when form fields were clicked. It is now the shared
// @edforge/ui Drawer; this spec is the regression guard: typing, and picking
// from the form's Listbox selects (whose options portal out of the panel),
// must keep it open. Also covers the phone sheet and the GradeLevelDrawer
// header actions menu.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { PHONE, waitForSheetSettled } from '../../fixtures/sheet'

async function openAddCourse(page: Page) {
  await page.goto('/academics/curriculum')
  await expect(page.getByText('Mathematics').first()).toBeVisible()
  await page.getByRole('button', { name: 'Add course' }).first().click()
  const drawer = page.getByRole('dialog', { name: 'Add New Course' })
  await expect(drawer).toBeVisible()
  return drawer
}

test.describe('Curriculum drawers', () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockAcademicsApi(page)
  })

  test('course form: typing and picking from a Listbox keep the drawer open @smoke', async ({
    page,
  }) => {
    const drawer = await openAddCourse(page)

    await drawer.getByLabel('Course Name').fill('Applied Physics')

    // The Type select is a Headless Listbox; its options render outside the
    // panel's DOM subtree. Picking one must not count as an outside click.
    await drawer.getByText('Select course type').click()
    const option = page.getByRole('option', { name: 'Elective', exact: true })
    await expect(option).toBeVisible()
    await option.click()
    await expect(drawer.getByText('Elective', { exact: true }).first()).toBeVisible()

    await drawer.getByLabel('Course Name').click()

    // Still open after every interaction (the old outside-click regression).
    await expect(drawer).toBeVisible()
    await expect(drawer.getByLabel('Course Name')).toHaveValue('Applied Physics')

    await page.keyboard.press('Escape')
    await expect(drawer).toHaveCount(0)
  })

  test('grade level drawer: header actions menu opens inside the drawer @smoke', async ({ page }) => {
    await page.goto('/academics/curriculum?tab=grade-levels')
    // Grade rows are clickable (role=button); open Grade 1.
    const gradeRow = page.getByRole('gridcell', { name: '1 Grade 1' }).first()
    await expect(gradeRow).toBeVisible()
    await gradeRow.click()

    const drawer = page.getByRole('dialog', { name: /Details$/ })
    await expect(drawer).toBeVisible()
    await drawer.getByRole('button', { name: 'Actions' }).click()
    await expect(drawer.getByRole('button', { name: 'Edit' })).toBeVisible()
    // The drawer survives interacting with its own menu.
    await expect(drawer).toBeVisible()
  })
})

test.describe('Curriculum drawers — phone sheet', () => {
  test.use({ viewport: PHONE })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockAcademicsApi(page)
  })

  test('add course opens as a full-height sheet with Cancel/Save in view @smoke', async ({ page }) => {
    const drawer = await openAddCourse(page)
    const panel = await waitForSheetSettled(page)
    expect(await panel.getAttribute('data-height')).toBe('full')
    await expect(drawer.getByRole('button', { name: 'Cancel' })).toBeInViewport()
    await expect(drawer.getByRole('button', { name: 'Create Course' })).toBeInViewport()
  })
})
