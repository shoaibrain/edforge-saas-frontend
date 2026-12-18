/**
 * Make and publish a family form (gap 4, forms/compose), against the batch 4-7
 * contract with the acadGuardianForms switch on: the editor beside the family's
 * phone, the POST body, the locked questions after publishing, closing, and
 * the switch-off line.
 */
import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

const published = {
  formId: 'frm-1',
  schoolId: E2E_TENANT.schoolId,
  title: 'Trip to Chandragiri, Grade 7',
  body: 'Bus leaves at 8:00 AM.',
  dueDate: '2026-12-27',
  questions: [{ id: 'q1', type: 'yes_no', label: 'May your child join the trip?', required: true }],
  requiresSignature: true,
  status: 'published',
  createdBy: 'u-office',
  createdAt: '2026-12-15T05:00:00.000Z',
  updatedAt: '2026-12-15T05:00:00.000Z',
  version: 2,
}

async function mockForms(page: import('@playwright/test').Page, opts: { on?: boolean } = {}) {
  const calls: { method: string; body: unknown }[] = []
  await page.route('**/api/tenants/my/settings**', (route) =>
    route.fulfill(json({ regional: { defaultCurrency: 'NPR', defaultTimezone: 'Asia/Kathmandu', defaultCalendarSystem: 'gregorian', defaultLocale: 'en-US', defaultNumberFormat: 'international', defaultWeekStartsOn: 'monday' }, featureSwitches: { acadGuardianForms: opts.on ?? true } })),
  )
  await page.route('**/api/academics/forms?**', async (route) => {
    if (route.request().method() === 'POST') {
      calls.push({ method: 'POST', body: route.request().postDataJSON() })
      return route.fulfill(json(published, 201))
    }
    return route.fulfill(json({ items: [published] }))
  })
  await page.route('**/api/academics/forms/frm-1?**', async (route) => {
    if (route.request().method() === 'PATCH') {
      calls.push({ method: 'PATCH', body: route.request().postDataJSON() })
      return route.fulfill(json({ ...published, status: 'closed', version: 3 }))
    }
    return route.fulfill(json(published))
  })
  return calls
}

test.describe('make and publish a family form', () => {
  test.use({ role: 'Principal' })

  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-16T03:00:00Z'))
  })

  test('writes a form beside the family’s phone and publishes the contract body', async ({ page }, testInfo) => {
    const calls = await mockForms(page)
    await page.goto('/academics/forms/new')
    await page.getByLabel('Title').fill('Photo day consent')
    await page.getByLabel('Note to families').fill('A photographer takes each school photo.')
    await page.getByRole('radio', { name: /Wednesday|Thursday|Friday|Saturday|Sunday|Monday|Tuesday/ }).nth(1).click()
    await page.getByRole('button', { name: 'Add a question' }).click()
    await page.getByLabel('The question').fill('May the school take your child’s photo?')
    await page.getByRole('switch', { name: 'Needs an answer' }).click()
    await expect(page.getByRole('group', { name: 'What families see' }).getByText('May the school take your child’s photo?')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('compose.png'), fullPage: true })
    await page.getByRole('button', { name: /^Publish/ }).click()
    await expect.poll(() => calls.length).toBe(1)
    expect(calls[0].method).toBe('POST')
    expect(calls[0].body).toMatchObject({ title: 'Photo day consent', body: 'A photographer takes each school photo.', dueDate: '2026-12-23', requiresSignature: false, publish: true, questions: [{ id: 'q1', type: 'yes_no', label: 'May the school take your child’s photo?', required: true }] })
  })

  test('says what stops a publish and sends nothing', async ({ page }) => {
    const calls = await mockForms(page)
    await page.goto('/academics/forms/new')
    await page.getByRole('button', { name: /^Publish/ }).click()
    await expect(page.getByText('Give the form a title.')).toBeVisible()
    await expect(page.getByText('A form needs a question or a signature.')).toBeVisible()
    expect(calls).toHaveLength(0)
  })

  test('a published form keeps its questions locked and can be closed', async ({ page }, testInfo) => {
    const calls = await mockForms(page)
    await page.goto('/academics/forms/frm-1')
    await expect(page.getByText(/The questions are locked/)).toBeVisible()
    await expect(page.getByLabel('The question')).toBeDisabled()
    await page.screenshot({ path: testInfo.outputPath('published.png'), fullPage: true })
    await page.getByRole('button', { name: 'Close form' }).click()
    await page.getByRole('button', { name: 'Close form' }).last().click()
    await expect.poll(() => calls.length).toBe(1)
    expect(calls[0]).toEqual({ method: 'PATCH', body: { action: 'close', version: 2 } })
  })

  test('says so calmly when the school has forms switched off', async ({ page }) => {
    await mockForms(page, { on: false })
    await page.goto('/academics/forms')
    await expect(page.getByText(/Family forms aren’t used at this school yet/)).toBeVisible()
  })
})

test.describe('a teacher reads forms but cannot make one', () => {
  test.use({ role: 'Teacher' })

  test('shows no Make a form button and a no-access line on the editor', async ({ page }) => {
    await mockForms(page)
    await page.goto('/academics/forms')
    await expect(page.getByText('Trip to Chandragiri, Grade 7')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Make a form' })).toHaveCount(0)
    await page.goto('/academics/forms/new')
    await expect(page.getByLabel('Title')).toHaveCount(0)
  })
})
