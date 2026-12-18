/// <reference types="@testing-library/jest-dom" />
/**
 * The classroom page and a closed classroom, behind acadSectionClosedLock:
 * the banner, Reopen after a confirm (mocked at apiPost, refusals from a real
 * envelope), the menu, and the workspaces told to read only. The stream
 * itself is covered by its own tests; here it stands in as its head.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { SectionWave1 } from '../../../types/wave1'
import { ClassroomDetailPage } from '../$sectionId'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const SECTION = '22222222-2222-2222-2222-222222222222'
const navigate = vi.fn()
const apiPost = vi.fn()
let search: Record<string, unknown> = {}
let flags: Record<string, boolean> = {}
let perms = { view: true, create: true, edit: true, delete: true }
let section: SectionWave1

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ sectionId: SECTION }),
  useNavigate: () => navigate,
  useSearch: () => search,
}))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return {
    ABACContext: createContext(null),
    useAcadFlag: (flag: string) => flags[flag] ?? false,
    useResourcePermissions: () => perms,
    usePermission: () => perms.create,
  }
})
vi.mock('@edforge/date-utils', async () => ({
  ...(await vi.importActual<object>('@edforge/date-utils')),
  useSchoolDate: () => ({ format: (day: string) => `day ${day}` }),
}))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('../../../lib/api', () => ({
  api: {},
  apiGet: vi.fn(),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))
vi.mock('../../../hooks/useSections', async () => ({
  ...(await vi.importActual<object>('../../../hooks/useSections')),
  useSection: () => ({ data: section, isLoading: false, error: null }),
  useDeleteSection: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('../../../hooks/useCourses', () => ({ useCourse: () => ({ data: undefined }), courseKeys: { lists: () => ['courses', 'list'] } }))
vi.mock('../../../components/classrooms/stream/ClassroomStreamPage', () => ({
  ClassroomStreamPage: ({ title, menu, view, canTake, canPost }: { title: string; menu?: unknown; view: string; canTake: boolean; canPost: boolean }) => (
    <div>
      <h1>{title}</h1>
      {menu as never}
      <p>{`Stream page: ${view}${canTake ? ', can take' : ''}${canPost ? ', can post' : ''}`}</p>
    </div>
  ),
}))
vi.mock('../../../components/classrooms/classwork/ClassworkTab', () => ({ ClassworkTab: () => <p>Classwork tab</p> }))
vi.mock('../../../components/classrooms/people/PeopleTab', () => ({
  PeopleTab: ({ closed }: { closed?: boolean }) => <p>People tab {closed ? 'read-only' : 'editable'}</p>,
}))
vi.mock('../../../components/classrooms/progress/ProgressTab', () => ({
  ProgressTab: ({ closed }: { closed?: boolean }) => <p>Progress tab {closed ? 'read-only' : 'editable'}</p>,
}))
vi.mock('../../../components/classrooms/people/CloseClassroomPage', () => ({ CloseClassroomPage: () => <p>Close step</p> }))

const refused = (status: number, body: Record<string, unknown>) =>
  Object.assign(new Error(String(body.message)), {
    response: { status, data: { statusCode: status, errorCode: 'CONFLICT', path: `/academics/sections/${SECTION}/reopen`, ...body } },
  })

const open = {
  sectionId: SECTION,
  schoolId: SCHOOL,
  tenantId: 't',
  courseId: 'c-sci',
  courseName: 'Science 7',
  academicYearId: 'y-2083',
  sectionNumber: '7A',
  sectionName: 'Science 7A',
  primaryTeacherId: 't-1',
  maxEnrollment: 30,
  currentEnrollment: 0,
  isActive: true,
  status: 'open',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
} as SectionWave1
const closed: SectionWave1 = { ...open, status: 'closed', endDate: '2026-11-20', closeReason: 'end_of_year' }

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ClassroomDetailPage />
    </QueryClientProvider>,
  )
}

async function menuItems() {
  await userEvent.click(screen.getByRole('button', { name: 'Classroom actions' }))
  return within(screen.getByRole('menu')).getAllByRole('menuitem').map((m) => m.textContent)
}

describe('a closed classroom on the classroom page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiPost.mockReset()
    search = { tab: 'people' }
    flags = {}
    perms = { view: true, create: true, edit: true, delete: true }
    section = closed
  })

  it('shows no banner and keeps everything editable while the flag is off', async () => {
    renderPage()
    expect(screen.queryByText('Closed on day 2026-11-20')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reopen classroom' })).not.toBeInTheDocument()
    expect(screen.getByText('People tab editable')).toBeInTheDocument()
    expect(await menuItems()).toEqual(['Edit classroom', 'Roster PDF', 'Delete'])
  })

  it('with the flag on: the banner says when and why, the tabs read only, and Edit is gone', async () => {
    flags = { acadSectionClosedLock: true }
    renderPage()
    const banner = screen.getByRole('status')
    expect(banner).toHaveTextContent('Closed on day 2026-11-20')
    expect(banner).toHaveTextContent('End of the year · Attendance, marks and the roster are read-only. Everything recorded stays.')
    expect(screen.getByText('Science 7A · Science 7 · No teacher assigned · Closed')).toBeInTheDocument()
    expect(screen.getByText('People tab read-only')).toBeInTheDocument()
    expect(await menuItems()).toEqual(['Roster PDF', 'Delete'])
  })

  it('reopens after a confirm: POST /sections/:id/reopen', async () => {
    flags = { acadSectionClosedLock: true }
    apiPost.mockResolvedValue({ ...open })
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Reopen classroom' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Reopen Science 7A?' })
    expect(dialog).toHaveTextContent('Students whose place ended when it closed stay out; add them again from People.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reopen classroom' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith(`/academics/sections/${SECTION}/reopen?schoolId=${SCHOOL}`, {}))
    expect(toast.success).toHaveBeenCalledWith('Science 7A is open again.')
  })

  it('words a refused reopen from the envelope', async () => {
    flags = { acadSectionClosedLock: true }
    apiPost.mockRejectedValue(refused(409, { code: 'SECTION_NOT_CLOSED', message: 'The classroom is open.' }))
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Reopen classroom' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Reopen Science 7A?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reopen classroom' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("It's already open. The page is fresh now."))
  })

  it('offers Reopen only to people who may delete classrooms', () => {
    flags = { acadSectionClosedLock: true }
    perms = { view: true, create: true, edit: true, delete: false }
    renderPage()
    expect(screen.getByText('Closed on day 2026-11-20')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reopen classroom' })).not.toBeInTheDocument()
  })

  it('an open classroom has no banner and offers Close with the flag on', async () => {
    flags = { acadSectionClosedLock: true }
    section = open
    renderPage()
    expect(screen.queryByRole('button', { name: 'Reopen classroom' })).not.toBeInTheDocument()
    expect(screen.getByText('People tab editable')).toBeInTheDocument()
    expect(await menuItems()).toEqual(['Edit classroom', 'Roster PDF', 'Close classroom…', 'Delete'])
  })

  it('offers Close again on a closed classroom that still has students: a close that stopped part-way', async () => {
    flags = { acadSectionClosedLock: true }
    section = { ...closed, currentEnrollment: 3 }
    renderPage()
    expect(await menuItems()).toContain('Close classroom…')
  })
})

describe('the classroom page on a desktop: one title rule (L-16, S3-20)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    search = { tab: 'people' }
    flags = {}
    perms = { view: true, create: true, edit: true, delete: true }
    section = { ...open, primaryTeacherName: 'Sita Rai' } as SectionWave1
  })

  it('names a workspace pushed from the class, the class and its subject and teacher on the line under it, and names the breadcrumb by the class', () => {
    const crumbs: unknown[] = []
    const onCrumb = (e: Event) => crumbs.push((e as CustomEvent).detail)
    window.addEventListener('edforge:crumb', onCrumb)
    try {
      renderPage()
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^People$/)
      expect(screen.getByText('Science 7A · Science 7 · Sita Rai')).toBeInTheDocument()
      expect(crumbs).toContainEqual({ segment: SECTION, label: 'Science 7A' })
    } finally {
      window.removeEventListener('edforge:crumb', onCrumb)
    }
  })
})

describe('the classroom page opens on the stream (AC-08)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    search = {}
    flags = {}
    perms = { view: true, create: true, edit: true, delete: true }
    section = { ...open, primaryTeacherName: 'Sita Rai' } as SectionWave1
  })

  it('with no tab and no step: the stream, titled by the class, with Enter marks in its head and no tab strip', async () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Science 7A$/)
    expect(screen.getByText('Stream page: stream, can take, can post')).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Enter marks' }))
    expect(navigate).toHaveBeenCalledWith({ search: { tab: 'progress', mode: 'marks' } })
  })

  it('?view=progress opens Progress', () => {
    search = { view: 'progress' }
    renderPage()
    expect(screen.getByText('Stream page: progress, can take, can post')).toBeInTheDocument()
  })

  it('offers neither taking attendance, posting nor marks on a closed classroom', () => {
    flags = { acadSectionClosedLock: true }
    section = { ...closed, primaryTeacherName: 'Sita Rai' } as SectionWave1
    renderPage()
    expect(screen.getByText('Stream page: stream')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enter marks' })).not.toBeInTheDocument()
  })

  it('a reader with no Classes gets no access, and the class is not read', () => {
    perms = { view: false, create: false, edit: false, delete: false }
    renderPage()
    expect(screen.getByText('Classes are for teaching staff')).toBeInTheDocument()
    expect(screen.queryByText(/Stream page/)).not.toBeInTheDocument()
  })

  it('taking attendance is its own task screen: no class head (S11-03)', () => {
    search = { tab: 'progress', mode: 'attendance' }
    renderPage()
    expect(screen.getByText('Progress tab editable')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Take attendance' })).not.toBeInTheDocument()
  })
})
