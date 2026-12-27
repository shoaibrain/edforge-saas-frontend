// spec: G-4 (frontend build plan, Sprint 0): the US sample school in the harness.
// fixture: e2e/fixtures/sample-school.ts (generated from the approved design's data file)
//
// The real app opens on Alder Ridge School: the staff directory lists its people, Students lists
// its children with Ethan Carter in Grade 8 B, and no Nepal value (rupees, Bikram Sambat dates,
// Nepali digits) reaches the page. The figures come from the app's own reads of the fixture.

import { currentUserProfileSchema } from '@aibrains/shared-types'
import { test, expect, type E2ERole } from '../fixtures/test'
import { mockSampleSchool } from '../fixtures/sample-school'
import { SAMPLE } from '../../test-utils/fixtures/sample-school'
import en from '../../packages/i18n/src/locales/en/settings.json' with { type: 'json' }
import enNav from '../../packages/i18n/src/locales/en/nav.json' with { type: 'json' }

const NEPAL = /रु|Rs\.?\s?\d|NPR|Poush|Magh|[०-९]|२०८/

test.describe('as the organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  test.beforeEach(async ({ page }) => {
    await mockSampleSchool(page, { persona: 'admin' })
  })

  test('the staff directory lists the sample school\u2019s staff', async ({ page }) => {
    await page.goto('/people/staff')
    const main = page.locator('main').first()
    await expect(main.getByText('Claire Greene').first()).toBeVisible({ timeout: 30_000 })
    await expect(main.getByText('Margaret Whitfield').first()).toBeVisible()
    await expect(main).not.toContainText(NEPAL)
  })

  test('Students lists the sample school\u2019s children', async ({ page }) => {
    await page.goto('/academics/students')
    const main = page.locator('main').first()
    const ethan = SAMPLE.students.find((s) => s.studentNumber === 'ID 2024-0412')!
    const search = main.getByRole('searchbox').first()
    await expect(search).toBeVisible({ timeout: 30_000 })
    await search.fill(ethan.lastName)
    await expect(main.getByText(`${ethan.firstName} ${ethan.lastName}`).first()).toBeVisible({ timeout: 30_000 })
    await expect(main).not.toContainText(NEPAL)
  })

  test('the signed-in person and the school are the sample school\u2019s', async ({ page }) => {
    await page.goto('/home')
    await expect(page.getByText(SAMPLE.school.name).first()).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('body')).not.toContainText(/Scoggins|Janata|Kathmandu/)
  })

  test('the school\u2019s own switches reach the page, not the shell mock\u2019s settings', async ({ page }) => {
    await page.goto('/home')
    const settings = await page.evaluate(async () => (await fetch('/api/tenants/my/settings?include=switches')).json())
    expect(settings.featureSwitches).toMatchObject({ acadStudentLeave: true })
    expect(settings.regional.defaultCurrency).toBe('USD')
  })
})

/**
 * The role line under the name at the foot of the sidebar (roleLineOf): the admin's global role,
 * else the school role. The design titles a nurse "School nurse".
 */
const roleLine = (role: string) => {
  if (role === 'TenantAdmin') return en.usersAccess.globalRole.TenantAdmin
  if (role === 'Nurse') return enNav.userMenu.schoolNurse
  return en.usersAccess.schoolRole[role as keyof typeof en.usersAccess.schoolRole]
}

for (const p of SAMPLE.personas) {
  // A bus crew and a residence head are named by what the school answers as theirs, not by the Staff role.
  const line = p.id === 'driver' || p.id === 'helper' || p.id === 'warden' ? enNav.userMenu.assigned[p.id] : roleLine(p.sessionRole)
  test.describe(`as ${p.id} (${p.job})`, () => {
    test.use({ role: p.sessionRole as E2ERole })

    test(`/home opens as ${p.firstName} ${p.lastName}, ${line}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await mockSampleSchool(page, { persona: p.id })
      const me = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/users/me' && r.request().method() === 'GET')
      await page.goto('/home')
      const profile = currentUserProfileSchema.strict().parse(await (await me).json())
      expect(profile.userId).toBe(p.userId)
      // Staff and a parent's family are at the design's three schools; a student is at one.
      const student = p.sessionRole === 'Student'
      expect(profile.assignments.map((a) => a.role)).toEqual(p.sessionRole === 'TenantAdmin' ? [] : Array.from({ length: student ? 1 : 3 }, () => p.sessionRole))

      await expect(page).toHaveURL(/\/home$/)
      const you = page.locator('.acct-tx').first()
      await expect(you.locator('b')).toHaveText(`${p.firstName} ${p.lastName}`, { timeout: 30_000 })
      await expect(you.locator('small')).toHaveText(line)
      await expect(page.getByText(SAMPLE.school.name).first()).toBeVisible()
      // The sidebar head is the school switcher for everyone at more than one school (SC-2).
      const switcher = page.getByRole('button', { name: `${SAMPLE.school.name}, switch school` })
      if (student) await expect(switcher).toHaveCount(0)
      else await expect(switcher).toBeVisible()
      await expect(page.locator('body')).not.toContainText(/Scoggins|Janata|Kathmandu/)
    })
  })
}

test.describe('as a visitor', () => {
  test('is signed out: /home goes to sign-in and no session is read', async ({ page }) => {
    const reads: string[] = []
    page.on('request', (r) => {
      if (/\/api\/users\/me(\/|$)/.test(new URL(r.url()).pathname)) reads.push(r.url())
    })
    await mockSampleSchool(page, { persona: 'visitor' })
    await page.goto('/home')
    await expect(page).toHaveURL(/\/login/, { timeout: 30_000 })
    expect(reads).toEqual([])
  })
})
