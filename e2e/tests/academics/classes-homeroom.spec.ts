/**
 * A class with no homeroom teacher: its panel's button asks for one right there
 * and saves it on the class's register classroom.
 */
import { test, expect } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'
import { classByKey } from '../../../test-utils/fixtures/sample-school'
import { NO_HOMEROOM_TEACHER } from '../../../test-utils/fixtures/sample-school/drawn'

test.use({ role: 'TenantAdmin' })

test('Choose a homeroom teacher asks for one and saves it', async ({ page }) => {
  const section = classByKey(NO_HOMEROOM_TEACHER).id
  await mockSampleSchool(page, { persona: 'admin' })
  const sent: unknown[] = []
  await page.route(`**/api/academics/sections/${section}?**`, async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    sent.push(route.request().postDataJSON())
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ sectionId: section }) })
  })

  await page.goto(`/academics/classrooms?sel=${section}`)
  await page.getByRole('button', { name: 'Choose a homeroom teacher' }).click()
  const dialog = page.getByRole('alertdialog')
  await dialog.getByRole('combobox').selectOption({ label: 'Claire Greene' })
  await page.screenshot({ path: test.info().outputPath('choose.png') })
  await dialog.getByRole('button', { name: 'Save' }).click()

  await expect(page.getByText(/is now the homeroom teacher of/)).toBeVisible()
  await expect(dialog).toBeHidden()
  expect(sent).toEqual([expect.objectContaining({ primaryTeacherId: expect.any(String) })])
  await expect(page).not.toHaveURL(/\/edit/)
})

test('Add a co-teacher lands on the co-teacher field', async ({ page }) => {
  await mockSampleSchool(page, { persona: 'admin' })
  await page.goto(`/academics/classrooms/${classByKey('8B').id}?tab=people`)
  await page.getByRole('button', { name: 'Add a co-teacher' }).click()

  await expect(page).toHaveURL(/\/edit#coTeachers/)
  await expect(page.getByRole('button', { name: 'Add co-teacher' })).toBeFocused()
})

test('Open class is on the card, also on a class that has a next step', async ({ page }) => {
  const section = classByKey(NO_HOMEROOM_TEACHER).id
  await mockSampleSchool(page, { persona: 'admin' })
  await page.goto(`/academics/classrooms?sel=${section}`)

  const card = page.getByRole('complementary', { name: 'Quick look' })
  await expect(card.getByRole('button', { name: 'Choose a homeroom teacher' })).toBeVisible()
  await card.getByRole('button', { name: 'Open class' }).click()
  await expect(page).toHaveURL(new RegExp(`/academics/classrooms/${section}`))
})

test('@phone To fix gives a class its homeroom teacher, and Back from the class returns to the list', async ({ page }) => {
  const { id: section } = classByKey(NO_HOMEROOM_TEACHER)
  await mockSampleSchool(page, { persona: 'admin' })
  const sent: unknown[] = []
  await page.route(`**/api/academics/sections/${section}?**`, async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    sent.push(route.request().postDataJSON())
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ sectionId: section }) })
  })

  await page.goto('/academics/classrooms?today=tofix')
  const row = page.locator(`[data-row-id="${section}"]`).getByRole('button')
  await row.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Open class' }).click()
  await expect(page).toHaveURL(new RegExp(`/academics/classrooms/${section}`))
  await page.goBack()
  await expect(page).toHaveURL(/today=tofix/)

  await row.click()
  await page.screenshot({ path: test.info().outputPath('look.png') })
  await page.getByRole('dialog').getByRole('button', { name: 'Choose a homeroom teacher' }).click()
  const question = page.getByRole('alertdialog')
  await question.getByRole('combobox').selectOption({ label: 'Claire Greene' })
  await question.getByRole('button', { name: 'Save' }).click()

  await expect(page.getByText(/is now the homeroom teacher of/)).toBeVisible()
  expect(sent).toEqual([expect.objectContaining({ primaryTeacherId: expect.any(String) })])
})
