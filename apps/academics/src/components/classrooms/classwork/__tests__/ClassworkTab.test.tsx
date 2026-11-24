/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { markProgress, type StreamItem } from '../../../../lib/classwork'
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
let gradePerms = { view: true, create: true, edit: true, delete: false }
let staffOf: string | null = null

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: (resource: string) => (resource === 'grades' ? gradePerms : perms) }))
vi.mock('../../../../hooks/useClassroomStaffWrite', () => ({
  useClassroomStaffWrite: () => (c: { teacherId: string; coTeacherIds: string[] }) => !!staffOf && (c.teacherId === staffOf || c.coTeacherIds.includes(staffOf)),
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
]
const roster = new Set(['s1', 's2'])
const grades = [{ studentId: 's1', assignments: [{ assignmentId: 'q1', earnedPoints: 18 }] }, { studentId: 's2', assignments: [{ assignmentId: 'q1' }] }]

vi.mock('../useClassworkData', () => ({
  useClassworkData: () => ({
    today: '2026-11-18',
    calendar: 'gregorian',
    items,
    topics: [{ topicId: 't1', name: 'Unit 1', sortOrder: 0 }, { topicId: 't2', name: 'Unit 2', sortOrder: 1 }],
    progress: new Map(items.map((i) => [i.itemId, markProgress(i.itemId, grades, roster)])),
    rosterIds: roster,
    roster: [{ studentId: 's1', studentName: 'Aafrin Khatun' }, { studentId: 's2', studentName: 'Bikash Gurung' }],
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

describe('ClassworkTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    search = {}
    perms = { view: true, create: true, edit: true, delete: true }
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
    await user.click(within(panel).getByRole('button', { name: 'Record marks' }))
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
    expect(within(screen.getByRole('complementary', { name: 'Chapter 5 Quiz' })).queryByRole('button', { name: 'Record marks' })).not.toBeInTheDocument()

    search = { mode: 'new', type: 'quiz' }
    again()
    expect(screen.queryByRole('checkbox', { name: /Record marks for this/ })).not.toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: /Title/ }), 'Unit 4 Quiz')
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(createItem).toHaveBeenCalled())
    expect(recordBulk).not.toHaveBeenCalled()

    staffOf = 'staff-1'
    search = { item: 'q1' }
    again()
    expect(within(screen.getByRole('complementary', { name: 'Chapter 5 Quiz' })).getByRole('button', { name: 'Record marks' })).toBeInTheDocument()
  })
})
