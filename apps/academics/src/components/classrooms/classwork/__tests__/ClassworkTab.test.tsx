/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import { toast } from 'sonner'
import type * as UI from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { markProgress, type StreamItem } from '../../../../lib/classwork'
import { FakeXhr, fileOf } from '../../../../lib/__tests__/fake-xhr'
import { ClassworkTab } from '../ClassworkTab'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
  else if (opts.search) search = opts.search as Record<string, unknown>
})
const updateItem = vi.fn()
const reorder = vi.fn()
const createItem = vi.fn()
const recordBulk = vi.fn()
let perms = { view: true, create: true, edit: true, delete: true }
let empty = false
let gradePerms = { view: true, create: true, edit: true, delete: false }
let staffOf: string | null = null
let flags: Record<string, boolean> = {}
const apiGet = vi.fn()
const apiPost = vi.fn()
const apiDelete = vi.fn()

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', () => ({
  useResourcePermissions: (resource: string) => (resource === 'grades' ? gradePerms : perms),
  useAcadFlag: (flag: string) => flags[flag] ?? false,
}))
vi.mock('../../../../hooks/useClassroomStaffWrite', () => ({
  useClassroomStaffWrite: () => (c: { teacherId: string; coTeacherIds: string[] }) => !!staffOf && (c.teacherId === staffOf || c.coTeacherIds.includes(staffOf)),
}))
vi.mock('@edforge/ui', async (importOriginal) => {
  const ui = await importOriginal<typeof UI>()
  return { ...ui, DateInput: ({ label, value, onChange }: { label?: string; value: string; onChange: (v: string) => void }) => <ui.Input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} /> }
})
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPatch: vi.fn(),
  apiDelete: (...a: unknown[]) => apiDelete(...a),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
const mutation = (fn: (...a: unknown[]) => unknown) => ({ mutate: (...a: unknown[]) => fn(...a), mutateAsync: async (...a: unknown[]) => fn(...a), isPending: false })
vi.mock('../../../../hooks/useClasswork', () => ({
  classworkKeys: { section: (id: string) => ['classwork', id] },
  useCreateClassworkTopic: () => mutation(vi.fn()),
  useUpdateClassworkTopic: () => mutation(vi.fn()),
  useDeleteClassworkTopic: () => mutation(vi.fn()),
  useUpdateClassworkItem: () => mutation(updateItem),
  useDeleteClassworkItem: () => mutation(vi.fn()),
  useReorderClassworkItems: () => mutation(reorder),
}))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  createClassworkItem: (...a: unknown[]) => createItem(...a),
  recordBulkGrades: (...a: unknown[]) => recordBulk(...a),
}))

const items: StreamItem[] = [
  { itemId: 'q1', type: 'quiz', title: 'Chapter 5 Quiz', sortOrder: 0, topicId: 't1', possiblePoints: 20, dueDate: '2026-11-20', status: 'published', createdAt: '2026-11-01', updatedAt: '2026-11-01' },
  { itemId: 'a1', type: 'assignment', title: 'Reading Response', sortOrder: 1, topicId: 't1', possiblePoints: 100, status: 'published', createdAt: '2026-11-02', updatedAt: '2026-11-02' },
  { itemId: 'm1', type: 'material', title: 'Class notes', sortOrder: 0, status: 'draft', createdAt: '2026-11-03', updatedAt: '2026-11-03' },
  { itemId: 's1', type: 'material', title: 'Week 5 reading', sortOrder: 1, status: 'scheduled', scheduledAt: '2030-01-15T02:15:00.000Z', createdAt: '2026-11-04', updatedAt: '2026-11-04' },
]
const roster = new Set(['s1', 's2'])
const grades = [{ studentId: 's1', assignments: [{ assignmentId: 'q1', earnedPoints: 18 }] }, { studentId: 's2', assignments: [{ assignmentId: 'q1' }] }]

vi.mock('../useClassworkData', () => ({
  useClassworkData: () => ({
    today: '2026-11-18',
    calendar: 'gregorian',
    timeZone: 'Asia/Kathmandu',
    items: empty ? [] : items,
    topics: empty ? [] : [{ topicId: 't1', name: 'Unit 1', sortOrder: 0 }, { topicId: 't2', name: 'Unit 2', sortOrder: 1 }],
    progress: new Map(items.map((i) => [i.itemId, markProgress(i.itemId, grades, roster)])),
    rosterIds: roster,
    roster: [{ studentId: 's1', studentName: 'Abby Kent' }, { studentId: 's2', studentName: 'Ben Garner' }],
    categories: [{ id: 'homework', name: 'Homework', weight: 20, purpose: 'formative' }],
    termId: 't3',
    termName: 'Term 3',
    yearId: 'y1',
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}))

const section = { sectionId: 'sec-1', schoolId: SCHOOL, courseId: 'c1', courseName: 'ECD', primaryTeacherId: 'staff-1' } as SectionResponseDto

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const ui = () => <QueryClientProvider client={client}><ClassworkTab section={section} /></QueryClientProvider>
  const view = render(ui())
  return { ...view, again: () => view.rerender(ui()) }
}

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', ...data } } as AxiosResponse)

describe('ClassworkTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    search = {}
    flags = {}
    perms = { view: true, create: true, edit: true, delete: true }
    empty = false
    apiGet.mockResolvedValue({ items: [] })
    gradePerms = { view: true, create: true, edit: true, delete: false }
    staffOf = null
  })

  it('groups by topic with empty topics shown, and a ribbon that hides empty tiles', async () => {
    const user = userEvent.setup()
    renderTab()
    expect(screen.getByRole('heading', { name: 'Unit 1' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Unit 2' })).toBeInTheDocument()
    expect(screen.getByText('Nothing in this topic yet.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'No topic' })).toBeInTheDocument()
    const ribbon = screen.getByRole('group', { name: 'Needs a look' })
    expect(within(ribbon).getByText('1 mark to enter')).toBeInTheDocument()
    expect(within(ribbon).getByText('Due in the next 7 days')).toBeInTheDocument()
    expect(within(ribbon).getByText('Draft, only teachers see it')).toBeInTheDocument()
    await user.click(within(ribbon).getByRole('button', { name: /mark to enter/ }))
    expect(screen.getByRole('button', { name: /Chapter 5 Quiz/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reading Response/ })).not.toBeInTheDocument()
  })

  it('opens an item in the side panel, publishes a draft and links to Record marks', async () => {
    const user = userEvent.setup()
    const { again } = renderTab()
    await user.click(screen.getByRole('button', { name: /^Chapter 5 Quiz/ }))
    again()
    expect(search).toMatchObject({ item: 'q1' })
    const panel = screen.getByRole('complementary', { name: 'Chapter 5 Quiz' })
    expect(within(panel).getByText('1 of 2 marked')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Enter marks' }))
    expect(search).toMatchObject({ tab: 'progress', mode: 'marks', assessment: 'q1' })

    search = { item: 'm1' }
    again()
    await user.click(within(screen.getByRole('complementary', { name: 'Class notes' })).getByRole('button', { name: 'Publish' }))
    expect(updateItem.mock.calls[0][0]).toMatchObject({ itemId: 'm1', data: { status: 'published' } })
  })

  it('moves an item within its topic', async () => {
    const user = userEvent.setup()
    renderTab()
    await user.click(screen.getByRole('button', { name: 'Move Reading Response up' }))
    expect(reorder.mock.calls[0][0].items).toEqual([
      { id: 'a1', sortOrder: 0, type: 'item', topicId: 't1' },
      { id: 'q1', sortOrder: 1, type: 'item', topicId: 't1' },
    ])
  })

  it('reads only without the scheduling permission', () => {
    perms = { view: true, create: false, edit: false, delete: false }
    renderTab()
    expect(screen.getByText(/needs the scheduling permission/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Move .* up/ })).not.toBeInTheDocument()
  })

  it('lets the classroom’s own staff write new work, and shows others the list rather than an empty page', () => {
    perms = { view: true, create: false, edit: false, delete: false }
    search = { mode: 'new', type: 'assignment' }
    const first = renderTab()
    expect(screen.getByText('Chapter 5 Quiz')).toBeInTheDocument()
    first.unmount()
    staffOf = section.primaryTeacherId!
    search = {}
    renderTab()
    expect(screen.getByRole('button', { name: /create/i })).toBeInTheDocument()
  })

  it('with no classwork, invites creating it only to someone who may (TB-1)', () => {
    empty = true
    const view = renderTab()
    expect(screen.getByText(/Create an assignment/)).toBeInTheDocument()
    perms = { view: true, create: false, edit: false, delete: false }
    view.again()
    expect(screen.queryByText(/Create an assignment/)).not.toBeInTheDocument()
    expect(screen.getByText("Assignments, quizzes and materials show here once they're posted.")).toBeInTheDocument()
  })

  it('creates a quiz with an empty marks column linked by its id', async () => {
    createItem.mockResolvedValue({ itemId: 'new-1' })
    recordBulk.mockResolvedValue({ recorded: 2, errors: [] })
    search = { mode: 'new', type: 'quiz' }
    const user = userEvent.setup()
    renderTab()
    expect(screen.getByRole('heading', { name: 'New quiz' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    expect(screen.getByText('Give it a title')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: /Title/ }), 'Unit 4 Quiz')
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(createItem).toHaveBeenCalled())
    expect(createItem.mock.calls[0][0]).toMatchObject({ type: 'quiz', title: 'Unit 4 Quiz', possiblePoints: 100, categoryId: 'homework', assessmentCategory: 'formative', status: 'published' })
    await waitFor(() => expect(recordBulk).toHaveBeenCalled())
    expect(recordBulk.mock.calls[0][0]).toMatchObject({ termId: 't3', assignment: { assignmentId: 'new-1', assignmentName: 'Unit 4 Quiz', possiblePoints: 100 }, grades: [{ studentId: 's1' }, { studentId: 's2' }] })
  })

  it('offers marks only on grades:create, or to staff on this classroom', async () => {
    gradePerms = { view: true, create: false, edit: true, delete: false }
    createItem.mockResolvedValue({ itemId: 'new-1' })
    search = { item: 'q1' }
    const user = userEvent.setup()
    const { again } = renderTab()
    expect(within(screen.getByRole('complementary', { name: 'Chapter 5 Quiz' })).queryByRole('button', { name: 'Enter marks' })).not.toBeInTheDocument()

    search = { mode: 'new', type: 'quiz' }
    again()
    expect(screen.queryByRole('checkbox', { name: /Enter marks for this/ })).not.toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: /Title/ }), 'Unit 4 Quiz')
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(createItem).toHaveBeenCalled())
    expect(recordBulk).not.toHaveBeenCalled()

    staffOf = 'staff-1'
    search = { item: 'q1' }
    again()
    expect(within(screen.getByRole('complementary', { name: 'Chapter 5 Quiz' })).getByRole('button', { name: 'Enter marks' })).toBeInTheDocument()
  })
})

describe('ClassworkTab files', () => {
  const ATTACH_URL = `/academics/classwork/q1/attachments?schoolId=${SCHOOL}&sectionId=sec-1`

  beforeEach(() => {
    vi.clearAllMocks()
    search = { item: 'q1' }
    flags = {}
    perms = { view: true, create: true, edit: true, delete: true }
    FakeXhr.reset()
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    apiGet.mockResolvedValue({
      items: [
        { attachmentId: 'f1', kind: 'file', fileName: 'worksheet.pdf', fileType: 'application/pdf', fileSize: 2048, downloadUrl: 'https://storage.example/f1' },
        { attachmentId: 'l1', kind: 'link', fileName: 'Lesson video', fileType: 'text/uri-list', fileUrl: 'https://video.example/l1' },
      ],
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('lists the item files from the server, with no add or remove while acadClassworkAttachments is off', async () => {
    renderTab()
    const panel = screen.getByRole('complementary', { name: 'Chapter 5 Quiz' })
    expect(await within(panel).findByRole('link', { name: 'Download worksheet.pdf' })).toHaveAttribute('href', 'https://storage.example/f1')
    expect(within(panel).getByRole('link', { name: 'Open Lesson video' })).toHaveAttribute('href', 'https://video.example/l1')
    expect(apiGet).toHaveBeenCalledWith('/academics/classwork/q1/attachments', { schoolId: SCHOOL, sectionId: 'sec-1' })
    expect(within(panel).queryByRole('button', { name: /Add files/ })).not.toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Remove worksheet.pdf' })).not.toBeInTheDocument()
  })

  it('adds a file with the presigned upload and removes one, when the flag is on', async () => {
    flags = { acadClassworkAttachments: true }
    apiPost
      .mockResolvedValueOnce({ attachment: { attachmentId: 'f2', kind: 'file', fileName: 'notes.pdf', fileType: 'application/pdf', fileSize: 1024 }, uploadUrl: 'https://storage.example/put-f2', uploadExpiresIn: 300 })
      .mockResolvedValueOnce({ attachment: { attachmentId: 'f2', kind: 'file', fileName: 'notes.pdf', fileType: 'application/pdf', fileSize: 1024 } })
    apiDelete.mockResolvedValue(undefined)
    const user = userEvent.setup()
    renderTab()
    const panel = screen.getByRole('complementary', { name: 'Chapter 5 Quiz' })
    await within(panel).findByRole('link', { name: 'Download worksheet.pdf' })
    await user.upload(within(panel).getByLabelText('Choose files'), fileOf('notes.pdf', 'application/pdf'))
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(2))
    expect(apiPost).toHaveBeenNthCalledWith(1, ATTACH_URL, { kind: 'file', fileName: 'notes.pdf', fileType: 'application/pdf', fileSize: 1024 })
    expect(FakeXhr.sent[0]).toMatchObject({ method: 'PUT', url: 'https://storage.example/put-f2' })
    expect(apiPost).toHaveBeenNthCalledWith(2, `/academics/classwork/q1/attachments/f2/complete?schoolId=${SCHOOL}&sectionId=sec-1`)

    await user.click(within(panel).getByRole('button', { name: 'Remove worksheet.pdf' }))
    await user.click(await screen.findByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith(`/academics/classwork/q1/attachments/f1?schoolId=${SCHOOL}&sectionId=sec-1`))
  })

  it('refuses a file type the server would refuse, before sending anything', async () => {
    flags = { acadClassworkAttachments: true }
    const user = userEvent.setup({ applyAccept: false })
    renderTab()
    const panel = screen.getByRole('complementary', { name: 'Chapter 5 Quiz' })
    await user.upload(within(panel).getByLabelText('Choose files'), fileOf('game.exe', 'application/x-msdownload'))
    expect(await within(panel).findByText(/This kind of file can't be added/)).toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('says why when the server refuses the file (CLASSWORK_ATTACHMENTS_DISABLED)', async () => {
    flags = { acadClassworkAttachments: true }
    apiPost.mockRejectedValueOnce(envelope(409, { code: 'CLASSWORK_ATTACHMENTS_DISABLED', message: 'off', meta: { flag: 'acadClassworkAttachments' } }))
    const user = userEvent.setup()
    renderTab()
    const panel = screen.getByRole('complementary', { name: 'Chapter 5 Quiz' })
    await user.upload(within(panel).getByLabelText('Choose files'), fileOf('notes.pdf', 'application/pdf'))
    expect(await within(panel).findByText('Classwork files are not turned on for this school yet.')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(FakeXhr.sent).toHaveLength(0)
  })
})

describe('ClassworkTab publish time', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    flags = {}
    perms = { view: true, create: true, edit: true, delete: true }
    apiGet.mockResolvedValue({ items: [] })
  })

  it('shows when a scheduled item publishes, on the school calendar and clock', () => {
    search = { item: 's1' }
    renderTab()
    const panel = screen.getByRole('complementary', { name: 'Week 5 reading' })
    expect(within(panel).getByText('Publishes')).toBeInTheDocument()
    expect(within(panel).getByText('January 15, 2030 at 08:00')).toBeInTheDocument()
  })

  it('offers no publish time while acadClassworkSchedule is off', () => {
    search = { mode: 'new', type: 'material' }
    renderTab()
    expect(screen.queryByRole('heading', { name: 'When students see it' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Schedule' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument()
  })

  it('schedules a new item for a time on the school clock when the flag is on', async () => {
    flags = { acadClassworkSchedule: true }
    createItem.mockResolvedValue({ itemId: 'new-2' })
    search = { mode: 'new', type: 'material' }
    const user = userEvent.setup()
    renderTab()
    await user.type(screen.getByRole('textbox', { name: /Title/ }), 'Week 6 reading')
    await user.click(screen.getByRole('switch', { name: /Publish later/ }))
    const day = screen.getByRole('textbox', { name: 'Publish on' })
    await user.clear(day)
    await user.type(day, '2030-01-15')
    await user.type(screen.getByLabelText('At'), '08:00')
    await user.click(screen.getByRole('button', { name: 'Schedule' }))
    await waitFor(() => expect(createItem).toHaveBeenCalled())
    expect(createItem.mock.calls[0][0]).toMatchObject({ type: 'material', title: 'Week 6 reading', status: 'scheduled', scheduledAt: '2030-01-15T02:15:00.000Z' })
  })

  it('asks for a time later than now', async () => {
    flags = { acadClassworkSchedule: true }
    search = { mode: 'new', type: 'material' }
    const user = userEvent.setup()
    renderTab()
    await user.type(screen.getByRole('textbox', { name: /Title/ }), 'Old reading')
    await user.click(screen.getByRole('switch', { name: /Publish later/ }))
    const day = screen.getByRole('textbox', { name: 'Publish on' })
    await user.clear(day)
    await user.type(day, '2020-01-15')
    await user.type(screen.getByLabelText('At'), '08:00')
    await user.click(screen.getByRole('button', { name: 'Schedule' }))
    expect(screen.getByText('Pick a time later than now.')).toBeInTheDocument()
    expect(createItem).not.toHaveBeenCalled()
  })

  it('says plainly when the server refuses the schedule (CLASSWORK_SCHEDULE_DISABLED)', async () => {
    flags = { acadClassworkSchedule: true }
    createItem.mockRejectedValue(envelope(409, { code: 'CLASSWORK_SCHEDULE_DISABLED', message: 'off', meta: { flag: 'acadClassworkSchedule' } }))
    search = { mode: 'new', type: 'material' }
    const user = userEvent.setup()
    renderTab()
    await user.type(screen.getByRole('textbox', { name: /Title/ }), 'Week 6 reading')
    await user.click(screen.getByRole('switch', { name: /Publish later/ }))
    const day = screen.getByRole('textbox', { name: 'Publish on' })
    await user.clear(day)
    await user.type(day, '2030-01-15')
    await user.type(screen.getByLabelText('At'), '08:00')
    await user.click(screen.getByRole('button', { name: 'Schedule' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't save: Scheduled publishing is not turned on for this school yet. Save it as a draft or publish it now."))
  })
})
