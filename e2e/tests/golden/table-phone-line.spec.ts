/**
 * The phone list's thin line and Show sheet (table kit, story 3): the same
 * steps on the Table golden page and, with DESIGN_PROTOTYPE_URL set (the
 * design repo's `npm start`, e.g. http://localhost:4600), on the locked
 * student list (design 2.0.1, academics/students/list) as well.
 */
import { expect, test, type Page } from '../../fixtures/test'

const PROTOTYPE = process.env.DESIGN_PROTOTYPE_URL

async function sameSteps(page: Page) {
  const show = page.getByRole('button', { name: 'Show: All, 438. Change' })
  await expect(show).toBeVisible()
  await expect(show).toHaveText('All 438')

  await show.click()
  const sheet = page.getByRole('dialog', { name: 'Show' })
  await expect(sheet).toBeVisible()
  const which = sheet.getByRole('radiogroup', { name: 'Show which students' })
  await expect(which.getByRole('radio')).toHaveCount(6)
  await expect(which.getByRole('radio', { name: /^All/ })).toBeFocused()
  await expect(which.getByRole('radio', { name: /^All/ })).toHaveAttribute('aria-checked', 'true')
  await expect(sheet.getByRole('button', { name: 'Done' })).toBeVisible()

  await which.getByRole('radio', { name: /^Needs review/ }).click()
  await expect(which.getByRole('radio', { name: /^Needs review/ })).toHaveAttribute('aria-checked', 'true')
  await expect(sheet.getByRole('button', { name: 'Show 4 students' })).toBeVisible()
  await expect(sheet.locator('[aria-live]')).toHaveText('Needs review, 4 of 438')

  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  const narrowed = page.getByRole('button', { name: 'Show: Needs review, 4 of 438. Change' })
  await expect(narrowed).toBeFocused()

  await page.getByRole('button', { name: 'Show all 438 students' }).click()
  await expect(page.getByRole('button', { name: 'Show: All, 438. Change' })).toBeVisible()

  await page.getByRole('button', { name: 'Show: All, 438. Change' }).click()
  await page.getByRole('dialog', { name: 'Show' }).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog', { name: 'Show' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Show: All, 438. Change' })).toBeFocused()
}

test.describe('table phone line', () => {
  test.use({ role: 'TenantAdmin', viewport: { width: 390, height: 844 }, hasTouch: true })

  test('build: Show says what the list shows; the sheet applies at once, Escape and Close return focus', async ({ page }) => {
    await page.goto('/dev/golden/table')
    await expect(page.getByRole('heading', { level: 1, name: 'Students' })).toBeVisible()
    await sameSteps(page)
  })

  test('prototype: the same steps on the locked student list', async ({ browser }) => {
    test.skip(!PROTOTYPE, 'DESIGN_PROTOTYPE_URL is not set')
    const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } })
    await page.goto(`${PROTOTYPE}/screens/academics/students/list.html?device=phone&theme=light&persona=admin`)
    await sameSteps(page)
    await page.close()
  })
})

test.describe('table phone line captures', () => {
  const dir = process.env.GOLDEN_CAPTURE
  test.skip(!dir, 'GOLDEN_CAPTURE is not set')
  for (const theme of ['light', 'dark'] as const) {
    test.describe(theme, () => {
      test.use({ role: 'TenantAdmin', theme, colorScheme: theme, viewport: { width: 390, height: 844 }, hasTouch: true })
      test(`build ${theme}`, async ({ page }) => {
        await page.goto('/dev/golden/table')
        await expect(page.getByRole('button', { name: /^Show: / })).toBeVisible()
        await page.screenshot({ path: `${dir}/table-line-build-${theme}.png` })
        await page.getByRole('button', { name: /^Show: / }).click()
        await page.waitForTimeout(500)
        await page.screenshot({ path: `${dir}/table-sheet-build-${theme}.png` })
      })
      test(`prototype ${theme}`, async ({ browser }) => {
        test.skip(!PROTOTYPE, 'DESIGN_PROTOTYPE_URL is not set')
        const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } })
        await page.goto(`${PROTOTYPE}/screens/academics/students/list.html?device=phone&theme=${theme}&persona=admin`)
        const phone = page.locator('.d-phone')
        await phone.screenshot({ path: `${dir}/table-line-proto-${theme}.png` })
        await page.getByRole('button', { name: /^Show: / }).click()
        await page.waitForTimeout(500)
        await phone.screenshot({ path: `${dir}/table-sheet-proto-${theme}.png` })
        await page.close()
      })
    })
  }
})
