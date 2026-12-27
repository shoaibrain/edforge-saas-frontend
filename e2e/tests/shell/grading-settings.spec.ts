// Grading at /academics/classrooms?tab=grading: the default policy and the promotion rule as
// sentences; a value opens today's policy editor, and leaving it comes back.
import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

const band = (letter: string, minPercentage: number, maxPercentage: number) => ({ letter, minPercentage, maxPercentage, gpaPoints: 0, isPassing: minPercentage >= 40 })
const POLICY = {
  policyId: 'p-1',
  policyName: 'School policy',
  isDefault: true,
  isActive: true,
  schemeType: 'letter_gpa',
  gpaScale: 4,
  roundingRule: 'none',
  minimumPassingGrade: 40,
  letterGrades: [band('A', 90, 100), band('B', 80, 89.99), band('E', 0, 79.99)],
  categoryWeights: [
    { categoryId: 'c', categoryName: 'Classwork', weight: 40 },
    { categoryId: 'e', categoryName: 'Term exam', weight: 60 },
  ],
  updatedAt: '2026-04-01T00:00:00.000Z',
}

async function openGrading(page: Page) {
  await page.route('**/api/academics/grading-policies**', (route) => route.fulfill({ json: { items: [POLICY] } }))
  await page.route('**/api/academics/promotion-rules**', (route) => route.fulfill({ json: [] }))
  await page.goto('/academics/classrooms?tab=grading')
  await expect(page.getByRole('heading', { level: 1, name: 'Grading' })).toBeVisible()
}

test.describe('Grading settings — admin', () => {
  test.use({ role: 'TenantAdmin' })

  test('a value opens the policy editor, and cancel comes back @smoke', async ({ page }) => {
    await openGrading(page)
    await page.getByRole('button', { name: 'a letter, A to E' }).click()
    await expect(page).toHaveURL(/mode=edit&policy=p-1/)
    await page.getByRole('button', { name: /^Cancel|^Back/ }).first().click()
    await expect(page).toHaveURL(/classrooms\?tab=grading$/)
  })
})

test.describe('Grading settings — principal', () => {
  test.use({ role: 'Principal' })

  test('the principal reads the values and opens no editor', async ({ page }) => {
    await openGrading(page)
    await expect(page.getByText('a letter, A to E')).toBeVisible()
    await expect(page.getByRole('button', { name: 'a letter, A to E' })).toHaveCount(0)
  })
})
