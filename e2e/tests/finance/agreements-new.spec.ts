// New agreement (FB-2.9, Wave 2 G4) — the core contract spec.
// Pins the POSTed CreateAgreementDto against the backend ground truth:
//   - billingFrequency ∈ {one_time, monthly, quarterly, annual}
//   - coveredFeeTypes ⊆ backend feeTypeEnum, picked from fee cards (no freeform input)
//   - fixed_total: terms.allocation sums to terms.totalAmount
//   - per_student: terms.lines is the FULL (studentId × coveredFeeType)
//     matrix, each line carrying feeType (backend F1 completeness invariant)
//   - currency present on the body
// Plus: BS dates echo in both calendars and POST as ISO AD, and nestjs-zod
// 400s show inline in the summary, not only as a toast.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, SCHOOL_ID, studentFamily } from '../../fixtures/finance'
import type { FinanceCapture, FinanceMockOptions } from '../../fixtures/finance'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

const FEE_TYPE_ENUM = new Set([
  'tuition', 'admission', 'exam', 'transport', 'library',
  'lab', 'hostel', 'uniform', 'miscellaneous', 'custom',
])
const FREQUENCY_ENUM = new Set(['one_time', 'monthly', 'quarterly', 'annual'])

/** Families are UUIDs on the backend, and the form refuses any other familyId. */
const FAMILY_ID = '7c1e4b2a-5d3f-4a8e-9b61-2f0d8c3a9e14'

/** The finance mocks with the first child's family on file under a real (UUID) id. */
const mockApi = (page: Page, opts: FinanceMockOptions = {}) =>
  mockFinanceApi(page, {
    studentFamilyBody: studentFamily({ family: { ...(studentFamily().family as Record<string, unknown>), id: FAMILY_ID } }),
    ...opts,
  })

/** Who: type into the Who field and press Enter on the first match. */
async function addChild(page: Page, search: string, fullName: string) {
  const who = page.getByRole('combobox', { name: 'Search a child or a family' })
  await who.fill(search)
  await expect(page.getByRole('option', { name: new RegExp(fullName) })).toBeVisible()
  await who.press('Enter')
}

async function fillWho(page: Page, children: Array<[string, string]>) {
  for (const [search, name] of children) await addChild(page, search, name)
  // The first child's family is on file (Sharma Family): its contact is the
  // payer until someone picks otherwise, and the name comes from the record.
  await expect(page.getByRole('radio', { name: 'Ram Sharma · Sharma Family contact' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('#new-agreement-payer')).toHaveValue('Ram Sharma')
}

async function pickFees(page: Page, ...labels: string[]) {
  for (const label of labels) await page.getByRole('checkbox', { name: new RegExp(`^${label}`) }).click()
}

// Typed, not clicked: from here the calendar's later weeks fall below a 720px screen.
async function fillDates(page: Page) {
  for (const [label, date] of [['Starts', '2083/07/23'], ['Ends', '2084/07/22']]) {
    await page.locator(`div:has(> label:text-is("${label}")) > button`).click()
    const typed = page.getByRole('textbox', { name: 'Type the date (BS)' })
    await typed.fill(date!)
    await typed.press('Enter')
    await expect(typed).toBeHidden()
  }
}

const saveDraft = (page: Page) => page.getByRole('button', { name: 'Save as draft' }).click()

/**
 * A Bikram Sambat school. The school's own calendarSystem wins over the
 * tenant's (useResolvedSettings), so both are set.
 */
async function useBsSchool(page: Page) {
  await page.route('**/api/schools?**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            schoolId: E2E_TENANT.schoolId,
            tenantId: E2E_TENANT.tenantId,
            name: E2E_TENANT.schoolName,
            schoolCode: 'E2E-01',
            schoolType: 'secondary',
            status: 'active',
            calendarSystem: 'bikram_sambat',
            currentAcademicYearId: E2E_TENANT.academicYearId,
          },
        ],
        hasMore: false,
      }),
    }),
  )
  await page.route('**/api/tenants/my/settings**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        regional: {
          defaultCurrency: 'NPR',
          defaultTimezone: 'Asia/Kathmandu',
          defaultCalendarSystem: 'bikram_sambat',
          defaultDateFormat: 'YYYY-MM-DD',
          defaultNumberFormat: 'south_asian',
          defaultLocale: 'en-US',
          defaultWeekStartsOn: 'sunday',
        },
      }),
    }),
  )
}

// The BS picker opens on the school's today (pinned in beforeEach).
async function pickBs(page: Page, label: string, day: string, nextYears = 0) {
  await page.locator(`div:has(> label:text-is("${label}")) > button`).click()
  const picker = page.getByRole('dialog', { name: /Bikram Sambat calendar/ })
  for (let i = 0; i < nextYears; i++) await picker.getByRole('button', { name: /^Next year/ }).click()
  await picker.getByRole('button', { name: day, exact: true }).click()
}

function createdAgreementWrite(captured: FinanceCapture) {
  const write = captured.writes.find(
    (w) => w.method === 'POST' && new URL(w.url).pathname.endsWith(`/finance/schools/${SCHOOL_ID}/agreements`),
  )
  expect(write, 'expected exactly one create-agreement POST').toBeTruthy()
  return write!.body as Record<string, any>
}

test.describe('New agreement', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(async ({ page }) => {
    // Dev-mode MF remotes compile on first hit — allow for the cold start.
    test.setTimeout(60_000)
    // The date rules are relative to the school's today (BS 2083/07/29).
    await page.clock.setFixedTime(new Date('2026-11-15T06:00:00Z'))
  })

  test('a family total POSTs the exact backend contract @smoke', async ({ page }) => {
    const captured = await mockApi(page)
    await page.goto('/finance/agreements/create')

    await fillWho(page, [['aar', 'Aarav Sharma'], ['bha', 'Bhavna Poudel']])
    await fillDates(page)

    // Fee cards over the backend enum: no freeform fee entry exists.
    const feeCards = page.getByRole('checkbox', { name: /./ })
    expect(await feeCards.count()).toBeGreaterThanOrEqual(FEE_TYPE_ENUM.size)
    await pickFees(page, 'Tuition', 'Examination')

    // One family total of 60,000, shared by hand 40,000 + 20,000.
    await page.locator('#new-agreement-total').fill('60000')
    await page.getByRole('radio', { name: 'By hand' }).click()
    await page.getByRole('textbox', { name: "Aarav Sharma's share" }).fill('40000')
    await page.getByRole('textbox', { name: "Bhavna Poudel's share" }).fill('20000')

    await saveDraft(page)
    await expect(page.getByText('Agreement created')).toBeVisible()

    const body = createdAgreementWrite(captured)
    expect(FREQUENCY_ENUM.has(body.billingFrequency)).toBe(true)
    expect(body.coveredFeeTypes).toEqual(['tuition', 'exam'])
    for (const ft of body.coveredFeeTypes) expect(FEE_TYPE_ENUM.has(ft)).toBe(true)
    expect(body.studentIds).toEqual(['stu-aarav', 'stu-bhavna'])
    expect(body.payer).toMatchObject({ name: 'Ram Sharma' })
    expect(body.familyId).toBe(FAMILY_ID)
    expect(body.terms.agreementType).toBe('fixed_total')
    expect(body.terms.totalAmount).toBe(60000)
    const allocationSum = body.terms.allocation.reduce((acc: number, a: { amount: number }) => acc + a.amount, 0)
    expect(allocationSum).toBe(body.terms.totalAmount)
    for (const a of body.terms.allocation) expect(a.amount).toBeGreaterThan(0)
    expect(typeof body.currency).toBe('string')
    expect(body.currency.length).toBeGreaterThan(0)
    expect(typeof body.title).toBe('string')
    expect(body.title.length).toBeGreaterThan(0)
  })

  test('BS dates are echoed in both calendars and POSTed as ISO AD (FIN-AG.2)', async ({ page }) => {
    const captured = await mockApi(page)
    await useBsSchool(page)
    await page.goto('/finance/agreements/create')

    await fillWho(page, [['aar', 'Aarav Sharma']])
    await pickFees(page, 'Tuition')
    await page.locator('#new-agreement-total').fill('12000')

    await pickBs(page, 'Starts', '23 Kartik 2083')
    await expect(page.getByTestId('agreement-effectiveFrom-echo')).toContainText('2083/07/23')
    await pickBs(page, 'Ends', '22 Kartik 2084', 1)
    await expect(page.getByTestId('agreement-effectiveTo-echo')).toContainText('2084/07/22')
    // The official BS 2083 table (shared-types 0.109+, #752 CAL-1): Kartik 23
    // 2083 is 9 Nov 2026 and Kartik 22 2084 is 7 Nov 2027, 364 days counted inclusive.
    await expect(page.getByText('364 days', { exact: true })).toBeVisible()

    await saveDraft(page)
    await expect(page.getByText('Agreement created')).toBeVisible()

    const body = createdAgreementWrite(captured)
    expect(body.effectiveFrom).toBe('2026-11-09')
    expect(body.effectiveTo).toBe('2027-11-07')
    expect(body).not.toHaveProperty('acknowledgeDateWarning')
  })

  test('per child and fee POSTs every (student × feeType) line', async ({ page }) => {
    const captured = await mockApi(page)
    await page.goto('/finance/agreements/create')

    await fillWho(page, [['aar', 'Aarav Sharma'], ['bha', 'Bhavna Poudel']])
    await fillDates(page)
    await pickFees(page, 'Tuition', 'Examination')
    await page.getByRole('radio', { name: 'Per child and fee' }).click()

    const cells: Array<[string, string]> = [
      ['Aarav Sharma · Tuition', '12000'],
      ['Aarav Sharma · Examination', '1500'],
      ['Bhavna Poudel · Tuition', '11000'],
      ['Bhavna Poudel · Examination', '1500'],
    ]
    for (const [label, value] of cells) {
      const cell = page.getByRole('textbox', { name: label })
      await expect(cell).toBeVisible()
      await cell.fill(value)
    }

    await saveDraft(page)
    await expect(page.getByText('Agreement created')).toBeVisible()

    const body = createdAgreementWrite(captured)
    expect(body.terms.agreementType).toBe('per_student')
    expect(body.terms.lines).toHaveLength(4)
    for (const studentId of ['stu-aarav', 'stu-bhavna']) {
      for (const feeType of ['tuition', 'exam']) {
        const line = body.terms.lines.find(
          (l: { studentId: string; feeType?: string }) => l.studentId === studentId && l.feeType === feeType,
        )
        expect(line, `missing line for ${studentId} × ${feeType}`).toBeTruthy()
        expect(line.amount).toBeGreaterThan(0)
      }
    }
  })

  test('a server 400 shows its validation messages inline in the summary', async ({ page }) => {
    await mockApi(page, { createAgreementResponse: 'validation_error' })
    await page.goto('/finance/agreements/create')

    await fillWho(page, [['aar', 'Aarav Sharma']])
    await fillDates(page)
    await pickFees(page, 'Tuition')
    await page.locator('#new-agreement-total').fill('5000')
    await saveDraft(page)

    const summary = page.getByRole('alert')
    await expect(summary.getByText(/Covered fee type must be one of tuition, admission, exam/)).toBeVisible()
    await expect(summary.getByText(/Billing frequency must be one of one_time, monthly, quarterly, annual/)).toBeVisible()
  })
})
