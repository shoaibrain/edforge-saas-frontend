/**
 * Today's "Students to follow up" (#1628 R4B-3): the list of absent and late
 * students with the guardian to call is read only when asked for, so Today's
 * own reads stay within budget; then each student is named once with a
 * call link.
 *
 * The vice principal reads it on the page production serves. Builds with the
 * pages on trial (the mocked build, Vercel's uat) serve them the approved
 * Today, which names the first students with no word from home as the page
 * opens, and never asks for a guardian's number.
 */
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'
import { NOTE } from '../../../scripts/capture-flags.mjs'

test.use({ role: 'VicePrincipal' })

for (const [label, viewport] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
  test(`a leader opens the students to follow up on request (${label})`, async ({ page }) => {
    await freezeSchoolDay(page)
    await mockSchoolAtScale(page, 'VicePrincipal', { today: SCHOOL_DAY })
    // The scale school's day counts more absent than its list names: here the two agree, as one server's reads do.
    await page.route('**/api/academics/attendance/overview**', (route) => route.fulfill({
      json: {
        totalRecorded: 40,
        todaySummary: { totalRecorded: 40, present: 38, absent: 2, excused: 0, late: 1 },
        sectionCompletion: { totalSections: 1, sectionsWithAttendance: 1, sections: [] },
      },
    }))
    await page.setViewportSize(viewport)
    const asked: string[] = []
    const records: string[] = []
    page.on('request', (r) => {
      const url = new URL(r.url())
      if (url.pathname.endsWith('/api/academics/attendance')) asked.push(url.search)
      // The student record carries contacts and medical information: Today never reads one.
      if (/\/api\/academics\/students\/[^/]+(\/profile|\/family)?$/.test(url.pathname)) records.push(url.pathname)
    })
    await page.goto('/home')
    const region = page.getByRole('region', { name: 'Students to follow up' })
    // The mocked build leaves this note in its output, and is the build with the pages on trial (bundler/uat-build.ts).
    const note = await page.request.get(`/${NOTE}`)
    if (note.headers()['content-type']?.includes('json')) {
      await expect(page.locator('[data-unit="shell-today-today"]')).toBeVisible()
      await expect(region).toBeVisible()
      await page.waitForLoadState('networkidle')
      expect(asked).toHaveLength(1)
      expect(records).toEqual([])
      expect(new URLSearchParams(asked[0]).get('status')).toBe('absent,excused,late,tardy')
      expect(new URLSearchParams(asked[0]).has('include')).toBe(false)
      await expect(region.getByText('2 are absent, 2 with no word from home.')).toBeVisible()
      await expect(region.getByText('No word from home', { exact: true })).toHaveCount(2)
      await expect(region.getByRole('link', { name: /1 came in late/ })).toBeVisible()
      await expect(region.getByRole('link', { name: /^Call / })).toHaveCount(0)
      return
    }
    await expect(region).toBeVisible()
    expect(asked).toEqual([])
    await region.getByRole('button', { name: 'Show who' }).click()
    const rows = region.getByRole('listitem')
    await expect(rows).toHaveCount(3)
    expect(asked).toHaveLength(1)
    expect(new URLSearchParams(asked[0]).get('status')).toBe('absent,late')
    expect(new URLSearchParams(asked[0]).get('include')).toBe('guardianContact')
    await expect(rows.first().getByRole('link', { name: /^Call Guardian of / })).toHaveAttribute('href', /^tel:\+97798000000\d$/)
    await expect(region.getByText('No guardian on file')).toBeVisible()
  })
}
