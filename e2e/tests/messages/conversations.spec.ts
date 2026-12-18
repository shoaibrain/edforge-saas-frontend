// spec: gap 2 "Staff conversations" (design-review screens/pending/conversations)
//
// A staff thread you answer without leaving the list: unread, read-by faces,
// a quoted reply, a send that shows at once and a failed one that retries
// under the same clientMessageId. A new conversation picks colleagues.

import { test, expect } from '../../fixtures/test'
import { GROUP, mockConversations } from '../../fixtures/conversations'

const SHOTS = process.env.MESSAGES_SHOTS

test.describe('Staff conversations — teacher', () => {
  test.use({ role: 'Teacher' })

  test('the list shows unread; opening a thread reads it and marks it read @smoke', async ({ page }) => {
    const captured = await mockConversations(page)
    await page.goto('/messages/conversations')
    await expect(page.getByRole('heading', { name: 'Messages', level: 1 })).toBeVisible()
    await expect(page.getByRole('button', { name: /Grade 10 teachers/ })).toContainText('1 unread')
    await page.getByRole('button', { name: /Grade 10 teachers/ }).click()
    await expect(page).toHaveURL(new RegExp(`/messages/conversations/${GROUP}$`))
    await expect(page.getByRole('article', { name: /Kamala Shrestha/ }).last()).toContainText('Booked. The office has it on the room list.')
    await expect.poll(() => captured.reads).toEqual([{ conversationId: GROUP, seq: 4 }])
    await expect(page.getByRole('button', { name: /Grade 10 teachers/ })).not.toContainText('unread')
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/conversations-${test.info().project.name}.png` })
  })

  test('a quoted reply shows what it answers, and read marks sit under the message', async ({ page }) => {
    await mockConversations(page)
    await page.goto(`/messages/conversations/${GROUP}`)
    await expect(page.getByText('Second terminal marks for Grade 10 are due Thursday.').first()).toBeVisible()
    await expect(page.getByText('Maths is done for 10 B.')).toBeVisible()
    await expect(page.getByText('Read up to here').first()).toBeVisible()
  })

  test('a send shows and carries a clientMessageId and the quoted message', async ({ page }) => {
    const captured = await mockConversations(page)
    await page.goto(`/messages/conversations/${GROUP}`)
    await page.getByRole('button', { name: 'Reply' }).first().click()
    await page.getByRole('textbox', { name: /Message Grade 10 teachers/ }).fill('Thanks, noted.')
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByText('Thanks, noted.')).toBeVisible()
    expect(captured.sends).toHaveLength(1)
    expect(captured.sends[0]).toMatchObject({ text: 'Thanks, noted.', replyToSeq: 1 })
    expect(captured.sends[0].clientMessageId).toMatch(/^[0-9a-f-]{36}$/)
  })

  test('a failed send stays with Retry, and the retry reuses the same id', async ({ page }) => {
    const captured = await mockConversations(page, { failFirstSend: true })
    await page.goto(`/messages/conversations/${GROUP}`)
    await page.getByRole('textbox', { name: /Message Grade 10 teachers/ }).fill('Room list sent.')
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByText("Didn't send")).toBeVisible()
    await page.getByRole('button', { name: 'Retry' }).click()
    await expect.poll(() => captured.sends.length).toBe(2)
    expect(captured.sends[1].clientMessageId).toBe(captured.sends[0].clientMessageId)
    await expect(page.getByText("Didn't send")).toHaveCount(0)
  })

  test('a new conversation picks colleagues, names a group and starts it', async ({ page }) => {
    const captured = await mockConversations(page)
    await page.goto('/messages/conversations/new')
    await page.getByRole('checkbox', { name: /Kamala Shrestha/ }).click()
    await page.getByRole('checkbox', { name: /Ramesh KC/ }).click()
    await expect(page.getByRole('checkbox', { name: /Sita Adhikari/ })).toHaveCount(0)
    await page.getByLabel('Group name').fill('Exam committee')
    await page.getByLabel('Message').fill('Hall B seating is up.')
    await page.getByRole('button', { name: 'Start' }).click()
    await expect.poll(() => captured.starts.length).toBe(1)
    expect(captured.starts[0]).toMatchObject({ kind: 'group', title: 'Exam committee', text: 'Hall B seating is up.' })
    expect((captured.starts[0].parties as unknown[]).length).toBe(2)
  })

  test('with the switch off the page is calm', async ({ page }) => {
    await mockConversations(page, { listStatus: 404 })
    await page.goto('/messages/conversations')
    await expect(page.getByText("Staff messages aren't on for this school")).toBeVisible()
  })
})
