// The approvals panel on a leader's Today (shell/today/approvals), on Alder
// Ridge School: decided where it is read, with Undo, and a note to decline.

import { test, expect } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'

test.describe('Today: the approvals panel', () => {
  test('a principal opens it from Today, approves with Undo and writes a note to decline @smoke', async ({ page }) => {
    await mockSampleSchool(page, { persona: 'principal' })
    const sent: string[] = []
    page.on('request', (r) => {
      if (r.method() !== 'GET' && /leave/.test(r.url())) sent.push(`${r.method()} ${new URL(r.url()).pathname}`)
    })
    await page.goto('/home#decisions')
    const panel = page.getByRole('dialog')
    await expect(panel.getByRole('heading', { name: /decisions wait for you/ })).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('panel.png') })

    const count = await panel.getByRole('button', { name: /^Approve \d+ day/ }).count()
    await panel.getByRole('button', { name: /^Approve \d+ day/ }).first().click()
    await panel.getByRole('button', { name: 'Undo' }).click()
    await expect(panel.getByRole('button', { name: /^Approve \d+ day/ })).toHaveCount(count)
    expect(sent).toEqual([])

    await panel.getByRole('button', { name: 'Decline' }).first().click()
    await expect(panel.getByRole('button', { name: 'Decline with this note' })).toBeDisabled()
    await panel.getByRole('textbox').fill('No cover those mornings.')
    await page.screenshot({ path: test.info().outputPath('decline.png') })
    await panel.getByRole('button', { name: 'Decline with this note' }).click()
    await expect.poll(() => sent.length, { timeout: 15_000 }).toBe(1)
  })
})
