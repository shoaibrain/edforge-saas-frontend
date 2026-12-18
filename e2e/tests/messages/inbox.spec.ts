// spec: gap 1 "Family messages › Inbox" (design-review screens/pending/messages/inbox)
//
// The school's notes as a timeline by day; opening a note marks it read and,
// for a bus note today, draws the route's stops with the child's own marked.
// The place shows only while acadSystemMessages is on; off, the page is calm.

import { test, expect } from '../../fixtures/test'
import { mockMessages, parentNotes, staffNotes } from '../../fixtures/messages'

const SHOTS = process.env.MESSAGES_SHOTS

test.describe('Messages from the school — parent', () => {
  test.use({ role: 'Parent' })

  test('the timeline opens the newest note and marks it read @smoke', async ({ page }) => {
    const captured = await mockMessages(page)
    await page.goto('/messages')
    await expect(page.getByRole('heading', { name: 'Messages', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Today', level: 2 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Yesterday', level: 2 })).toBeVisible()
    // The newest note opens beside the list and is marked read.
    await expect(
      page.getByRole('heading', {
        name: 'Second term exams begin Friday',
        level: 2,
      }),
    ).toBeVisible()
    await expect(page.getByText('Marked read as you opened it')).toBeVisible()
    await expect.poll(() => captured.reads.length).toBe(1)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/inbox-desktop-parent.png` })
  })

  test('a bus note today shows the route with the child’s stop', async ({ page }) => {
    await mockMessages(page)
    await page.goto('/messages')
    await page.getByRole('button', { name: /On the bus/ }).first().click()
    await expect(page.getByText('Gajuri bazaar · Aarav got on here at 7:12 AM')).toBeVisible()
    await expect(page.getByText('Bus 2 this morning')).toBeVisible()
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/inbox-desktop-parent-bus.png` })
  })

  test('the place is in the dock and a note opens in place on a phone @phone', async ({ page }) => {
    test.skip((page.viewportSize()?.height ?? 0) < 500, 'Upright phone')
    await mockMessages(page)
    await page.goto('/messages')
    await page.getByRole('button', { name: /On the bus/ }).first().click()
    await expect(page.getByRole('button', { name: /On the bus/ }).first()).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText('Gajuri bazaar · Aarav got on here at 7:12 AM')).toBeVisible()
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/inbox-phone-parent-open.png` })
  })

  test('switched off: a calm line, and no Messages place', async ({ page }) => {
    await mockMessages(page, { switches: {} })
    await page.goto('/messages')
    await expect(
      page.getByRole('heading', {
        name: 'The school shares its news another way',
      }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Messages', exact: true })).toHaveCount(0)
  })

  test('empty: says what will land here', async ({ page }) => {
    await mockMessages(page, { notes: [] })
    await page.goto('/messages')
    await expect(page.getByRole('heading', { name: 'Nothing from the school yet' })).toBeVisible()
    if (SHOTS)
      await page.screenshot({
        path: `${SHOTS}/inbox-desktop-parent-empty.png`,
      })
  })

  test('the page answers 404 while the school has messages off', async ({ page }) => {
    await mockMessages(page, { inboxStatus: 404 })
    await page.goto('/messages')
    await expect(
      page.getByRole('heading', {
        name: 'The school shares its news another way',
      }),
    ).toBeVisible()
  })

  test.describe('in Nepali', () => {
    test.use({ language: 'ne' })
    test('day heads in Nepali', async ({ page }) => {
      await mockMessages(page, { notes: parentNotes() })
      await page.goto('/messages')
      await expect(page.getByRole('heading', { name: 'आज', level: 2 })).toBeVisible()
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/inbox-desktop-parent-ne.png` })
    })
  })
})

test.describe('From the school — teacher', () => {
  test.use({ role: 'Teacher' })

  test('staff read the school’s notes; a conversation note opens it', async ({ page }) => {
    await mockMessages(page, { notes: staffNotes() })
    await page.goto('/messages')
    await expect(page.getByRole('heading', { name: 'From the school', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: /Kamala Shrestha/ }).click()
    await expect(page.getByRole('link', { name: 'Open the conversation' })).toHaveAttribute('href', /\/messages\/conversations\//)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/inbox-desktop-teacher.png` })
  })
})
