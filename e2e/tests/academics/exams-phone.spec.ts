// #717 B4 Exams on a phone: E1 list, E2 one exam, E3 publish. Runs in the
// phone projects (@phone). Remote route — requires served remotes (see
// overview.spec.ts header). Written with the slice; GitHub Actions is refused
// for billing, so this has not run in CI.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { EXAM_IDS, mockExamsApi } from '../../fixtures/exams'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('Exams on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await mockAcademicsApi(page)
    await mockExamsApi(page)
  })

  test('E1 groups the term by where each exam is (Ready to publish, Entering marks, Coming up, Published), with no table @phone', async ({ page }) => {
    await page.goto('/academics/exams')
    // The first visit compiles the lazy academics remote on a cold dev server.
    await expect(page.getByRole('region', { name: 'Ready to publish' })).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('region', { name: 'Published' })).toBeVisible()
    const needs = page.getByRole('region', { name: 'Entering marks' })
    await expect(needs.getByRole('link', { name: /Mid-term Exam/ })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Coming up' }).getByText('Send-up Exam')).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(needs.getByRole('link'))
  })

  test('E2 shows the steps, marks by grade and one action @phone', async ({ page }) => {
    await page.goto(`/academics/exams/${EXAM_IDS.midTerm}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Mid-term Exam' })).toBeVisible()
    await expect(page.getByRole('list', { name: /Exam steps, now In progress/ })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Marks by grade' })).toBeVisible()
    await expect(page.getByRole('tablist')).toHaveCount(0)
    await page.getByRole('button', { name: /^Enter .+ marks$/ }).click()
    await expect(page).toHaveURL(/tab=marks/)
    await expectNoHorizontalOverflow(page)
  })

  test('E3 publishes a closed exam from a bottom sheet @phone', async ({ page }) => {
    await page.goto(`/academics/exams/${EXAM_IDS.unitTest}`)
    await page.getByRole('button', { name: 'Publish results' }).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('button', { name: 'Not yet' })).toBeVisible()
    await expect(sheet.getByRole('button', { name: /^Publish \d+ results?$/ })).toBeVisible()
  })
})

test.describe('Exam papers on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await mockAcademicsApi(page)
    await mockExamsApi(page)
  })

  // #1222: the end-time box ran past the paper card and the band's Pass box was cut.
  test('E4 paper cards keep every field inside the card @phone', async ({ page }) => {
    await page.goto('/academics/exams/new')
    await page.getByRole('button', { name: 'Next' }).click()
    const secondary = page.getByRole('group', { name: 'Secondary' })
    await secondary.getByRole('button', { name: /Grade 9/ }).click()
    await secondary.getByRole('button', { name: /Grade 10/ }).click()
    await page.getByRole('region', { name: /Papers and timetable/ }).getByRole('button', { name: 'Change' }).click()
    const step = page.locator('#sec-subjects')
    await expect(step.getByLabel('Mathematics end time', { exact: true })).toBeVisible()
    const clipped = await step.evaluate((root) => {
      const out: string[] = []
      const name = (el: Element) => el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30) ?? el.tagName
      for (const box of Array.from(root.querySelectorAll<HTMLElement>('li, .overflow-hidden'))) {
        if (box.scrollWidth > box.clientWidth) out.push(`${box.tagName.toLowerCase()} "${name(box)}" scrolls ${box.scrollWidth}/${box.clientWidth}`)
        const b = box.getBoundingClientRect()
        for (const el of Array.from(box.querySelectorAll('input:not([type="checkbox"]), select, button, label'))) {
          const r = el.getBoundingClientRect()
          if (r.width > 0 && (r.right > b.right + 0.5 || r.left < b.left - 0.5)) out.push(`${el.tagName.toLowerCase()} "${name(el)}" runs past its card`)
        }
      }
      return out
    })
    expect(clipped, 'paper card fields that overflow').toEqual([])
    const cutPlaceholders = await step.locator('input[inputmode="numeric"][placeholder]').evaluateAll((els) =>
      (els as HTMLInputElement[])
        .filter((el) => {
          const cs = getComputedStyle(el)
          const ctx = document.createElement('canvas').getContext('2d')!
          ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
          const room = el.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
          return ctx.measureText(el.placeholder).width > room + 0.5
        })
        .map((el) => el.placeholder),
    )
    expect(cutPlaceholders, 'placeholders cut short').toEqual([])
    await expectNoHorizontalOverflow(page)
  })
})

// uat-live F-L3: the line that says what to do about passed dates was cut off.
test.describe('Exams with passed dates on a phone', () => {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`shows the whole "Change them" line, ${colorScheme} @phone`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 })
      await page.emulateMedia({ colorScheme })
      await page.clock.setFixedTime(new Date(Date.now() + 20 * 86_400_000))
      await mockAcademicsApi(page)
      await mockExamsApi(page)
      await page.goto('/academics/exams')
      const line = page.getByText(/Change them or delete the exam/).first()
      await expect(line).toBeVisible({ timeout: 20_000 })
      // Cut off means the box that clips the line is narrower than its words.
      expect(await line.evaluate((el) => el.parentElement!.scrollWidth - el.parentElement!.clientWidth)).toBeLessThanOrEqual(0)
      await expectNoHorizontalOverflow(page)
    })
  }
})
