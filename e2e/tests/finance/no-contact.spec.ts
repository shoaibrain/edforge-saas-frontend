// A family contact or payer marked "no contact" on any brother's or sister's record is never offered a call or message.

import { test, expect } from '../../fixtures/test'
import type { Page } from '@playwright/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { SCHOOL_ID, agreement, mockFinanceApi, studentFamily } from '../../fixtures/finance'

const NUMBER = '9841000001'
const record = (studentId: string, restricted: boolean) => ({
  studentId,
  firstName: 'Sam',
  lastName: 'Example',
  status: 'active',
  guardians: [{ guardianId: `g-${studentId}`, firstName: 'Ram', lastName: 'Sharma', phone: NUMBER, relationship: 'father', isPrimary: true, ...(restricted && { contactRestricted: true }) }],
})

// The restriction sits on the sibling's record only.
async function mock(page: Page, restricted: boolean) {
  await mockFinanceApi(page, { agreements: [agreement({ id: 'agr-1', status: 'active', familyId: 'fam-sharma-1' })], studentFamilyBody: studentFamily() })
  await page.route(/\/api\/academics\/students\/stu-[a-z]+(\?|$)/, (route) => {
    const id = new URL(route.request().url()).pathname.split('/').pop()!
    return route.fulfill({ json: record(id, restricted && id === 'stu-bhavna') })
  })
}

for (const role of ['TenantAdmin', 'Principal', 'Accountant'] as const) {
  test.describe(`${role}`, () => {
    test.use({ role })

    test('the agreement page withholds a restricted payer’s number and address', async ({ page }) => {
      await mock(page, true)
      await page.goto('/finance/agreements/agr-1')
      await expect(page.getByRole('region', { name: 'Payer' }).getByText('Not shown')).toHaveCount(2)
      await expect(page.getByRole('region', { name: 'Payer' }).getByText('Ram Sharma')).toBeVisible()
      await expect(page.locator(`a[href^="tel:"], a[href^="mailto:ram"]`)).toHaveCount(0)
      await expect(page.getByText(NUMBER)).toHaveCount(0)
    })

    test('the agreement page offers an unrestricted payer', async ({ page }) => {
      await mock(page, false)
      await page.goto('/finance/agreements/agr-1')
      await expect(page.getByRole('link', { name: NUMBER })).toBeVisible()
    })

    for (const restricted of [true, false]) {
      test(`the agreements list quick look ${restricted ? 'withholds' : 'shows'} the payer’s number`, async ({ page }) => {
        await mock(page, restricted)
        await page.goto('/finance/agreements')
        const sibling = page.waitForResponse(/\/students\/stu-bhavna(\?|$)/)
        await page.getByRole('button', { name: 'All 1' }).click()
        const row = page.locator('tr[data-row-id="agr-1"]')
        await expect(row).not.toContainText(NUMBER)
        await row.click()
        await sibling
        await expect(page.getByText(NUMBER)).toHaveCount(restricted ? 0 : 1)
      })
    }

    for (const restricted of [true, false]) {
      test(`take a payment ${restricted ? 'withholds' : 'shows'} the family contact’s number`, async ({ page }) => {
        await mock(page, restricted)
        const sibling = page.waitForResponse(/\/students\/stu-bhavna(\?|$)/)
        await page.goto('/finance/payments/record?studentId=stu-aarav&studentName=Aarav%20Sharma')
        await expect(page.getByText('Ram Sharma, family contact')).toBeVisible()
        await sibling
        await expect(page.getByText(NUMBER)).toHaveCount(restricted ? 0 : 1)
      })

      test(`a new agreement ${restricted ? 'leaves out' : 'fills in'} the payer’s number`, async ({ page }) => {
        await mock(page, restricted)
        const sibling = page.waitForResponse(/\/students\/stu-bhavna(\?|$)/)
        await page.goto('/finance/agreements/create?from=agr-1')
        await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Ram Sharma')
        await sibling
        await expect(page.getByRole('textbox', { name: 'Phone optional' })).toHaveValue(restricted ? '' : NUMBER)
      })
    }
  })
}

// The record page takes real ids only.
const CHILD = '11111111-1111-4111-8111-111111111111'
const SIBLING = '22222222-2222-4222-8222-222222222222'

async function mockRecord(page: Page, restricted: boolean) {
  await mockAcademicsApi(page)
  await page.route(/\/api\/academics\/students\/[0-9a-f-]{36}(\/profile)?(\?|$)/, (route) => {
    const url = new URL(route.request().url())
    // As the server does: a school role's read must name the school.
    if (!url.searchParams.get('schoolId')) return route.fulfill({ status: 400, json: { message: 'Missing required parameter: schoolId' } })
    const id = url.pathname.split('/')[4]!
    return route.fulfill({ json: { ...record(id, restricted && id === SIBLING), schoolId: SCHOOL_ID, currentGradeLevel: '9', classrooms: [], emergencyContacts: [{ name: 'Ram Sharma', relationship: 'father', phone: NUMBER, priority: 1 }] } })
  })
  const family = studentFamily({ siblings: [{ studentId: SIBLING, studentName: 'Sam Example', status: 'active' }] })
  await page.route(`**/api/academics/students/${CHILD}/family**`, (route) => route.fulfill({ json: family }))
}

for (const role of ['TenantAdmin', 'Principal', 'Teacher'] as const) {
  test.describe(`${role}, the student record`, () => {
    test.use({ role })
    for (const restricted of [true, false]) {
      test(`the record ${restricted ? 'withholds' : 'shows'} the parent’s number and Call`, async ({ page }) => {
        await mockRecord(page, restricted)
        const sibling = page.waitForResponse((r) => r.url().includes(`/students/${SIBLING}`))
        await page.goto(`/academics/students/${CHILD}?tab=family`)
        await expect(page.getByText('Ram Sharma', { exact: true })).toBeVisible()
        await sibling
        const call = page.getByRole('button', { name: /^Call/ })
        if (restricted) {
          await expect(page.getByText(/Do not contact/)).toBeVisible()
          await expect(page.getByText(NUMBER)).toHaveCount(0)
          await expect(call).toHaveCount(0)
        } else {
          await expect(page.getByText(NUMBER)).toBeVisible()
          await expect(call.first()).toBeVisible()
        }
        // The record itself, above its pages.
        const again = page.waitForResponse((r) => r.url().includes(`/students/${SIBLING}`))
        await page.goto(`/academics/students/${CHILD}`)
        await again
        await expect(page.getByRole('heading', { level: 1, name: /Sam Example/ })).toBeVisible()
        if (restricted) await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)
        else await expect(page.locator(`a[href="tel:${NUMBER}"]`).first()).toBeAttached()
      })
    }
  })
}

// The older family panel stays behind "Manage guardians", which only a role that edits students opens.
for (const role of ['TenantAdmin', 'Principal'] as const) {
  test.describe(`${role}, the guardians page`, () => {
    test.use({ role })
    for (const restricted of [true, false]) {
      test(`the family panel ${restricted ? 'withholds' : 'shows'} the primary contact’s number`, async ({ page }) => {
        await mockRecord(page, restricted)
        const sibling = page.waitForResponse((r) => r.url().includes(`/students/${SIBLING}`))
        await page.goto(`/academics/students/${CHILD}?tab=guardians`)
        await expect(page.getByText('Primary contact: Ram Sharma')).toBeVisible()
        await sibling
        await expect(page.getByText(`(${NUMBER})`)).toHaveCount(restricted ? 0 : 1)
        // The same parent is also the emergency contact.
        if (restricted) {
          await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)
          await expect(page.getByText(NUMBER)).toHaveCount(0)
        } else await expect(page.locator(`a[href="tel:${NUMBER}"]`).first()).toBeAttached()
      })
    }
  })
}

// A teacher who can't open the sibling's record: no number, and the page says whom to ask.
test.describe('Teacher of one child only', () => {
  test.use({ role: 'Teacher' })
  test('the record says to ask the office', async ({ page }) => {
    await mockRecord(page, false)
    await page.route(new RegExp(`/api/academics/students/${SIBLING}(/profile)?(\\?|$)`), (route) => route.fulfill({ status: 403, json: { message: 'Forbidden' } }))
    await page.goto(`/academics/students/${CHILD}?tab=family`)
    await expect(page.getByText('Ask the office before calling')).toBeVisible()
    await expect(page.getByText(NUMBER)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Call/ })).toHaveCount(0)
    await expect(page.getByText(/Do not contact/)).toHaveCount(0)
  })
})
