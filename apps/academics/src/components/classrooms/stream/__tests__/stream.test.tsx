import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NewPost } from '../NewPost'
import { postTitle } from '../postTitle'

const state = vi.hoisted(() => ({
  onStaff: [] as string[], leads: false, admin: false, noticesOn: true, teachersWrite: false, filesOn: false, online: true,
  ownPending: false, ownFailed: false, groupError: false, calendar: 'gregorian',
  asked: undefined as 'homework' | 'notice' | undefined,
}))
const create = vi.fn(async () => ({ itemId: 'item-1' }))
const update = vi.fn(async () => ({}))
const upload = vi.fn(async () => ({ attachment: { attachmentId: 'att-1' } }))
const notice = vi.fn(async () => ({}))
const retry = vi.fn()

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => ({ post: state.asked }) }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return {
    ABACContext: createContext({ user: { name: 'Rachel Bennett' } }),
    useResourcePermissions: () => ({ edit: state.leads }),
    useIsTenantAdmin: () => state.admin,
    useAcadFlag: () => state.filesOn,
  }
})
vi.mock('@edforge/api-client/features', () => ({ useFeature: (k: string) => (k === 'acadTeacherNotices' ? state.teachersWrite : state.noticesOn) }))
vi.mock('../../../../hooks/useClassroomStaffWrite', () => ({
  useClassroomStaffWrite: () =>
    Object.assign((c: { teacherId?: string }) => state.onStaff.includes(c.teacherId ?? ''), { pending: state.ownPending, failed: state.ownFailed }),
}))
const row = (id: string, subject: string, teacherId: string, periods: number) => ({ id, subject, teacher: teacherId, teacherId, students: 17, meetings: Array(periods).fill({}) })
vi.mock('../useClassGroup', () => ({
  useClassGroup: () => ({
    name: 'Grade 8 B',
    shortName: '8 B',
    rows: [row('sec-home', '', 'claire', 0), row('sec-art', 'Art', 'paige', 3), row('sec-math', 'Math', 'claire', 7)],
    classes: { loading: false, error: state.groupError, retry, yearId: 'y' },
  }),
}))
vi.mock('../../../../hooks/useSections', () => ({ useAllSchoolSections: () => ({ sections: [] }) }))
vi.mock('../../../../hooks/useSchoolDays', () => ({ useSchoolDays: () => ({ days: ['mon', 'tue', 'wed', 'thu', 'fri'] }) }))
vi.mock('@edforge/api-client/hooks', () => ({ useCreateNotice: () => ({ mutateAsync: notice }) }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: () => undefined }))
vi.mock('@edforge/config/school-context-channel', async (orig) => ({
  ...(await orig<object>()),
  getSchoolContext: () => ({ resolvedSettings: { calendarSystem: state.calendar, timezone: 'UTC' } }),
}))
const dateField = vi.hoisted(() => vi.fn(() => null))
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<object>()), DateInput: dateField, useOnlineStatus: () => state.online }))
vi.mock('../../../../services/academics.service', () => ({
  createClassworkItem: (...a: unknown[]) => create(...(a as [])),
  updateClassworkItem: (...a: unknown[]) => update(...(a as [])),
}))
vi.mock('../../../../services/academic-files.service', () => ({
  uploadClassworkFile: (...a: unknown[]) => upload(...(a as [])),
  removeClassworkAttachment: vi.fn(),
}))

const section = { sectionId: 'sec-home', sectionName: 'Grade 8 B', primaryTeacherId: 'claire', primaryTeacherName: 'Claire Greene', currentEnrollment: 17 } as never

const page = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NewPost section={section} schoolId="sch" />
    </QueryClientProvider>,
  )

const postButton = () => screen.getByRole('button', { name: /classroom\.post\.(send|retry)/ })
const write = (text: string) => {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: text } })
  fireEvent.click(postButton())
}

describe('a new post in a classroom', () => {
  beforeEach(() => {
    // Wednesday, February 10, 2027.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-10T12:00:00Z') })
    Object.assign(state, { onStaff: [], leads: false, admin: false, noticesOn: true, teachersWrite: false, filesOn: false, online: true, ownPending: false, ownFailed: false, groupError: false, calendar: 'gregorian', asked: undefined })
    for (const f of [create, update, upload, notice, dateField]) f.mockClear()
  })

  it('files a teacher’s homework under the subject they teach the class, due at the end of the week', async () => {
    state.onStaff = ['claire']
    page()
    expect(screen.queryByRole('group', { name: 'classroom.post.subject' })).not.toBeInTheDocument()
    write('Read chapter 7. Bring three questions.')
    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ type: 'assignment', status: 'published', title: 'Read chapter 7', sectionId: 'sec-math', dueDate: '2027-02-12' })))
    expect(notice).not.toHaveBeenCalled()
    // Not on this classroom's stream, so the page does not say it is.
    expect(await screen.findByText(/classroom\.post\.postedTo/)).not.toHaveTextContent('classroom.post.onTop')
    expect(screen.getByText('classroom.post.families')).toBeInTheDocument()
  })

  it('lets the admin pick the subject and signs the post with their name', () => {
    state.admin = true
    page()
    expect(screen.getByRole('group', { name: 'classroom.post.subject' })).toHaveTextContent('Math')
    expect(screen.getByText(/classroom\.post\.signed/)).toBeInTheDocument()
  })

  it('offers the admin both kinds, homework and a notice, and no families-only post', () => {
    state.admin = true
    state.leads = true
    page()
    const kinds = screen.getByRole('radiogroup', { name: 'classroom.post.kind' })
    expect([...kinds.querySelectorAll('[role=radio]')].map((radio) => radio.textContent)).toEqual([
      expect.stringMatching(/kinds\.homework/),
      expect.stringMatching(/kinds\.notice/),
    ])
    fireEvent.click(screen.getByRole('radio', { name: /kinds\.notice/ }))
    expect(screen.getByRole('radio', { name: /kinds\.notice/ })).toHaveAttribute('aria-checked', 'true')
  })

  it('does not tell the writer of a notice that it is on anyone’s Today', () => {
    state.asked = 'notice'
    state.leads = true
    page()
    expect(screen.getByTestId('np-who').textContent).toContain('classroom.post.whoNotice')
  })

  it('offers a school leader a notice only, sent to this classroom’s families', async () => {
    state.leads = true
    page()
    expect(screen.queryByRole('radio', { name: /kinds\.homework/ })).not.toBeInTheDocument()
    write('No school on Friday.')
    await waitFor(() => expect(notice).toHaveBeenCalledWith(expect.objectContaining({ audience: 'families', sectionIds: ['sec-home'], publish: true })))
    expect(create).not.toHaveBeenCalled()
    expect(await screen.findByText(/classroom\.post\.onTop/)).toBeInTheDocument()
  })

  it('lets a teacher write to their class’s families only where the school allows it', async () => {
    state.onStaff = ['claire']
    state.asked = 'notice'
    state.teachersWrite = true
    page()
    write('Bring a ruler tomorrow.')
    await waitFor(() => expect(notice).toHaveBeenCalledWith(expect.objectContaining({ audience: 'families', sectionIds: ['sec-home'] })))
    expect(create).not.toHaveBeenCalled()
  })

  it('asks for another day in the school’s calendar, and waits for one', () => {
    state.calendar = 'bikram_sambat'
    state.onStaff = ['claire']
    page()
    fireEvent.click(screen.getByRole('radio', { name: /classroom\.post\.anotherDay/ }))
    expect(dateField).toHaveBeenCalledWith(expect.objectContaining({ calendarSystem: 'bikram_sambat' }), undefined)
    write('Read chapter 7.')
    expect(create).not.toHaveBeenCalled()
  })

  it('offers no file field while attachments are off', () => {
    state.onStaff = ['claire']
    page()
    expect(screen.queryByRole('button', { name: /classroom\.post\.addFile/ })).not.toBeInTheDocument()
  })

  it('keeps homework with a file a draft until the file is up, and does not make a second one on a retry', async () => {
    state.onStaff = ['claire']
    state.filesOn = true
    upload.mockRejectedValueOnce(new Error('no'))
    const { container } = page()
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [new File(['a'], 'sheet.pdf', { type: 'application/pdf' })] } })
    write('Do problems 1 to 12.')
    await screen.findByText('classroom.post.failed')
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ status: 'draft' }))
    expect(update).not.toHaveBeenCalled()
    fireEvent.click(postButton())
    await waitFor(() => expect(update).toHaveBeenCalledWith('item-1', 'sch', 'sec-math', expect.objectContaining({ status: 'published' })))
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('keeps Post off without a connection', () => {
    state.onStaff = ['claire']
    state.online = false
    page()
    expect(postButton()).toBeDisabled()
    expect(screen.getByText('classroom.post.offline')).toBeInTheDocument()
  })

  it('offers no post to someone the server would refuse', () => {
    page()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByText('classroom.post.denyWho')).toBeInTheDocument()
  })

  it('does not call a failed or unfinished staff read a refusal', () => {
    state.ownPending = true
    const waiting = page()
    expect(screen.queryByText('classroom.post.deny')).not.toBeInTheDocument()
    waiting.unmount()
    Object.assign(state, { ownPending: false, ownFailed: true })
    page()
    expect(screen.getByText('classroom.post.loadError')).toBeInTheDocument()
  })

  it('says so when the class’s subjects could not be read', () => {
    state.admin = true
    state.groupError = true
    page()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByText('classroom.post.loadError')).toBeInTheDocument()
  })

  it('opens on the kind the shortcut named', async () => {
    state.admin = true
    state.leads = true
    state.asked = 'notice'
    page()
    write('Picture day is Monday.')
    await waitFor(() => expect(notice).toHaveBeenCalled())
    expect(create).not.toHaveBeenCalled()
  })

  it('says what to do when the message is empty, and posts nothing', () => {
    state.onStaff = ['claire']
    page()
    fireEvent.click(postButton())
    expect(screen.getByText('classroom.post.empty')).toBeInTheDocument()
    expect(postButton()).toBeDisabled()
    expect(create).not.toHaveBeenCalled()
  })
})

describe('postTitle', () => {
  it('takes the first sentence and cuts a long one', () => {
    expect(postTitle('Read chapter 7.\nThen rest.')).toBe('Read chapter 7')
    expect(postTitle('a'.repeat(100))).toHaveLength(80)
  })
})
