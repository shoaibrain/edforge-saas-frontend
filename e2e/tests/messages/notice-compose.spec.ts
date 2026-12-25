// spec: Write a notice (place send-to-families, view notice, /messages/send?view=notice), the approved
// compose screen at design 2.0.2. Every check runs on the build and, when PROTO_URL points at the design
// prototype (served privately, never in CI), the same reads on the drawn state there. The prototype draws
// states, not steps, so a control is proved by pressing it in the build and finding the state the
// prototype draws for its outcome.

import type { Page } from '@playwright/test'
import { test, expect, type E2ERole } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'
import { SAMPLE, samplePersona, workspaceSettingsDto } from '../../../test-utils/fixtures/sample-school'
import { BUS_2_GROUP, BUS_RIDERS_TAG, sampleTags, savedNotice } from '../../../test-utils/fixtures/sample-school/notices'

const PROTO = process.env.PROTO_URL
type Target = 'build' | 'prototype'
const TARGETS: Target[] = PROTO ? ['build', 'prototype'] : ['build']
const S = SAMPLE.school.id
/** A notice's create and update, and whether the body publishes it. */
const NOTICES = /\/api\/academics\/notices(\/[^/?]+)?(\?|$)/
const publishes = (body: Record<string, unknown> | null) => body?.publish === true || body?.action === 'publish'

const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  ipad: { viewport: { width: 1180, height: 820 }, hasTouch: true },
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
} as const
type Device = keyof typeof DEVICES

const BUS = {
  title: 'Bus 2 leaves 15 minutes early on Friday',
  body: 'Because of the road work at Cedar, Bus 2 leaves school at 3:50\u00a0PM on Friday, Feb 12 instead of 4:05\u00a0PM. Please be at your stop 15 minutes early. Tuesday’s times are as usual.',
}
const STAFF = { title: 'Staff meeting on Friday at 3:00 PM', body: 'In the hall. Winter term exam duties and the proctoring roster.' }
const base = { gradeLevels: [], sectionIds: [], tagIds: [], groupIds: [], when: 'now', day: '', time: '', takeDown: '', ack: true }

/** The draft each drawn state opens with, as the page keeps it on the device. */
const DRAFTS: Record<string, object> = {
  default: { ...base, ...BUS, audience: 'families', narrow: 'group', groupIds: [BUS_2_GROUP], takeDown: '2027-02-16' },
  scheduled: { ...base, ...BUS, audience: 'families', narrow: 'group', groupIds: [BUS_2_GROUP], when: 'later', day: '2027-02-12', time: '07:00', takeDown: '2027-02-16' },
  staff: { ...base, ...STAFF, audience: 'staff', narrow: 'all', takeDown: '2027-02-12' },
  'too-large': { ...base, ...BUS, audience: 'families', narrow: 'tag', tagIds: [BUS_RIDERS_TAG], takeDown: '2027-02-16' },
  error: { ...base, ...BUS, audience: 'families', narrow: 'group', groupIds: [BUS_2_GROUP], takeDown: '2027-02-16' },
  offline: { ...base, ...BUS, audience: 'families', narrow: 'group', groupIds: [BUS_2_GROUP], takeDown: '2027-02-16' },
}

const settings = (switches: Record<string, boolean>) => ({ json: { regional: workspaceSettingsDto().regional, featureSwitches: switches } })

async function openBuild(page: Page, state: string, persona: string) {
  await mockSampleSchool(page, { persona })
  if (state === 'off') await page.route('**/api/tenants/my/settings*', (r) => r.fulfill(settings({ acadNotices: false })))
  if (state === 'loading') await page.route('**/api/tenants/my/settings*', () => new Promise(() => {}))
  if (state === 'too-large') await page.route(`**/api/academics/schools/${S}/tags*`, (r) => r.fulfill({ json: sampleTags(3240) }))
  const draft = DRAFTS[state]
  if (draft) {
    const owner = { userId: samplePersona(persona).userId, tenantId: SAMPLE.tenant.id }
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`ef-notice-draft:${owner.userId}:${S}`, JSON.stringify({ draft, owner })] as const)
  }
  await page.goto('/messages/send?view=notice')
  if (state === 'offline') {
    await expect(page.getByRole('heading', { level: 3, name: 'The notice' })).toBeVisible({ timeout: 30_000 })
    await page.context().setOffline(true)
  }
}

async function open(page: Page, target: Target, device: Device, state: string, persona = 'admin') {
  if (target === 'prototype') await page.goto(`${PROTO}/screens/final/notices/compose.html?device=${device}&theme=light&persona=${persona === 'vice-principal' ? 'vp' : persona}&size=one&state=${state}`)
  else await openBuild(page, state, persona)
}

/** The page's own title: on touch the frame's bar names the page too. */
const pageTitle = (page: Page, name: string) => page.getByRole('heading', { level: 1, name }).last()
/** A commit that can't be pressed now: the build disables it, the prototype marks it. */
async function expectOff(button: ReturnType<Page['getByRole']>) {
  await expect(button).toBeVisible({ timeout: 30_000 })
  expect((await button.isDisabled()) || (await button.getAttribute('aria-disabled')) === 'true').toBe(true)
}
const commit = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
const radio = (page: Page, group: string, name: string) => page.getByRole('radiogroup', { name: group }).getByRole('radio', { name, exact: true })

for (const target of TARGETS) {
  for (const device of Object.keys(DEVICES) as Device[]) {
    test.describe(`write a notice on the ${target}, ${device}`, () => {
      test.use({ role: 'TenantAdmin', ...DEVICES[device] })

      test('default: a saved group’s families, its live count, the circular and the push beside it', async ({ page }) => {
        await open(page, target, device, 'default')
        await expect(pageTitle(page, 'New notice')).toBeVisible({ timeout: 30_000 })
        for (const name of ['The notice', 'Who reads it', 'When']) await expect(page.getByRole('heading', { level: 3, name })).toBeVisible()
        await expect(radio(page, 'Who reads it', 'Families')).toHaveAttribute('aria-checked', 'true')
        await expect(radio(page, 'Which families', 'A saved group')).toHaveAttribute('aria-checked', 'true')
        await expect(page.getByText('Saved group · 38 students today')).toBeVisible()
        await expect(page.getByText('Their families get it, counted again when it goes out. Staff can always read it.')).toBeVisible()
        await expect(page.getByText('38 students', { exact: true })).toBeVisible()
        const paper = page.getByRole('article', { name: 'The notice as readers will see it' })
        await expect(paper.getByRole('heading', { name: BUS.title })).toBeVisible()
        await expect(paper.getByText('For the families of Bus 2 riders · Please acknowledge')).toBeVisible()
        await expect(page.getByLabel('Lock screen notification')).toContainText(BUS.title)
        await expect(page.getByRole('switch', { name: 'Ask readers to acknowledge' })).toHaveAttribute('aria-checked', 'true')
        await expect(commit(page, 'Publish to the families of 38 students')).toBeVisible()
        if (device === 'phone') {
          await expect(page.getByText('get it now, with a push.')).toHaveCount(0)
          await expect(page.getByRole('button', { name: 'Keep as draft' })).toHaveCount(0)
        } else {
          await expect(page.getByText(/Families of 38 students\s*get it now, with a push\./)).toBeVisible()
          await expect(page.getByRole('button', { name: 'Keep as draft' })).toBeVisible()
        }
      })

      test('scheduled: Later names the day and time on the commit', async ({ page }) => {
        await open(page, target, device, 'scheduled')
        await expect(radio(page, 'When', 'Later')).toHaveAttribute('aria-checked', 'true')
        await expect(commit(page, 'Schedule for Friday 7:00 AM')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByLabel('Lock screen notification')).toContainText('Fri 7:00 AM')
        if (device !== 'phone') await expect(page.getByText(/Families of 38 students\s*get\sit\sand\sa\spush\son\sFriday\sat\s7:00\sAM\./)).toBeVisible()
      })

      test('staff: no family filters, staff get it in Messages with no push', async ({ page }) => {
        await open(page, target, device, 'staff')
        await expect(radio(page, 'Who reads it', 'Staff')).toHaveAttribute('aria-checked', 'true')
        await expect(page.getByRole('radiogroup', { name: 'Which families' })).toHaveCount(0)
        await expect(page.getByText('Every member of staff sees it in Messages. Staff notices don’t send a push.')).toBeVisible()
        await expect(page.getByText('Staff find it in Messages. No push is sent.')).toBeVisible()
        await expect(page.getByLabel('Lock screen notification')).toHaveCount(0)
        await expect(commit(page, 'Publish to all staff')).toBeVisible()
      })

      test('too large: a tag past 3,000 students is refused before it goes, with the way out', async ({ page }) => {
        await open(page, target, device, 'too-large')
        await expect(page.getByText('Tag · 3,240 students today')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByRole('alert').filter({ hasText: 'A notice to a tag or a group can reach at most 3,000 students.' })).toBeVisible()
        if (device === 'phone') await expect(page.getByRole('button', { name: /Publish/ })).toHaveCount(0)
        else await expectOff(commit(page, 'Publish to bus riders’ families'))
        await expect(page.getByText('Pick a smaller group, or all families, to publish.')).toBeVisible()
      })

      test('empty: a blank notice to the whole school, the circular waiting in its shape', async ({ page }) => {
        await open(page, target, device, 'empty')
        await expect(page.getByText('Not saved yet')).toBeVisible({ timeout: 30_000 })
        await expect(radio(page, 'Who reads it', 'Whole school')).toHaveAttribute('aria-checked', 'true')
        await expect(page.getByText('Everyone at the school: staff, students and their families.')).toBeVisible()
        await expect(page.getByLabel('Lock screen notification')).toContainText('Your title goes here')
        await expect(page.getByText('Write a title and the notice first.')).toBeVisible()
        if (device === 'phone') await expect(page.getByRole('button', { name: /Publish/ })).toHaveCount(0)
        else await expectOff(commit(page, 'Publish to the whole school'))
      })

      test('offline: Publish is off and says why; the draft stays on the device', async ({ page }) => {
        await open(page, target, device, 'offline')
        await expect(page.getByText('Kept on this device · can’t publish offline')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByText(/No internet, so it can’t publish\.\s*The draft is kept on this device; publish when you’re back online\./)).toBeVisible()
        await expectOff(commit(page, 'Publish to the families of 38 students'))
      })

      test('off: the school does not post notices', async ({ page }) => {
        await open(page, target, device, 'off')
        await expect(page.getByText('Alder Ridge School doesn’t post notices in EdForge.')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByText('An organization admin can turn the notice board on in Settings.')).toBeVisible()
      })

      if (target === 'build') {
        test('error: a failed publish keeps it a draft and offers Try again', async ({ page }) => {
          await open(page, target, device, 'error')
          await page.route(NOTICES, (r) => (publishes(r.request().postDataJSON()) ? r.fulfill({ status: 503, json: { message: 'unavailable' } }) : r.fallback()))
          await commit(page, 'Publish to the families of 38 students').click({ timeout: 30_000 })
          await expect(page.getByText(/Didn’t publish\.\s*EdForge couldn’t be reached\. The notice is still a draft, so no one has it\./)).toBeVisible()
          await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
        })

        test('a slow save never races the next one, and typing is kept', async ({ page }) => {
          await open(page, target, device, 'empty')
          const sent: { method: string; body: Record<string, unknown> }[] = []
          let saved: ReturnType<typeof savedNotice> | undefined
          await page.route(NOTICES, async (r) => {
            const method = r.request().method()
            if (method !== 'POST' && method !== 'PATCH') return r.fallback()
            const body = r.request().postDataJSON() as Record<string, unknown>
            sent.push({ method, body })
            await new Promise((done) => setTimeout(done, 4_000))
            saved = { ...savedNotice(body, SAMPLE.now.iso, saved), version: sent.length }
            return r.fulfill({ status: method === 'POST' ? 201 : 200, json: saved })
          })
          await page.getByRole('textbox', { name: 'Title' }).fill(STAFF.title, { timeout: 30_000 })
          const notice = page.getByRole('textbox', { name: 'Notice' })
          await notice.fill('one two')
          await expect.poll(() => sent.length).toBe(1)
          await notice.fill('one two three four five')
          await expect.poll(() => sent.length, { timeout: 15_000 }).toBe(2)
          expect(sent.map((x) => x.method)).toEqual(['POST', 'PATCH'])
          expect(sent[1]!.body).toMatchObject({ body: 'one two three four five', version: 1 })
          await expect(notice).toHaveValue('one two three four five')
          await expect(page.getByText(/Someone changed this notice/)).toHaveCount(0)
        })

        test('publish sends the notice as written and says so', async ({ page }) => {
          await open(page, target, device, 'default')
          let sent: Record<string, unknown> | undefined
          await page.route(NOTICES, async (r) => {
            const body = r.request().postDataJSON() as Record<string, unknown> | null
            if (r.request().method() !== 'POST' || !publishes(body)) return r.fallback()
            sent = body!
            return r.fulfill({ status: 201, json: savedNotice(sent, SAMPLE.now.iso) })
          })
          await commit(page, 'Publish to the families of 38 students').click({ timeout: 30_000 })
          await expect(page.getByText('Notice published')).toBeVisible()
          expect(sent).toMatchObject({ title: BUS.title, audience: 'families', groupIds: [BUS_2_GROUP], requiresAck: true, publish: true })
          expect(sent).not.toHaveProperty('gradeLevels')
        })

        test('the switch, the chips and a picker change the notice as it is written', async ({ page }) => {
          await open(page, target, device, 'empty')
          await page.getByRole('textbox', { name: 'Title' }).fill(STAFF.title, { timeout: 30_000 })
          await page.getByRole('textbox', { name: 'Notice' }).fill(STAFF.body)
          await expect(page.getByLabel('Lock screen notification')).toContainText(STAFF.title)
          await radio(page, 'Who reads it', 'Families').click()
          await radio(page, 'Which families', 'Grades').click()
          const pick = device === 'phone' ? page.getByRole('dialog') : page.getByRole('menu')
          await pick.getByRole('menuitemcheckbox', { name: /Grade 6/ }).click()
          await pick.getByRole('menuitemcheckbox', { name: /Grade 7/ }).click()
          if (device === 'phone') await pick.getByRole('button', { name: 'Done' }).click()
          else await page.keyboard.press('Escape')
          await expect(page.getByText('Grades 6 and 7').first()).toBeVisible()
          const ack = page.getByRole('switch', { name: 'Ask readers to acknowledge' })
          await ack.click()
          await expect(ack).toHaveAttribute('aria-checked', 'true')
          await expect(page.getByRole('article', { name: 'The notice as readers will see it' })).toContainText('Please acknowledge')
        })
      }
    })
  }

  test.describe(`who may write a notice, on the ${target}`, () => {
    for (const [persona, role] of [['teacher', 'Teacher'], ['accountant', 'Accountant'], ['parent', 'Parent']] as const) {
      test.describe(persona, () => {
        test.use({ role: role as E2ERole, viewport: { width: 1440, height: 900 } })
        test(`${persona} sees access denied`, async ({ page }) => {
          if (target === 'prototype') await page.goto(`${PROTO}/screens/final/notices/compose.html?device=desktop&theme=light&persona=${persona}&size=one&state=default`)
          else await openBuild(page, 'default', persona)
          await expect(page.getByText('Only office staff and the school’s leaders write notices.')).toBeVisible({ timeout: 30_000 })
          await expect(page.getByRole('button', { name: /Publish/ })).toHaveCount(0)
        })
      })
    }
    for (const [persona, role] of [['principal', 'Principal'], ['vice-principal', 'VicePrincipal'], ['staff', 'Staff']] as const) {
      test.describe(persona, () => {
        test.use({ role: role as E2ERole, viewport: { width: 1440, height: 900 } })
        test(`${persona} writes notices`, async ({ page }) => {
          await open(page, target, 'desktop', 'default', persona)
          await expect(commit(page, 'Publish to the families of 38 students')).toBeVisible({ timeout: 30_000 })
        })
      })
    }
  })
}
