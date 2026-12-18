/**
 * Staff conversations mock layer (gap 2): the caller's threads, a thread's
 * messages with read marks, sends, starts and read marks captured, a staff
 * search for the picker. Layer it on top of mockShellApi and mockMessages (it
 * adds the switch). The caller is `staff-me`.
 */
import type { Page, Route } from '@playwright/test'
import { schoolTime } from './messages'

export const ME = 'staff-me'
export const GROUP = 'c0000000-0000-4000-8000-000000000001'
export const DIRECT = 'c0000000-0000-4000-8000-000000000002'
const party = (id: string) => ({ kind: 'staff' as const, id })

const members = {
  me: { party: party(ME), label: 'Sita Adhikari' },
  kamala: { party: party('staff-kamala'), label: 'Kamala Shrestha' },
  ramesh: { party: party('staff-ramesh'), label: 'Ramesh KC' },
  prakash: { party: party('staff-prakash'), label: 'Prakash Rai' },
}

function json(body: unknown, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

export interface Msg {
  seq: number
  sender: { kind: 'staff'; id: string }
  text: string
  sentAt: string
  replyToSeq?: number
}

export function groupMessages(): Msg[] {
  return [
    { seq: 1, sender: party('staff-kamala'), text: 'Second terminal marks for Grade 10 are due Thursday.', sentAt: schoolTime(0, 9, 40) },
    { seq: 2, sender: party('staff-ramesh'), text: 'Science practical marks will be in by Tuesday.', sentAt: schoolTime(0, 9, 52) },
    { seq: 3, sender: party(ME), text: 'Maths is done for 10 B.', sentAt: schoolTime(0, 10, 6), replyToSeq: 1 },
    { seq: 4, sender: party('staff-kamala'), text: 'Booked. The office has it on the room list.', sentAt: schoolTime(0, 10, 42) },
  ]
}

export interface ConversationsMock {
  /** The group's unread count for the caller. */
  unread?: number
  /** Answer the list with this status (404 = switched off). */
  listStatus?: number
  /** Fail the first send. */
  failFirstSend?: boolean
  /** Make the staff search fail. */
  staffFails?: boolean
}

export interface ConversationsCapture {
  sends: Array<{ conversationId: string; text: string; clientMessageId: string; replyToSeq?: number }>
  reads: Array<{ conversationId: string; seq: number }>
  starts: Array<Record<string, unknown>>
}

export async function mockConversations(page: Page, opts: ConversationsMock = {}): Promise<ConversationsCapture> {
  const captured: ConversationsCapture = { sends: [], reads: [], starts: [] }
  const msgs = groupMessages()
  let failNext = !!opts.failFirstSend
  let myRead = 3
  const summary = (
    id: string,
    title: string | undefined,
    kind: 'group' | 'direct',
    who: Array<{ party: { kind: 'staff'; id: string }; label: string }>,
    unread: number,
  ) => ({
    conversationId: id,
    schoolId: 'school-e2e',
    kind,
    ...(title ? { title } : {}),
    members: who,
    lastSeq: kind === 'group' ? msgs[msgs.length - 1].seq : 1,
    lastMessageAt: schoolTime(0, 10, 42),
    lastMessagePreview: kind === 'group' ? 'Kamala: Booked. The office has it on the room list.' : 'Yes, I can take your period 4 on Sunday.',
    unread,
    createdAt: schoolTime(3, 8, 0),
  })

  await page.route('**/api/tenants/my/settings**', async (route: Route) => {
    if (!route.request().url().includes('include=switches')) return route.fallback()
    await route.fulfill(json({ featureSwitches: { acadConversations: true, acadSystemMessages: true, acadMessagePrefs: true } }))
  })
  await page.route(/\/api\/users\/[^/?]+(\?.*)?$/, async (route: Route) => {
    if (new URL(route.request().url()).pathname.endsWith('/users/me')) return route.fallback()
    await route.fulfill(json({ userId: 'user-me', staffId: ME, firstName: 'Sita', lastName: 'Adhikari' }))
  })
  await page.route('**/api/messages/conversations**', async (route: Route) => {
    if (route.request().method() === 'POST') {
      captured.starts.push(route.request().postDataJSON())
      const body = route.request().postDataJSON() as { kind: 'direct' | 'group'; title?: string; parties: Array<{ id: string }>; text: string }
      const id = 'c0000000-0000-4000-8000-0000000000ff'
      return route.fulfill(
        json({
          conversation: summary(id, body.title, body.kind, [members.me, ...body.parties.map((p) => ({ party: party(p.id), label: p.id }))], 0),
          message: { seq: 1, sender: party(ME), text: body.text, sentAt: schoolTime(0, 11, 0) },
        }),
      )
    }
    if (opts.listStatus) return route.fulfill(json({ code: 'CONVERSATIONS_DISABLED', message: 'off' }, opts.listStatus))
    await route.fulfill(
      json({
        items: [
          summary(GROUP, 'Grade 10 teachers', 'group', [members.me, members.kamala, members.ramesh, members.prakash], opts.unread ?? 1),
          summary(DIRECT, undefined, 'direct', [members.me, members.prakash], 0),
        ],
      }),
    )
  })
  await page.route(`**/api/messages/conversations/${GROUP}/messages**`, async (route: Route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { text: string; clientMessageId: string; replyToSeq?: number }
      captured.sends.push({ conversationId: GROUP, ...body })
      if (failNext) {
        failNext = false
        return route.fulfill(json({ message: 'down' }, 503))
      }
      const message: Msg = { seq: msgs.length + 1, sender: party(ME), text: body.text, sentAt: schoolTime(0, 11, 5), replyToSeq: body.replyToSeq }
      msgs.push(message)
      return route.fulfill(json(message))
    }
    await route.fulfill(
      json({
        items: [...msgs].reverse(),
        reads: [
          { party: party(ME), lastReadSeq: myRead },
          { party: party('staff-kamala'), lastReadSeq: 2 },
          { party: party('staff-ramesh'), lastReadSeq: msgs.length },
          { party: party('staff-prakash'), lastReadSeq: 1 },
        ],
      }),
    )
  })
  await page.route(`**/api/messages/conversations/${GROUP}/read`, async (route: Route) => {
    const body = route.request().postDataJSON() as { seq: number }
    captured.reads.push({ conversationId: GROUP, seq: body.seq })
    myRead = body.seq
    await route.fulfill(json({ ok: true }))
  })
  await page.route(`**/api/messages/conversations/${DIRECT}/messages**`, (route: Route) =>
    route.fulfill(
      json({ items: [{ seq: 1, sender: party('staff-prakash'), text: 'Yes, I can take your period 4 on Sunday.', sentAt: schoolTime(0, 10, 20) }], reads: [] }),
    ),
  )
  await page.route('**/api/staff?**', async (route: Route) => {
    if (opts.staffFails) return route.fulfill(json({ message: 'no' }, 403))
    await route.fulfill(
      json({
        items: [
          { staffId: 'staff-kamala', firstName: 'Kamala', lastName: 'Shrestha', positionTitle: 'Mathematics' },
          { staffId: 'staff-ramesh', firstName: 'Ramesh', lastName: 'KC', positionTitle: 'Science' },
          { staffId: ME, firstName: 'Sita', lastName: 'Adhikari' },
        ],
      }),
    )
  })
  return captured
}
