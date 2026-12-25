// Wave M3 (#717 spec §5.3): the student list on a phone. Runs in the phone
// projects (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { familyOpenInvoices, familySummary } from '../../fixtures/finance'
import { expectFieldFontSize, expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('Students on a phone', () => {
  test('one paged list of rows with search and filters, no table @phone', async ({ page }) => {
    await mockAcademicsApi(page)
    const asked: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/api/academics/students?')) asked.push(r.url())
    })
    await page.goto('/academics/students')
    await expect(page.getByRole('searchbox')).toBeVisible()
    await expect(page.getByRole('link', { name: /Aarav Sharma/ })).toBeVisible()
    expect(asked.some((u) => u.includes('limit=25'))).toBe(true)
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectFieldFontSize(page)
    await expectTapTargets(page.getByRole('link', { name: /Aarav Sharma/ }))
    await page.getByRole('button', { name: /Filters/ }).click()
    await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible()
  })
})

const FAMILIES = {
  items: [
    { id: 'fam-1', schoolId: 'school', name: 'Sharma family', primaryContact: { name: 'Ram Sharma', phone: '9800000001' }, children: [{ studentId: 'stu-aarav', firstName: 'Aarav', lastName: 'Sharma', status: 'active' }], guardians: [], createdBy: 'e2e', createdAt: '2026-04-14', updatedAt: '2026-04-14' },
    { id: 'fam-2', schoolId: 'school', name: 'Gurung family', primaryContact: { name: 'Dipa Gurung' }, createdBy: 'e2e', createdAt: '2026-04-14', updatedAt: '2026-04-14' },
  ],
  hasMore: false,
}

test.describe('Students and families on a phone (#717 B2)', () => {
  test('Families and Enrollments are two taps from the Students tab @phone', async ({ page }) => {
    await mockAcademicsApi(page)
    await page.route('**/api/academics/schools/*/families?**', (r) => r.fulfill({ json: FAMILIES }))
    await page.goto('/academics/students')
    const records = page.getByRole('region', { name: 'Records' })
    await expect(records).toBeVisible()
    await records.getByRole('link', { name: /Enrollments/ }).click()
    await expect(page).toHaveURL(/tab=enrollments/)
    await expect(page.getByRole('heading', { name: 'Enrollments', level: 1 })).toBeVisible()
    await expect(page.getByLabel('This year')).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await page.getByRole('main').getByRole('link', { name: 'Students' }).click()
    await expect(page).toHaveURL(/\/academics\/students$/)
  })

  test('a family shows its children and guardians @phone', async ({ page }) => {
    await mockAcademicsApi(page)
    await page.route('**/api/academics/schools/*/families?**', (r) => r.fulfill({ json: FAMILIES }))
    await page.route('**/api/academics/schools/*/families/fam-1/members**', (r) =>
      r.fulfill({ json: { items: [{ familyId: 'fam-1', studentId: 'stu-aarav', studentName: 'Aarav Sharma', addedBy: 'e2e', createdAt: '2026-04-14' }] } }),
    )
    await page.route('**/api/finance/schools/*/families/fam-1/summary**', (r) => r.fulfill({ json: familySummary({ familyId: 'fam-1' }) }))
    await page.route('**/api/finance/schools/*/families/fam-1/open-invoices**', (r) => r.fulfill({ json: familyOpenInvoices() }))
    await page.goto('/academics/students?tab=families')
    await expect(page.getByRole('heading', { name: 'Families', level: 1 })).toBeVisible()
    await expect(page.getByText('no phone on file')).toBeVisible()
    await page.getByRole('link', { name: /Sharma family/ }).click()
    await expect(page).toHaveURL(/family=fam-1/)
    await expect(page.getByRole('region', { name: 'Children' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Guardians' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('region', { name: 'Children' }).getByRole('link').first())
  })
})
