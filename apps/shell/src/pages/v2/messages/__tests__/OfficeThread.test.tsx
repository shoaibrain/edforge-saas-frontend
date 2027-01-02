import { cleanup, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Hooks from '@edforge/api-client/hooks'
import type { Conversation } from '@edforge/api-client/hooks'
import { viewerIn } from '../conversation-model'
import { ThreadPane } from '../ThreadPane'

const seen = vi.hoisted(() => ({ mark: vi.fn(), readSeq: 0, restricted: false, writer: true, familyRead: false, device: 'phone' }))

vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<object>()), useConversationDevice: () => seen.device }))
vi.mock('@edforge/api-client/hooks', async (orig) => ({
  ...(await orig<typeof Hooks>()),
  useConversationMessages: (_s: string, id: string | null) =>
    id
      ? {
          state: 'ready',
          data: {
            ...(seen.restricted ? { guardianContactRestricted: true } : {}),
            items: [
              { seq: 1, sender: { kind: 'guardian', id: 'g1' }, text: 'Can Anna leave early?', sentAt: '2027-02-10T16:00:00Z' },
              { seq: 2, sender: { kind: 'office', id: 'sc' }, sentBy: { kind: 'staff', id: 's14' }, text: 'Yes, at 10:50.', sentAt: '2027-02-10T16:10:00Z' },
              { seq: 3, sender: { kind: 'office', id: 'sc' }, ...(seen.writer && { sentBy: { kind: 'staff', id: 's2' } }), text: 'Laura knows.', sentAt: '2027-02-10T16:20:00Z' },
            ],
            reads: [{ party: { kind: 'office', id: 'sc' }, lastReadSeq: seen.readSeq }, ...(seen.familyRead ? [{ party: { kind: 'guardian', id: 'g1' }, lastReadSeq: 3 }] : [])],
          },
          refetch: vi.fn(),
        }
      : { state: 'off', data: undefined, refetch: vi.fn() },
  useRecipients: (_s: string, o: { canRead: boolean }) => ({ state: o.canRead ? 'ready' : 'off', rows: o.canRead ? [{ party: { kind: 'staff', id: 's2' }, kind: 'staff', name: 'Daniel Okafor' }] : [] }),
  useSendMessage: () => ({ mutate: vi.fn() }),
  useUploadMessageFile: () => ({ mutateAsync: vi.fn() }),
  useMarkConversationRead: () => ({ mutate: seen.mark }),
}))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<object>()), useFeature: () => false }))
vi.mock('react-i18next', async () => {
  const en = (await import('../../../../../../../packages/i18n/src/locales/en/messages.json')).default as Record<string, unknown>
  const t = (key: string, vars: Record<string, unknown> = {}) => {
    const found = key.split('.').reduce<unknown>((at, part) => (at as Record<string, unknown> | undefined)?.[part], en)
    return typeof found === 'string' ? found.replace(/\{\{(\w+)\}\}/g, (_, v) => String(vars[v])) : key
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

const conversation = {
  conversationId: 'c1',
  schoolId: 'sc',
  kind: 'direct',
  members: [
    { party: { kind: 'office', id: 'sc' }, label: 'School office' },
    { party: { kind: 'guardian', id: 'g1' }, label: 'Sarah Carter' },
  ],
  lastSeq: 3,
  lastMessageAt: '2027-02-10T16:20:00Z',
  lastMessagePreview: 'Laura knows.',
  unread: 0,
  createdAt: '2027-02-10T16:00:00Z',
} as Conversation

const school = { id: 'school', name: 'Alder Ridge School' }
const when = { timeZone: 'America/Denver', language: 'en', today: '2027-02-10', yesterdayWord: 'Yesterday' }
const open = (staff: boolean, me: string) =>
  render(<ThreadPane officeFace={school} schoolId="sc" conversation={conversation} segment="office" role={staff ? 'Staff' : 'Parent'} me={me} staff={staff} when={when} onBack={() => {}} />)

beforeEach(() => {
  cleanup()
  seen.mark.mockClear()
  seen.readSeq = 3
  seen.restricted = false
  seen.writer = true
  seen.familyRead = false
  seen.device = 'phone'
})

describe('an office conversation', () => {
  it('sends office replies under the school office, and quietly says who wrote each', () => {
    open(true, 'staff:s14')
    expect(screen.getAllByText('Sarah Carter').length).toBeGreaterThan(0)
    expect(screen.getAllByText('School office')).toHaveLength(2)
    expect(screen.getByText('written by you')).toBeTruthy()
    expect(screen.getByText('written by Daniel')).toBeTruthy()
    expect(screen.getByText(/Sarah Carter wrote to the office on Feb 10\. Office staff and the school’s leaders see this/)).toBeTruthy()
    expect(screen.getByText('Sarah sees School office, never your name')).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Reply as the school office' })).toBeTruthy()
  })

  it('never shows a family who wrote the office’s reply', () => {
    open(false, 'guardian:g1')
    expect(screen.queryByText(/written by/)).toBeNull()
    expect(screen.queryByText(/never your name/)).toBeNull()
    expect(screen.queryByText('Daniel Okafor')).toBeNull()
  })

  it.each(['ipad', 'desktop'])('beside the list (%s) keeps the writer’s own name, for the office', (device) => {
    seen.device = device
    open(true, 'staff:s14')
    expect(screen.getAllByText('for the office')).toHaveLength(2)
    expect(screen.getByText('conversation.you')).toBeTruthy()
    expect(screen.getByText('Daniel Okafor')).toBeTruthy()
    expect(screen.queryByText(/never your name/)).toBeNull()
    expect(screen.queryByText(/wrote to the office on/)).toBeNull()
    expect(screen.queryByRole('textbox', { name: 'Reply as the school office' })).toBeNull()
  })

  it.each(['phone', 'ipad', 'desktop'])('never shows a parent or a student who wrote, on a %s', (device) => {
    seen.device = device
    for (const [role, me] of [['Parent', 'guardian:g1'], ['Student', 'student:st1']] as const) {
      render(<ThreadPane officeFace={school} schoolId="sc" conversation={conversation} segment="office" role={role} me={me} staff={false} when={when} onBack={() => {}} />)
      expect(screen.queryByText(/Daniel|Okafor|written by|for the office/)).toBeNull()
      cleanup()
    }
  })

  it('names no writer for a reply the server sends without one', () => {
    seen.writer = false
    open(true, 'staff:s14')
    expect(screen.getAllByText('School office')).toHaveLength(2)
    expect(screen.getAllByText(/written by/)).toHaveLength(1)
  })

  it('says a family has read only when the server says so', () => {
    open(true, 'staff:s14')
    expect(screen.queryByRole('img', { name: /read/i })).toBeNull()
    cleanup()
    seen.familyRead = true
    open(true, 'staff:s14')
    expect(screen.getByRole('img', { name: /read/i })).toBeTruthy()
  })

  it('shares the office’s read position: read by one is read for all', () => {
    open(true, 'staff:s14')
    expect(seen.mark).not.toHaveBeenCalled()
    seen.readSeq = 1
    cleanup()
    open(true, 'staff:s14')
    expect(seen.mark).toHaveBeenCalledWith(3)
  })

  it('warns office staff above the box, before anyone types, when the guardian is marked no contact', () => {
    seen.restricted = true
    open(true, 'staff:s14')
    expect(screen.getByText('This guardian is marked no contact. Check with a leader before you reply.')).toBeTruthy()
    cleanup()
    // A family is never told, whatever arrives.
    open(false, 'guardian:g1')
    expect(screen.queryByText(/marked no contact/)).toBeNull()
  })

  it('warns from the mark on the list row too, before the messages carry it', () => {
    render(<ThreadPane officeFace={school} schoolId="sc" conversation={{ ...conversation, guardianContactRestricted: true } as Conversation} segment="office" role="Staff" me="staff:s14" staff when={when} onBack={() => {}} />)
    expect(screen.getByText('This guardian is marked no contact. Check with a leader before you reply.')).toBeTruthy()
  })

  it('says nothing about contact when the server sends no mark', () => {
    open(true, 'staff:s14')
    expect(screen.queryByText(/marked no contact/)).toBeNull()
  })

  it('leaves a colleague conversation as the person’s own', () => {
    expect(viewerIn({ members: [{ party: { kind: 'staff', id: 's1' } }] }, 'staff:s14', true)).toBe('staff:s14')
    expect(viewerIn(conversation, 'guardian:g1', false)).toBe('guardian:g1')
  })
})
