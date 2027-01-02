import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Hooks from '@edforge/api-client/hooks'

const notice = vi.hoisted(() => ({
  noticeId: 'nt1',
  schoolId: 'sc',
  title: 'Bus 2 leaves early on Friday',
  body: 'Bus 2 leaves at 3:50 PM.',
  audience: 'families',
  status: 'published',
  requiresAck: true,
  createdBy: 't1',
  createdAt: '2027-02-10T14:00:00Z',
  updatedAt: '2027-02-10T14:00:00Z',
  version: 1,
}))
const state = vi.hoisted(() => ({ role: 'parent', search: {} as Record<string, string>, talksError: undefined as unknown, recipients: undefined as object[] | undefined, sent: [] as unknown[], sentFailed: false, supervisedRefused: false, system: undefined as unknown[] | undefined }))
const calls = vi.hoisted(() => ({ reads: [] as string[], writes: [] as string[], sent: vi.fn(), acked: vi.fn(), started: vi.fn(), noteRead: vi.fn(), navigate: vi.fn() }))

vi.mock('@edforge/api-client/hooks', async (orig) => {
  const real = await orig<typeof Hooks>()
  const pages = (rows: unknown[]) => ({ state: 'ready', rows, hasMore: false, loadMore: vi.fn(), refetch: vi.fn() })
  return {
    ...real,
    useConversations: (_s: string, o: { role: string; canRead: boolean }) => {
      calls.reads.push(`talks:${o.role}:${o.canRead}`)
      if (state.talksError) return { ...pages([]), state: 'missing', error: state.talksError }
      return pages([
        {
          conversationId: 'c1',
          schoolId: 'sc',
          kind: 'direct',
          members: [
            { party: { kind: 'guardian', id: 'u1' } },
            { party: { kind: 'staff', id: 't1' }, label: 'Jasmine Carter' },
          ],
          lastSeq: 1,
          lastMessageAt: '2027-02-10T16:00:00Z',
          lastMessagePreview: 'Anna did well today.',
          unread: 1,
          createdAt: '2027-02-09T16:00:00Z',
        },
      ])
    },
    useSchoolMessages: (_s: string, o: { role: string }) => {
      calls.reads.push(`school:${o.role}`)
      return pages(state.system ?? [{ sendId: 'n1', category: 'attendance', title: 'Anna was marked absent', body: 'Period 1, today.', deliveredAt: '2027-02-10T15:00:00Z' }])
    },
    useConversationMessages: (_s: string, id: string | null, o: { role: string }) => {
      if (id) calls.reads.push(`thread:${o.role}`)
      return id
        ? {
            state: 'ready',
            data: { items: [{ seq: 1, sender: { kind: 'staff', id: 't1' }, text: 'Anna did well today.', sentAt: '2027-02-10T16:00:00Z' }], reads: [] },
            refetch: vi.fn(),
          }
        : { state: 'off', data: undefined, refetch: vi.fn() }
    },
    useStaffInbox: (_s: string, o: { canRead: boolean }) => {
      if (!o.canRead) return { ...pages([]), state: 'refused' }
      return state.sentFailed ? { ...pages([]), state: 'failed' } : pages(state.sent)
    },
    useSupervisedConversations: () => {
      calls.reads.push('supervised')
      if (state.supervisedRefused) return { ...pages([]), state: 'refused' }
      return pages([{ conversationId: 'v1', schoolId: 'sc', kind: 'direct', members: [{ party: { kind: 'guardian', id: 'g2' }, label: 'Brenda Cooper' }, { party: { kind: 'staff', id: 't1' }, label: 'Claire Greene' }], lastSeq: 1, lastMessageAt: '2027-02-10T17:00:00Z', lastMessagePreview: 'She will be back Monday.', unread: 0, createdAt: '2027-02-10T16:00:00Z' }])
    },
    useRecipients: (_s: string, o: { canRead: boolean }) => (o.canRead !== false ? { ...pages(state.recipients ?? [{ party: { kind: 'staff', id: 't2' }, kind: 'staff', name: 'Karen Price' }]) } : { ...pages([]), state: 'off' }),
    useStartConversation: (_s: string, role: string) => {
      calls.writes.push(`start:${role}`)
      return { mutateAsync: calls.started, isPending: false, isError: false }
    },
    useSendMessage: (_s: string, _c: string, role: string) => {
      calls.writes.push(`send:${role}`)
      return { mutateAsync: calls.sent }
    },
    useMarkConversationRead: (_s: string, _c: string, role: string) => {
      calls.writes.push(`read:${role}`)
      return { mutate: vi.fn() }
    },
    useNotices: (_s: string, o: { role: string }) => {
      calls.reads.push(`notices:${o.role}`)
      return { state: 'ready', data: { items: [notice] }, refetch: vi.fn() }
    },
    useNotice: (_s: string, _n: string, o: { role: string }) => {
      calls.reads.push(`notice:${o.role}`)
      return { state: 'ready', data: notice, refetch: vi.fn() }
    },
    useAcknowledgeNotice: (_s: string, role: string) => {
      calls.writes.push(`ack:${role}`)
      return { mutate: calls.acked, isPending: false, isPaused: false, isError: false }
    },
    useMarkSchoolMessageRead: (_s: string, role: string) => {
      calls.writes.push(`note:${role}`)
      return { mutate: calls.noteRead }
    },
  }
})
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => calls.navigate,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { search: state.search } }),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/messages">{children}</a>,
}))
vi.mock('@edforge/identity-services', async (orig) => ({ ...(await orig<object>()), useSchoolBranding: () => ({ data: undefined }) }))
vi.mock('@edforge/i18n', () => ({ loadNamespaces: () => Promise.resolve() }))
vi.mock('react-i18next', async () => {
  const en = (await import('../../../../../../../packages/i18n/src/locales/en/messages.json')).default as Record<string, unknown>
  const t = (key: string, vars: Record<string, unknown> = {}) => {
    const found = key.split('.').reduce<unknown>((at, part) => (at as Record<string, unknown> | undefined)?.[part], en)
    return typeof found === 'string' ? found.replace(/\{\{(\w+)\}\}/g, (_, v) => String(vars[v])) : key
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})
vi.mock('../../../../components/layout/SchoolLine', () => ({ SchoolLine: () => null }))
vi.mock('../useAbout', () => ({ useAbout: () => () => undefined }))
vi.mock('../../PageTitle', () => ({ PageTitle: ({ title }: { title: string }) => <h1>{title}</h1> }))
vi.mock('@edforge/config/dock-place', () => ({ useFramePage: () => undefined, useDockPlace: () => undefined }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (pick: (s: unknown) => unknown) => pick({ activeSchoolId: 'sc' }) }))
vi.mock('../../../../stores/auth.store', () => ({ useAuthStore: (pick: (s: unknown) => unknown) => pick({ user: { id: 'u1' } }) }))
vi.mock('../../../../hooks/useParentChildren', () => ({
  useParentChildren: () => ({ children: [{ studentId: 'k1', firstName: 'Anna', lastName: 'Carter' }], isLoading: false, error: null, refetch: vi.fn() }),
}))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }), useActiveSchool: () => ({ activeSchool: { name: 'Alder Ridge School' } }) }))
vi.mock('../../../../config/nav-v2', () => ({ v2Role: () => state.role }))
vi.mock('../../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserProfile: () => ({ data: { staffId: 's9' } }) }))
vi.mock('../../../../hooks/useStudentIdentity', () => ({ useStudentIdentity: () => ({ studentId: 'st1' }) }))

import MessagesPage from '../index'
import { forgetAllUnsent } from '../unsent'

beforeEach(() => {
  state.talksError = undefined
  state.recipients = undefined
  state.role = 'parent'
  state.search = {}
  state.sent = []
  state.sentFailed = false
  state.system = undefined
  calls.reads.length = 0
  calls.writes.length = 0
  forgetAllUnsent()
  calls.sent.mockReset().mockResolvedValue({})
  calls.noteRead.mockClear()
  calls.started.mockReset().mockResolvedValue({ conversation: { conversationId: 'c9' } })
  calls.navigate.mockClear()
})

/**
 * A find resolves as soon as the page is drawn, which can be before React has run
 * the effects that listen for typing and mark a message read. On a busy runner a
 * click then lands first. Call this after a find and before acting on the page.
 */
const settled = () => act(() => new Promise<void>((done) => setTimeout(done, 20)))

describe('Messages', () => {
  it('opens a parent on School and reads as the parent', async () => {
    render(<MessagesPage />)
    expect((await screen.findAllByText('Anna was marked absent')).length).toBeGreaterThan(0)
    await settled()
    expect(calls.reads).toContain('talks:Parent:true')
    expect(calls.reads).toContain('school:Parent')
    expect(calls.reads.every((r) => !r.includes('Staff'))).toBe(true)
    expect(screen.getByRole('tab', { name: /Teachers/ })).toBeTruthy()
  })

  it('marks the open school message read and offers no reply box', async () => {
    state.search = { view: 'school', c: 'n1:2027-02-10T15:00:00Z' }
    render(<MessagesPage />)
    await screen.findAllByText('Period 1, today.')
    await settled()
    expect(screen.getByText(/From Alder Ridge School/)).toBeTruthy()
    expect(calls.noteRead).toHaveBeenCalledWith({ sendId: 'n1', deliveredAt: '2027-02-10T15:00:00Z' })
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(calls.writes).toContain('note:Parent')
  })

  it('sends a reply to a teacher as the parent', async () => {
    state.search = { view: 'teachers', c: 'c1' }
    render(<MessagesPage />)
    const box = await screen.findByRole('textbox')
    await settled()
    fireEvent.change(box, { target: { value: ' Thank you. ' } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'conversation.send' })).not.toHaveAttribute('aria-disabled'))
    fireEvent.click(screen.getByRole('button', { name: 'conversation.send' }))
    await waitFor(() => expect(calls.sent).toHaveBeenCalled())
    expect(calls.sent).toHaveBeenCalledWith(expect.objectContaining({ text: 'Thank you.' }))
    expect(calls.writes).toContain('send:Parent')
    expect(calls.writes).toContain('read:Parent')
    expect(calls.reads).toContain('thread:Parent')
  })

  it('keeps what was typed and sends nothing while offline', async () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    state.search = { view: 'teachers', c: 'c1' }
    render(<MessagesPage />)
    const box = await screen.findByRole('textbox')
    await settled()
    fireEvent.change(box, { target: { value: ' Thank you. ' } })
    fireEvent.click(screen.getByRole('button', { name: 'conversation.send' }))
    expect(screen.getByRole('button', { name: 'conversation.send' })).toHaveAttribute('aria-disabled', 'true')
    expect(box).toHaveValue(' Thank you. ')
    expect(calls.sent).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('keeps the unsent text and a failed send when the person looks elsewhere', async () => {
    state.search = { view: 'teachers', c: 'c1' }
    let fail: (reason: unknown) => void = () => {}
    calls.sent.mockReturnValue(new Promise((_resolve, reject) => (fail = reject)))
    const first = render(<MessagesPage />)
    const box = (await first.findAllByRole('textbox'))[0]!
    await settled()
    fireEvent.change(box, { target: { value: 'Thank you.' } })
    fireEvent.click(first.getAllByRole('button', { name: 'conversation.send' })[0]!)
    await waitFor(() => expect(calls.sent).toHaveBeenCalled())
    expect(calls.sent).toHaveBeenCalled()
    fireEvent.change(box, { target: { value: 'One more thing' } })
    cleanup()
    // It fails after they have left.
    await act(async () => fail(new Error('500')))
    render(<MessagesPage />)
    expect((await screen.findAllByText('Thank you.')).length).toBeGreaterThan(0)
    await settled()
    expect(screen.getAllByText('Didn’t send').length).toBeGreaterThan(0)
    expect((screen.getAllByRole('textbox')[0] as HTMLTextAreaElement).value).toBe('One more thing')
  })

  it('reads a student as the student', async () => {
    state.role = 'student'
    render(<MessagesPage />)
    await screen.findAllByText('Anna was marked absent')
    await settled()
    expect(calls.reads).toContain('school:Student')
    expect(screen.queryByRole('tab', { name: /Office/ })).toBeNull()
  })

  it('starts an office conversation about the chosen child, as the parent', async () => {
    state.search = { view: 'office', about: '' }
    render(<MessagesPage />)
    const box = await screen.findByRole('textbox')
    await settled()
    fireEvent.change(box, { target: { value: 'Her bus pass is torn.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send to the office' }))
    await waitFor(() => expect(calls.started).toHaveBeenCalled())
    expect(calls.started).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'direct', parties: [{ kind: 'office', id: 'sc' }], studentId: 'k1', text: 'Her bus pass is torn.' })
    )
    expect(calls.writes).toContain('start:Parent')
  })

  it('writes to a child’s teacher from the record’s address, as the parent', async () => {
    state.search = { view: 'teachers', to: 't9', about: 'k1' }
    state.recipients = [{ party: { kind: 'staff', id: 't9' }, kind: 'staff', name: 'Claire Greene', about: { studentId: 'k1', name: 'Anna Carter' } }]
    render(<MessagesPage />)
    const box = await screen.findByRole('textbox')
    await settled()
    fireEvent.change(box, { target: { value: 'She will be late.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(calls.started).toHaveBeenCalled())
    expect(calls.started).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'direct', parties: [{ kind: 'staff', id: 't9' }], studentId: 'k1', text: 'She will be late.' })
    )
    expect(calls.writes).toContain('start:Parent')
  })

  it('offers no message box for a teacher the server does not list for that child', async () => {
    state.search = { view: 'teachers', to: 't9', about: 'k1' }
    state.recipients = []
    render(<MessagesPage />)
    expect(await screen.findByText('You can’t message this teacher from here')).toBeTruthy()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('offers a student no way to write to the office', async () => {
    state.role = 'student'
    state.search = { view: 'school', c: 'n1:2027-02-10T15:00:00Z' }
    render(<MessagesPage />)
    await screen.findAllByText('Period 1, today.')
    await settled()
    expect(screen.queryByRole('button', { name: /Write to the office/ })).toBeNull()
  })

  it('lets a principal open Supervised and no teacher', async () => {
    state.role = 'principal'
    state.search = { view: 'supervised' }
    render(<MessagesPage />)
    expect(await screen.findByText('Brenda Cooper')).toBeTruthy()
    await settled()
    expect(screen.queryByRole('textbox')).toBeNull()

    cleanup()
    state.role = 'teacher'
    calls.reads.length = 0
    render(<MessagesPage />)
    await screen.findByRole('heading', { level: 1 })
    await settled()
    expect(calls.reads).not.toContain('supervised')
  })

  it('says whose thread a leader is reading, that it is recorded and who writes in it', async () => {
    state.role = 'admin'
    state.search = { view: 'supervised', c: 'v1' }
    render(<MessagesPage />)
    expect(await screen.findByRole('heading', { name: 'Claire Greene and Brenda Cooper' })).toBeTruthy()
    expect(screen.getByText('Read only. Alder Ridge School records that you opened this conversation, and when.')).toBeTruthy()
    expect(screen.getByText('You can read this conversation. Only Claire and Brenda write in it.')).toBeTruthy()
    expect(screen.getByText(/started this conversation on Feb 10\./)).toBeTruthy()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(calls.writes.filter((w) => w.startsWith('read:'))).toEqual([])
  })

  it('tells a leader the server refuses that Supervised is not theirs, with nothing to try again', async () => {
    state.role = 'admin'
    state.search = { view: 'supervised' }
    state.supervisedRefused = true
    render(<MessagesPage />)
    await waitFor(() => expect(calls.reads).toContain('supervised'))
    expect(screen.queryByText("Couldn't load supervised conversations")).toBeNull()
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull()
    state.supervisedRefused = false
  })

  it('says an account with no staff record cannot use Messages, and keeps Supervised open', async () => {
    state.role = 'admin'
    state.talksError = { isAxiosError: true, response: { status: 404, data: { code: 'NO_MESSAGE_PARTY' } } }
    render(<MessagesPage />)
    expect(await screen.findByText("This account can't use Messages")).toBeTruthy()
    expect(screen.queryByText("Couldn't load messages")).toBeNull()
    expect(screen.queryByRole('button', { name: /try again|retry/i })).toBeNull()
    expect(screen.getByRole('button', { name: /supervised/i })).toBeTruthy()

    cleanup()
    state.search = { view: 'supervised' }
    render(<MessagesPage />)
    expect(await screen.findByText('Brenda Cooper')).toBeTruthy()
    expect(screen.queryByText("This account can't use Messages")).toBeNull()
  })

  it('starts a conversation with a picked colleague', async () => {
    state.role = 'teacher'
    state.search = { view: 'colleagues' }
    render(<MessagesPage />)
    fireEvent.click((await screen.findAllByRole('button', { name: 'New conversation' }))[0])
    await settled()
    fireEvent.click(screen.getByRole('button', { name: /^Karen Price/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'First message' }), { target: { value: 'Can you cover period 4?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Message Karen' }))
    await waitFor(() => expect(calls.started).toHaveBeenCalled())
    expect(calls.started).toHaveBeenCalledWith(expect.objectContaining({ kind: 'direct', parties: [{ kind: 'staff', id: 't2' }], text: 'Can you cover period 4?' }))
  })

  it('picks a person by face and lets them be removed', async () => {
    state.role = 'teacher'
    state.search = { view: 'colleagues' }
    render(<MessagesPage />)
    fireEvent.click((await screen.findAllByRole('button', { name: 'New conversation' }))[0])
    await settled()
    fireEvent.click(screen.getByRole('button', { name: /^Karen Price/ }))
    expect(screen.getByRole('button', { name: /^Karen Price/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('textbox', { name: 'Group name' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Karen Price' }))
    expect(screen.queryByRole('textbox', { name: 'First message' })).toBeNull()
  })

  it.each([
    ['parent', 'Parent'],
    ['student', 'Student'],
  ])('lets a %s read a notice and acknowledge it in that role', async (persona, role) => {
    state.role = persona
    state.search = { view: 'notice', c: 'nt1' }
    render(<MessagesPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Tell the school I’ve read it' }))
    await settled()
    expect(calls.acked).toHaveBeenCalledWith('nt1')
    expect(calls.reads).toContain(`notice:${role}`)
    expect(calls.writes).toContain(`ack:${role}`)
  })

  const alert = { sendId: 'a1', schoolId: 'sc', subject: 'Absent at night roll call: Test house', body: '1 boarder marked absent on 2027-02-10 with no leave covering the night: Olivia Gordon.', sectionIds: [], sentAt: '2027-02-10T20:10:00Z', sentBy: 'w1' }

  it.each(['staff', 'teacher'])('lists what was sent to a %s under From the school, with the night page on an alert', async (persona) => {
    state.role = persona
    state.search = { view: 'school' }
    state.sent = [alert]
    render(<MessagesPage />)
    expect((await screen.findAllByText('Absent at night attendance: Test house')).length).toBeGreaterThan(0)
    expect((await screen.findByRole('link', { name: 'Open night attendance' })).getAttribute('href')).toBe('/people/residence/night-attendance?night=2027-02-10')
  })

  it.each(['principal', 'warden', 'admin'])('gives a %s From the school once something was sent to them', async (persona) => {
    state.role = persona
    state.search = { view: 'school' }
    state.sent = [alert]
    render(<MessagesPage />)
    expect((await screen.findAllByText('Absent at night attendance: Test house')).length).toBeGreaterThan(0)
  })

  it('says it failed, never an empty list, when the staff inbox cannot be read', async () => {
    state.role = 'principal'
    state.search = { view: 'school' }
    state.sentFailed = true
    render(<MessagesPage />)
    expect(await screen.findByRole('button', { name: /retry|try/i })).toBeTruthy()
    expect(screen.queryByText('Nothing from the school yet')).toBeNull()
  })

  it.each(['admin', 'principal', 'warden', 'nurse'])('shows a %s an alert that reached only their system inbox', async (persona) => {
    state.role = persona
    state.search = { view: 'school' }
    state.system = [{ sendId: 'u1', category: 'attendance', title: alert.subject, body: alert.body, link: '/people/residence/night-attendance', deliveredAt: alert.sentAt }]
    render(<MessagesPage />)
    expect((await screen.findAllByText('Absent at night attendance: Test house')).length).toBeGreaterThan(0)
    expect((await screen.findByRole('link', { name: 'Open night attendance' })).getAttribute('href')).toBe('/people/residence/night-attendance')
  })

  it('gives an admin no extra segment when nothing was sent to them', async () => {
    state.role = 'admin'
    state.system = []
    render(<MessagesPage />)
    await settled()
    expect(screen.queryByRole('tab', { name: /school/i })).toBeNull()
  })
})
