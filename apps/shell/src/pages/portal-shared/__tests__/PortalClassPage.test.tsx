import { fireEvent, render, screen } from '@testing-library/react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import FamilyClassroomPage from '../FamilyClassroomPage'

const sent = vi.hoisted(() => vi.fn())
const state = { on: true, switches: 'ready', comments: 'ready', scores: [] as unknown[], sections: [] as unknown[], rows: [] as unknown[], seenRole: '', view: '', studentId: undefined as string | undefined, stream: { items: [] as unknown[] } }

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ sectionId: 'sec-1' }),
  useSearch: () => ({ view: state.view || undefined }),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))
vi.mock('@edforge/api-client/features', () => ({
  useFeatureSwitches: () => ({ isOn: () => state.switches === 'ready' && state.on, status: state.switches }),
  featureSwitchesQuery: () => ({ queryKey: ['featureSwitches'] }),
  useFeature: () => true,
}))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({ activeSchoolYear: { id: 'y' } }), useSettings: () => ({ timezone: 'UTC' }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (pick: (s: { activeSchoolId: string }) => unknown) => pick({ activeSchoolId: 'sch' }) }))
vi.mock('../../../hooks/useParentChildren', () => ({ useParentChildren: () => ({ children: [{ studentId: 's1', firstName: 'Ethan' }], isLoading: false, error: null, refetch: vi.fn() }) }))
vi.mock('../../../hooks/useStudentIdentity', () => ({ useStudentIdentity: () => ({ studentId: state.studentId, isLoading: false, error: null, refetch: vi.fn() }) }))
vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(async (path: string) => (path.endsWith('/stream') ? state.stream : state.sections)) }))
vi.mock('@edforge/api-client', async (real) => ({
  ...(await real<object>()),
  apiGet: vi.fn(async (path: string, _params: unknown, meta?: { role?: string }) => {
    if (!path.endsWith('/stream')) return { items: state.scores }
    state.seenRole = meta?.role ?? ''
    return { items: state.rows }
  }),
}))
vi.mock('@edforge/api-client/hooks', () => ({
  useRecipients: () => ({ rows: [] }),
  metaFor: (role?: string) => (role ? { role } : undefined),
  seg: encodeURIComponent,
  usePostComments: () => ({ state: state.comments, rows: [], hasMore: false, refetch: vi.fn() }),
  useAddComment: () => ({ mutate: sent, isPending: false, isError: false }),
}))

const page = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FamilyClassroomPage />
    </QueryClientProvider>,
  )

describe('a family on a classroom address', () => {
  beforeEach(() => {
    state.on = true
    state.switches = 'ready'
    state.comments = 'ready'
    state.view = ''
    state.studentId = undefined
    state.sections = [{ sectionId: 'sec-1', sectionName: 'Grade 8 B', courseName: 'Math', teacherName: 'Claire Greene', room: '203' }]
    state.rows = [{ kind: 'classwork', postId: 'p1', postedAt: '2027-02-10T10:31:00Z', authorId: 'u', title: 'Fractions worksheet', classwork: { type: 'assignment', dueDate: '2027-02-12' }, commentsOpen: false, canComment: false, commentCount: 0 }]
  })

  it('reads the stream in the Parent role', async () => {
    page()
    expect(await screen.findByText('Fractions worksheet')).toBeInTheDocument()
    expect(screen.getByText('Grade 8 B')).toBeInTheDocument()
    expect(state.seenRole).toBe('Parent')
  })

  it('sends one comment however often Enter is pressed while it is out', async () => {
    state.rows = [{ ...(state.rows[0] as object), commentsOpen: true, canComment: true }]
    page()
    const box = await screen.findByRole('textbox')
    fireEvent.change(box, { target: { value: 'Thank you' } })
    const form = box.closest('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)
    fireEvent.submit(form)
    expect(sent).toHaveBeenCalledTimes(1)
  })

  it('names the child, teacher and room at every width', async () => {
    page()
    expect((await screen.findAllByText(/childClass · Claire Greene · classroom.room/)).length).toBe(2)
  })

  it('shows a parent only their own child’s shared score for this class', async () => {
    const score = { sectionId: 'sec-1', assignmentId: 't1', sharedAt: '2027-02-09T14:20:00Z', name: 'Ratios quiz', earnedPoints: 18, possiblePoints: 20 }
    state.scores = [score, { ...score, sectionId: 'other', assignmentId: 't2', name: 'Spanish test' }]
    page()
    expect(await screen.findByText('classroom.scores.child')).toBeInTheDocument()
    expect(screen.getByText('classroom.scores.onlyParent')).toBeInTheDocument()
    expect(screen.getAllByText('classroom.scores.child')).toHaveLength(1)
    state.scores = []
  })

  it('stays closed while the stream is off', async () => {
    state.on = false
    page()
    expect(await screen.findByRole('heading')).toBeInTheDocument()
    expect(screen.queryByText('Grade 8 B')).not.toBeInTheDocument()
  })

  it('says the class could not open, not that it is someone else\u2019s, when the switches did not load', async () => {
    state.switches = 'error'
    page()
    expect(await screen.findByText('classroom.failed')).toBeInTheDocument()
    expect(screen.queryByText('classroom.notYours')).not.toBeInTheDocument()
  })

  it('says so when a post\u2019s comments did not load', async () => {
    state.comments = 'failed'
    state.rows = [{ ...(state.rows[0] as object), commentsOpen: true, commentCount: 2 }]
    page()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('shows nothing of a classroom no child is in', async () => {
    state.sections = []
    page()
    expect(await screen.findByRole('heading')).toBeInTheDocument()
    expect(screen.queryByText('Grade 8 B')).not.toBeInTheDocument()
  })

  it('lists a student’s homework by the day it is due', async () => {
    state.studentId = 's1'
    state.view = 'homework'
    state.stream = { items: [{ kind: 'classwork', postId: 'h1', postedAt: '2026-01-01T10:00:00Z', authorId: 'u', title: 'Read chapter 7', classwork: { type: 'assignment', dueDate: '2099-02-12' }, commentsOpen: false, canComment: false, commentCount: 0 }] }
    page()
    expect((await screen.findAllByText('Read chapter 7')).length).toBeGreaterThan(0)
  })

  it('gives a parent the class, not the homework list', async () => {
    state.view = 'homework'
    page()
    expect(await screen.findByText('Fractions worksheet')).toBeInTheDocument()
  })

  it('offline with nothing kept, never says the class is not theirs or that there is no homework', async () => {
    const lost = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    onlineManager.setOnline(false)
    page()
    expect(await screen.findByRole('alert')).toHaveTextContent('classroom.failed')
    expect(screen.queryByText('classroom.notYours')).not.toBeInTheDocument()
    onlineManager.setOnline(true)
    lost.mockRestore()
  })
})
