/**
 * A family answers a school form (gap 4, forms/answer) against the batch 4-7
 * contract with the acadGuardianForms switch on: the list, the one-page answer
 * with a typed signature, the PUT body, the receipt, and the switch-off line.
 */
import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

const AARAV = { studentId: 'stu-aarav', firstName: 'Aarav', lastName: 'Sharma', email: '', gradeLevel: '7', schoolId: E2E_TENANT.schoolId, enrollmentStatus: 'active' }

const form = (over: Record<string, unknown> = {}) => ({
  formId: 'frm-1',
  schoolId: E2E_TENANT.schoolId,
  title: 'Trip to Chandragiri, Grade 7',
  body: 'Grade 7 visits Chandragiri hills on Friday. The bus leaves school at 8:00 AM.',
  dueDate: '2026-12-27',
  questions: [
    { id: 'q1', type: 'yes_no', label: 'May your child join the trip?', required: true },
    { id: 'q2', type: 'choice', label: 'Lunch on the day', options: ['Packed from home', 'School packed lunch'], required: true },
    { id: 'q3', type: 'text', label: 'Anything the teachers should know', required: false },
  ],
  requiresSignature: true,
  status: 'published',
  children: [{ studentId: 'stu-aarav' }],
  createdBy: 'u-office',
  createdAt: '2026-12-15T05:00:00.000Z',
  updatedAt: '2026-12-15T05:00:00.000Z',
  version: 1,
  ...over,
})

async function mockForms(page: import('@playwright/test').Page, opts: { on?: boolean; answered?: boolean } = {}) {
  const put: unknown[] = []
  await page.route('**/api/tenants/my/settings**', (route) =>
    route.fulfill(json({ regional: { defaultCurrency: 'NPR', defaultTimezone: 'Asia/Kathmandu', defaultCalendarSystem: 'gregorian', defaultLocale: 'en-US', defaultNumberFormat: 'international', defaultWeekStartsOn: 'monday' }, featureSwitches: { acadGuardianForms: opts.on ?? true } })),
  )
  await page.route('**/api/academics/students?**', (route) => route.fulfill(json({ items: [AARAV] })))
  await page.route('**/api/academics/forms?**', (route) => route.fulfill(json({ items: [form()] })))
  await page.route('**/api/academics/forms/frm-1?**', (route) => route.fulfill(json(form())))
  await page.route('**/api/academics/forms/frm-1/responses/stu-aarav**', async (route) => {
    if (route.request().method() === 'PUT') {
      put.push(route.request().postDataJSON())
      return route.fulfill(json({ formId: 'frm-1', studentId: 'stu-aarav', answers: {}, submittedBy: 'u', submittedAt: '2026-12-16T13:00:00.000Z', version: 1 }, 200))
    }
    if (opts.answered)
      return route.fulfill(json({ formId: 'frm-1', studentId: 'stu-aarav', answers: { q1: true, q2: 'School packed lunch' }, signature: { name: 'Sarita Sharma', signedAt: '2026-12-15T13:42:00.000Z', signedBy: 'u' }, submittedBy: 'u', submittedAt: '2026-12-15T13:42:00.000Z', version: 2 }))
    return route.fulfill(json({ code: 'FORM_RESPONSE_NOT_FOUND', message: 'No answer yet' }, 404))
  })
  return put
}

test.describe('a family answers a school form', () => {
  test.use({ role: 'Parent' })

  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-16T03:00:00Z'))
  })

  test('answers on one page, signs by typing and sends the contract body', async ({ page }, testInfo) => {
    const put = await mockForms(page)
    await page.goto('/parent-portal/forms')
    await expect(page.getByRole('heading', { level: 1, name: 'Forms' })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('forms-list.png'), fullPage: true })
    await page.getByRole('link', { name: /Trip to Chandragiri/ }).click()
    await page.getByRole('radio', { name: 'Yes' }).click()
    await page.getByRole('radio', { name: 'School packed lunch' }).click()
    await page.getByLabel('Sign by typing your full name').fill('Sarita Sharma')
    await page.screenshot({ path: testInfo.outputPath('form-answer.png'), fullPage: true })
    await page.getByRole('button', { name: 'Sign and send for Aarav' }).click()
    await expect.poll(() => put.length).toBe(1)
    expect(put[0]).toEqual({ answers: { q1: true, q2: 'School packed lunch' }, signatureName: 'Sarita Sharma' })
  })

  test('will not send before the required answers and the name are in', async ({ page }) => {
    const put = await mockForms(page)
    await page.goto('/parent-portal/forms/frm-1')
    await page.getByRole('radio', { name: 'Yes' }).click()
    await expect(page.getByText('To send, answer every question that isn’t marked optional.')).toBeVisible()
    await page.getByRole('radio', { name: 'School packed lunch' }).click()
    await expect(page.getByText('To send, type your full name.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign and send for Aarav' })).toHaveAttribute('aria-disabled', 'true')
    expect(put).toHaveLength(0)
  })

  test('shows the receipt of what was sent, changeable until the school closes it', async ({ page }, testInfo) => {
    await mockForms(page, { answered: true })
    await page.goto('/parent-portal/forms/frm-1')
    await expect(page.getByText(/^Sent for Aarav on/)).toBeVisible()
    await expect(page.getByText('School packed lunch')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('form-receipt.png'), fullPage: true })
    await page.getByRole('button', { name: 'Change answers' }).click()
    await expect(page.getByRole('button', { name: 'Save changes for Aarav' })).toBeVisible()
  })

  test('says so calmly when the school has forms switched off', async ({ page }) => {
    await mockForms(page, { on: false })
    await page.goto('/parent-portal/forms')
    await expect(page.getByText(/doesn’t send forms in EdForge yet/)).toBeVisible()
  })
})
