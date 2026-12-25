/**
 * Today's "Students to follow up" (#1628 R4B-3): the list of absent and late
 * students with the guardian to call is read only when asked for, so Today's
 * own reads stay within budget; then each student is named once with a
 * call link.
 */
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'

// Admin and principal get the approved Today on uat, which draws no follow-up list. The vice principal still
// gets the earlier page, which does.
test.use({ role: 'VicePrincipal' })

for (const [label, viewport] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
  test(`a leader opens the students to follow up on request (${label})`, async ({ page }) => {
    await freezeSchoolDay(page)
    await mockSchoolAtScale(page, 'VicePrincipal', { today: SCHOOL_DAY })
    await page.setViewportSize(viewport)
    const asked: string[] = []
    page.on('request', (r) => {
      const url = new URL(r.url())
      if (url.pathname.endsWith('/api/academics/attendance')) asked.push(url.search)
    })
    await page.goto('/home')
    const region = page.getByRole('region', { name: 'Students to follow up' })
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
