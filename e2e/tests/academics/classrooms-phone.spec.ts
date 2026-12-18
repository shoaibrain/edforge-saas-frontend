// Wave M3 (#717 spec §5.3, C10): classrooms on a phone, and a classroom step
// owning the screen. Runs in the phone projects (@phone). Remote route —
// requires served remotes.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi, ACADEMICS_SECTION_ID } from '../../fixtures/academics'
import { expectNoHorizontalOverflow, expectNoTable } from '../../fixtures/hig'

const SECTION = ACADEMICS_SECTION_ID

test.describe('Classrooms on a phone', () => {
  test('the list has rows, no grid and no per-classroom reads @phone', async ({ page }) => {
    await mockAcademicsApi(page)
    const perClassroom: string[] = []
    page.on('request', (r) => {
      if (/\/api\/academics\/sections\/[^/?]+\/students|\/api\/academics\/section-attendance\?/.test(r.url())) perClassroom.push(r.url())
    })
    await page.goto('/academics/classrooms')
    await expect(page.getByRole('heading', { level: 1, name: 'Classes' })).toBeVisible()
    await expect(page.getByRole('main').getByRole('listitem').first()).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    expect(perClassroom).toEqual([])
  })

  test('a classroom is one grouped screen, and a step owns the screen @phone', async ({ page }) => {
    await mockAcademicsApi(page)
    await page.goto(`/academics/classrooms/${SECTION}`)
    await expect(page.getByRole('button', { name: /Take attendance/ })).toBeVisible()
    await expect(page.getByRole('tablist', { name: /classroom/i })).toHaveCount(0)
    await expect(page.locator('img')).toHaveCount(0)
    await page.goto(`/academics/classrooms/${SECTION}?tab=progress&mode=attendance`)
    await expect(page.getByRole('radiogroup').first()).toBeVisible()
    await expect(page.getByRole('tablist', { name: /classroom/i })).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  })
})
