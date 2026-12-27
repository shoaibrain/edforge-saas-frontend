// Design: pending/settings/student-photos (states student-off, student-on,
// student-photo). The same steps as the prototype: you, "Your picture", the
// page pushed from Today, and Today again. Mocked API, made-up student.

import { test, expect } from '../../fixtures/test'
import type { Page } from '@playwright/test'
import { AUTH_STORAGE_KEY } from '../../fixtures/role-data.mjs'
import { SAMPLE } from '../../../test-utils/fixtures/sample-school'

const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

/**
 * The server keeps a student's picture with the school's student documents. They
 * can be on only for a school the mocked build lists (the sample school's
 * workspace), and then by the server's switch.
 */
async function studentDocuments(page: Page, on: boolean) {
  await page.addInitScript(
    ([key, tenantId]) => {
      const session = JSON.parse(window.localStorage.getItem(key) ?? '{}') as { state?: { user?: { tenantId?: string } } }
      if (session.state?.user) session.state.user.tenantId = tenantId
      window.localStorage.setItem(key, JSON.stringify(session))
    },
    [AUTH_STORAGE_KEY, SAMPLE.tenant.id],
  )
  await page.route('**/api/tenants/my/settings**', (route) => route.fulfill(json({ featureSwitches: { acadStudentDocuments: on } })))
}

async function school(page: Page, on: boolean, dateOfBirth: string | undefined, documents = true) {
  await studentDocuments(page, documents)
  await page.route('**/api/schools/*/configuration**', (route) => route.fulfill(json({ features: { studentSelfPhotoUpload: on } })))
  await page.route('**/api/academics/students?**', (route) =>
    route.fulfill(json({ items: [{ studentId: 's-e2e', firstName: 'Katherine', lastName: 'Lewis', dateOfBirth }] })),
  )
  await page.route('**/api/academics/students/s-e2e/documents**', (route) =>
    route.fulfill(json({ items: [{ documentId: 'd0', documentType: 'photo', status: 'ready', uploadedBy: 'office' }] })),
  )
}

const yearsAgo = (years: number) => `${new Date().getFullYear() - years}-01-01`

const openAccount = async (page: Page) => {
  await page.goto('/home')
  await page.getByRole('button', { name: /^Your account/ }).click()
  return page.getByRole('dialog', { name: /^Your account/ })
}

test.describe('Your picture — student', () => {
  test.use({ role: 'Student' })

  test('the account row leads to the page, and Back returns to Today @phone', async ({ page }) => {
    await school(page, true, yearsAgo(15))
    const account = await openAccount(page)
    const row = account.getByRole('link', { name: /Your picture/ })
    await expect(row).toContainText('Add your own')
    await row.click()

    await expect.poll(() => new URL(page.url()).pathname).toBe('/settings')
    expect(new URL(page.url()).search).toBe('?view=student-photos')
    await expect(page.getByText('Your school photo shows now')).toBeVisible()
    await expect(page.getByText('Your ID card keeps the school photo.')).toBeVisible()
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Add your own photo' }).click()
    await chooser

    await page.goBack()
    await expect.poll(() => new URL(page.url()).pathname).toBe('/home')
  })

  for (const [who, on, dateOfBirth, documents] of [
    ['under 13', true, yearsAgo(10), true],
    ['with no birth date', true, undefined, true],
    ['where the school has it off', false, yearsAgo(15), true],
    ['where student documents are off', true, yearsAgo(15), false],
  ] as const) {
    test(`a student ${who} has no row and no page @phone`, async ({ page }) => {
      await school(page, on, dateOfBirth, documents)
      const account = await openAccount(page)
      await expect(account.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
      await page.waitForLoadState('networkidle')
      await expect(account.getByText('Your picture')).toHaveCount(0)
      await page.goto('/settings?view=student-photos')
      await expect.poll(() => new URL(page.url()).pathname).toBe('/home')
    })
  }
})
