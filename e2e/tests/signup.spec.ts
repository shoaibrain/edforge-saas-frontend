/**
 * Public sign-up (design onboarding/start). Signed out, against the mocked
 * sign-up API: no account, tenant or school is ever created.
 */
import { test, expect, type Page } from '@playwright/test'

interface Sent {
  path: string
  body: Record<string, unknown>
}

async function mockSignup(page: Page, answers: Record<string, { status: number; body: unknown }>) {
  const sent: Sent[] = []
  await page.route('**/api/public/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/api\/public/, '')
    sent.push({ path, body: route.request().postDataJSON() as Record<string, unknown> })
    const answer = answers[path] ?? { status: 404, body: { error: 'NOT_FOUND' } }
    await route.fulfill({ status: answer.status, json: answer.body })
  })
  return sent
}

const ACCEPTED = { status: 202, body: { accepted: true } }

async function fill(page: Page) {
  await page.getByLabel('School name').fill('Alder Ridge School')
  await page.getByLabel('Your email').fill('rachel.bennett@alderridge.example')
}

test.describe('sign-up', () => {
  test('asks for a name and an email, and sends nothing else about the person @smoke', async ({ page }) => {
    const sent = await mockSignup(page, { '/signup': ACCEPTED })
    await page.goto('/signup')
    const send = page.getByRole('button', { name: 'Send me the link' })
    await expect(send).toHaveAttribute('aria-disabled', 'true')
    await fill(page)
    await expect(page.getByRole('group', { name: 'Your school’s page and the files that fill it' })).toContainText('Alder Ridge School')
    await send.click()
    await expect(page.getByRole('heading', { name: 'Open the link in your email' })).toBeVisible()
    await expect(page.getByText('The subject is “Confirm Alder Ridge School”')).toBeVisible()
    expect(sent).toEqual([
      {
        path: '/signup',
        body: { schoolName: 'Alder Ridge School', email: 'rachel.bennett@alderridge.example', captchaToken: '', acceptTerms: true, termsVersion: '2026-12-v1' },
      },
    ])
  })

  for (const [name, status, body, said] of [
    ['too many tries', 429, { error: 'RATE_LIMITED' }, 'Too many tries from this connection'],
    ['no places left', 503, { error: 'AT_CAPACITY' }, 'Your place is saved'],
    ['a fault', 500, { error: 'INTERNAL' }, 'That didn’t go through'],
  ] as const) {
    test(`says what happened: ${name}`, async ({ page }) => {
      await mockSignup(page, { '/signup': { status, body } })
      await page.goto('/signup')
      await fill(page)
      await page.getByRole('button', { name: 'Send me the link' }).click()
      await expect(page.getByRole('alert')).toContainText(said)
      await expect(page.getByLabel('School name')).toHaveValue('Alder Ridge School')
    })
  }

  test('sends the link again, or to another address', async ({ page }) => {
    const sent = await mockSignup(page, { '/signup': ACCEPTED, '/signup/resend': ACCEPTED })
    await page.goto('/signup')
    await fill(page)
    await page.getByRole('button', { name: 'Send me the link' }).click()
    await page.getByRole('button', { name: 'Send again' }).click()
    await expect(page.getByRole('button', { name: /Send again in/ })).toHaveAttribute('aria-disabled', 'true')
    await page.getByRole('link', { name: 'change the email' }).click()
    await page.getByLabel('Your email').fill('office@alderridge.example')
    await page.getByRole('button', { name: 'Send the link' }).click()
    await expect(page.getByText('office@alderridge.example')).toBeVisible()
    expect(sent.map((s) => s.path)).toEqual(['/signup', '/signup/resend', '/signup'])
  })
})

test.describe('the link in the email', () => {
  test('sends a new link from a run-out one, to the address this tab knows', async ({ page }) => {
    const sent = await mockSignup(page, { '/signup': ACCEPTED, '/signup/verify': { status: 410, body: { error: 'EXPIRED' } } })
    await page.goto('/signup')
    await fill(page)
    await page.getByRole('button', { name: 'Send me the link' }).click()
    await expect(page.getByRole('heading', { name: 'Open the link in your email' })).toBeVisible()
    await page.goto('/signup?id=abc&token=def')
    await page.getByRole('button', { name: 'Send a new link' }).click()
    await expect(page.getByRole('heading', { name: 'Open the link in your email' })).toBeVisible()
    expect(sent.at(-1)?.path).toBe('/signup')
  })

  for (const [name, answer, heading] of [
    ['a school being made', { status: 200, body: { status: 'approved' } }, 'Making a place for your school'],
    ['a school that is ready', { status: 200, body: { status: 'provisioned' } }, 'Your school is ready'],
    ['a place that waits', { status: 200, body: { status: 'pending_approval' } }, 'Your place is saved'],
    ['a link that ran out', { status: 410, body: { error: 'EXPIRED' } }, 'This link has run out'],
    ['a link that is wrong', { status: 400, body: { error: 'INVALID_TOKEN' } }, 'This link doesn’t work'],
    ['a school already here', { status: 409, body: { error: 'SCHOOL_TAKEN' } }, 'This school is already on EdForge'],
  ] as const) {
    test(`opens on ${name}`, async ({ page }) => {
      const sent = await mockSignup(page, { '/signup/verify': answer })
      await page.goto('/signup?id=abc&token=def')
      await expect(page.getByRole('heading', { name: heading })).toBeVisible()
      expect(sent[0]).toEqual({ path: '/signup/verify', body: { signupId: 'abc', token: 'def' } })
    })
  }
})
