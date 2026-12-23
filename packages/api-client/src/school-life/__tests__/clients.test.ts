import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls: { method: string; url: string; data?: unknown; meta?: unknown }[] = []
vi.mock('../../index', () => {
  const record = (method: string) => async (url: string, data?: unknown, config?: { meta?: unknown }) => {
    calls.push({ method, url, data, meta: config?.meta })
    return {}
  }
  return { apiGet: record('GET'), apiPost: record('POST'), apiPut: record('PUT'), apiPatch: record('PATCH') }
})

import {
  acknowledgeNotice,
  announceAttachment,
  getAttachment,
  getConversationMessages,
  getNoticeReceipts,
  getSupervisedMessages,
  getWhatsappQueue,
  listConversations,
  listNotices,
  listSupervisedConversations,
  markConversationRead,
  markOf,
  markWhatsapp,
  sendConversationMessage,
  startConversation,
  updateNotice,
} from '../index'

const S = '11111111-1111-4111-8111-111111111111'
const C = '33333333-3333-4333-8333-333333333333'
const last = () => calls[calls.length - 1]!

beforeEach(() => {
  calls.length = 0
})

describe('conversations follow the contract and the role a person acts in', () => {
  it('lists and reads as the role given', async () => {
    await listConversations(S, 'Parent', 'next')
    expect(last()).toEqual({ method: 'GET', url: '/messages/conversations', data: { schoolId: S, cursor: 'next' }, meta: { roleContext: 'Parent' } })
    await getConversationMessages(S, 'Student', C, 40)
    expect(last()).toEqual({ method: 'GET', url: `/messages/conversations/${C}/messages`, data: { schoolId: S, limit: 50, before: 40 }, meta: { roleContext: 'Student' } })
  })

  it('writes carry the school and the retry id', async () => {
    await startConversation(S, 'Staff', { kind: 'direct', parties: [{ kind: 'staff', id: C }], text: 'Hi', clientMessageId: C })
    expect(last()).toMatchObject({ method: 'POST', url: '/messages/conversations', data: { schoolId: S, clientMessageId: C }, meta: { roleContext: 'Staff' } })
    await sendConversationMessage(S, 'Parent', C, { text: 'Thanks', clientMessageId: C, replyToSeq: 2 })
    expect(last()).toMatchObject({ url: `/messages/conversations/${C}/messages`, data: { schoolId: S, replyToSeq: 2 }, meta: { roleContext: 'Parent' } })
    await markConversationRead(S, 'Staff', C, 7)
    expect(last()).toMatchObject({ url: `/messages/conversations/${C}/read`, data: { schoolId: S, seq: 7 } })
  })

  it('files are announced, then read back by scan state', async () => {
    await announceAttachment(S, 'Parent', C, { fileName: 'note.pdf', fileType: 'application/pdf', fileSize: 1200 })
    expect(last()).toMatchObject({ method: 'POST', url: `/messages/conversations/${C}/attachments`, data: { schoolId: S, fileName: 'note.pdf' } })
    await getAttachment(S, 'Staff', C, 'a 1')
    expect(last().url).toBe(`/messages/conversations/${C}/attachments/a%201`)
  })

  it('supervised reads are their own routes, always as staff', async () => {
    await listSupervisedConversations(S)
    expect(last()).toEqual({ method: 'GET', url: '/messages/conversations/supervised', data: { schoolId: S }, meta: { roleContext: 'Staff' } })
    await getSupervisedMessages(S, C)
    expect(last()).toMatchObject({ url: `/messages/conversations/supervised/${C}/messages`, meta: { roleContext: 'Staff' } })
  })
})

describe('notices', () => {
  it('reads mine or manage, writes as staff with the version', async () => {
    await listNotices(S, 'Parent')
    expect(last()).toEqual({ method: 'GET', url: '/academics/notices', data: { schoolId: S, view: 'mine' }, meta: { roleContext: 'Parent' } })
    await updateNotice(S, C, { action: 'publish', version: 3 })
    expect(last()).toMatchObject({ method: 'PATCH', url: `/academics/notices/${C}?schoolId=${S}`, data: { version: 3 }, meta: { roleContext: 'Staff' } })
    await acknowledgeNotice(S, 'Student', C)
    expect(last()).toMatchObject({ method: 'POST', url: `/academics/notices/${C}/acknowledge?schoolId=${S}`, meta: { roleContext: 'Student' } })
    await getNoticeReceipts(S, C)
    expect(last()).toMatchObject({ url: `/academics/notices/${C}/receipts`, meta: { roleContext: 'Staff' } })
  })
})

describe('WhatsApp queue', () => {
  it('marks only opened or skipped, with the item as the queue gave it', async () => {
    await getWhatsappQueue(S, 25)
    expect(last()).toMatchObject({ url: '/messages/whatsapp/queue', data: { schoolId: S, limit: 25 } })
    const item = { sendId: 'a'.repeat(32), party: `guardian:${C}`, queuedAt: '2027-02-10T15:00:00.000Z', title: 'x' }
    await markWhatsapp(S, markOf(item, 'opened'))
    expect(last()).toEqual({
      method: 'POST',
      url: '/messages/whatsapp/queue/mark',
      data: { sendId: item.sendId, party: item.party, queuedAt: item.queuedAt, status: 'opened', schoolId: S },
      meta: { roleContext: 'Staff' },
    })
  })
})
