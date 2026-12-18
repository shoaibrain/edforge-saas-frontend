import { test, expect, api, open, watchErrors, personaSchoolId, type Persona } from './live'

type SidebarCase = { persona: Persona; entries: string[] }

const SIDEBARS: SidebarCase[] = [
  { persona: 'admin', entries: ['Today', 'Academics', 'People', 'Finance', 'Calendar', 'Settings'] },
  { persona: 'principal', entries: ['Today', 'Academics', 'People', 'Calendar', 'Settings'] },
  { persona: 'teacher', entries: ['Today', 'Classrooms', 'Students', 'Calendar', 'Settings'] },
  {
    persona: 'accountant',
    entries: ['Today', 'Payments', 'Student accounts', 'Invoices', 'Payment plans', 'Fee structures', 'Settings'],
  },
  {
    persona: 'parent',
    entries: ['Home', 'Overview', 'Grades', 'Attendance', 'Schedule', 'Fee Payments', 'Settings'],
  },
  { persona: 'student', entries: ['Home', 'My Grades', 'My Attendance', 'My Schedule', 'Settings'] },
]

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

test.describe('@wave-r1 roles landing - sidebar per persona', () => {
  for (const { persona, entries } of SIDEBARS) {
    test.describe(`${persona} sidebar`, () => {
      test.use({ persona })

      test(`home landing - ${persona} - shows own sidebar entries and no page errors`, async ({ page }) => {
        const errors = watchErrors(page)
        await open(page, '/home')
        await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 })

        const nav = page.getByRole('navigation').first()
        await expect(nav).toBeVisible({ timeout: 20_000 })

        for (const entry of entries) {
          const link = nav.getByRole('link', { name: new RegExp(`^${escapeRe(entry)}(,|$)`) }).first()
          await expect(link, `${persona} sidebar has "${entry}"`).toBeVisible({ timeout: 20_000 })
        }

        expect(errors, `page errors on ${persona} /home`).toEqual([])
      })
    })
  }
})

test.describe('@wave-r1 roles landing - break-it refusals', () => {
  test.describe('teacher', () => {
    test.use({ persona: 'teacher' })

    test('finance route - teacher - sees Access Denied (or is sent away) and API refuses', async ({ page, request }) => {
      const errors = watchErrors(page)
      await open(page, '/finance')
      await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 })
      const denied = page.getByText('Access Denied', { exact: true })
      if (/\/finance(\/|$|\?)/.test(page.url())) await expect(denied).toBeVisible({ timeout: 20_000 })
      expect(errors).toEqual([])

      const schoolId = await personaSchoolId(request, 'teacher')
      const res = await api(request, 'teacher', 'GET', `/finance/schools/${schoolId}/student-accounts?limit=1`)
      expect(res.status).toBe(403)
    })
  })

  test.describe('parent', () => {
    test.use({ persona: 'parent' })

    test('finance and school settings - parent - no fee structures heading and API refuses', async ({ page, request }) => {
      const errors = watchErrors(page)

      await open(page, '/finance')
      await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 })
      await expect(page.getByRole('heading', { name: /Fee structures/i })).toHaveCount(0)

      await open(page, '/settings/school')
      await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 })
      await expect(page.getByRole('heading', { name: /Fee structures/i })).toHaveCount(0)

      expect(errors).toEqual([])

      const schoolId = await personaSchoolId(request, 'parent')
      const res = await api(request, 'parent', 'GET', `/finance/schools/${schoolId}/student-accounts?limit=1`)
      expect(res.status).toBe(403)
    })
  })

  test.describe('student', () => {
    test.use({ persona: 'student' })

    test('finance and school settings - student - no fee structures heading', async ({ page }) => {
      const errors = watchErrors(page)

      await open(page, '/finance')
      await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 })
      await expect(page.getByRole('heading', { name: /Fee structures/i })).toHaveCount(0)

      await open(page, '/settings/school')
      await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 })
      await expect(page.getByRole('heading', { name: /Fee structures/i })).toHaveCount(0)

      expect(errors).toEqual([])
    })
  })

  test.describe('accountant', () => {
    test.use({ persona: 'accountant' })

    test('exam creation - accountant - no create exam heading and student accounts API allowed', async ({
      page,
      request,
    }) => {
      const errors = watchErrors(page)

      await open(page, '/academics/exams/new')
      await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 })
      await expect(page.getByRole('heading', { name: /Create exam/i })).toHaveCount(0)

      expect(errors).toEqual([])

      const schoolId = await personaSchoolId(request, 'accountant')
      const res = await api(request, 'accountant', 'GET', `/finance/schools/${schoolId}/student-accounts?limit=1`)
      expect(res.status).toBe(200)
    })
  })
})
