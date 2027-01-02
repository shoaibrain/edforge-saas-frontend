// design: people-staff-staff-profile (design 2.0.2), on the US sample school (e2e/fixtures/sample-school.ts)
// Remote route: requires served remotes (see overview.spec.ts header).
//
// People › Staff profile: one home for one person, shaped by who is looking, on a desktop, an iPad
// and a phone. Claire Greene as the organization admin, as herself and as a colleague; Robert Turner
// on his own page; one level down through ?state=; offline once the page has opened.

import type { Page } from '@playwright/test'
import { test, expect, type E2ERole } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'
import { expectNoHorizontalOverflow } from '../../fixtures/hig'
import { staffNamed } from '../../../test-utils/fixtures/sample-school'
import { STAFF_LEAVE, STAFF_LEAVE_HISTORY } from '../../../test-utils/fixtures/sample-school/day'

const DEVICES = {
  desktop: { width: 1440, height: 900, touch: false },
  ipad: { width: 1180, height: 820, touch: true },
  phone: { width: 390, height: 844, touch: true },
} as const
type Device = keyof typeof DEVICES

const CLAIRE = staffNamed('Claire Greene').id
const ROBERT = staffNamed('Robert Turner').id

async function open(page: Page, device: Device, persona: string, path: string, drawnYearOf?: string) {
  const d = DEVICES[device]
  await mockSampleSchool(page, { persona })
  // A person's own leave is the list My leave draws; the profile draws this person's own year.
  if (drawnYearOf) {
    const items = [...STAFF_LEAVE, ...STAFF_LEAVE_HISTORY].filter((l) => l.staffId === drawnYearOf)
    await page.route(`**/api/staff/${drawnYearOf}/leave**`, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ items, hasMore: false }) }))
  }
  await page.setViewportSize({ width: d.width, height: d.height })
  if (d.touch) await (await page.context().newCDPSession(page)).send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 60_000 })
}
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

for (const device of Object.keys(DEVICES) as Device[]) {
  test.describe(`Staff profile on ${device}`, () => {
    test.describe('as the organization admin', () => {
      test.use({ role: 'TenantAdmin' as E2ERole })

      test(`Claire's home, then one level down to Teaches and Contact (${device})`, async ({ page }) => {
        await open(page, device, 'admin', `/people/staff/${CLAIRE}`)
        await expect(page.getByRole('heading', { level: 1, name: 'Claire Greene' })).toBeVisible()
        await expect(page.getByText('Teacher · Upper School')).toBeVisible()
        await expect(page.getByText('In today, 8:35 AM')).toBeVisible()
        await expect(region(page, 'Needs attention')).toContainText('Claire asked for Thursday, Feb 18 off')
        await expect(region(page, 'Needs attention')).toContainText('Her teaching license runs out Mar 23')
        await expect(region(page, 'Work')).toContainText('5 classes')
        await expect(region(page, 'Work')).toContainText('7 days taken · Mar 23 to 25 next')
        await expect(region(page, 'Record')).toContainText('Here since 2019–20 · staff no. AR-0030')
        // The papers sit between the record and the sign-in, so the sign-in is a region of its own.
        await expect(region(page, 'Sign-in')).toContainText('Has a login · claire.greene@alderridge.example')
        await expect(page.getByRole('group', { name: 'Contact Claire Greene' }).filter({ visible: true }).getByRole('link', { name: 'Call' })).toBeVisible()
        if (device === 'desktop') {
          await page.getByRole('button', { name: 'More', exact: true }).click()
          await expect(page.getByRole('menuitem')).toHaveText(['Edit details', 'Record leave', 'Print ID card'])
          await page.keyboard.press('Escape')
        } else {
          // On touch the dock carries More (DK-16); the head draws none.
          await expect(page.locator('main').getByRole('button', { name: 'More', exact: true })).toBeHidden()
        }
        await expectNoHorizontalOverflow(page)

        await page.getByRole('link', { name: /^Teaches/ }).click()
        await expect(page).toHaveURL(/state=teaches/)
        await expect(page.getByRole('heading', { level: 1, name: 'Teaches' })).toBeVisible()
        await expect(page.getByRole('link', { name: /^Grade/ })).toHaveCount(5)
        await expect(page.getByText('Each opens the class in Academics.')).toBeVisible()

        await page.goto(`/people/staff/${CLAIRE}?state=contact`)
        await expect(page.getByRole('heading', { level: 1, name: 'Contact' })).toBeVisible()
        await expect(region(page, 'In an emergency')).toContainText('Christian Anderson')
        await expect(region(page, 'In an emergency')).toContainText('Husband · (970) •••-0130')
        await expectNoHorizontalOverflow(page)
      })

      test(`offline, the one line over the page as it was read (${device})`, async ({ page }) => {
        await open(page, device, 'admin', `/people/staff/${CLAIRE}`)
        await expect(region(page, 'Work')).toContainText('5 classes')
        await page.context().setOffline(true)
        await expect(page.getByText(/^No internet · as of .* · you can’t make changes until you’re back online$/)).toBeVisible()
        await expect(page.getByRole('heading', { level: 1, name: 'Claire Greene' })).toBeVisible()
        await page.context().setOffline(false)
      })
    })

    test.describe('as Claire herself', () => {
      test.use({ role: 'Teacher' as E2ERole })

      test(`her own page: no contact row, her leave waits on the principal (${device})`, async ({ page }) => {
        await open(page, device, 'teacher', `/people/staff/${CLAIRE}`)
        await expect(page.getByRole('group', { name: 'Contact Claire Greene' })).toHaveCount(0)
        if (device === 'desktop') await expect(page.getByRole('button', { name: 'Ask for leave' })).toBeVisible()
        await expect(region(page, 'Needs attention')).toContainText('Your Feb 18 leave is waiting')
        await expect(region(page, 'Needs attention')).toContainText('Personal · Margaret Whitfield decides it')
        await page.getByRole('link', { name: /^Your Feb 18 leave is waiting/ }).click()
        await expect(page.getByRole('heading', { level: 1, name: 'Leave' })).toBeVisible()
        await expect(page.getByText('Margaret Whitfield decides it.')).toBeVisible()
        await expect(region(page, 'Taken this year')).toContainText('Feb 2 to 4')
        await expectNoHorizontalOverflow(page)
      })
    })

    test.describe('as a colleague', () => {
      test.use({ role: 'Accountant' as E2ERole })

      test(`the directory: Teaches and the work email, nothing hidden is named (${device})`, async ({ page }) => {
        await open(page, device, 'accountant', `/people/staff/${CLAIRE}`)
        await expect(region(page, 'Work')).toContainText('5 classes')
        await expect(region(page, 'Contact')).toContainText('claire.greene@alderridge.example')
        await expect(region(page, 'Needs attention')).toHaveCount(0)
        await expect(region(page, 'Record')).toHaveCount(0)
        await expect(page.getByText(/In today/)).toHaveCount(0)
      })
    })

    test.describe('as the driver', () => {
      test.use({ role: 'Staff' as E2ERole })

      test(`Robert's own page: Bus 2 and the license that runs out in 13 days (${device})`, async ({ page }) => {
        await open(page, device, 'driver', `/people/staff/${ROBERT}`, ROBERT)
        await expect(page.getByRole('heading', { level: 1, name: 'Robert Turner' })).toBeVisible()
        await expect(page.getByText('Driver · Bus 2')).toBeVisible()
        await expect(region(page, 'Needs attention')).toContainText('Your driver’s license runs out Feb 23')
        await expect(region(page, 'Needs attention')).toContainText('In 13 days · bring the renewed one to the office')
        await expect(region(page, 'Work')).toContainText('1 day taken · nothing coming up')
        await expectNoHorizontalOverflow(page)
      })
    })
  })
}
